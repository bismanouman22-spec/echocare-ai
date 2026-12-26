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

from . import gemini, tts
from .auth import current_admin, current_classroom_principal, current_teacher, current_user, user_from_token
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
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "txt": "text/plain; charset=utf-8",
    "md": "text/markdown; charset=utf-8",
    "csv": "text/csv; charset=utf-8",
    "rtf": "application/rtf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
}
LEGACY_OFFICE = {".ppt": "PowerPoint (.ppt)", ".doc": "Word (.doc)", ".xls": "Excel (.xls)"}
SUPPORTED_HINT = (
    "Upload PDF, PowerPoint (.pptx), Word (.docx), Excel (.xlsx), TXT, Markdown, CSV, RTF, or a PNG/JPG/WEBP/GIF image."
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def slide_kind_for_name(name: str) -> Optional[str]:
    lower = name.lower().strip()
    for ext, kind in (
        (".pdf", "pdf"),
        (".pptx", "pptx"),
        (".docx", "docx"),
        (".xlsx", "xlsx"),
        (".txt", "txt"),
        (".md", "md"),
        (".markdown", "md"),
        (".csv", "csv"),
        (".rtf", "rtf"),
        (".png", "png"),
        (".jpg", "jpg"),
        (".jpeg", "jpeg"),
        (".webp", "webp"),
        (".gif", "gif"),
    ):
        if lower.endswith(ext):
            return kind
    return None


def validate_file_bytes(kind: str, head: bytes) -> bool:
    if kind == "pdf":
        return head.startswith(b"%PDF")
    if kind in ("pptx", "docx", "xlsx"):
        return head[:2] == b"PK"
    if kind == "rtf":
        return head.lstrip().startswith(b"{\\rtf")
    if kind in ("txt", "md", "csv"):
        return len(head) > 0 and b"\x00" not in head
    if kind == "png":
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    if kind in ("jpg", "jpeg"):
        return head.startswith(b"\xff\xd8\xff")
    if kind == "gif":
        return head[:4] in (b"GIF8", b"GIF9")
    if kind == "webp":
        return head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    return False


def invalid_file_message(kind: str, original_name: str) -> str:
    lower = original_name.lower()
    for ext, label in LEGACY_OFFICE.items():
        if lower.endswith(ext):
            return f"Legacy {label} files cannot be previewed in the browser. Save the file as PDF or .{kind} equivalent and upload again."
    labels = {
        "pdf": "PDF",
        "pptx": "PowerPoint (.pptx)",
        "docx": "Word (.docx)",
        "xlsx": "Excel (.xlsx)",
        "rtf": "RTF",
        "png": "PNG image",
        "jpg": "JPEG image",
        "jpeg": "JPEG image",
        "gif": "GIF image",
        "webp": "WEBP image",
    }
    if kind in labels:
        return f"This file does not look like a valid {labels[kind]} file."
    return "This file does not look like readable text. Save it as UTF-8 text or PDF and upload again."


class ClassroomHub:
    """Tracks students connected to /ws/classroom so teachers can broadcast class state."""

    def __init__(self) -> None:
        self._sockets: dict[WebSocket, dict] = {}

    @property
    def viewers(self) -> int:
        return len(self._sockets)

    def add(self, ws: WebSocket, user: dict) -> None:
        self._sockets[ws] = {"user_id": user["id"], "email": user["email"], "name": user["name"]}

    def remove(self, ws: WebSocket) -> None:
        self._sockets.pop(ws, None)

    def viewers_for_users(self, user_ids: set[int]) -> int:
        return sum(1 for meta in self._sockets.values() if meta["user_id"] in user_ids)

    async def broadcast(self, payload: dict, user_ids: Optional[set[int]] = None) -> None:
        text = json.dumps(payload, ensure_ascii=False)
        stale: list[WebSocket] = []
        for ws, meta in list(self._sockets.items()):
            if user_ids is not None and meta["user_id"] not in user_ids:
                continue
            try:
                await ws.send_text(text)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self._sockets.pop(ws, None)


hub = ClassroomHub()


class SpeechStore:
    """Keeps the live spoken translation stream for each running class in memory."""

    MAX_ITEMS = 60
    MAX_CONTEXT = 6

    def __init__(self) -> None:
        self._sessions: dict[int, dict] = {}

    def reset(self, session_id: int) -> None:
        self._sessions[session_id] = {"seq": 0, "items": [], "context": [], "last": ""}
        for old in sorted(self._sessions)[:-20]:
            if old != session_id:
                self._sessions.pop(old, None)

    def state(self, session_id: int) -> dict:
        return self._sessions.setdefault(session_id, {"seq": 0, "items": [], "context": [], "last": ""})

    def snapshot(self, session_id: int) -> list[dict]:
        state = self._sessions.get(session_id)
        return list(state["items"]) if state else []


speech_store = SpeechStore()


class AudioDelivery:
    """Synthesizes class translation audio in order without delaying the transcript."""

    MAX_QUEUED = 3

    def __init__(self) -> None:
        self._queues: dict[int, asyncio.Queue] = {}
        self._workers: dict[int, asyncio.Task] = {}

    def _ensure_worker(self, session_id: int) -> asyncio.Queue:
        queue = self._queues.get(session_id)
        if queue is not None and session_id in self._workers and not self._workers[session_id].done():
            return queue
        queue = asyncio.Queue()
        self._queues[session_id] = queue
        self._workers[session_id] = asyncio.create_task(self._worker(session_id, queue))
        return queue

    async def _worker(self, session_id: int, queue: asyncio.Queue) -> None:
        while True:
            job = await queue.get()
            try:
                if job is None:
                    return
                payload = dict(job["payload"])
                text = job["text"]
                lang = job["lang"]
                if text:
                    await tts.attach_audio(payload, text, lang, job.get("gender") or tts.DEFAULT_VOICE_GENDER)
                if "audio" not in payload:
                    payload["audio_unavailable"] = True
                await hub.broadcast(payload, job["audience"])
            except Exception:
                logger.exception("Class audio delivery failed for session %s", session_id)
            finally:
                queue.task_done()

    def enqueue(
        self,
        session_id: int,
        audience: set[int],
        payload: dict,
        text: str,
        lang: str,
        gender: str = tts.DEFAULT_VOICE_GENDER,
    ) -> None:
        queue = self._ensure_worker(session_id)
        # Keep live audio close to real time if synthesis falls behind.
        while queue.qsize() >= self.MAX_QUEUED:
            try:
                queue.get_nowait()
                queue.task_done()
            except Exception:
                break
        queue.put_nowait(
            {
                "payload": payload,
                "audience": audience,
                "text": text,
                "lang": lang,
                "gender": tts.normalize_gender(gender),
            }
        )

    def reset(self, session_id: int) -> None:
        queue = self._queues.pop(session_id, None)
        task = self._workers.pop(session_id, None)
        if queue is not None:
            while not queue.empty():
                try:
                    queue.get_nowait()
                    queue.task_done()
                except Exception:
                    break
        if task is not None and not task.done():
            task.cancel()


audio_delivery = AudioDelivery()


async def _explain_class_translation(
    session_id: int,
    seq: int,
    original: str,
    translation: str,
    source_lang: str,
    target_lang: str,
    audience: set[int],
) -> None:
    try:
        explanation = await gemini.explain_live(original, translation, source_lang, target_lang)
        if not explanation:
            return
        state = speech_store.state(session_id)
        for entry in state["items"]:
            if entry.get("seq") == seq:
                entry["explanation"] = explanation
                break
        await hub.broadcast(
            {
                "type": "class_explanation",
                "session_id": session_id,
                "seq": seq,
                "explanation": explanation,
            },
            audience,
        )
    except Exception:
        logger.exception("Class explanation failed for session %s", session_id)


def session_snapshot(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "teacher_name": row["admin_name"] or "Teacher",
        "teacher_id": row["teacher_id"] or 0,
        "subject_id": row["subject_id"],
        "class_name": row["class_name"] or "",
        "deck_name": row["deck_name"],
        "deck_kind": row["deck_kind"],
        "deck_size": row["deck_size"],
        "total_slides": row["total_slides"],
        "slide_index": row["slide_index"],
        "started_at": row["created_at"],
    }


def get_active_session(teacher_id: Optional[int] = None) -> Optional[dict]:
    conn = get_conn()
    try:
        if teacher_id is None:
            row = conn.execute(
                "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = ? ORDER BY id DESC LIMIT 1",
                (teacher_id,),
            ).fetchone()
    finally:
        conn.close()
    return session_snapshot(row) if row else None


def get_student_active_row(conn, user_id: int):
    return conn.execute(
        """SELECT cs.* FROM classroom_sessions cs
           WHERE cs.status = 'active' AND (
               cs.teacher_id = 0 OR EXISTS (
                   SELECT 1 FROM teacher_students ts
                   WHERE ts.teacher_id = cs.teacher_id AND ts.user_id = ?
                     AND (cs.class_name = '' OR LOWER(TRIM(ts.class_name)) = LOWER(TRIM(cs.class_name)))
               )
           )
           ORDER BY cs.id DESC LIMIT 1""",
        (user_id,),
    ).fetchone()


def get_student_active_session(user_id: int) -> Optional[dict]:
    conn = get_conn()
    try:
        row = get_student_active_row(conn, user_id)
    finally:
        conn.close()
    return session_snapshot(row) if row else None


def audience_for_teacher(teacher_id: int, class_name: str = "") -> set[int]:
    conn = get_conn()
    try:
        if class_name:
            rows = conn.execute(
                "SELECT user_id FROM teacher_students WHERE teacher_id = ? AND user_id IS NOT NULL AND LOWER(TRIM(class_name)) = LOWER(TRIM(?))",
                (teacher_id, class_name),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT user_id FROM teacher_students WHERE teacher_id = ? AND user_id IS NOT NULL", (teacher_id,)
            ).fetchall()
    finally:
        conn.close()
    return {row["user_id"] for row in rows}


def user_can_access_row(conn, user_id: int, row) -> bool:
    if (row["teacher_id"] or 0) == 0:
        return True
    found = conn.execute(
        """SELECT 1 FROM teacher_students ts
           WHERE ts.teacher_id = ? AND ts.user_id = ?
             AND (? = '' OR LOWER(TRIM(ts.class_name)) = LOWER(TRIM(?)))""",
        (row["teacher_id"], user_id, row["class_name"] or "", row["class_name"] or ""),
    ).fetchone()
    return found is not None


def _viewers_for_session(session: Optional[dict]) -> int:
    if not session:
        return hub.viewers
    if session.get("teacher_id"):
        return hub.viewers_for_users(audience_for_teacher(session["teacher_id"], session.get("class_name") or ""))
    return hub.viewers


async def _save_upload(file: UploadFile) -> tuple[str, str, Path, int, str]:
    original_name = (file.filename or "").strip()[:160]
    lower = original_name.lower()
    for ext in LEGACY_OFFICE:
        if lower.endswith(ext):
            raise HTTPException(400, invalid_file_message(ext.lstrip("."), original_name))
    kind = slide_kind_for_name(original_name)
    if not kind:
        raise HTTPException(400, f"Unsupported file type. {SUPPORTED_HINT}")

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
                    raise HTTPException(413, "This document is too large. The maximum size is 50 MB.")
                out.write(chunk)
    except HTTPException:
        path.unlink(missing_ok=True)
        raise
    except Exception:
        path.unlink(missing_ok=True)
        raise HTTPException(500, "Could not save the uploaded document.")
    finally:
        await file.close()

    if size == 0:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "The uploaded file is empty.")

    try:
        with path.open("rb") as handle:
            head = handle.read(64)
    except OSError:
        head = b""
    if not validate_file_bytes(kind, head):
        path.unlink(missing_ok=True)
        raise HTTPException(400, invalid_file_message(kind, original_name))

    return original_name or f"document.{kind}", kind, path, size, original_name


def _remove_old_paths(rows) -> None:
    for old in rows:
        try:
            old_path = Path(old["deck_path"]).resolve()
            if old_path.parent == CLASSROOM_DIR.resolve():
                old_path.unlink(missing_ok=True)
        except OSError:
            pass


@router_ws.websocket("/ws/classroom")
async def classroom_socket(ws: WebSocket):
    user = user_from_token(ws.query_params.get("token", ""))
    if not user:
        await ws.close(code=4401, reason="Unauthorized")
        return

    await ws.accept()
    hub.add(ws, user)
    try:
        active = get_student_active_session(user["id"])
        await ws.send_text(
            json.dumps(
                {
                    "type": "class_state",
                    "active": active is not None,
                    "session": active,
                    "viewers": _viewers_for_session(active),
                    "transcript": speech_store.snapshot(active["id"]) if active else [],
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


# ------------------------------------------------------------------ legacy admin live class


@router_api.get("/admin/classroom")
async def admin_classroom_state(_admin: dict = Depends(current_admin)):
    session = get_active_session()
    return {"active": session is not None, "session": session, "viewers": _viewers_for_session(session)}


@router_api.post("/admin/classroom/start")
async def start_classroom(
    file: UploadFile = File(...),
    title: str = Form(""),
    slide_index: int = Form(0),
    total_slides: int = Form(0),
    admin: dict = Depends(current_admin),
):
    original_name, kind, path, size, _raw_name = await _save_upload(file)

    clean_title = re.sub(r"\s+", " ", title).strip()[:120]
    if not clean_title:
        clean_title = f"Live class — {datetime.now().strftime('%d %b %Y, %I:%M %p')}"
    total = max(0, min(int(total_slides or 0), 5000))
    index = max(0, int(slide_index or 0))
    if total > 0:
        index = min(index, total - 1)

    conn = get_conn()
    try:
        old_rows = conn.execute("SELECT deck_path FROM classroom_sessions").fetchall()
        conn.execute("DELETE FROM classroom_sessions")
        cursor = conn.execute(
            """INSERT INTO classroom_sessions
               (title, admin_email, admin_name, teacher_id, subject_id, class_name, deck_name, deck_kind, deck_path, deck_size, total_slides, slide_index, status, created_at)
               VALUES (?, ?, ?, 0, NULL, '', ?, ?, ?, ?, ?, ?, 'active', ?)""",
            (
                clean_title,
                admin.get("email", ""),
                admin.get("name", "Teacher"),
                original_name,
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

    _remove_old_paths(old_rows)
    session = session_snapshot(row)
    speech_store.reset(session["id"])
    audio_delivery.reset(session["id"])
    await hub.broadcast({"type": "class_started", "session": session})
    return {"active": True, "session": session, "viewers": hub.viewers}


@router_api.post("/admin/classroom/slide")
async def classroom_slide(body: SlideBody, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = 0 ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if row is None:
            raise HTTPException(409, "No admin live class is running right now.")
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
    await hub.broadcast({"type": "class_slide", "session_id": session["id"], "slide_index": index, "teacher_id": 0})
    return {"session": session, "viewers": hub.viewers}


@router_api.post("/admin/classroom/stop")
async def stop_classroom(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = 0 ORDER BY id DESC LIMIT 1"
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
    await hub.broadcast({"type": "class_ended", "session_id": row["id"], "teacher_id": 0})
    return {"ok": True, "active": False}


# ------------------------------------------------------------------ admin classroom overview


@router_api.get("/admin/classrooms")
async def admin_list_classrooms(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM classroom_sessions ORDER BY created_at DESC, id DESC LIMIT 100").fetchall()
        teachers = {
            row["id"]: row for row in conn.execute("SELECT id, name, email FROM teacher_accounts").fetchall()
        }
        sessions = []
        for row in rows:
            teacher_id = row["teacher_id"] or 0
            teacher = teachers.get(teacher_id) if teacher_id else None
            snapshot = session_snapshot(row)
            sessions.append(
                {
                    "id": row["id"],
                    "title": row["title"],
                    "teacher_id": teacher_id,
                    "teacher_name": (teacher["name"] if teacher else (row["admin_name"] or "Administrator")),
                    "teacher_email": (teacher["email"] if teacher else (row["admin_email"] or "")),
                    "class_name": row["class_name"] or "",
                    "status": row["status"],
                    "total_slides": row["total_slides"] or 0,
                    "slide_index": row["slide_index"] or 0,
                    "deck_name": row["deck_name"],
                    "created_at": row["created_at"],
                    "ended_at": row["ended_at"],
                    "viewers": _viewers_for_session(snapshot) if row["status"] == "active" else 0,
                }
            )
    finally:
        conn.close()
    active = sum(1 for item in sessions if item["status"] == "active")
    return {"sessions": sessions, "active": active, "total": len(sessions)}


@router_api.post("/admin/classrooms/{session_id}/end")
async def admin_end_classroom(session_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM classroom_sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Class session not found.")
        if row["status"] == "active":
            conn.execute(
                "UPDATE classroom_sessions SET status = 'ended', ended_at = ? WHERE id = ?",
                (now_iso(), session_id),
            )
            conn.commit()
    finally:
        conn.close()
    if row["status"] == "active":
        try:
            speech_store.reset(session_id)
            audio_delivery.reset(session_id)
        except Exception:
            pass
        await hub.broadcast({"type": "class_ended", "session_id": session_id, "teacher_id": row["teacher_id"] or 0})
    return {"ok": True, "id": session_id, "active": False}


# ------------------------------------------------------------------ teacher live class


@router_api.get("/teacher/classroom")
async def teacher_classroom_state(teacher: dict = Depends(current_teacher)):
    session = get_active_session(teacher["id"])
    return {"active": session is not None, "session": session, "viewers": _viewers_for_session(session)}


@router_api.post("/teacher/classroom/start")
async def start_teacher_classroom(
    file: UploadFile = File(...),
    title: str = Form(""),
    slide_index: int = Form(0),
    total_slides: int = Form(0),
    subject_id: Optional[int] = Form(None),
    class_name: str = Form(""),
    teacher: dict = Depends(current_teacher),
):
    original_name, kind, path, size, _raw_name = await _save_upload(file)

    clean_title = re.sub(r"\s+", " ", title).strip()[:120]
    if not clean_title:
        clean_title = f"Live class — {datetime.now().strftime('%d %b %Y, %I:%M %p')}"
    total = max(0, min(int(total_slides or 0), 5000))
    index = max(0, int(slide_index or 0))
    if total > 0:
        index = min(index, total - 1)
    clean_class = re.sub(r"\s+", " ", class_name).strip()[:60]

    conn = get_conn()
    try:
        if subject_id is not None:
            subject = conn.execute(
                "SELECT id FROM teacher_subjects WHERE id = ? AND teacher_id = ?", (subject_id, teacher["id"])
            ).fetchone()
            if subject is None:
                path.unlink(missing_ok=True)
                raise HTTPException(400, "The selected subject does not exist.")
        old_rows = conn.execute(
            "SELECT deck_path FROM classroom_sessions WHERE teacher_id = ?", (teacher["id"],)
        ).fetchall()
        conn.execute("DELETE FROM classroom_sessions WHERE teacher_id = ?", (teacher["id"],))
        cursor = conn.execute(
            """INSERT INTO classroom_sessions
               (title, admin_email, admin_name, teacher_id, subject_id, class_name, deck_name, deck_kind, deck_path, deck_size, total_slides, slide_index, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)""",
            (
                clean_title,
                teacher["email"],
                teacher["name"],
                teacher["id"],
                subject_id,
                clean_class,
                original_name,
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

    _remove_old_paths(old_rows)
    session = session_snapshot(row)
    speech_store.reset(session["id"])
    audio_delivery.reset(session["id"])
    audience = audience_for_teacher(teacher["id"], clean_class)
    await hub.broadcast({"type": "class_started", "session": session}, audience)
    viewers = _viewers_for_session(session)
    return {"active": True, "session": session, "viewers": viewers, "audience_size": len(audience)}


@router_api.post("/teacher/classroom/slide")
async def teacher_classroom_slide(body: SlideBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = ? ORDER BY id DESC LIMIT 1",
            (teacher["id"],),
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
    audience = audience_for_teacher(teacher["id"], session["class_name"])
    await hub.broadcast(
        {"type": "class_slide", "session_id": session["id"], "slide_index": index, "teacher_id": teacher["id"]},
        audience,
    )
    return {"session": session, "viewers": _viewers_for_session(session)}


class SpeechBody(BaseModel):
    text: str
    source_lang: str = "ur-PK"
    target_lang: str = "en-US"
    voice_gender: str = tts.DEFAULT_VOICE_GENDER


class WarmBody(BaseModel):
    target_lang: str = "en-US"
    voice_gender: str = tts.DEFAULT_VOICE_GENDER


@router_api.post("/teacher/classroom/warm")
async def teacher_classroom_warm(body: WarmBody, teacher: dict = Depends(current_teacher)):
    """Pre-open the neural voice link while the teacher is still speaking."""
    session = get_active_session(teacher["id"])
    if session is None:
        raise HTTPException(409, "No live class is running right now.")
    asyncio.create_task(tts.warm_voice(body.target_lang, body.voice_gender))
    return {"ok": True}


@router_api.post("/teacher/classroom/speech")
async def teacher_classroom_speech(body: SpeechBody, teacher: dict = Depends(current_teacher)):
    """Translate a finished teacher sentence and broadcast it to enrolled students in real time."""
    text = re.sub(r"\s+", " ", body.text or "").strip()
    if not text:
        raise HTTPException(400, "No speech text was received.")
    text = text[:1200]
    session = get_active_session(teacher["id"])
    if session is None:
        raise HTTPException(409, "No live class is running right now.")

    source_lang = (body.source_lang or "ur-PK").strip() or "ur-PK"
    target_lang = (body.target_lang or "en-US").strip() or "en-US"
    voice_gender = tts.normalize_gender(body.voice_gender)
    state = speech_store.state(session["id"])
    normalized = re.sub(r"\s+", " ", text.strip().lower()).strip(" .,!?،۔؟")
    if not normalized or normalized == state["last"]:
        return {"skipped": True, "session_id": session["id"]}

    asyncio.create_task(tts.warm_voice(target_lang, voice_gender))
    try:
        result = await gemini.translate_live(
            text, source_lang, target_lang, list(state["context"][-speech_store.MAX_CONTEXT :])
        )
    except gemini.GeminiError as error:
        raise HTTPException(503, str(error))

    translation = result["translation"]
    explanation = result.get("explanation") or ""
    state["last"] = normalized
    state["seq"] += 1
    item = {
        "session_id": session["id"],
        "seq": state["seq"],
        "original": text,
        "translation": translation,
        "explanation": explanation,
        "source_lang": source_lang,
        "target_lang": target_lang,
        "created_at": now_iso(),
    }
    state["context"].append(f"[{source_lang}] {text}\n[{target_lang}] {translation}")
    state["context"] = state["context"][-speech_store.MAX_CONTEXT :]
    state["items"].append(item)
    state["items"] = state["items"][-speech_store.MAX_ITEMS :]

    audience = audience_for_teacher(teacher["id"], session.get("class_name") or "")
    broadcast = {"type": "class_translation", **item, "voice_gender": voice_gender, "pending_audio": bool(translation)}
    await hub.broadcast(broadcast, audience)
    if translation:
        audio_delivery.enqueue(
            session["id"],
            audience,
            {
                "type": "class_translation_audio",
                "session_id": session["id"],
                "teacher_id": teacher["id"],
                "seq": item["seq"],
                "original": text,
                "translation": translation,
                "explanation": explanation,
                "source_lang": source_lang,
                "target_lang": target_lang,
                "created_at": item["created_at"],
                "voice_gender": voice_gender,
            },
            translation,
            target_lang,
            voice_gender,
        )
        if not explanation:
            asyncio.create_task(
                _explain_class_translation(
                    session["id"],
                    item["seq"],
                    text,
                    translation,
                    source_lang,
                    target_lang,
                    audience,
                )
            )
    return {"skipped": False, **item}


@router_api.post("/teacher/classroom/stop")
async def stop_teacher_classroom(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = ? ORDER BY id DESC LIMIT 1",
            (teacher["id"],),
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
    session = session_snapshot(row)
    audience = audience_for_teacher(teacher["id"], session["class_name"])
    audio_delivery.reset(session["id"])
    await hub.broadcast(
        {"type": "class_ended", "session_id": session["id"], "teacher_id": teacher["id"]}, audience
    )
    return {"ok": True, "active": False}


# ------------------------------------------------------------------ shared student deck access


@router_api.get("/classroom/active")
async def student_classroom_active(user: dict = Depends(current_user)):
    session = get_student_active_session(user["id"])
    return {"active": session is not None, "session": session}


@router_api.get("/classroom/deck")
async def classroom_deck(
    session_id: Optional[int] = None,
    principal: dict = Depends(current_classroom_principal),
):
    conn = get_conn()
    try:
        row = None
        if session_id is not None:
            candidate = conn.execute("SELECT * FROM classroom_sessions WHERE id = ?", (session_id,)).fetchone()
            if candidate is not None:
                if principal["kind"] == "admin":
                    row = candidate
                elif principal["kind"] == "teacher":
                    if candidate["teacher_id"] == principal["id"]:
                        row = candidate
                elif principal["kind"] == "user":
                    if user_can_access_row(conn, principal["id"], candidate):
                        row = candidate
        elif principal["kind"] == "admin":
            row = conn.execute(
                "SELECT * FROM classroom_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1"
            ).fetchone()
        elif principal["kind"] == "teacher":
            row = conn.execute(
                "SELECT * FROM classroom_sessions WHERE status = 'active' AND teacher_id = ? ORDER BY id DESC LIMIT 1",
                (principal["id"],),
            ).fetchone()
        else:
            row = get_student_active_row(conn, principal["id"])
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
        raise HTTPException(404, "The document file is no longer available.")
    return FileResponse(
        path,
        media_type=DECK_TYPES.get(row["deck_kind"], "application/octet-stream"),
        filename=row["deck_name"],
        headers={"Cache-Control": "no-store"},
    )
