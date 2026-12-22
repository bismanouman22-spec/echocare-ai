import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .auth import current_admin, current_student_or_admin, current_user, user_from_token
from .config import UPLOAD_DIR
from .db import get_conn

logger = logging.getLogger("echocare.classroom")

router_ws = APIRouter()
router_api = APIRouter(prefix="/api")

CLASSROOM_DIR = UPLOAD_DIR / "classroom"
CLASSROOM_MAX_BYTES = 50 * 1024 * 1024
DECK_TYPES = {
    "pdf": "application/pdf",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def slide_kind_for_name(name: str) -> Optional[str]:
    lower = name.lower()
    if lower.endswith(".pdf"):
        return "pdf"
    if lower.endswith(".pptx"):
        return "pptx"
    return None


class ClassroomHub:
    """Tracks students connected to /ws/classroom so the teacher can broadcast class state."""

    def __init__(self) -> None:
        self._sockets: set[WebSocket] = set()

    @property
    def viewers(self) -> int:
        return len(self._sockets)

    def add(self, ws: WebSocket) -> None:
        self._sockets.add(ws)

    def remove(self, ws: WebSocket) -> None:
        self._sockets.discard(ws)

    async def broadcast(self, payload: dict) -> None:
        text = json.dumps(payload, ensure_ascii=False)
        stale: list[WebSocket] = []
        for ws in list(self._sockets):
            try:
                await ws.send_text(text)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self._sockets.discard(ws)


hub = ClassroomHub()


def session_snapshot(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "teacher_name": row["admin_name"] or "Teacher",
        "deck_name": row["deck_name"],
        "deck_kind": row["deck_kind"],
        "deck_size": row["deck_size"],
        "total_slides": row["total_slides"],
        "slide_index": row["slide_index"],
        "started_at": row["created_at"],
    }


def get_active_session() -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
        ).fetchone()
    finally:
        conn.close()
    return session_snapshot(row) if row else None


@router_ws.websocket("/ws/classroom")
async def classroom_socket(ws: WebSocket):
    user = user_from_token(ws.query_params.get("token", ""))
    if not user:
        await ws.close(code=4401, reason="Unauthorized")
        return

    await ws.accept()
    hub.add(ws)
    try:
        active = get_active_session()
        await ws.send_text(
            json.dumps(
                {
                    "type": "class_state",
                    "active": active is not None,
                    "session": active,
                    "viewers": hub.viewers,
                },
                ensure_ascii=False,
            )
        )
        while True:
            raw = await ws.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                continue
            if message.get("type") == "ping":
                await ws.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("Classroom socket failed")
    finally:
        hub.remove(ws)


class SlideBody(BaseModel):
    slide_index: int = 0


@router_api.get("/admin/classroom")
async def admin_classroom_state(_admin: dict = Depends(current_admin)):
    session = get_active_session()
    return {"active": session is not None, "session": session, "viewers": hub.viewers}


@router_api.post("/admin/classroom/start")
async def start_classroom(
    file: UploadFile = File(...),
    title: str = Form(""),
    slide_index: int = Form(0),
    total_slides: int = Form(0),
    admin: dict = Depends(current_admin),
):
    original_name = (file.filename or "").strip()[:160]
    kind = slide_kind_for_name(original_name)
    if not kind:
        raise HTTPException(400, "Unsupported presentation file. Upload a PDF or PowerPoint (.pptx) file.")

    clean_title = re.sub(r"\s+", " ", title).strip()[:120]
    if not clean_title:
        clean_title = f"Live class — {datetime.now().strftime('%d %b %Y, %I:%M %p')}"
    total = max(0, min(int(total_slides or 0), 2000))
    index = max(0, int(slide_index or 0))
    if total > 0:
        index = min(index, total - 1)

    CLASSROOM_DIR.mkdir(parents=True, exist_ok=True)
    path = CLASSROOM_DIR / f"session-{uuid.uuid4().hex}.{kind}"
    size = 0
    try:
        with path.open("wb") as out:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > CLASSROOM_MAX_BYTES:
                    raise HTTPException(413, "Presentation is too large. The maximum size is 50 MB.")
                out.write(chunk)
    except HTTPException:
        path.unlink(missing_ok=True)
        raise
    except Exception:
        path.unlink(missing_ok=True)
        raise HTTPException(500, "Could not save the presentation file.")
    finally:
        await file.close()

    if size == 0:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "The uploaded presentation is empty.")

    try:
        with path.open("rb") as handle:
            head = handle.read(4)
    except OSError:
        head = b""
    valid = head.startswith(b"%PDF") if kind == "pdf" else head[:2] == b"PK"
    if not valid:
        path.unlink(missing_ok=True)
        if kind == "pdf":
            raise HTTPException(400, "This file does not look like a valid PDF presentation.")
        raise HTTPException(400, "This file does not look like a valid PowerPoint (.pptx) presentation.")

    conn = get_conn()
    try:
        old_rows = conn.execute("SELECT deck_path FROM classroom_sessions").fetchall()
        conn.execute("DELETE FROM classroom_sessions")
        cursor = conn.execute(
            """INSERT INTO classroom_sessions
               (title, admin_email, admin_name, deck_name, deck_kind, deck_path, deck_size, total_slides, slide_index, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)""",
            (
                clean_title,
                admin.get("email", ""),
                admin.get("name", "Teacher"),
                original_name or f"presentation.{kind}",
                kind,
                str(path),
                size,
                total,
                index,
                now_iso(),
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM classroom_sessions WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()

    for old in old_rows:
        try:
            old_path = Path(old["deck_path"]).resolve()
            if old_path.parent == CLASSROOM_DIR.resolve():
                old_path.unlink(missing_ok=True)
        except OSError:
            pass

    session = session_snapshot(row)
    await hub.broadcast({"type": "class_started", "session": session})
    return {"active": True, "session": session, "viewers": hub.viewers}


@router_api.post("/admin/classroom/slide")
async def classroom_slide(body: SlideBody, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if row is None:
            raise HTTPException(409, "No live class is running yet.")
        index = max(0, int(body.slide_index))
        total = row["total_slides"] or 0
        if total > 0:
            index = min(index, total - 1)
        conn.execute("UPDATE classroom_sessions SET slide_index = ? WHERE id = ?", (index, row["id"]))
        conn.commit()
        refreshed = conn.execute("SELECT * FROM classroom_sessions WHERE id = ?", (row["id"],)).fetchone()
    finally:
        conn.close()
    session = session_snapshot(refreshed)
    await hub.broadcast({"type": "class_slide", "session_id": session["id"], "slide_index": index})
    return {"session": session, "viewers": hub.viewers}


@router_api.post("/admin/classroom/stop")
async def stop_classroom(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if row is None:
            return {"ok": True, "active": False}
        conn.execute(
            "UPDATE classroom_sessions SET status = 'ended', ended_at = ? WHERE id = ?",
            (now_iso(), row["id"]),
        )
        conn.commit()
    finally:
        conn.close()
    await hub.broadcast({"type": "class_ended", "session_id": row["id"]})
    return {"ok": True, "active": False}


@router_api.get("/classroom/active")
async def student_classroom_active(_user: dict = Depends(current_user)):
    session = get_active_session()
    return {"active": session is not None, "session": session}


@router_api.get("/classroom/deck")
async def classroom_deck(
    session_id: Optional[int] = None,
    _principal: dict = Depends(current_student_or_admin),
):
    conn = get_conn()
    try:
        if session_id is not None:
            row = conn.execute("SELECT * FROM classroom_sessions WHERE id = ?", (session_id,)).fetchone()
        else:
            row = conn.execute(
                "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
            ).fetchone()
    finally:
        conn.close()
    if row is None:
        raise HTTPException(404, "No presentation is available.")
    try:
        path = Path(row["deck_path"]).resolve()
        inside = path.parent == CLASSROOM_DIR.resolve()
    except OSError:
        inside = False
        path = Path(row["deck_path"])
    if not inside or not path.exists():
        raise HTTPException(404, "The presentation file is no longer available.")
    return FileResponse(
        path,
        media_type=DECK_TYPES.get(row["deck_kind"], "application/octet-stream"),
        filename=row["deck_name"],
        headers={"Cache-Control": "no-store"},
    )
