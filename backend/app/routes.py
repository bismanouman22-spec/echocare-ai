import json
import logging
import re
import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from . import gemini, recorded
from .auth import create_token, current_user, hash_password, verify_password
from .config import GEMINI_API_KEY, GEMINI_MODEL, MAX_UPLOAD_BYTES, UPLOAD_DIR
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


# ------------------------------------------------------------------- health & auth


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
