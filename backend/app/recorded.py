import base64
import logging
from datetime import datetime, timezone

from . import diary, gemini
from .config import UPLOAD_DIR
from .db import get_conn

logger = logging.getLogger("echocare.recorded")

BATCH_SIZE = 8


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _update(lecture_id: int, **fields) -> None:
    if not fields:
        return
    assignments = ", ".join(f"{key} = ?" for key in fields)
    conn = get_conn()
    try:
        conn.execute(f"UPDATE lectures SET {assignments} WHERE id = ?", (*fields.values(), lecture_id))
        conn.commit()
    finally:
        conn.close()


def _fail(lecture_id: int, message: str) -> None:
    _update(lecture_id, status="error", processing_error=message, progress=100)


async def process_recorded_lecture(lecture_id: int) -> None:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM lectures WHERE id = ?", (lecture_id,)).fetchone()
    finally:
        conn.close()
    if not row:
        return

    if not row["audio_path"]:
        _fail(lecture_id, "No audio file is attached to this lecture.")
        return
    file_path = UPLOAD_DIR / row["audio_path"]
    if not file_path.exists():
        _fail(lecture_id, "The audio file is missing on the server.")
        return

    _update(lecture_id, status="processing", processing_error="", progress=10)

    try:
        audio_b64 = base64.b64encode(file_path.read_bytes()).decode("ascii")
        sentences = await gemini.transcribe_audio(
            audio_b64, row["audio_mime"] or "audio/mpeg", row["source_lang"]
        )
    except gemini.GeminiError as error:
        _fail(lecture_id, f"Transcription failed: {error}")
        return
    except Exception:
        logger.exception("Audio transcription crashed for lecture %s", lecture_id)
        _fail(lecture_id, "Transcription failed unexpectedly. Try processing the lecture again.")
        return

    if not sentences:
        _fail(lecture_id, "No understandable speech was detected in this recording.")
        return

    _update(lecture_id, progress=35)

    pairs: list[tuple[str, str, str]] = []
    for start in range(0, len(sentences), BATCH_SIZE):
        chunk = sentences[start : start + BATCH_SIZE]
        try:
            results = await gemini.translate_batch(chunk, row["source_lang"], row["target_lang"])
        except gemini.GeminiError as error:
            if pairs:
                _save_segments(lecture_id, pairs)
            _fail(lecture_id, f"Translation failed: {error}")
            return
        except Exception:
            logger.exception("Translation crashed for lecture %s", lecture_id)
            if pairs:
                _save_segments(lecture_id, pairs)
            _fail(lecture_id, "Translation failed unexpectedly. Try processing the lecture again.")
            return
        for text, result in zip(chunk, results):
            pairs.append((text, result["translation"], result["explanation"]))
        done = min(1.0, (start + len(chunk)) / len(sentences))
        _update(lecture_id, progress=35 + int(50 * done))

    _save_segments(lecture_id, pairs)
    _update(lecture_id, progress=90)

    try:
        await diary.scan_lecture(lecture_id, replace_unfinished=True)
    except Exception:
        logger.exception("Diary scan failed for recorded lecture %s", lecture_id)

    warning = ""
    summary = ""
    notes = ""
    try:
        notes_result = await gemini.generate_notes(
            [(original, translation) for original, translation, _ in pairs],
            row["source_lang"],
            row["target_lang"],
        )
        summary = notes_result["summary"]
        notes = notes_result["notes"]
    except gemini.GeminiError as error:
        warning = f"Transcript is ready, but AI notes failed: {error}"
    except Exception:
        logger.exception("Notes generation crashed for lecture %s", lecture_id)
        warning = "Transcript is ready, but AI notes failed unexpectedly."

    _update(
        lecture_id,
        status="ready",
        progress=100,
        summary=summary,
        notes=notes,
        processing_error=warning,
        ended_at=now_iso(),
    )


def _save_segments(lecture_id: int, pairs: list[tuple[str, str, str]]) -> None:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM segments WHERE lecture_id = ?", (lecture_id,))
        timestamp = now_iso()
        conn.executemany(
            """INSERT INTO segments (lecture_id, seq, original, translation, explanation, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            [
                (lecture_id, index + 1, original, translation, explanation, timestamp)
                for index, (original, translation, explanation) in enumerate(pairs)
            ],
        )
        conn.commit()
    finally:
        conn.close()
