import asyncio
import json
import logging
import re
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from . import diary, gemini, tts
from .auth import user_from_token
from .config import GEMINI_API_KEY
from .db import get_conn

router = APIRouter()
logger = logging.getLogger("echocare.ws")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower()).strip(" .,!?،۔؟")


async def send(ws: WebSocket, payload: dict) -> None:
    try:
        await ws.send_text(json.dumps(payload, ensure_ascii=False))
    except Exception:
        pass


@router.websocket("/ws/live")
async def live_classroom(ws: WebSocket):
    user = user_from_token(ws.query_params.get("token", ""))
    if not user:
        await ws.close(code=4401, reason="Unauthorized")
        return

    await ws.accept()
    send_lock = asyncio.Lock()
    background: set[asyncio.Task] = set()

    async def emit(payload: dict) -> None:
        async with send_lock:
            await send(ws, payload)

    def spawn(coro) -> None:
        task = asyncio.create_task(coro)
        background.add(task)
        task.add_done_callback(background.discard)

    audio_queue: asyncio.Queue = asyncio.Queue()
    max_queued_audio = 3

    def enqueue_audio(job: dict) -> None:
        # Stay close to real time: drop stale queued clips if synthesis falls behind.
        while audio_queue.qsize() >= max_queued_audio:
            try:
                audio_queue.get_nowait()
                audio_queue.task_done()
            except asyncio.QueueEmpty:
                break
        audio_queue.put_nowait(job)

    async def audio_worker() -> None:
        while True:
            job = await audio_queue.get()
            try:
                payload = dict(job)
                text = payload.pop("_text", "")
                lang = payload.pop("_lang", "")
                gender = payload.pop("_gender", tts.DEFAULT_VOICE_GENDER)
                if text:
                    await tts.attach_audio(payload, text, lang, gender)
                if "audio" not in payload:
                    payload["audio_unavailable"] = True
                await emit(payload)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Lecture audio delivery failed")
            finally:
                audio_queue.task_done()

    async def explain_segment(
        seg_lecture_id: int,
        seg_seq: int,
        seg_id: str,
        original_text: str,
        translated_text: str,
        src_lang: str,
        tgt_lang: str,
    ) -> None:
        try:
            explanation_text = await gemini.explain_live(original_text, translated_text, src_lang, tgt_lang)
            if not explanation_text:
                return
            conn = get_conn()
            try:
                conn.execute(
                    "UPDATE segments SET explanation = ? WHERE lecture_id = ? AND seq = ?",
                    (explanation_text, seg_lecture_id, seg_seq),
                )
                conn.commit()
            finally:
                conn.close()
            await emit(
                {
                    "type": "segment_explanation",
                    "id": seg_id,
                    "seq": seg_seq,
                    "explanation": explanation_text,
                }
            )
        except Exception:
            logger.exception("Live explanation failed for lecture %s", seg_lecture_id)

    audio_task = asyncio.create_task(audio_worker())
    await emit({"type": "ready", "gemini_configured": bool(GEMINI_API_KEY)})

    lecture_id: int | None = None
    source_lang = "ur-PK"
    target_lang = "en"
    voice_gender = tts.DEFAULT_VOICE_GENDER
    seq_counter = 0
    last_normalized = ""
    recent_context: list[str] = []
    stop_requested = False

    try:
        while True:
            raw = await ws.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                await emit({"type": "error", "message": "Invalid message format"})
                continue

            kind = message.get("type")

            if kind == "ping":
                await emit({"type": "pong"})
                continue

            if kind == "warm":
                # Open the neural voice link while the speaker is still talking.
                warm_lang = str(message.get("target_lang") or target_lang)
                warm_gender = tts.normalize_gender(message.get("voice_gender") or voice_gender)
                spawn(tts.warm_voice(warm_lang, warm_gender))
                continue

            if kind == "start":
                if lecture_id is not None:
                    await emit({"type": "error", "message": "This session is already started"})
                    continue
                source_lang = str(message.get("source_lang") or "ur-PK")
                target_lang = str(message.get("target_lang") or "en")
                voice_gender = tts.normalize_gender(message.get("voice_gender") or message.get("gender"))
                title = str(message.get("title") or "").strip()
                if not title:
                    stamp = datetime.now().strftime("%d %b %Y, %I:%M %p")
                    title = f"Live lecture — {stamp}"
                conn = get_conn()
                try:
                    cursor = conn.execute(
                        """INSERT INTO lectures (user_id, title, source_lang, target_lang, status, created_at)
                           VALUES (?, ?, ?, ?, 'active', ?)""",
                        (user["id"], title, source_lang, target_lang, now_iso()),
                    )
                    conn.commit()
                    lecture_id = cursor.lastrowid
                finally:
                    conn.close()
                await emit({"type": "started", "lecture_id": lecture_id, "title": title})
                spawn(tts.warm_voice(target_lang, voice_gender))
                continue

            if kind == "segment":
                if lecture_id is None:
                    await emit({"type": "error", "message": "Send a start message first"})
                    continue
                text = str(message.get("text") or "").strip()
                if not text:
                    continue
                normalized = normalize(text)
                if not normalized or normalized == last_normalized:
                    continue
                last_normalized = normalized
                client_id = str(message.get("id") or f"seg-{seq_counter + 1}")
                voice_gender = tts.normalize_gender(message.get("voice_gender") or voice_gender)
                seq_counter += 1
                seq = seq_counter
                spawn(tts.warm_voice(target_lang, voice_gender))

                try:
                    result = await gemini.translate_live(
                        text, source_lang, target_lang, recent_context
                    )
                    translation = result["translation"]
                    explanation = result.get("explanation") or ""
                    context_line = f"[{source_lang}] {text}\n[{target_lang}] {translation}"
                    recent_context.append(context_line)
                    recent_context = recent_context[-6:]
                except gemini.GeminiError as error:
                    conn = get_conn()
                    try:
                        conn.execute(
                            """INSERT INTO segments (lecture_id, seq, original, translation, explanation, created_at)
                               VALUES (?, ?, ?, '', '', ?)""",
                            (lecture_id, seq, text, now_iso()),
                        )
                        conn.commit()
                    finally:
                        conn.close()
                    await emit(
                        {
                            "type": "segment_error",
                            "id": client_id,
                            "seq": seq,
                            "original": text,
                            "message": str(error),
                        },
                    )
                    continue

                conn = get_conn()
                try:
                    conn.execute(
                        """INSERT INTO segments (lecture_id, seq, original, translation, explanation, created_at)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (lecture_id, seq, text, translation, explanation, now_iso()),
                    )
                    conn.commit()
                finally:
                    conn.close()

                await emit(
                    {
                        "type": "segment_result",
                        "id": client_id,
                        "seq": seq,
                        "original": text,
                        "translation": translation,
                        "explanation": explanation,
                        "pending_audio": bool(translation),
                    }
                )
                if translation:
                    enqueue_audio(
                        {
                            "type": "segment_audio",
                            "id": client_id,
                            "seq": seq,
                            "original": text,
                            "translation": translation,
                            "explanation": explanation,
                            "target_lang": target_lang,
                            "voice_gender": voice_gender,
                            "_text": translation,
                            "_lang": target_lang,
                            "_gender": voice_gender,
                        }
                    )
                    if not explanation:
                        spawn(
                            explain_segment(
                                lecture_id,
                                seq,
                                client_id,
                                text,
                                translation,
                                source_lang,
                                target_lang,
                            )
                        )
                continue

            if kind == "stop":
                if lecture_id is None:
                    await emit({"type": "error", "message": "No active lecture to stop"})
                    continue
                stop_requested = True
                if background:
                    try:
                        await asyncio.wait(set(background), timeout=1.5)
                    except Exception:
                        pass
                conn = get_conn()
                try:
                    conn.execute(
                        "UPDATE lectures SET status = 'ended', ended_at = ? WHERE id = ?",
                        (now_iso(), lecture_id),
                    )
                    conn.commit()
                    segment_rows = conn.execute(
                        "SELECT original, translation FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
                        (lecture_id,),
                    ).fetchall()
                finally:
                    conn.close()

                summary_payload = {
                    "type": "summary",
                    "lecture_id": lecture_id,
                    "summary": "",
                    "notes": "",
                }
                if segment_rows:
                    try:
                        notes_result = await gemini.generate_notes(
                            [(row["original"], row["translation"]) for row in segment_rows],
                            source_lang,
                            target_lang,
                        )
                        summary_payload["summary"] = notes_result["summary"]
                        summary_payload["notes"] = notes_result["notes"]
                        conn = get_conn()
                        try:
                            conn.execute(
                                "UPDATE lectures SET summary = ?, notes = ? WHERE id = ?",
                                (notes_result["summary"], notes_result["notes"], lecture_id),
                            )
                            conn.commit()
                        finally:
                            conn.close()
                    except gemini.GeminiError as error:
                        summary_payload["warning"] = str(error)
                    try:
                        diary_items, diary_warning = await diary.scan_lecture(lecture_id)
                        summary_payload["diary"] = diary_items
                        if diary_warning:
                            summary_payload["diary_warning"] = diary_warning
                    except Exception:  # diary scan must never break the lecture summary
                        logger.exception("Diary scan failed for lecture %s", lecture_id)
                        summary_payload["diary"] = []
                else:
                    summary_payload["diary"] = []

                summary_payload["segment_count"] = len(segment_rows)
                if not audio_queue.empty():
                    try:
                        await asyncio.wait_for(audio_queue.join(), timeout=6)
                    except asyncio.TimeoutError:
                        pass
                await emit(summary_payload)
                await emit({"type": "done", "lecture_id": lecture_id})
                continue

            await emit({"type": "error", "message": f"Unknown message type: {kind}"})

    except WebSocketDisconnect:
        pass
    except Exception as error:  # keep the server alive on unexpected errors
        logger.exception("Live session failed: %s", error)
        await emit({"type": "error", "message": f"Server error: {error}"})
    finally:
        for task in list(background):
            task.cancel()
        if background:
            await asyncio.gather(*background, return_exceptions=True)
        audio_task.cancel()
        try:
            await audio_task
        except (asyncio.CancelledError, Exception):
            pass
        if lecture_id is not None and not stop_requested:
            conn = get_conn()
            try:
                conn.execute(
                    "UPDATE lectures SET status = 'ended', ended_at = ? WHERE id = ? AND status = 'active'",
                    (now_iso(), lecture_id),
                )
                conn.commit()
            finally:
                conn.close()