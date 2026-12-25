import asyncio
import base64
import hmac
import json
import logging
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from . import diary, gemini, languages, recorded
from .auth import (
    ADMIN_ROLES,
    create_admin_token,
    create_token,
    current_admin,
    current_classroom_principal,
    current_user,
    hash_password,
    verify_password,
)
from .config import (
    ADMIN_ACCOUNTS,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    MAX_UPLOAD_BYTES,
    UPLOAD_DIR,
)
from .db import get_conn

logger = logging.getLogger("echocare.routes")

router = APIRouter(prefix="/api")

DEFAULT_PREFERENCES = {
    "sourceLang": "ur-PK",
    "targetLang": "en-US",
    "showExplanations": True,
    "fontSize": "md",
    "theme": "dark",
    "notifications": {"processing": True, "studyReminders": True, "productUpdates": False},
}

AUDIO_TYPES = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_get(row, key: str, default=""):
    return row[key] if key in row.keys() else default


def public_user(row) -> dict:
    prefs = json.loads(row["preferences"] or "{}")
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "preferences": {**DEFAULT_PREFERENCES, **prefs},
        "created_at": row["created_at"],
    }


def duration_seconds(lecture) -> int:
    stored = _row_get(lecture, "duration_seconds", 0) or 0
    if stored > 0:
        return int(stored)
    if not lecture["ended_at"]:
        return 0
    try:
        start = datetime.fromisoformat(lecture["created_at"])
        end = datetime.fromisoformat(lecture["ended_at"])
        return max(0, int((end - start).total_seconds()))
    except ValueError:
        return 0


def _safe_filename(title: str, ext: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9 _-]+", "", title).strip().replace(" ", "_")
    return (cleaned[:60] or "lecture") + ext


# ------------------------------------------------------------------- models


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


class PasswordBody(BaseModel):
    current_password: str
    new_password: str


class LecturePatchBody(BaseModel):
    title: str | None = None
    notes: str | None = None
    subject: str | None = None
    description: str | None = None


class NotesGenerateBody(BaseModel):
    style: str = "short"


class McqBody(BaseModel):
    count: int = 5


class FlashcardsBody(BaseModel):
    count: int = 8


class FlashcardPatchBody(BaseModel):
    learned: bool | None = None
    question: str | None = None
    answer: str | None = None


class SummaryBody(BaseModel):
    mode: str = "short"


class VocabularyBody(BaseModel):
    word: str
    context: str = ""


class SubjectBody(BaseModel):
    name: str | None = None
    color: str | None = None


class TaskBody(BaseModel):
    title: str | None = None
    subject_id: int | None = None
    due_date: str | None = None
    completed: bool | None = None


class TaskCreateBody(BaseModel):
    title: str
    subject_id: int | None = None
    due_date: str = ""


class BookmarkBody(BaseModel):
    segment_id: int | None = None
    label: str = ""
    excerpt: str = ""


class ConversationBody(BaseModel):
    title: str | None = None
    lecture_id: int | None = None


class ConversationPatchBody(BaseModel):
    title: str


class MessageBody(BaseModel):
    content: str = ""
    lecture_id: int | None = None


class QuickChatMessage(BaseModel):
    role: str = "user"
    content: str = ""


class QuickChatBody(BaseModel):
    messages: list[QuickChatMessage] = []
    context: dict | None = None


class VoiceAnswerBody(BaseModel):
    messages: list[QuickChatMessage] = []
    context: dict | None = None
    language: str = ""
    original: str = ""


class VoiceCommandBody(BaseModel):
    text: str = ""
    language: str = ""


class MoodBody(BaseModel):
    mood: str
    score: int | None = None
    note: str = ""
    logged_at: str | None = None


class JournalBody(BaseModel):
    title: str = ""
    content: str
    mood: str = ""
    tags: str = ""


class JournalPatchBody(BaseModel):
    title: str | None = None
    content: str | None = None
    mood: str | None = None
    tags: str | None = None


class DiaryCreateBody(BaseModel):
    kind: str = "task"
    title: str = ""
    subject: str = ""
    details: str = ""
    due_date: str = ""
    steps: list[str] = []


class DiaryPatchBody(BaseModel):
    kind: str | None = None
    title: str | None = None
    subject: str | None = None
    details: str | None = None
    due_date: str | None = None
    steps: list[str] | None = None
    done_steps: list[int] | None = None
    completed: bool | None = None


class DiaryScanBody(BaseModel):
    lecture_id: int


# ------------------------------------------------------------------- health & auth


@router.get("/health")
async def health():
    return {
        "status": "ok",
        "gemini_configured": bool(GEMINI_API_KEY),
        "gemini_model": GEMINI_MODEL,
    }


@router.get("/languages")
async def get_languages():
    conn = get_conn()
    try:
        items = languages.list_languages(conn)
    finally:
        conn.close()
    return {
        "languages": items,
        "defaults": {
            "sourceLang": DEFAULT_PREFERENCES["sourceLang"],
            "targetLang": DEFAULT_PREFERENCES["targetLang"],
        },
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
        # Any pending teacher enrollments for this Gmail become active immediately.
        conn.execute(
            "UPDATE teacher_students SET user_id = ?, invite_code = NULL, status = 'active', updated_at = ? WHERE email = ? AND user_id IS NULL",
            (cursor.lastrowid, now_iso(), email),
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
        if body.name is not None:
            name = body.name.strip()
            if len(name) < 2:
                raise HTTPException(400, "Please enter your full name")
            conn.execute("UPDATE users SET name = ? WHERE id = ?", (name, user["id"]))
        if body.preferences is not None:
            current = json.loads(user["preferences"] or "{}")
            merged = {**DEFAULT_PREFERENCES, **current, **body.preferences}
            conn.execute(
                "UPDATE users SET preferences = ? WHERE id = ?",
                (json.dumps(merged), user["id"]),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    finally:
        conn.close()
    return public_user(row)


@router.post("/me/password")
async def change_password(body: PasswordBody, user: dict = Depends(current_user)):
    if not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    if len(body.new_password) < 6:
        raise HTTPException(400, "New password must be at least 6 characters")
    if body.new_password == body.current_password:
        raise HTTPException(400, "New password must be different from the current password")
    conn = get_conn()
    try:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(body.new_password), user["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------------- lectures


def lecture_summary_row(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "kind": _row_get(row, "kind", "live") or "live",
        "subject": _row_get(row, "subject", "") or "",
        "description": _row_get(row, "description", "") or "",
        "source_lang": row["source_lang"],
        "target_lang": row["target_lang"],
        "status": row["status"],
        "has_notes": bool(row["notes"]),
        "has_summary": bool(row["summary"]),
        "has_audio": bool(_row_get(row, "audio_path", "")),
        "audio_size": _row_get(row, "audio_size", 0) or 0,
        "progress": _row_get(row, "progress", 0) or 0,
        "processing_error": _row_get(row, "processing_error", "") or "",
        "summary": row["summary"] or "",
        "segment_count": _row_get(row, "segment_count", 0) or 0,
        "duration_seconds": duration_seconds(row),
        "created_at": row["created_at"],
        "ended_at": row["ended_at"],
        "preview_original": _row_get(row, "preview_original", "") or "",
        "preview_translation": _row_get(row, "preview_translation", "") or "",
    }


def _owned_lecture(conn, lecture_id: int, user_id: int):
    row = conn.execute(
        "SELECT * FROM lectures WHERE id = ? AND user_id = ?", (lecture_id, user_id)
    ).fetchone()
    if not row:
        raise HTTPException(404, "Lecture not found")
    return row


@router.get("/lectures")
async def list_lectures(
    search: str = "",
    subject: str = "",
    kind: str = "",
    date_filter: str = "",
    user: dict = Depends(current_user),
):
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
            l.title LIKE ? OR l.summary LIKE ? OR l.notes LIKE ? OR l.subject LIKE ? OR l.description LIKE ?
            OR EXISTS (SELECT 1 FROM segments s WHERE s.lecture_id = l.id
                       AND (s.original LIKE ? OR s.translation LIKE ?))
        )"""
        params += [like, like, like, like, like, like, like]
    subject_value = subject.strip()
    if subject_value and subject_value.lower() != "all":
        query += " AND l.subject = ?"
        params.append(subject_value)
    kind_value = kind.strip().lower()
    if kind_value in ("live", "recorded"):
        query += " AND l.kind = ?"
        params.append(kind_value)
    date_value = date_filter.strip().lower()
    if date_value and date_value != "all":
        today = date.today()
        if date_value == "today":
            query += " AND substr(l.created_at, 1, 10) = ?"
            params.append(today.isoformat())
        elif date_value == "week":
            query += " AND l.created_at >= ?"
            params.append((today - timedelta(days=6)).isoformat())
        elif date_value == "month":
            query += " AND l.created_at >= ?"
            params.append((today - timedelta(days=29)).isoformat())
        elif re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_value):
            query += " AND substr(l.created_at, 1, 10) = ?"
            params.append(date_value)
    query += " ORDER BY l.created_at DESC"

    conn = get_conn()
    try:
        rows = conn.execute(query, params).fetchall()
    finally:
        conn.close()
    return [lecture_summary_row(row) for row in rows]


def _lecture_detail(lecture_id: int, user: dict) -> dict:
    conn = get_conn()
    try:
        row = _owned_lecture(conn, lecture_id, user["id"])
        segments = conn.execute(
            "SELECT id, seq, original, translation, explanation, created_at FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
            (lecture_id,),
        ).fetchall()
        bookmarks = conn.execute(
            "SELECT id, lecture_id, segment_id, label, excerpt, created_at FROM bookmarks WHERE lecture_id = ? AND user_id = ? ORDER BY created_at DESC",
            (lecture_id, user["id"]),
        ).fetchall()
    finally:
        conn.close()

    detail = lecture_summary_row(row)
    detail["segment_count"] = len(segments)
    detail["notes"] = row["notes"] or ""
    detail["bookmarks"] = [dict(bookmark) for bookmark in bookmarks]
    detail["segments"] = [dict(segment) for segment in segments]
    return detail


@router.get("/lectures/{lecture_id}")
async def get_lecture(lecture_id: int, user: dict = Depends(current_user)):
    return _lecture_detail(lecture_id, user)


@router.post("/lectures/upload")
async def upload_lecture(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str = Form(""),
    subject: str = Form(""),
    description: str = Form(""),
    source_lang: str = Form("ur-PK"),
    target_lang: str = Form("en-US"),
    duration: int = Form(0),
    user: dict = Depends(current_user),
):
    original_name = file.filename or ""
    ext = "." + original_name.rsplit(".", 1)[-1].lower() if "." in original_name else ""
    if ext not in AUDIO_TYPES:
        raise HTTPException(
            400,
            "Unsupported file type. Please upload an audio file: MP3, WAV, M4A, OGG, WEBM, FLAC or AAC.",
        )
    if not GEMINI_API_KEY:
        raise HTTPException(503, "The AI engine is not configured on the server (missing GEMINI_API_KEY).")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    target = UPLOAD_DIR / stored_name
    size = 0
    try:
        with target.open("wb") as handle:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    handle.close()
                    target.unlink(missing_ok=True)
                    raise HTTPException(
                        413,
                        f"File is too large. The maximum upload size is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
                    )
                handle.write(chunk)
    except HTTPException:
        raise
    except OSError:
        target.unlink(missing_ok=True)
        logger.exception("Could not store uploaded file")
        raise HTTPException(500, "Could not save the uploaded file on the server.")
    finally:
        await file.close()

    if size == 0:
        target.unlink(missing_ok=True)
        raise HTTPException(400, "The uploaded file is empty.")

    clean_title = title.strip() or original_name.rsplit(".", 1)[0].strip()[:120] or "Untitled recording"
    created = now_iso()
    conn = get_conn()
    try:
        cursor = conn.execute(
            """INSERT INTO lectures
               (user_id, title, source_lang, target_lang, status, summary, notes, created_at,
                kind, subject, description, audio_path, audio_mime, audio_size, processing_error,
                duration_seconds, progress)
               VALUES (?, ?, ?, ?, 'processing', '', '', ?, 'recorded', ?, ?, ?, ?, ?, '', ?, 5)""",
            (
                user["id"], clean_title, source_lang.strip() or "ur-PK", target_lang.strip() or "en-US",
                created, subject.strip(), description.strip(), stored_name, AUDIO_TYPES[ext], size, max(0, int(duration)),
            ),
        )
        conn.commit()
        lecture_id = cursor.lastrowid
    finally:
        conn.close()

    background_tasks.add_task(recorded.process_recorded_lecture, lecture_id)
    return _lecture_detail(lecture_id, user)


@router.get("/lectures/{lecture_id}/audio")
async def lecture_audio(lecture_id: int, download: int = 0, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_lecture(conn, lecture_id, user["id"])
    finally:
        conn.close()
    audio_path = _row_get(row, "audio_path", "")
    if not audio_path:
        raise HTTPException(404, "This lecture has no audio recording")
    file_path = UPLOAD_DIR / audio_path
    if not file_path.exists():
        raise HTTPException(404, "The audio file is missing on the server")
    ext = file_path.suffix.lower() or ".mp3"
    return FileResponse(
        file_path,
        media_type=_row_get(row, "audio_mime", "") or "application/octet-stream",
        filename=_safe_filename(row["title"], ext),
        content_disposition_type="attachment" if download else "inline",
    )


@router.post("/lectures/{lecture_id}/reprocess")
async def reprocess_lecture(lecture_id: int, background_tasks: BackgroundTasks, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_lecture(conn, lecture_id, user["id"])
        if not _row_get(row, "audio_path", ""):
            raise HTTPException(400, "Only recorded lectures with an audio file can be reprocessed")
        if row["status"] == "processing":
            raise HTTPException(409, "This lecture is already being processed")
        if not GEMINI_API_KEY:
            raise HTTPException(503, "The AI engine is not configured on the server (missing GEMINI_API_KEY).")
        conn.execute(
            "UPDATE lectures SET status = 'processing', processing_error = '', progress = 5, ended_at = NULL WHERE id = ?",
            (lecture_id,),
        )
        conn.commit()
    finally:
        conn.close()
    background_tasks.add_task(recorded.process_recorded_lecture, lecture_id)
    return _lecture_detail(lecture_id, user)


@router.patch("/lectures/{lecture_id}")
async def patch_lecture(lecture_id: int, body: LecturePatchBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_lecture(conn, lecture_id, user["id"])
        if body.title is not None and body.title.strip():
            conn.execute("UPDATE lectures SET title = ? WHERE id = ?", (body.title.strip()[:160], lecture_id))
        if body.notes is not None:
            conn.execute("UPDATE lectures SET notes = ? WHERE id = ?", (body.notes, lecture_id))
        if body.subject is not None:
            conn.execute("UPDATE lectures SET subject = ? WHERE id = ?", (body.subject.strip()[:80], lecture_id))
        if body.description is not None:
            conn.execute("UPDATE lectures SET description = ? WHERE id = ?", (body.description.strip()[:1000], lecture_id))
        conn.commit()
    finally:
        conn.close()
    return _lecture_detail(lecture_id, user)


@router.delete("/lectures/{lecture_id}")
async def delete_lecture(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_lecture(conn, lecture_id, user["id"])
        audio_path = _row_get(row, "audio_path", "")
        conn.execute("DELETE FROM segments WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM flashcards WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM bookmarks WHERE lecture_id = ?", (lecture_id,))
        conn.execute("UPDATE conversations SET lecture_id = NULL WHERE lecture_id = ?", (lecture_id,))
        conn.execute("UPDATE diary_entries SET lecture_id = NULL WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM lectures WHERE id = ?", (lecture_id,))
        conn.commit()
    finally:
        conn.close()
    if audio_path:
        try:
            (UPLOAD_DIR / audio_path).unlink(missing_ok=True)
        except OSError:
            logger.warning("Could not remove audio file for deleted lecture %s", lecture_id)
    return {"ok": True}


@router.post("/lectures/{lecture_id}/notes")
async def regenerate_notes(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_lecture(conn, lecture_id, user["id"])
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
        raise HTTPException(502, str(error))

    conn = get_conn()
    try:
        conn.execute(
            "UPDATE lectures SET summary = ?, notes = ? WHERE id = ?",
            (result["summary"], result["notes"], lecture_id),
        )
        conn.commit()
    finally:
        conn.close()
    return _lecture_detail(lecture_id, user)


# ------------------------------------------------------------------- stats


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
        tasks = conn.execute(
            "SELECT due_date, completed FROM planner_tasks WHERE user_id = ?", (user["id"],)
        ).fetchall()
        bookmark_count = conn.execute(
            "SELECT COUNT(*) AS c FROM bookmarks WHERE user_id = ?", (user["id"],)
        ).fetchone()["c"]
        vocab_count = conn.execute(
            "SELECT COUNT(*) AS c FROM vocabulary WHERE user_id = ?", (user["id"],)
        ).fetchone()["c"]
        card_stats = conn.execute(
            "SELECT COUNT(*) AS total, COALESCE(SUM(learned), 0) AS learned FROM flashcards WHERE user_id = ?",
            (user["id"],),
        ).fetchone()
        mood_count = conn.execute(
            "SELECT COUNT(*) AS c FROM moods WHERE user_id = ?", (user["id"],)
        ).fetchone()["c"]
        journal_count = conn.execute(
            "SELECT COUNT(*) AS c FROM journals WHERE user_id = ?", (user["id"],)
        ).fetchone()["c"]
    finally:
        conn.close()

    words = sum(len(segment["original"].split()) for segment in segments)
    study_seconds = sum(duration_seconds(lecture) for lecture in lectures)
    languages = {(lecture["source_lang"], lecture["target_lang"]) for lecture in lectures}

    today = date.today()
    weekly_activity = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        key = day.isoformat()
        day_lectures = [lecture for lecture in lectures if (lecture["created_at"] or "")[:10] == key]
        weekly_activity.append({
            "date": key,
            "label": day.strftime("%a"),
            "lectures": len(day_lectures),
            "minutes": round(sum(duration_seconds(lecture) for lecture in day_lectures) / 60),
        })

    subject_counts: dict[str, int] = {}
    for lecture in lectures:
        subject = (_row_get(lecture, "subject", "") or "").strip()
        if subject:
            subject_counts[subject] = subject_counts.get(subject, 0) + 1

    recent_notes = [
        {
            "id": lecture["id"],
            "title": lecture["title"],
            "subject": _row_get(lecture, "subject", "") or "",
            "notes_preview": re.sub(r"[#*`>_-]+", "", lecture["notes"] or "").strip()[:180],
            "created_at": lecture["created_at"],
        }
        for lecture in lectures
        if lecture["notes"]
    ][:4]

    due_today = today.isoformat()
    return {
        "lecture_count": len(lectures),
        "live_count": sum(1 for lecture in lectures if (_row_get(lecture, "kind", "live") or "live") == "live"),
        "recorded_count": sum(1 for lecture in lectures if _row_get(lecture, "kind", "live") == "recorded"),
        "segment_count": len(segments),
        "word_count": words,
        "study_seconds": study_seconds,
        "language_pairs": len(languages),
        "notes_ready": sum(1 for lecture in lectures if lecture["notes"]),
        "recent": [lecture_summary_row(row) for row in recent_rows],
        "recent_notes": recent_notes,
        "weekly_activity": weekly_activity,
        "subjects": [{"name": name, "count": count} for name, count in sorted(subject_counts.items(), key=lambda item: -item[1])[:8]],
        "planner": {
            "pending": sum(1 for task in tasks if not task["completed"]),
            "completed": sum(1 for task in tasks if task["completed"]),
            "due_today": sum(1 for task in tasks if not task["completed"] and task["due_date"] == due_today),
        },
        "bookmark_count": bookmark_count,
        "vocabulary_count": vocab_count,
        "flashcard_total": card_stats["total"],
        "flashcards_learned": card_stats["learned"],
        "mood_count": mood_count,
        "journal_count": journal_count,
    }


# ------------------------------------------------------------------- conversations


def _conversation_row(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "lecture_id": row["lecture_id"],
        "lecture_title": _row_get(row, "lecture_title", "") or "",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "message_count": _row_get(row, "message_count", 0) or 0,
    }


def _owned_conversation(conn, conversation_id: int, user_id: int):
    row = conn.execute(
        """SELECT c.*, l.title AS lecture_title,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
           FROM conversations c LEFT JOIN lectures l ON l.id = c.lecture_id
           WHERE c.id = ? AND c.user_id = ?""",
        (conversation_id, user_id),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Conversation not found")
    return row


@router.get("/conversations")
async def list_conversations(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT c.*, l.title AS lecture_title,
                      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
               FROM conversations c LEFT JOIN lectures l ON l.id = c.lecture_id
               WHERE c.user_id = ? ORDER BY c.updated_at DESC""",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()
    return [_conversation_row(row) for row in rows]


@router.post("/conversations")
async def create_conversation(body: ConversationBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        lecture_id = body.lecture_id or None
        if lecture_id is not None:
            _owned_lecture(conn, lecture_id, user["id"])
        stamp = now_iso()
        title = (body.title or "").strip()[:80] or "New conversation"
        cursor = conn.execute(
            "INSERT INTO conversations (user_id, lecture_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (user["id"], lecture_id, title, stamp, stamp),
        )
        conn.commit()
        row = _owned_conversation(conn, cursor.lastrowid, user["id"])
    finally:
        conn.close()
    result = _conversation_row(row)
    result["messages"] = []
    return result


@router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_conversation(conn, conversation_id, user["id"])
        messages = conn.execute(
            "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC",
            (conversation_id,),
        ).fetchall()
    finally:
        conn.close()
    result = _conversation_row(row)
    result["messages"] = [dict(message) for message in messages]
    return result


@router.patch("/conversations/{conversation_id}")
async def patch_conversation(conversation_id: int, body: ConversationPatchBody, user: dict = Depends(current_user)):
    title = body.title.strip()
    if not title:
        raise HTTPException(400, "Title cannot be empty")
    conn = get_conn()
    try:
        _owned_conversation(conn, conversation_id, user["id"])
        conn.execute("UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?", (title[:80], now_iso(), conversation_id))
        conn.commit()
        row = _owned_conversation(conn, conversation_id, user["id"])
    finally:
        conn.close()
    return _conversation_row(row)


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_conversation(conn, conversation_id, user["id"])
        conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.post("/conversations/{conversation_id}/messages")
async def send_message(conversation_id: int, body: MessageBody, user: dict = Depends(current_user)):
    content = body.content.strip()
    if not content:
        raise HTTPException(400, "Please type a message")
    if len(content) > 4000:
        raise HTTPException(400, "Message is too long (maximum 4000 characters)")

    conn = get_conn()
    try:
        conversation = _owned_conversation(conn, conversation_id, user["id"])
        lecture_id = conversation["lecture_id"]
        if body.lecture_id is not None:
            lecture_id = body.lecture_id or None
            if lecture_id is not None:
                _owned_lecture(conn, lecture_id, user["id"])

        lecture_title = ""
        transcript = ""
        if lecture_id is not None:
            lecture = _owned_lecture(conn, lecture_id, user["id"])
            lecture_title = lecture["title"]
            segment_rows = conn.execute(
                "SELECT original, translation FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
                (lecture_id,),
            ).fetchall()
            if not segment_rows:
                raise HTTPException(400, "This lecture has no transcript yet. Ask again about a lecture that has been processed.")
            lines = []
            total = 0
            for segment in segment_rows:
                line = f"{segment['original']}  →  {segment['translation']}" if segment["translation"] else segment["original"]
                lines.append(line)
                total += len(line)
                if total > 16_000:
                    break
            transcript = "\n".join(lines)

        history_rows = conn.execute(
            "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 12",
            (conversation_id,),
        ).fetchall()
        history = [{"role": row["role"], "content": row["content"]} for row in reversed(history_rows)]
        history.append({"role": "user", "content": content})
    finally:
        conn.close()

    try:
        reply = await gemini.chat_reply(history, lecture_title=lecture_title, lecture_transcript=transcript)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    except Exception:
        logger.exception("Chat crashed for conversation %s", conversation_id)
        raise HTTPException(502, "Echo AI could not answer right now. Please try again.")

    stamp = now_iso()
    conn = get_conn()
    try:
        conn.execute("UPDATE conversations SET lecture_id = ? WHERE id = ?", (lecture_id, conversation_id))
        user_cursor = conn.execute(
            "INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, 'user', ?, ?)",
            (conversation_id, content, stamp),
        )
        assistant_cursor = conn.execute(
            "INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)",
            (conversation_id, reply, stamp),
        )
        title_row = conn.execute("SELECT title FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if title_row and (not title_row["title"] or title_row["title"] == "New conversation"):
            auto_title = re.sub(r"\s+", " ", content).strip()[:60]
            conn.execute("UPDATE conversations SET title = ? WHERE id = ?", (auto_title, conversation_id))
        conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (stamp, conversation_id))
        conn.commit()
        conversation_row = _owned_conversation(conn, conversation_id, user["id"])
    finally:
        conn.close()

    return {
        "user_message": {"id": user_cursor.lastrowid, "role": "user", "content": content, "created_at": stamp},
        "assistant_message": {"id": assistant_cursor.lastrowid, "role": "assistant", "content": reply, "created_at": stamp},
        "conversation": _conversation_row(conversation_row),
    }


# --------------------------------------------------- floating quick assistant

_CONTEXT_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean_context_text(value, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    cleaned = _CONTEXT_CONTROL_CHARS.sub(" ", value)
    cleaned = re.sub(r"[ \t]+", " ", cleaned).strip()
    return cleaned[:limit]


def _clean_context_int(value, default: int = 0) -> int:
    try:
        return max(0, int(value))
    except (TypeError, ValueError):
        return default


def _format_page_context(context) -> str:
    """Whitelist and truncate client-supplied page context before sending it to Gemini."""
    if not isinstance(context, dict):
        return ""
    lines: list[str] = []
    page_name = _clean_context_text(context.get("pageName"), 80)
    page = _clean_context_text(context.get("page"), 120)
    if page_name:
        lines.append(f"Page: {page_name}" + (f" ({page})" if page else ""))
    title = _clean_context_text(context.get("title"), 200)
    if title:
        lines.append(f"Lecture / item title: {title}")
    summary = _clean_context_text(context.get("summary"), 3000)
    if summary:
        lines.append(f"Page summary:\n{summary}")

    slides = context.get("slides")
    if isinstance(slides, dict):
        name = _clean_context_text(slides.get("name"), 140) or "Lecture slides"
        current = _clean_context_int(slides.get("current"))
        total = _clean_context_int(slides.get("total"))
        lines.append(f"Lecture slides open in the viewer: {name} (slide {current} of {total})")
        current_text = _clean_context_text(slides.get("currentText"), 4000)
        if current_text:
            lines.append(f"Text on current slide {current}:\n{current_text}")
        related = _clean_context_text(slides.get("relatedText"), 5000)
        if related:
            lines.append(f"Text from other slides in this deck:\n{related}")

    transcript = context.get("transcript")
    if isinstance(transcript, list):
        cleaned_lines = [_clean_context_text(item, 500) for item in transcript[-16:]]
        cleaned_lines = [line for line in cleaned_lines if line]
        if cleaned_lines:
            lines.append("Recent live lecture transcript (original → translation):\n" + "\n".join(cleaned_lines))

    return "\n\n".join(lines)[:14_000]


@router.post("/assistant/transcribe")
async def transcribe_chat_voice(
    file: UploadFile = File(...),
    _user: dict = Depends(current_user),
):
    content_type = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    if content_type and not (content_type.startswith("audio/") or content_type in ("video/webm", "application/octet-stream")):
        raise HTTPException(400, "Please send an audio recording.")
    if content_type in ("video/webm", "application/octet-stream"):
        content_type = "audio/webm"
    data = await file.read()
    if not data:
        raise HTTPException(400, "The recording was empty. Please try again.")
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "Voice messages must be shorter than 2 minutes.")
    try:
        text = await gemini.transcribe_voice(base64.b64encode(data).decode("ascii"), content_type)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Voice transcription failed: %s", exc)
        raise HTTPException(502, "Could not understand the recording right now. Please try again.")
    if not text:
        raise HTTPException(422, "No speech was detected in that recording. Please speak a little closer to the microphone.")
    return {"text": text}


@router.post("/assistant/voice-command-audio")
async def voice_command_audio(
    file: UploadFile = File(...),
    principal: dict = Depends(current_classroom_principal),
):
    content_type = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    if content_type and not (content_type.startswith("audio/") or content_type in ("video/webm", "application/octet-stream")):
        raise HTTPException(400, "Please send an audio recording.")
    if content_type in ("video/webm", "application/octet-stream"):
        content_type = "audio/webm"
    data = await file.read()
    if not data:
        raise HTTPException(400, "The recording was empty. Please try again.")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "That voice command is too long.")
    try:
        result = await gemini.interpret_voice_command_audio(base64.b64encode(data).decode("ascii"), content_type)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    except Exception:
        logger.exception("Voice command audio recognition failed for %s", principal.get("kind"))
        raise HTTPException(502, "Could not understand that command right now. Please try again.")
    if not result.get("english") and not result.get("wake"):
        return {"english": "", "transcript": "", "language": "", "wake": False}
    return result


@router.post("/assistant/voice-command")
async def translate_voice_command(
    body: VoiceCommandBody,
    principal: dict = Depends(current_classroom_principal),
):
    text = " ".join((body.text or "").split()).strip()
    if not text:
        raise HTTPException(400, "Say a command first.")
    if len(text) > 500:
        raise HTTPException(400, "That command is too long.")
    try:
        result = await gemini.translate_voice_command(text, (body.language or "").strip()[:20])
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    except Exception:
        logger.exception("Voice command translation failed for %s", principal.get("kind"))
        raise HTTPException(502, "Could not understand that command right now. Please try again.")
    if not result.get("english"):
        raise HTTPException(502, "Could not understand that command right now. Please try again.")
    return result


@router.post("/assistant/quick")
async def assistant_quick_chat(body: QuickChatBody, user: dict = Depends(current_user)):
    if not body.messages:
        raise HTTPException(400, "Please type a question for Echo AI")
    last_raw = body.messages[-1].content.strip()
    if len(last_raw) > 4000:
        raise HTTPException(400, "Message is too long (maximum 4000 characters)")

    messages: list[dict] = []
    for message in body.messages[-12:]:
        role = message.role if message.role in ("user", "assistant") else "user"
        content = _clean_context_text(message.content, 4000)
        if content:
            messages.append({"role": role, "content": content})
    if not messages or messages[-1]["role"] != "user":
        raise HTTPException(400, "Please type a question for Echo AI")

    context_block = _format_page_context(body.context)
    try:
        reply = await gemini.quick_chat_reply(messages, context_block=context_block)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    except Exception:
        logger.exception("Quick chat crashed for user %s", user["id"])
        raise HTTPException(502, "Echo AI could not answer right now. Please try again.")
    reply = reply.strip()
    if not reply:
        raise HTTPException(502, "Echo AI returned an empty answer. Please try again.")
    return {"reply": reply}


@router.post("/assistant/voice-answer")
async def assistant_voice_answer(
    body: VoiceAnswerBody,
    principal: dict = Depends(current_classroom_principal),
):
    if not body.messages:
        raise HTTPException(400, "Please ask a question first.")
    last_raw = body.messages[-1].content.strip()
    if not last_raw:
        raise HTTPException(400, "Please ask a question first.")
    if len(last_raw) > 2500:
        raise HTTPException(400, "That question is too long (maximum 2500 characters)")

    messages: list[dict] = []
    for message in body.messages[-10:]:
        role = message.role if message.role in ("user", "assistant") else "user"
        content = _clean_context_text(message.content, 2500)
        if content:
            messages.append({"role": role, "content": content})
    if not messages or messages[-1]["role"] != "user":
        raise HTTPException(400, "Please ask a question first.")

    context_block = _format_page_context(body.context)
    language = _clean_context_text(body.language, 40)
    original = _clean_context_text(body.original, 1000)
    try:
        result = await gemini.voice_assistant_reply(
            messages,
            context_block=context_block,
            language=language,
            original=original,
        )
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    except Exception:
        logger.exception("Voice answer crashed for principal %s", principal.get("id"))
        raise HTTPException(502, "Hey Echo could not answer right now. Please try again.")
    reply = (result.get("answer") or "").strip()
    if not reply:
        raise HTTPException(502, "Hey Echo returned an empty answer. Please try again.")
    return {"reply": reply, "language": (result.get("language") or "").strip()}


# ------------------------------------------------------------------- study tools


def _tool_segments(conn, lecture_id: int, user_id: int):
    lecture = _owned_lecture(conn, lecture_id, user_id)
    rows = conn.execute(
        "SELECT original, translation FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
        (lecture_id,),
    ).fetchall()
    if not rows:
        raise HTTPException(400, "This lecture has no transcript yet. Wait until it has been processed.")
    return lecture, [(row["original"], row["translation"]) for row in rows]


@router.post("/lectures/{lecture_id}/notes/generate")
async def generate_styled_notes(lecture_id: int, body: NotesGenerateBody, user: dict = Depends(current_user)):
    style = body.style.strip().lower()
    if style not in gemini.NOTE_STYLES:
        raise HTTPException(400, "Unknown notes style")
    conn = get_conn()
    try:
        lecture, segments = _tool_segments(conn, lecture_id, user["id"])
    finally:
        conn.close()
    try:
        notes = await gemini.generate_notes_style(segments, style, lecture["source_lang"], lecture["target_lang"])
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))

    conn = get_conn()
    try:
        conn.execute("UPDATE lectures SET notes = ? WHERE id = ?", (notes, lecture_id))
        conn.commit()
    finally:
        conn.close()
    return {"style": style, "notes": notes}


@router.post("/lectures/{lecture_id}/mcqs")
async def lecture_mcqs(lecture_id: int, body: McqBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _, segments = _tool_segments(conn, lecture_id, user["id"])
    finally:
        conn.close()
    try:
        questions = await gemini.generate_mcqs(segments, body.count)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    return {"questions": questions}


@router.post("/lectures/{lecture_id}/flashcards")
async def create_flashcards(lecture_id: int, body: FlashcardsBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _, segments = _tool_segments(conn, lecture_id, user["id"])
    finally:
        conn.close()
    try:
        cards = await gemini.generate_flashcards(segments, body.count)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))

    conn = get_conn()
    try:
        conn.execute("DELETE FROM flashcards WHERE lecture_id = ? AND user_id = ?", (lecture_id, user["id"]))
        stamp = now_iso()
        conn.executemany(
            "INSERT INTO flashcards (user_id, lecture_id, question, answer, learned, created_at) VALUES (?, ?, ?, ?, 0, ?)",
            [(user["id"], lecture_id, card["question"], card["answer"], stamp) for card in cards],
        )
        conn.commit()
        rows = conn.execute(
            "SELECT id, lecture_id, question, answer, learned, created_at FROM flashcards WHERE lecture_id = ? AND user_id = ? ORDER BY id ASC",
            (lecture_id, user["id"]),
        ).fetchall()
    finally:
        conn.close()
    return {"cards": [dict(row) for row in rows]}


@router.get("/lectures/{lecture_id}/flashcards")
async def list_flashcards(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_lecture(conn, lecture_id, user["id"])
        rows = conn.execute(
            "SELECT id, lecture_id, question, answer, learned, created_at FROM flashcards WHERE lecture_id = ? AND user_id = ? ORDER BY id ASC",
            (lecture_id, user["id"]),
        ).fetchall()
    finally:
        conn.close()
    return {"cards": [dict(row) for row in rows]}


@router.patch("/flashcards/{card_id}")
async def patch_flashcard(card_id: int, body: FlashcardPatchBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM flashcards WHERE id = ? AND user_id = ?", (card_id, user["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Flashcard not found")
        if body.learned is not None:
            conn.execute("UPDATE flashcards SET learned = ? WHERE id = ?", (1 if body.learned else 0, card_id))
        if body.question is not None and body.question.strip():
            conn.execute("UPDATE flashcards SET question = ? WHERE id = ?", (body.question.strip(), card_id))
        if body.answer is not None and body.answer.strip():
            conn.execute("UPDATE flashcards SET answer = ? WHERE id = ?", (body.answer.strip(), card_id))
        conn.commit()
        updated = conn.execute("SELECT * FROM flashcards WHERE id = ?", (card_id,)).fetchone()
    finally:
        conn.close()
    return dict(updated)


@router.delete("/flashcards/{card_id}")
async def delete_flashcard(card_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM flashcards WHERE id = ? AND user_id = ?", (card_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Flashcard not found")
    finally:
        conn.close()
    return {"ok": True}


@router.post("/lectures/{lecture_id}/summary")
async def lecture_summary(lecture_id: int, body: SummaryBody, user: dict = Depends(current_user)):
    mode = body.mode.strip().lower()
    if mode not in ("short", "detailed"):
        raise HTTPException(400, "Mode must be 'short' or 'detailed'")
    conn = get_conn()
    try:
        _, segments = _tool_segments(conn, lecture_id, user["id"])
    finally:
        conn.close()
    try:
        summary = await gemini.summarize_lecture(segments, mode)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    return {"mode": mode, "summary": summary}


@router.post("/lectures/{lecture_id}/revision")
async def lecture_revision(lecture_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _, segments = _tool_segments(conn, lecture_id, user["id"])
    finally:
        conn.close()
    try:
        pack = await gemini.revision_pack(segments)
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    return pack


# ------------------------------------------------------------------- vocabulary


@router.get("/vocabulary")
async def list_vocabulary(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT id, word, meaning, translation, example, created_at FROM vocabulary WHERE user_id = ? ORDER BY created_at DESC, id DESC",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()
    return [dict(row) for row in rows]


@router.post("/vocabulary")
async def add_vocabulary(body: VocabularyBody, user: dict = Depends(current_user)):
    word = body.word.strip()[:80]
    if not word:
        raise HTTPException(400, "Please enter a word")
    try:
        info = await gemini.lookup_word(word, body.context.strip())
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))

    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT id FROM vocabulary WHERE user_id = ? AND lower(word) = lower(?)", (user["id"], word)
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE vocabulary SET meaning = ?, translation = ?, example = ? WHERE id = ?",
                (info["meaning"], info["translation"], info["example"], existing["id"]),
            )
            row_id = existing["id"]
        else:
            cursor = conn.execute(
                "INSERT INTO vocabulary (user_id, word, meaning, translation, example, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (user["id"], word, info["meaning"], info["translation"], info["example"], now_iso()),
            )
            row_id = cursor.lastrowid
        conn.commit()
        row = conn.execute(
            "SELECT id, word, meaning, translation, example, created_at FROM vocabulary WHERE id = ?", (row_id,)
        ).fetchone()
    finally:
        conn.close()
    return dict(row)


@router.delete("/vocabulary/{word_id}")
async def delete_vocabulary(word_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM vocabulary WHERE id = ? AND user_id = ?", (word_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Word not found")
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------------- planner


def _planner_payload(conn, user_id: int) -> dict:
    subjects = conn.execute(
        "SELECT id, name, color, created_at FROM planner_subjects WHERE user_id = ? ORDER BY created_at ASC, id ASC",
        (user_id,),
    ).fetchall()
    tasks = conn.execute(
        """SELECT t.id, t.subject_id, t.title, t.due_date, t.completed, t.created_at, t.completed_at,
                  s.name AS subject_name, s.color AS subject_color
           FROM planner_tasks t LEFT JOIN planner_subjects s ON s.id = t.subject_id
           WHERE t.user_id = ? ORDER BY t.completed ASC, (t.due_date = '') ASC, t.due_date ASC, t.created_at DESC""",
        (user_id,),
    ).fetchall()
    return {
        "subjects": [dict(subject) for subject in subjects],
        "tasks": [{**dict(task), "completed": bool(task["completed"])} for task in tasks],
    }


@router.get("/planner")
async def get_planner(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        return _planner_payload(conn, user["id"])
    finally:
        conn.close()


@router.post("/planner/subjects")
async def create_subject(body: SubjectBody, user: dict = Depends(current_user)):
    name = (body.name or "").strip()
    if not name:
        raise HTTPException(400, "Please enter a subject name")
    color = (body.color or "violet").strip()[:20] or "violet"
    conn = get_conn()
    try:
        cursor = conn.execute(
            "INSERT INTO planner_subjects (user_id, name, color, created_at) VALUES (?, ?, ?, ?)",
            (user["id"], name[:60], color, now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM planner_subjects WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()
    return dict(row)


@router.patch("/planner/subjects/{subject_id}")
async def patch_subject(subject_id: int, body: SubjectBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM planner_subjects WHERE id = ? AND user_id = ?", (subject_id, user["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Subject not found")
        if body.name is not None and body.name.strip():
            conn.execute("UPDATE planner_subjects SET name = ? WHERE id = ?", (body.name.strip()[:60], subject_id))
        if body.color is not None and body.color.strip():
            conn.execute("UPDATE planner_subjects SET color = ? WHERE id = ?", (body.color.strip()[:20], subject_id))
        conn.commit()
        updated = conn.execute("SELECT * FROM planner_subjects WHERE id = ?", (subject_id,)).fetchone()
    finally:
        conn.close()
    return dict(updated)


@router.delete("/planner/subjects/{subject_id}")
async def delete_subject(subject_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM planner_subjects WHERE id = ? AND user_id = ?", (subject_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Subject not found")
    finally:
        conn.close()
    return {"ok": True}


@router.post("/planner/tasks")
async def create_task(body: TaskCreateBody, user: dict = Depends(current_user)):
    title = body.title.strip()
    if not title:
        raise HTTPException(400, "Please enter a task title")
    due_date = (body.due_date or "").strip()
    if due_date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", due_date):
        raise HTTPException(400, "Due date must be YYYY-MM-DD")
    conn = get_conn()
    try:
        subject_id = body.subject_id or None
        if subject_id is not None:
            owned = conn.execute(
                "SELECT id FROM planner_subjects WHERE id = ? AND user_id = ?", (subject_id, user["id"])
            ).fetchone()
            if not owned:
                raise HTTPException(404, "Subject not found")
        cursor = conn.execute(
            "INSERT INTO planner_tasks (user_id, subject_id, title, due_date, completed, created_at) VALUES (?, ?, ?, ?, 0, ?)",
            (user["id"], subject_id, title[:160], due_date, now_iso()),
        )
        conn.commit()
        row = conn.execute(
            """SELECT t.id, t.subject_id, t.title, t.due_date, t.completed, t.created_at, t.completed_at,
                      s.name AS subject_name, s.color AS subject_color
               FROM planner_tasks t LEFT JOIN planner_subjects s ON s.id = t.subject_id WHERE t.id = ?""",
            (cursor.lastrowid,),
        ).fetchone()
    finally:
        conn.close()
    return {**dict(row), "completed": bool(row["completed"])}


@router.patch("/planner/tasks/{task_id}")
async def patch_task(task_id: int, body: TaskBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM planner_tasks WHERE id = ? AND user_id = ?", (task_id, user["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Task not found")
        if body.title is not None and body.title.strip():
            conn.execute("UPDATE planner_tasks SET title = ? WHERE id = ?", (body.title.strip()[:160], task_id))
        if body.due_date is not None:
            due_date = body.due_date.strip()
            if due_date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", due_date):
                raise HTTPException(400, "Due date must be YYYY-MM-DD")
            conn.execute("UPDATE planner_tasks SET due_date = ? WHERE id = ?", (due_date, task_id))
        if "subject_id" in body.model_fields_set:
            subject_id = body.subject_id or None
            if subject_id is not None:
                owned = conn.execute(
                    "SELECT id FROM planner_subjects WHERE id = ? AND user_id = ?", (subject_id, user["id"])
                ).fetchone()
                if not owned:
                    raise HTTPException(404, "Subject not found")
            conn.execute("UPDATE planner_tasks SET subject_id = ? WHERE id = ?", (subject_id, task_id))
        if body.completed is not None:
            conn.execute(
                "UPDATE planner_tasks SET completed = ?, completed_at = ? WHERE id = ?",
                (1 if body.completed else 0, now_iso() if body.completed else None, task_id),
            )
        conn.commit()
        updated = conn.execute(
            """SELECT t.id, t.subject_id, t.title, t.due_date, t.completed, t.created_at, t.completed_at,
                      s.name AS subject_name, s.color AS subject_color
               FROM planner_tasks t LEFT JOIN planner_subjects s ON s.id = t.subject_id WHERE t.id = ?""",
            (task_id,),
        ).fetchone()
    finally:
        conn.close()
    return {**dict(updated), "completed": bool(updated["completed"])}


@router.delete("/planner/tasks/{task_id}")
async def delete_task(task_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM planner_tasks WHERE id = ? AND user_id = ?", (task_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Task not found")
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------------- bookmarks


@router.get("/bookmarks")
async def list_bookmarks(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT b.id, b.lecture_id, b.segment_id, b.label, b.excerpt, b.created_at, l.title AS lecture_title
               FROM bookmarks b JOIN lectures l ON l.id = b.lecture_id
               WHERE b.user_id = ? ORDER BY b.created_at DESC""",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()
    return [dict(row) for row in rows]


@router.post("/lectures/{lecture_id}/bookmarks")
async def create_bookmark(lecture_id: int, body: BookmarkBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_lecture(conn, lecture_id, user["id"])
        segment_id = body.segment_id or None
        excerpt = body.excerpt.strip()
        if segment_id is not None:
            segment = conn.execute(
                "SELECT id, original, translation FROM segments WHERE id = ? AND lecture_id = ?",
                (segment_id, lecture_id),
            ).fetchone()
            if not segment:
                raise HTTPException(404, "Transcript segment not found")
            if not excerpt:
                excerpt = segment["original"]
                if segment["translation"]:
                    excerpt += f"\n{segment['translation']}"
        if not excerpt:
            raise HTTPException(400, "Bookmark needs a transcript segment or an excerpt")
        cursor = conn.execute(
            "INSERT INTO bookmarks (user_id, lecture_id, segment_id, label, excerpt, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (user["id"], lecture_id, segment_id, body.label.strip()[:80], excerpt[:2000], now_iso()),
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, lecture_id, segment_id, label, excerpt, created_at FROM bookmarks WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    finally:
        conn.close()
    return dict(row)


@router.delete("/bookmarks/{bookmark_id}")
async def delete_bookmark(bookmark_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM bookmarks WHERE id = ? AND user_id = ?", (bookmark_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Bookmark not found")
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------------- mood tracker & journal

# Canonical mood keys and their default 1-5 score used for averages and trends.
MOOD_OPTIONS = {
    "happy": 5,
    "motivated": 5,
    "calm": 4,
    "neutral": 3,
    "tired": 2,
    "stressed": 2,
    "sad": 1,
    "angry": 1,
}


def _mood_entry(row) -> dict:
    return {
        "id": row["id"],
        "mood": row["mood"],
        "score": row["score"],
        "note": row["note"],
        "logged_at": row["logged_at"],
        "created_at": row["created_at"],
    }


def _journal_entry(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "content": row["content"],
        "mood": row["mood"],
        "tags": row["tags"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _clean_tags(raw: str) -> str:
    parts = [part.strip()[:24] for part in raw.split(",") if part.strip()]
    return ",".join(dict.fromkeys(parts))[:200]


def _mood_summary(entries: list[dict]) -> dict:
    total = len(entries)
    by_mood: dict[str, int] = {}
    for entry in entries:
        by_mood[entry["mood"]] = by_mood.get(entry["mood"], 0) + 1
    average = round(sum(entry["score"] for entry in entries) / total, 1) if total else 0
    days = {entry["logged_at"] for entry in entries}
    today = date.today()
    cursor = today if today.isoformat() in days else today - timedelta(days=1)
    streak = 0
    while cursor.isoformat() in days:
        streak += 1
        cursor -= timedelta(days=1)
    today_entries = [entry for entry in entries if entry["logged_at"] == today.isoformat()]
    return {
        "total": total,
        "average": average,
        "by_mood": by_mood,
        "streak": streak,
        "today": today_entries[0]["mood"] if today_entries else None,
    }


@router.get("/moods")
async def list_moods(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT id, mood, score, note, logged_at, created_at FROM moods WHERE user_id = ? ORDER BY logged_at DESC, id DESC",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()
    entries = [_mood_entry(row) for row in rows]
    return {"entries": entries, "summary": _mood_summary(entries)}


@router.post("/moods")
async def create_mood(body: MoodBody, user: dict = Depends(current_user)):
    mood = body.mood.strip().lower()
    if mood not in MOOD_OPTIONS:
        raise HTTPException(400, "Please choose a valid mood")
    raw_date = (body.logged_at or "").strip() or date.today().isoformat()
    try:
        logged = date.fromisoformat(raw_date)
    except ValueError:
        raise HTTPException(400, "Invalid date — use YYYY-MM-DD")
    if logged > date.today():
        raise HTTPException(400, "You cannot log a mood for a future date")
    score = body.score if body.score is not None else MOOD_OPTIONS[mood]
    score = max(1, min(5, int(score)))
    note = body.note.strip()[:500]
    conn = get_conn()
    try:
        cursor = conn.execute(
            "INSERT INTO moods (user_id, mood, score, note, logged_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (user["id"], mood, score, note, logged.isoformat(), now_iso()),
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, mood, score, note, logged_at, created_at FROM moods WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    finally:
        conn.close()
    return _mood_entry(row)


@router.delete("/moods/{mood_id}")
async def delete_mood(mood_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        cursor = conn.execute("DELETE FROM moods WHERE id = ? AND user_id = ?", (mood_id, user["id"]))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(404, "Mood entry not found")
    finally:
        conn.close()
    return {"ok": True}


@router.get("/journals")
async def list_journals(q: str = "", user: dict = Depends(current_user)):
    query = q.strip()
    conn = get_conn()
    try:
        if query:
            like = f"%{query}%"
            rows = conn.execute(
                """SELECT id, title, content, mood, tags, created_at, updated_at FROM journals
                   WHERE user_id = ? AND (title LIKE ? OR content LIKE ? OR tags LIKE ?)
                   ORDER BY updated_at DESC, id DESC""",
                (user["id"], like, like, like),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT id, title, content, mood, tags, created_at, updated_at FROM journals
                   WHERE user_id = ? ORDER BY updated_at DESC, id DESC""",
                (user["id"],),
            ).fetchall()
    finally:
        conn.close()
    return [_journal_entry(row) for row in rows]


@router.post("/journals")
async def create_journal(body: JournalBody, user: dict = Depends(current_user)):
    content = body.content.strip()
    if not content:
        raise HTTPException(400, "Write something before saving your journal entry")
    if len(content) > 20000:
        raise HTTPException(400, "Journal entry is too long (maximum 20,000 characters)")
    title = body.title.strip()[:120] or "Untitled entry"
    mood = body.mood.strip().lower()
    if mood and mood not in MOOD_OPTIONS:
        raise HTTPException(400, "Please choose a valid mood")
    tags = _clean_tags(body.tags)
    stamp = now_iso()
    conn = get_conn()
    try:
        cursor = conn.execute(
            "INSERT INTO journals (user_id, title, content, mood, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (user["id"], title, content, mood, tags, stamp, stamp),
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, title, content, mood, tags, created_at, updated_at FROM journals WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    finally:
        conn.close()
    return _journal_entry(row)


def _owned_journal(conn, journal_id: int, user_id: int):
    row = conn.execute(
        "SELECT id, title, content, mood, tags, created_at, updated_at FROM journals WHERE id = ? AND user_id = ?",
        (journal_id, user_id),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Journal entry not found")
    return row


@router.get("/journals/{journal_id}")
async def get_journal(journal_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_journal(conn, journal_id, user["id"])
    finally:
        conn.close()
    return _journal_entry(row)


@router.patch("/journals/{journal_id}")
async def patch_journal(journal_id: int, body: JournalPatchBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_journal(conn, journal_id, user["id"])
        title, content, mood, tags = row["title"], row["content"], row["mood"], row["tags"]
        if body.title is not None:
            title = body.title.strip()[:120] or "Untitled entry"
        if body.content is not None:
            content = body.content.strip()
            if not content:
                raise HTTPException(400, "Journal entry cannot be empty")
            if len(content) > 20000:
                raise HTTPException(400, "Journal entry is too long (maximum 20,000 characters)")
        if body.mood is not None:
            mood = body.mood.strip().lower()
            if mood and mood not in MOOD_OPTIONS:
                raise HTTPException(400, "Please choose a valid mood")
        if body.tags is not None:
            tags = _clean_tags(body.tags)
        conn.execute(
            "UPDATE journals SET title = ?, content = ?, mood = ?, tags = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (title, content, mood, tags, now_iso(), journal_id, user["id"]),
        )
        conn.commit()
        row = _owned_journal(conn, journal_id, user["id"])
    finally:
        conn.close()
    return _journal_entry(row)


@router.delete("/journals/{journal_id}")
async def delete_journal(journal_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_journal(conn, journal_id, user["id"])
        conn.execute("DELETE FROM journals WHERE id = ? AND user_id = ?", (journal_id, user["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------------- study diary


def _clean_diary_steps(raw: list[str]) -> str:
    steps: list[str] = []
    for item in (raw or [])[:10]:
        text = re.sub(r"\s+", " ", str(item or "")).strip()[:160]
        if text and text not in steps:
            steps.append(text)
    return json.dumps(steps, ensure_ascii=False)


def _clean_due_date(value: str) -> str:
    raw = (value or "").strip()
    if not raw:
        return ""
    try:
        return date.fromisoformat(raw[:10]).isoformat()
    except ValueError:
        raise HTTPException(400, "Please choose a valid due date (YYYY-MM-DD)")


def _diary_summary(entries: list[dict]) -> dict:
    today = date.today()
    open_entries = [entry for entry in entries if not entry["completed"]]
    by_kind: dict[str, int] = {}
    for entry in entries:
        by_kind[entry["kind"]] = by_kind.get(entry["kind"], 0) + 1
    upcoming = 0
    for entry in open_entries:
        if not entry["due_date"]:
            continue
        try:
            days_left = (date.fromisoformat(entry["due_date"][:10]) - today).days
        except ValueError:
            continue
        if 0 <= days_left <= 2:
            upcoming += 1
    return {
        "total": len(entries),
        "open": len(open_entries),
        "completed": len(entries) - len(open_entries),
        "upcoming": upcoming,
        "by_kind": by_kind,
    }


def _diary_sort_key(entry: dict):
    due = entry["due_date"] or "9999-12-31"
    return (1 if entry["completed"] else 0, due, "" if entry["due_date"] else "~", entry["created_at"] or "")


def _owned_diary_entry(conn, entry_id: int, user_id: int):
    row = conn.execute(
        "SELECT * FROM diary_entries WHERE id = ? AND user_id = ?", (entry_id, user_id)
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Diary entry not found")
    return row


@router.get("/diary")
async def get_diary(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM diary_entries WHERE user_id = ?", (user["id"],)
        ).fetchall()
        lectures = conn.execute(
            """SELECT l.id, l.title, l.created_at, l.kind,
                      (SELECT COUNT(*) FROM segments s WHERE s.lecture_id = l.id) AS segment_count,
                      (SELECT COUNT(*) FROM diary_entries d WHERE d.lecture_id = l.id) AS diary_count
               FROM lectures l
               WHERE l.user_id = ? AND EXISTS (SELECT 1 FROM segments s WHERE s.lecture_id = l.id)
               ORDER BY l.created_at DESC, l.id DESC""",
            (user["id"],),
        ).fetchall()
    finally:
        conn.close()
    entries = sorted((diary.entry_row(row) for row in rows), key=_diary_sort_key)
    return {
        "entries": entries,
        "summary": _diary_summary(entries),
        "lectures": [dict(row) for row in lectures],
    }


@router.post("/diary")
async def create_diary_entry(body: DiaryCreateBody, user: dict = Depends(current_user)):
    title = re.sub(r"\s+", " ", body.title).strip()
    if len(title) < 2:
        raise HTTPException(400, "Please give this entry a title")
    if len(title) > 200:
        raise HTTPException(400, "Title must be 200 characters or fewer")
    details = body.details.strip()
    if len(details) > 2000:
        raise HTTPException(400, "Details must be 2,000 characters or fewer")
    subject = body.subject.strip()[:60]
    kind = diary.normalize_kind(body.kind)
    due_date = _clean_due_date(body.due_date)
    steps = _clean_diary_steps(body.steps or diary.STEPS.get(kind, diary.STEPS["task"]))
    timestamp = now_iso()
    conn = get_conn()
    try:
        cursor = conn.execute(
            """INSERT INTO diary_entries
               (user_id, lecture_id, lecture_title, kind, title, subject, details, due_date, due_text, steps, source, mention, completed, created_at, updated_at)
               VALUES (?, NULL, '', ?, ?, ?, ?, ?, '', ?, 'manual', '', 0, ?, ?)""",
            (user["id"], kind, title, subject, details, due_date, steps, timestamp, timestamp),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM diary_entries WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()
    return diary.entry_row(row)


@router.patch("/diary/{entry_id}")
async def patch_diary_entry(entry_id: int, body: DiaryPatchBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        row = _owned_diary_entry(conn, entry_id, user["id"])
        updates: list[str] = []
        params: list = []
        if body.kind is not None:
            updates.append("kind = ?")
            params.append(diary.normalize_kind(body.kind))
        if body.title is not None:
            title = re.sub(r"\s+", " ", body.title).strip()
            if len(title) < 2:
                raise HTTPException(400, "Please give this entry a title")
            if len(title) > 200:
                raise HTTPException(400, "Title must be 200 characters or fewer")
            updates.append("title = ?")
            params.append(title)
        if body.subject is not None:
            updates.append("subject = ?")
            params.append(body.subject.strip()[:60])
        if body.details is not None:
            details = body.details.strip()
            if len(details) > 2000:
                raise HTTPException(400, "Details must be 2,000 characters or fewer")
            updates.append("details = ?")
            params.append(details)
        if body.due_date is not None:
            updates.append("due_date = ?")
            params.append(_clean_due_date(body.due_date))
        if body.steps is not None:
            updates.append("steps = ?")
            params.append(_clean_diary_steps(body.steps))
            if body.done_steps is None:
                updates.append("done_steps = ?")
                params.append("[]")
        if body.done_steps is not None:
            updates.append("done_steps = ?")
            params.append(json.dumps(sorted({int(index) for index in body.done_steps if 0 <= int(index) < 20})))
        if body.completed is not None:
            updates.append("completed = ?")
            params.append(1 if body.completed else 0)
            updates.append("completed_at = ?")
            params.append(now_iso() if body.completed else None)
        if updates:
            updates.append("updated_at = ?")
            params.append(now_iso())
            params.extend([entry_id, user["id"]])
            conn.execute(
                f"UPDATE diary_entries SET {', '.join(updates)} WHERE id = ? AND user_id = ?", params
            )
            conn.commit()
        row = _owned_diary_entry(conn, entry_id, user["id"])
    finally:
        conn.close()
    return diary.entry_row(row)


@router.delete("/diary/{entry_id}")
async def delete_diary_entry(entry_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        _owned_diary_entry(conn, entry_id, user["id"])
        conn.execute("DELETE FROM diary_entries WHERE id = ? AND user_id = ?", (entry_id, user["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.post("/diary/scan")
async def scan_diary_lecture(body: DiaryScanBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        lecture = _owned_lecture(conn, body.lecture_id, user["id"])
        segment_count = conn.execute(
            "SELECT COUNT(*) FROM segments WHERE lecture_id = ?", (lecture["id"],)
        ).fetchone()[0]
    finally:
        conn.close()
    if not segment_count:
        raise HTTPException(400, "This lecture has no transcript to scan yet.")
    created, warning = await diary.scan_lecture(lecture["id"], replace_unfinished=True)
    return {
        "lecture_id": lecture["id"],
        "lecture_title": lecture["title"],
        "entries": created,
        "warning": warning,
    }


@router.get("/notifications")
async def get_notifications(user: dict = Depends(current_user)):
    reminders = diary.student_reminders(user["id"])
    return {"reminders": reminders, "count": len(reminders)}


# ------------------------------------------------------------------- admin panel


ADMIN_ACCESS_DENIED = "Access Denied. Only authorized admins allowed."


@router.post("/admin/login")
async def admin_login(body: LoginBody):
    email = body.email.strip().lower()
    password = body.password

    account = next((item for item in ADMIN_ACCOUNTS if item["email"] == email), None)
    if account is not None:
        email_ok = hmac.compare_digest(email.encode(), account["email"].encode())
        password_ok = hmac.compare_digest(password.encode(), account["password"].encode())
        if email_ok and password_ok:
            account_role = account.get("role", "super_admin")
            return {
                "token": create_admin_token(account["email"], account["name"], account["is_primary"], account_role),
                "admin": {
                    "id": None,
                    "email": account["email"],
                    "name": account["name"],
                    "role": account_role,
                    "is_primary": account["is_primary"],
                },
            }
        await asyncio.sleep(0.5)
        raise HTTPException(401, "Invalid admin email or password")

    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM admins WHERE email = ?", (email,)).fetchone()
    finally:
        conn.close()
    if row is None:
        await asyncio.sleep(0.5)
        raise HTTPException(403, ADMIN_ACCESS_DENIED)
    if verify_password(password, row["password_hash"]):
        account_role = row["role"] if "role" in row.keys() and row["role"] in ADMIN_ROLES else "admin"
        return {
            "token": create_admin_token(row["email"], row["name"], False, account_role),
            "admin": {
                "id": row["id"],
                "email": row["email"],
                "name": row["name"],
                "role": account_role,
                "is_primary": False,
            },
        }

    await asyncio.sleep(0.5)
    raise HTTPException(401, "Invalid admin email or password")


@router.get("/admin/stats")
async def admin_stats(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        def count(sql: str, params: tuple = ()) -> int:
            return conn.execute(sql, params).fetchone()[0]

        totals = {
            "users": count("SELECT COUNT(*) FROM users"),
            "lectures": count("SELECT COUNT(*) FROM lectures"),
            "live_lectures": count("SELECT COUNT(*) FROM lectures WHERE kind = 'live'"),
            "recorded_lectures": count("SELECT COUNT(*) FROM lectures WHERE kind = 'recorded'"),
            "conversations": count("SELECT COUNT(*) FROM conversations"),
            "messages": count("SELECT COUNT(*) FROM messages"),
            "mood_entries": count("SELECT COUNT(*) FROM moods"),
            "journals": count("SELECT COUNT(*) FROM journals"),
            "flashcards": count("SELECT COUNT(*) FROM flashcards"),
            "vocabulary": count("SELECT COUNT(*) FROM vocabulary"),
            "planner_tasks": count("SELECT COUNT(*) FROM planner_tasks"),
            "bookmarks": count("SELECT COUNT(*) FROM bookmarks"),
            "diary_entries": count("SELECT COUNT(*) FROM diary_entries"),
            "diary_open": count("SELECT COUNT(*) FROM diary_entries WHERE completed = 0"),
            "contact_messages": count("SELECT COUNT(*) FROM contact_messages"),
            "unread_messages": count("SELECT COUNT(*) FROM contact_messages WHERE status = 'new'"),
        }
        since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
        engagement = {
            "users_with_lectures": count("SELECT COUNT(DISTINCT user_id) FROM lectures"),
            "users_with_chats": count("SELECT COUNT(DISTINCT user_id) FROM conversations"),
            "users_with_moods": count("SELECT COUNT(DISTINCT user_id) FROM moods"),
            "users_with_journals": count("SELECT COUNT(DISTINCT user_id) FROM journals"),
            "users_with_diary": count("SELECT COUNT(DISTINCT user_id) FROM diary_entries"),
            "new_users_7d": count("SELECT COUNT(*) FROM users WHERE created_at >= ?", (since,)),
            "mood_entries_7d": count("SELECT COUNT(*) FROM moods WHERE created_at >= ?", (since,)),
            "journals_7d": count("SELECT COUNT(*) FROM journals WHERE created_at >= ?", (since,)),
            "diary_entries_7d": count("SELECT COUNT(*) FROM diary_entries WHERE created_at >= ?", (since,)),
            "avg_mood_score": round(conn.execute("SELECT COALESCE(AVG(score), 0) FROM moods").fetchone()[0], 1),
        }
        mood_rows = conn.execute(
            "SELECT mood, COUNT(*) AS count FROM moods GROUP BY mood ORDER BY count DESC"
        ).fetchall()
        mood_distribution = [{"mood": row["mood"], "count": row["count"]} for row in mood_rows]

        mood_trend = []
        today = date.today()
        for offset in range(6, -1, -1):
            day = today - timedelta(days=offset)
            row = conn.execute(
                "SELECT COUNT(*) AS count, COALESCE(AVG(score), 0) AS avg_score FROM moods WHERE logged_at = ?",
                (day.isoformat(),),
            ).fetchone()
            mood_trend.append({
                "date": day.isoformat(),
                "label": day.strftime("%a"),
                "count": row["count"],
                "avg_score": round(row["avg_score"], 1),
            })

        recent_users = conn.execute(
            "SELECT id, name, email, created_at FROM users ORDER BY created_at DESC, id DESC LIMIT 5"
        ).fetchall()
        recent_moods = conn.execute(
            """SELECT mo.id, mo.mood, mo.score, mo.note, mo.logged_at, mo.created_at,
                      u.name AS user_name, u.email AS user_email
               FROM moods mo JOIN users u ON u.id = mo.user_id
               ORDER BY mo.created_at DESC, mo.id DESC LIMIT 5"""
        ).fetchall()
        recent_journals = conn.execute(
            """SELECT j.id, j.title, j.mood, j.created_at, j.updated_at,
                      u.name AS user_name, u.email AS user_email
               FROM journals j JOIN users u ON u.id = j.user_id
               ORDER BY j.created_at DESC, j.id DESC LIMIT 5"""
        ).fetchall()
        recent_diary = conn.execute(
            """SELECT d.id, d.kind, d.title, d.due_date, d.completed, d.created_at,
                      u.name AS user_name, u.email AS user_email
               FROM diary_entries d JOIN users u ON u.id = d.user_id
               ORDER BY d.created_at DESC, d.id DESC LIMIT 5"""
        ).fetchall()
    finally:
        conn.close()

    return {
        "totals": totals,
        "engagement": engagement,
        "mood_distribution": mood_distribution,
        "mood_trend": mood_trend,
        "recent_users": [dict(row) for row in recent_users],
        "recent_moods": [dict(row) for row in recent_moods],
        "recent_journals": [dict(row) for row in recent_journals],
        "recent_diary": [dict(row) for row in recent_diary],
    }


@router.get("/admin/users")
async def admin_users(q: str = "", _admin: dict = Depends(current_admin)):
    query = q.strip()
    conn = get_conn()
    try:
        sql = """
            SELECT u.id, u.name, u.email, u.preferences, u.created_at,
              (SELECT COUNT(*) FROM lectures l WHERE l.user_id = u.id) AS lecture_count,
              (SELECT COUNT(*) FROM conversations c WHERE c.user_id = u.id) AS conversation_count,
              (SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.user_id = u.id) AS message_count,
              (SELECT COUNT(*) FROM moods mo WHERE mo.user_id = u.id) AS mood_count,
              (SELECT COUNT(*) FROM journals j WHERE j.user_id = u.id) AS journal_count,
              (SELECT COUNT(*) FROM diary_entries d WHERE d.user_id = u.id) AS diary_count,
              (SELECT COUNT(*) FROM flashcards f WHERE f.user_id = u.id) AS flashcard_count,
              (SELECT COUNT(*) FROM planner_tasks t WHERE t.user_id = u.id) AS task_count
            FROM users u
        """
        params: list = []
        if query:
            sql += " WHERE u.name LIKE ? OR u.email LIKE ?"
            params = [f"%{query}%", f"%{query}%"]
        sql += " ORDER BY u.created_at DESC, u.id DESC"
        rows = conn.execute(sql, params).fetchall()
        activity_rows = conn.execute(
            """SELECT uid, MAX(ts) AS last_active_at FROM (
                   SELECT id AS uid, created_at AS ts FROM users
                   UNION ALL SELECT user_id, created_at FROM lectures
                   UNION ALL SELECT c.user_id, m.created_at FROM messages m JOIN conversations c ON c.id = m.conversation_id
                   UNION ALL SELECT user_id, created_at FROM moods
                   UNION ALL SELECT user_id, updated_at FROM journals
                   UNION ALL SELECT user_id, updated_at FROM diary_entries
                   UNION ALL SELECT user_id, created_at FROM flashcards
                   UNION ALL SELECT user_id, created_at FROM planner_tasks
               ) GROUP BY uid"""
        ).fetchall()
    finally:
        conn.close()
    activity = {row["uid"]: row["last_active_at"] for row in activity_rows}
    users = []
    for row in rows:
        try:
            prefs = json.loads(row["preferences"] or "{}")
        except (TypeError, ValueError):
            prefs = {}
        users.append({
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "created_at": row["created_at"],
            "source_lang": prefs.get("sourceLang", DEFAULT_PREFERENCES["sourceLang"]),
            "target_lang": prefs.get("targetLang", DEFAULT_PREFERENCES["targetLang"]),
            "theme": prefs.get("theme", "dark"),
            "lecture_count": row["lecture_count"],
            "conversation_count": row["conversation_count"],
            "message_count": row["message_count"],
            "mood_count": row["mood_count"],
            "journal_count": row["journal_count"],
            "diary_count": row["diary_count"],
            "flashcard_count": row["flashcard_count"],
            "task_count": row["task_count"],
            "last_active_at": activity.get(row["id"]) or row["created_at"],
        })
    return users


STUDENT_EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AdminStudentCreateBody(BaseModel):
    name: str = ""
    email: str
    password: str


class AdminStudentUpdateBody(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None


def _clean_student_email(email: str) -> str:
    email = email.strip().lower()
    if not STUDENT_EMAIL_PATTERN.match(email):
        raise HTTPException(400, "Please enter a valid email address")
    return email


@router.post("/admin/users")
async def admin_create_user(body: AdminStudentCreateBody, _admin: dict = Depends(current_admin)):
    name = body.name.strip()
    email = _clean_student_email(body.email)
    password = body.password
    if len(name) < 2:
        raise HTTPException(400, "Please enter the student's full name")
    if len(name) > 80:
        raise HTTPException(400, "Name must be 80 characters or fewer")
    if len(password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    if len(password) > 200:
        raise HTTPException(400, "Password is too long")

    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(400, "An account with this email already exists")
        cursor = conn.execute(
            "INSERT INTO users (name, email, password_hash, preferences, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, hash_password(password), json.dumps(DEFAULT_PREFERENCES), now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()
    return public_user(row)


@router.patch("/admin/users/{user_id}")
async def admin_update_user(user_id: int, body: AdminStudentUpdateBody, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Student not found")

        updates: list[str] = []
        params: list = []
        if body.name is not None:
            name = body.name.strip()
            if len(name) < 2:
                raise HTTPException(400, "Please enter the student's full name")
            if len(name) > 80:
                raise HTTPException(400, "Name must be 80 characters or fewer")
            updates.append("name = ?")
            params.append(name)
        if body.email is not None:
            email = _clean_student_email(body.email)
            if email != row["email"]:
                existing = conn.execute(
                    "SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id)
                ).fetchone()
                if existing:
                    raise HTTPException(400, "An account with this email already exists")
            updates.append("email = ?")
            params.append(email)
        if body.password:
            if len(body.password) < 6:
                raise HTTPException(400, "Password must be at least 6 characters")
            if len(body.password) > 200:
                raise HTTPException(400, "Password is too long")
            updates.append("password_hash = ?")
            params.append(hash_password(body.password))

        if updates:
            params.append(user_id)
            conn.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
            conn.commit()
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    finally:
        conn.close()
    return public_user(updated)


@router.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Student not found")
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.get("/admin/chats")
async def admin_chats(q: str = "", _admin: dict = Depends(current_admin)):
    query = q.strip()
    conn = get_conn()
    try:
        sql = """
            SELECT c.id, c.title, c.user_id, c.lecture_id, c.created_at, c.updated_at,
                   u.name AS user_name, u.email AS user_email,
                   COALESCE(l.title, '') AS lecture_title,
                   (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
                   (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
                   (SELECT m.role FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_role
            FROM conversations c
            JOIN users u ON u.id = c.user_id
            LEFT JOIN lectures l ON l.id = c.lecture_id
        """
        params: list = []
        if query:
            sql += " WHERE c.title LIKE ? OR u.name LIKE ? OR u.email LIKE ?"
            params = [f"%{query}%"] * 3
        sql += " ORDER BY c.updated_at DESC, c.id DESC"
        rows = conn.execute(sql, params).fetchall()
    finally:
        conn.close()
    result = []
    for row in rows:
        item = dict(row)
        item["last_message"] = (item.get("last_message") or "")[:240]
        item["last_role"] = item.get("last_role") or ""
        result.append(item)
    return result


@router.get("/admin/chats/{conversation_id}")
async def admin_chat_detail(conversation_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute(
            """SELECT c.id, c.title, c.user_id, c.lecture_id, c.created_at, c.updated_at,
                      u.name AS user_name, u.email AS user_email,
                      COALESCE(l.title, '') AS lecture_title
               FROM conversations c
               JOIN users u ON u.id = c.user_id
               LEFT JOIN lectures l ON l.id = c.lecture_id
               WHERE c.id = ?""",
            (conversation_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Conversation not found")
        messages = conn.execute(
            "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC",
            (conversation_id,),
        ).fetchall()
    finally:
        conn.close()
    conversation = dict(row)
    conversation["message_count"] = len(messages)
    return {"conversation": conversation, "messages": [dict(message) for message in messages]}


@router.get("/admin/moods")
async def admin_moods(mood: str = "", q: str = "", _admin: dict = Depends(current_admin)):
    query = q.strip()
    mood_filter = mood.strip().lower()
    conn = get_conn()
    try:
        sql = """
            SELECT mo.id, mo.user_id, mo.mood, mo.score, mo.note, mo.logged_at, mo.created_at,
                   u.name AS user_name, u.email AS user_email
            FROM moods mo JOIN users u ON u.id = mo.user_id
        """
        clauses: list[str] = []
        params: list = []
        if mood_filter and mood_filter != "all":
            clauses.append("mo.mood = ?")
            params.append(mood_filter)
        if query:
            clauses.append("(u.name LIKE ? OR u.email LIKE ? OR mo.note LIKE ?)")
            params.extend([f"%{query}%"] * 3)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY mo.created_at DESC, mo.id DESC"
        rows = conn.execute(sql, params).fetchall()
        dist_rows = conn.execute("SELECT mood, COUNT(*) AS count FROM moods GROUP BY mood").fetchall()
        overall = conn.execute(
            "SELECT COUNT(*) AS total, COALESCE(AVG(score), 0) AS average FROM moods"
        ).fetchone()
    finally:
        conn.close()
    entries = [dict(row) for row in rows]
    summary = {
        "total": overall["total"],
        "average": round(overall["average"], 1),
        "by_mood": {row["mood"]: row["count"] for row in dist_rows},
    }
    return {"entries": entries, "summary": summary}


@router.get("/admin/journals")
async def admin_journals(q: str = "", _admin: dict = Depends(current_admin)):
    query = q.strip()
    conn = get_conn()
    try:
        sql = """
            SELECT j.id, j.user_id, j.title, j.content, j.mood, j.tags, j.created_at, j.updated_at,
                   u.name AS user_name, u.email AS user_email
            FROM journals j JOIN users u ON u.id = j.user_id
        """
        params: list = []
        if query:
            sql += " WHERE j.title LIKE ? OR j.content LIKE ? OR j.tags LIKE ? OR u.name LIKE ? OR u.email LIKE ?"
            params = [f"%{query}%"] * 5
        sql += " ORDER BY j.created_at DESC, j.id DESC"
        rows = conn.execute(sql, params).fetchall()
    finally:
        conn.close()
    return [dict(row) for row in rows]


@router.get("/admin/diary")
async def admin_diary(q: str = "", kind: str = "", status: str = "", _admin: dict = Depends(current_admin)):
    query = q.strip()
    kind_filter = kind.strip().lower()
    status_filter = status.strip().lower()
    conn = get_conn()
    try:
        sql = """
            SELECT d.id, d.user_id, d.lecture_id, d.lecture_title, d.kind, d.title, d.subject, d.details,
                   d.due_date, d.due_text, d.steps, d.source, d.mention, d.completed, d.created_at,
                   d.updated_at, d.completed_at, u.name AS user_name, u.email AS user_email
            FROM diary_entries d JOIN users u ON u.id = d.user_id
        """
        clauses: list[str] = []
        params: list = []
        if kind_filter and kind_filter != "all":
            clauses.append("d.kind = ?")
            params.append(kind_filter)
        if status_filter == "open":
            clauses.append("d.completed = 0")
        elif status_filter == "completed":
            clauses.append("d.completed = 1")
        elif status_filter == "dated":
            clauses.append("d.due_date != '' AND d.completed = 0")
        if query:
            clauses.append("(d.title LIKE ? OR d.details LIKE ? OR d.subject LIKE ? OR d.lecture_title LIKE ? OR u.name LIKE ? OR u.email LIKE ?)")
            params.extend([f"%{query}%"] * 6)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY (d.completed != 0) ASC, CASE WHEN d.due_date = '' THEN 1 ELSE 0 END ASC, d.due_date ASC, d.created_at DESC, d.id DESC"
        rows = conn.execute(sql, params).fetchall()
        kind_rows = conn.execute("SELECT kind, COUNT(*) AS count FROM diary_entries GROUP BY kind").fetchall()
        totals = conn.execute(
            "SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END), 0) AS open, COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS completed FROM diary_entries"
        ).fetchone()
    finally:
        conn.close()
    return {
        "entries": [diary.entry_row(row) for row in rows],
        "summary": {
            "total": totals["total"],
            "open": totals["open"],
            "completed": totals["completed"],
            "by_kind": {row["kind"]: row["count"] for row in kind_rows},
        },
    }


@router.get("/admin/reminders")
async def admin_reminder_list(_admin: dict = Depends(current_admin)):
    reminders = diary.admin_reminders()
    return {"reminders": reminders, "count": len(reminders)}


# ---------------------------------------------------------------- admin lectures

@router.get("/admin/lectures")
async def admin_list_lectures(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT l.id, l.user_id, l.title, l.subject, l.source_lang, l.target_lang, l.kind, l.status,
                      l.duration_seconds, l.created_at, l.audio_path,
                      u.name AS user_name, u.email AS user_email,
                      (SELECT COUNT(*) FROM segments s WHERE s.lecture_id = l.id) AS segment_count
               FROM lectures l
               LEFT JOIN users u ON u.id = l.user_id
               ORDER BY l.created_at DESC, l.id DESC"""
        ).fetchall()
    finally:
        conn.close()
    return [
        {
            "id": row["id"],
            "user_id": row["user_id"],
            "title": row["title"],
            "subject": row["subject"] or "",
            "source_lang": row["source_lang"],
            "target_lang": row["target_lang"],
            "kind": row["kind"],
            "status": row["status"],
            "duration_seconds": row["duration_seconds"] or 0,
            "created_at": row["created_at"],
            "segment_count": row["segment_count"] or 0,
            "user_name": row["user_name"] or "Deleted student",
            "user_email": row["user_email"] or "",
            "has_audio": bool(row["audio_path"]),
        }
        for row in rows
    ]


@router.delete("/admin/lectures/{lecture_id}")
async def admin_delete_lecture(lecture_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM lectures WHERE id = ?", (lecture_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Lecture not found")
        audio_path = _row_get(row, "audio_path", "")
        conn.execute("DELETE FROM segments WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM flashcards WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM bookmarks WHERE lecture_id = ?", (lecture_id,))
        conn.execute("UPDATE conversations SET lecture_id = NULL WHERE lecture_id = ?", (lecture_id,))
        conn.execute("UPDATE diary_entries SET lecture_id = NULL WHERE lecture_id = ?", (lecture_id,))
        conn.execute("DELETE FROM lectures WHERE id = ?", (lecture_id,))
        conn.commit()
    finally:
        conn.close()
    if audio_path:
        try:
            (UPLOAD_DIR / audio_path).unlink(missing_ok=True)
        except OSError:
            logger.warning("Could not remove audio file for deleted lecture %s", lecture_id)
    return {"ok": True, "id": lecture_id}


# ---------------------------------------------------------------- admin languages

LANGUAGE_CODE_PATTERN = re.compile(r"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$")


class AdminLanguageBody(BaseModel):
    code: str = ""
    name: str = ""
    native: str = ""
    speech: bool = True
    rtl: bool = False


def _admin_language_dict(row) -> dict:
    return {
        "code": row["code"],
        "name": row["name"],
        "native": row["native"],
        "speech": bool(row["speech"]),
        "rtl": bool(row["rtl"]),
    }


@router.get("/admin/languages")
async def admin_list_languages(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        return languages.list_languages(conn)
    finally:
        conn.close()


@router.post("/admin/languages")
async def admin_add_language(body: AdminLanguageBody, _admin: dict = Depends(current_admin)):
    code = body.code.strip()
    name = body.name.strip()
    native = body.native.strip() or name
    if not LANGUAGE_CODE_PATTERN.match(code):
        raise HTTPException(
            400,
            "Language code must look like 'ps-AF' or 'fr' (2-3 letter language code, optional region such as -PK).",
        )
    if len(name) < 2:
        raise HTTPException(400, "Please enter the language name")
    if len(name) > 40:
        raise HTTPException(400, "Language name must be 40 characters or fewer")
    if len(native) > 60:
        raise HTTPException(400, "Native name must be 60 characters or fewer")

    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT code, name FROM languages WHERE lower(code) = lower(?) OR lower(name) = lower(?)",
            (code, name),
        ).fetchone()
        if existing:
            raise HTTPException(409, "This language already exists.")
        position = conn.execute("SELECT COALESCE(MAX(position), -1) + 1 FROM languages").fetchone()[0]
        conn.execute(
            "INSERT INTO languages (code, name, native, speech, rtl, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (code, name, native, 1 if body.speech else 0, 1 if body.rtl else 0, position, now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM languages WHERE code = ?", (code,)).fetchone()
        languages.sync_gemini_languages(conn)
    finally:
        conn.close()
    return _admin_language_dict(row)


@router.delete("/admin/languages/{code}")
async def admin_delete_language(code: str, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM languages WHERE lower(code) = lower(?)", (code.strip(),)).fetchone()
        if row is None:
            raise HTTPException(404, "Language not found.")
        total = conn.execute("SELECT COUNT(*) FROM languages").fetchone()[0]
        if total <= 1:
            raise HTTPException(400, "At least one language must remain.")
        if row["speech"]:
            speech_total = conn.execute("SELECT COUNT(*) FROM languages WHERE speech = 1").fetchone()[0]
            if speech_total <= 1:
                raise HTTPException(400, "At least one speech-capable language must remain for live translation.")
        conn.execute("DELETE FROM languages WHERE code = ?", (row["code"],))
        conn.commit()
        languages.sync_gemini_languages(conn)
    finally:
        conn.close()
    return {"ok": True, "code": row["code"]}


# ---------------------------------------------------------------- admin accounts

class AdminAccountCreateBody(BaseModel):
    name: str = ""
    email: str = ""
    password: str = ""
    role: str = "admin"


class AdminAccountRoleBody(BaseModel):
    role: str = "admin"


def _clean_admin_role(value: str) -> str:
    role = (value or "").strip().lower()
    if role not in ADMIN_ROLES:
        raise HTTPException(400, "Role must be 'admin' or 'super_admin'")
    return role


def _admin_account_dict(row) -> dict:
    role = row["role"] if "role" in row.keys() and row["role"] in ADMIN_ROLES else "admin"
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": role,
        "is_primary": False,
        "created_by": row["created_by"],
        "created_at": row["created_at"],
    }


@router.get("/admin/admins")
async def list_admins(_admin: dict = Depends(current_admin)):
    admins = [
        {
            "id": None,
            "name": account["name"],
            "email": account["email"],
            "role": "super_admin",
            "is_primary": account["is_primary"],
            "created_by": "Server configuration",
            "created_at": None,
        }
        for account in ADMIN_ACCOUNTS
    ]
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM admins ORDER BY created_at ASC, id ASC").fetchall()
    finally:
        conn.close()
    admins.extend(_admin_account_dict(row) for row in rows)
    return admins


@router.post("/admin/admins")
async def add_admin(body: AdminAccountCreateBody, admin: dict = Depends(current_admin)):
    name = body.name.strip()
    email = _clean_student_email(body.email)
    password = body.password
    role = _clean_admin_role(body.role)
    if len(name) < 2:
        raise HTTPException(400, "Please enter the admin's full name")
    if len(name) > 80:
        raise HTTPException(400, "Name must be 80 characters or fewer")
    if len(password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    if len(password) > 200:
        raise HTTPException(400, "Password is too long")
    if any(account["email"] == email for account in ADMIN_ACCOUNTS):
        raise HTTPException(409, "An admin with this email already exists.")

    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM admins WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(409, "An admin with this email already exists.")
        cursor = conn.execute(
            "INSERT INTO admins (name, email, password_hash, created_by, created_at, role) VALUES (?, ?, ?, ?, ?, ?)",
            (name, email, hash_password(password), admin["email"], now_iso(), role),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM admins WHERE id = ?", (cursor.lastrowid,)).fetchone()
    finally:
        conn.close()
    return _admin_account_dict(row)


@router.patch("/admin/admins/{admin_id}")
async def update_admin_role(admin_id: int, body: AdminAccountRoleBody, admin: dict = Depends(current_admin)):
    role = _clean_admin_role(body.role)
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM admins WHERE id = ?", (admin_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Admin account not found.")
        if admin.get("id") == admin_id:
            raise HTTPException(400, "You cannot change your own role.")
        if role == "admin":
            super_count = conn.execute("SELECT COUNT(*) FROM admins WHERE role = 'super_admin'").fetchone()[0]
            super_count += sum(1 for account in ADMIN_ACCOUNTS if account.get("role") == "super_admin")
            if row["role"] == "super_admin" and super_count <= 1:
                raise HTTPException(400, "At least one super admin must remain.")
        conn.execute("UPDATE admins SET role = ? WHERE id = ?", (role, admin_id))
        conn.commit()
        updated = conn.execute("SELECT * FROM admins WHERE id = ?", (admin_id,)).fetchone()
    finally:
        conn.close()
    return _admin_account_dict(updated)


@router.delete("/admin/admins/{admin_id}")
async def delete_admin(admin_id: int, admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM admins WHERE id = ?", (admin_id,)).fetchone()
        if row is None:
            raise HTTPException(
                404,
                "Admin account not found. Server-configured admins cannot be removed here.",
            )
        if admin.get("id") == admin_id:
            raise HTTPException(400, "You cannot remove your own admin account.")
        if row["role"] == "super_admin":
            super_count = conn.execute("SELECT COUNT(*) FROM admins WHERE role = 'super_admin'").fetchone()[0]
            super_count += sum(1 for account in ADMIN_ACCOUNTS if account.get("role") == "super_admin")
            if super_count <= 1:
                raise HTTPException(400, "At least one super admin must remain.")
        conn.execute("DELETE FROM admins WHERE id = ?", (admin_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": admin_id}


# ------------------------------------------------------------------- contact, translation & site info


CONTACT_CATEGORIES = {"general", "technical", "account", "feedback", "other"}
CONTACT_STATUSES = {"new", "read", "resolved"}
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")


class ContactBody(BaseModel):
    name: str
    email: str
    subject: str = ""
    category: str = "general"
    message: str


class ContactStatusBody(BaseModel):
    status: str


class TranslateBody(BaseModel):
    text: str
    source_lang: str = "ur-PK"
    target_lang: str = "en-US"


def _contact_message_dict(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "subject": row["subject"],
        "category": row["category"],
        "message": row["message"],
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.post("/contact")
async def submit_contact(body: ContactBody):
    name = re.sub(r"\s+", " ", body.name).strip()
    email = body.email.strip().lower()
    subject = re.sub(r"\s+", " ", body.subject).strip()
    category = body.category.strip().lower()
    message = body.message.strip()
    if len(name) < 2 or len(name) > 80:
        raise HTTPException(400, "Please enter your name (2–80 characters).")
    if not EMAIL_PATTERN.match(email) or len(email) > 160:
        raise HTTPException(400, "Please enter a valid email address.")
    if len(subject) < 3 or len(subject) > 120:
        raise HTTPException(400, "Please add a subject (3–120 characters).")
    if category not in CONTACT_CATEGORIES:
        category = "general"
    if len(message) < 10:
        raise HTTPException(400, "Please write a message of at least 10 characters.")
    if len(message) > 4000:
        raise HTTPException(400, "Message must be 4,000 characters or fewer.")
    stamp = now_iso()
    conn = get_conn()
    try:
        cursor = conn.execute(
            """INSERT INTO contact_messages (name, email, subject, category, message, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'new', ?, ?)""",
            (name, email, subject, category, message, stamp, stamp),
        )
        conn.commit()
        message_id = cursor.lastrowid
    finally:
        conn.close()
    return {
        "ok": True,
        "id": message_id,
        "message": "Thanks — your message was sent to the EchoCare admin team.",
    }


@router.post("/translate")
async def translate_text(body: TranslateBody, _user: dict = Depends(current_user)):
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Enter some text to translate.")
    if len(text) > 4000:
        raise HTTPException(400, "Text must be 4,000 characters or fewer.")
    source_lang = (body.source_lang or "ur-PK").strip() or "ur-PK"
    target_lang = (body.target_lang or "en-US").strip() or "en-US"
    if source_lang == target_lang:
        raise HTTPException(400, "Pick two different languages.")
    try:
        result = await gemini.translate_and_explain(text, source_lang, target_lang, [])
    except gemini.GeminiError as error:
        raise HTTPException(502, str(error))
    return {
        "translation": result.get("translation", ""),
        "explanation": result.get("explanation", ""),
        "source_lang": source_lang,
        "target_lang": target_lang,
    }


@router.get("/admin/messages")
async def admin_list_messages(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC").fetchall()
    finally:
        conn.close()
    messages = [_contact_message_dict(row) for row in rows]
    return {
        "messages": messages,
        "total": len(messages),
        "unread": sum(1 for item in messages if item["status"] == "new"),
    }


@router.patch("/admin/messages/{message_id}")
async def admin_update_message(
    message_id: int,
    body: ContactStatusBody,
    _admin: dict = Depends(current_admin),
):
    status = body.status.strip().lower()
    if status not in CONTACT_STATUSES:
        raise HTTPException(400, "Unknown message status.")
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Message not found.")
        conn.execute(
            "UPDATE contact_messages SET status = ?, updated_at = ? WHERE id = ?",
            (status, now_iso(), message_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    finally:
        conn.close()
    return _contact_message_dict(updated)


@router.delete("/admin/messages/{message_id}")
async def admin_delete_message(message_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT id FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Message not found.")
        conn.execute("DELETE FROM contact_messages WHERE id = ?", (message_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": message_id}
