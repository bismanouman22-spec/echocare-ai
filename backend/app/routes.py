import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from . import gemini
from .auth import create_token, current_user, hash_password, verify_password
from .config import GEMINI_API_KEY, GEMINI_MODEL
from .db import get_conn

router = APIRouter(prefix="/api")

DEFAULT_PREFERENCES = {
    "sourceLang": "ur-PK",
    "targetLang": "en-US",
    "showExplanations": True,
    "fontSize": "md",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def public_user(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "preferences": json.loads(row["preferences"] or "{}"),
        "created_at": row["created_at"],
    }


def duration_seconds(lecture) -> int:
    if not lecture["ended_at"]:
        return 0
    try:
        start = datetime.fromisoformat(lecture["created_at"])
        end = datetime.fromisoformat(lecture["ended_at"])
        return max(0, int((end - start).total_seconds()))
    except ValueError:
        return 0


class RegisterBody(BaseModel):
    name: str
    email: str
    password: str


class LoginBody(BaseModel):
    email: str
    password: str


class ProfileBody(BaseModel):
    name: str | None = None
    preferences: dict | None = None


class LecturePatchBody(BaseModel):
    title: str | None = None
    notes: str | None = None


@router.get("/health")
async def health():
    return {
        "status": "ok",
        "gemini_configured": bool(GEMINI_API_KEY),
        "gemini_model": GEMINI_MODEL,
    }


@router.post("/auth/register")
async def register(body: RegisterBody):
    name = body.name.strip()
    email = body.email.strip().lower()
    if len(name) < 2:
        raise HTTPException(400, "Please enter your full name")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(400, "Please enter a valid email address")
    if len(body.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")

    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(400, "An account with this email already exists")
        cursor = conn.execute(
            "INSERT INTO users (name, email, password_hash, preferences, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, hash_password(body.password), json.dumps(DEFAULT_PREFERENCES), now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()

    return {"token": create_token(row["id"]), "user": public_user(row)}


@router.post("/auth/login")
async def login(body: LoginBody):
    email = body.email.strip().lower()
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    finally:
        conn.close()
    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    return {"token": create_token(row["id"]), "user": public_user(row)}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return public_user(user)


@router.patch("/me")
async def update_me(body: ProfileBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        if body.name is not None and body.name.strip():
            conn.execute("UPDATE users SET name = ? WHERE id = ?", (body.name.strip(), user["id"]))
        if body.preferences is not None:
            merged = {**json.loads(user["preferences"] or "{}"), **body.preferences}
            conn.execute(
                "UPDATE users SET preferences = ? WHERE id = ?",
                (json.dumps(merged), user["id"]),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    finally:
        conn.close()
    return public_user(row)


def lecture_summary_row(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "source_lang": row["source_lang"],
        "target_lang": row["target_lang"],
        "status": row["status"],
        "has_notes": bool(row["notes"]),
        "summary": row["summary"] or "",
        "segment_count": row["segment_count"] if "segment_count" in row.keys() else 0,
        "duration_seconds": duration_seconds(row),
        "created_at": row["created_at"],
        "ended_at": row["ended_at"],
        "preview_original": (row["preview_original"] or "") if "preview_original" in row.keys() else "",
        "preview_translation": (row["preview_translation"] or "") if "preview_translation" in row.keys() else "",
    }


@router.get("/lectures")
async def list_lectures(search: str = "", user: dict = Depends(current_user)):
    query = """
        SELECT l.*,
            (SELECT COUNT(*) FROM segments s WHERE s.lecture_id = l.id) AS segment_count,
            (SELECT original FROM segments s WHERE s.lecture_id = l.id ORDER BY seq ASC LIMIT 1) AS preview_original,
            (SELECT translation FROM segments s WHERE s.lecture_id = l.id ORDER BY seq ASC LIMIT 1) AS preview_translation
        FROM lectures l
        WHERE l.user_id = ?
    """
    params: list = [user["id"]]
    term = search.strip()
    if term:
        like = f"%{term}%"
        query += """ AND (
            l.title LIKE ? OR l.summary LIKE ? OR l.notes LIKE ?
            OR EXISTS (SELECT 1 FROM segments s WHERE s.lecture_id = l.id
                       AND (s.original LIKE ? OR s.translation LIKE ?))
        )"""
        params += [like, like, like, like, like]
    query += " ORDER BY l.created_at DESC"

    conn = get_conn()
    try:
        rows = conn.execute(query, params).fetchall()
    finally:
        conn.close()
    return [lecture_summary_row(row) for row in rows]


@router.get("/lectures/{lecture_id}")
async def get_lecture(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM lectures WHERE id = ? AND user_id = ?", (lecture_id, user["id"])
        ).fetchone()
        if not row:
            raise HTTPException(404, "Lecture not found")
        segments = conn.execute(
            "SELECT id, seq, original, translation, explanation, created_at FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
            (lecture_id,),
        ).fetchall()
    finally:
        conn.close()

    detail = lecture_summary_row(row)
    detail["notes"] = row["notes"] or ""
    detail["segments"] = [dict(segment) for segment in segments]
    return detail


@router.patch("/lectures/{lecture_id}")
async def patch_lecture(lecture_id: int, body: LecturePatchBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT id FROM lectures WHERE id = ? AND user_id = ?", (lecture_id, user["id"])
        ).fetchone()
        if not row:
            raise HTTPException(404, "Lecture not found")
        if body.title is not None and body.title.strip():
            conn.execute("UPDATE lectures SET title = ? WHERE id = ?", (body.title.strip(), lecture_id))
        if body.notes is not None:
            conn.execute("UPDATE lectures SET notes = ? WHERE id = ?", (body.notes, lecture_id))
        conn.commit()
    finally:
        conn.close()
    return await get_lecture(lecture_id, user)


@router.delete("/lectures/{lecture_id}")
async def delete_lecture(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT id FROM lectures WHERE id = ? AND user_id = ?", (lecture_id, user["id"])
        ).fetchone()
        if not row:
            raise HTTPException(404, "Lecture not found")
        conn.execute("DELETE FROM lectures WHERE id = ?", (lecture_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.post("/lectures/{lecture_id}/notes")
async def regenerate_notes(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM lectures WHERE id = ? AND user_id = ?", (lecture_id, user["id"])
        ).fetchone()
        if not row:
            raise HTTPException(404, "Lecture not found")
        segments = conn.execute(
            "SELECT original, translation FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
            (lecture_id,),
        ).fetchall()
    finally:
        conn.close()

    if not segments:
        raise HTTPException(400, "This lecture has no transcript yet")
    if not GEMINI_API_KEY:
        raise HTTPException(400, "Gemini API key is not configured on the server")

    try:
        result = await gemini.generate_notes(
            [(segment["original"], segment["translation"]) for segment in segments],
            row["source_lang"],
            row["target_lang"],
        )
    except gemini.GeminiError as error:
        raise HTTPException(400, str(error))

    conn = get_conn()
    try:
        conn.execute(
            "UPDATE lectures SET summary = ?, notes = ? WHERE id = ?",
            (result["summary"], result["notes"], lecture_id),
        )
        conn.commit()
    finally:
        conn.close()
    return await get_lecture(lecture_id, user)


@router.get("/stats")
async def stats(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        lectures = conn.execute(
            "SELECT * FROM lectures WHERE user_id = ? ORDER BY created_at DESC", (user["id"],)
        ).fetchall()
        segments = conn.execute(
            """SELECT s.original, s.translation FROM segments s
               JOIN lectures l ON l.id = s.lecture_id WHERE l.user_id = ?""",
            (user["id"],),
        ).fetchall()
        recent_rows = conn.execute(
            """SELECT l.*,
                (SELECT COUNT(*) FROM segments s WHERE s.lecture_id = l.id) AS segment_count
               FROM lectures l WHERE l.user_id = ? ORDER BY l.created_at DESC LIMIT 4""",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()

    words = sum(len(segment["original"].split()) for segment in segments)
    study_seconds = sum(duration_seconds(lecture) for lecture in lectures)
    languages = {(lecture["source_lang"], lecture["target_lang"]) for lecture in lectures}

    return {
        "lecture_count": len(lectures),
        "segment_count": len(segments),
        "word_count": words,
        "study_seconds": study_seconds,
        "language_pairs": len(languages),
        "notes_ready": sum(1 for lecture in lectures if lecture["notes"]),
        "recent": [lecture_summary_row(row) for row in recent_rows],
    }