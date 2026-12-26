import asyncio
import base64
import logging
import re
import time
from collections import OrderedDict
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel

from .auth import admin_from_token, teacher_from_token, user_from_token
from .config import GEMINI_API_KEY

logger = logging.getLogger("echocare.tts")

router = APIRouter(prefix="/api")


class TtsError(Exception):
    pass


GOOGLE_TTS_URL = "https://translate.google.com/translate_tts"

DEFAULT_VOICE_GENDER = "female"
VOICE_GENDERS = ("female", "male")

# Neural voices with natural, conversational delivery in both female and male styles.
EDGE_VOICES = {
    "ur-PK": {"female": "ur-PK-UzmaNeural", "male": "ur-PK-AsadNeural"},
    "hi-IN": {"female": "hi-IN-SwaraNeural", "male": "hi-IN-MadhurNeural"},
    "ar-SA": {"female": "ar-SA-ZariyahNeural", "male": "ar-SA-HamedNeural"},
    "ar-EG": {"female": "ar-EG-SalmaNeural", "male": "ar-EG-ShakirNeural"},
    "bn-IN": {"female": "bn-IN-TanishaaNeural", "male": "bn-IN-BashkarNeural"},
    "fa-IR": {"female": "fa-IR-DilaraNeural", "male": "fa-IR-FaridNeural"},
    "tr-TR": {"female": "tr-TR-EmelNeural", "male": "tr-TR-AhmetNeural"},
    "id-ID": {"female": "id-ID-GadisNeural", "male": "id-ID-ArdiNeural"},
    "en-US": {"female": "en-US-AvaMultilingualNeural", "male": "en-US-AndrewMultilingualNeural"},
    "en-GB": {"female": "en-GB-HollieNeural", "male": "en-GB-OliverNeural"},
    "en-IN": {"female": "en-IN-NeerjaExpressiveNeural", "male": "en-IN-PrabhatNeural"},
    "fr-FR": {"female": "fr-FR-YvetteNeural", "male": "fr-FR-YvesNeural"},
    "es-ES": {"female": "es-ES-XimenaNeural", "male": "es-ES-AlvaroNeural"},
    "ps-AF": {"female": "ps-AF-LatifaNeural", "male": "ps-AF-GulNawazNeural"},
    "ne-NP": {"female": "ne-NP-HemkalaNeural", "male": "ne-NP-SagarNeural"},
    "ta-IN": {"female": "ta-IN-PallaviNeural", "male": "ta-IN-ValluvarNeural"},
    "sw-KE": {"female": "sw-KE-ZuriNeural", "male": "sw-KE-RafikiNeural"},
    "de-DE": {"female": "de-DE-TanjaNeural", "male": "de-DE-ChristophNeural"},
    "ja-JP": {"female": "ja-JP-NanamiNeural", "male": "ja-JP-KeitaNeural"},
    "pt-BR": {"female": "pt-BR-FranciscaNeural", "male": "pt-BR-AntonioNeural"},
    "ru-RU": {"female": "ru-RU-SvetlanaNeural", "male": "ru-RU-DmitryNeural"},
    "zh-CN": {"female": "zh-CN-XiaoxiaoNeural", "male": "zh-CN-YunxiNeural"},
}

GOOGLE_LANGS = {
    "ur": "ur",
    "hi": "hi",
    "ar": "ar",
    "bn": "bn",
    "tr": "tr",
    "id": "id",
    "en": "en",
    "fr": "fr",
    "es": "es",
    "pa": "pa",
    "zh": "zh-CN",
    "ne": "ne",
    "ta": "ta",
    "sw": "sw",
    "de": "de",
    "ja": "ja",
    "pt": "pt",
    "ru": "ru",
}

CANONICAL = {
    "ur": "ur-PK",
    "hi": "hi-IN",
    "ar": "ar-SA",
    "bn": "bn-IN",
    "fa": "fa-IR",
    "tr": "tr-TR",
    "id": "id-ID",
    "en": "en-US",
    "fr": "fr-FR",
    "es": "es-ES",
    "pa": "pa-IN",
    "sd": "sd-PK",
    "zh": "zh-CN",
    "ps": "ps-AF",
    "skr": "skr-PK",
    "bal": "bal-PK",
    "ks": "ks-IN",
    "ckb": "ckb-IQ",
    "ne": "ne-NP",
    "ta": "ta-IN",
    "sw": "sw-KE",
    "de": "de-DE",
    "ja": "ja-JP",
    "pt": "pt-BR",
    "ru": "ru-RU",
}

LANGUAGE_NAMES = {
    "ur": "Urdu",
    "hi": "Hindi",
    "ar": "Arabic",
    "bn": "Bengali",
    "fa": "Persian (Farsi)",
    "tr": "Turkish",
    "id": "Indonesian",
    "en": "English",
    "fr": "French",
    "es": "Spanish",
    "pa": "Punjabi",
    "sd": "Sindhi",
    "zh": "Mandarin Chinese",
    "ps": "Pashto",
    "skr": "Saraiki",
    "bal": "Balochi",
    "ks": "Kashmiri",
    "ckb": "Kurdish (Sorani)",
    "ne": "Nepali",
    "ta": "Tamil",
    "sw": "Swahili",
    "de": "German",
    "ja": "Japanese",
    "pt": "Portuguese",
    "ru": "Russian",
}

# Each Gemini TTS model has its own free-tier quota, so rotate through the
# available models instead of failing every language when one hits its limit.
GEMINI_TTS_MODELS = (
    "gemini-3.8-flash-tts",
    "gemini-3.1-flash-tts-preview",
    "gemini-2.5-flash-preview-tts",
    "gemini-3.8-flash-lite-tts",
)
GEMINI_VOICES = {"female": "Kore", "male": "Puck"}
GEMINI_TTS_TIMEOUT = 10.0
GEMINI_TTS_TOTAL_TIMEOUT = 12.0
GOOGLE_TIMEOUT = 4.0
EDGE_TIMEOUT = 6.0
EDGE_CONNECT_TIMEOUT = 4.0
CACHE_LIMIT = 512
# Edge closes idle sockets, so only reuse recently used connections.
EDGE_IDLE_TTL = 20.0
EDGE_POOL_PER_VOICE = 2

# Languages that only Gemini TTS can speak natively. When every Gemini model is on
# cooldown, fall back to the closest same-script neural voice (Urdu uses the same
# Arabic-script family) so these languages never go silent. The target-language text
# itself is spoken — no English or other-language lead-in is ever added.
SCRIPT_FALLBACK_LANGS = {"sd-PK", "skr-PK", "bal-PK", "ks-IN", "ckb-IQ"}

_cache: "OrderedDict[tuple, dict]" = OrderedDict()
_gemini_model_down_until: dict[str, float] = {}
_http_client: Optional[httpx.AsyncClient] = None
_http_loop: Optional[asyncio.AbstractEventLoop] = None
_edge_pool: dict[str, list["_EdgeConn"]] = {}
_edge_connecting: dict[str, asyncio.Task] = {}


def _http() -> httpx.AsyncClient:
    global _http_client, _http_loop
    loop = asyncio.get_running_loop()
    if _http_client is None or _http_client.is_closed or _http_loop is not loop:
        _http_client = httpx.AsyncClient(follow_redirects=True, timeout=None)
        _http_loop = loop
    return _http_client


def canonical_lang(lang: str) -> str:
    value = (lang or "").strip().replace("_", "-")
    if not value:
        return "en-US"
    parts = value.split("-")
    base = parts[0].lower()
    if len(parts) > 1 and base in ("en", "zh", "pt"):
        region = parts[1].upper()
        return f"{base}-{region}"
    return CANONICAL.get(base, value)


def _base(lang: str) -> str:
    return canonical_lang(lang).split("-")[0].lower()


def normalize_gender(value: Optional[str]) -> str:
    cleaned = (value or "").strip().lower()
    if cleaned in ("male", "m", "man", "boy"):
        return "male"
    return DEFAULT_VOICE_GENDER


def clean_tts_text(text: str) -> str:
    cleaned = re.sub(r"```[\s\S]*?```", " ", text or "")
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
    cleaned = re.sub(r"https?://\S+", " ", cleaned)
    cleaned = re.sub(r"[*_`#>~|]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:1500]


def split_text(text: str, max_length: int = 170) -> list[str]:
    if len(text) <= max_length:
        return [text]
    sentences = re.split(r"(?<=[.!?۔؟。！？])\s+", text)
    chunks: list[str] = []
    current = ""
    for raw in sentences:
        sentence = raw.strip()
        if not sentence:
            continue
        while len(sentence) > max_length:
            cut = sentence.rfind(" ", 0, max_length)
            if cut < max_length // 2:
                cut = max_length
            if current:
                chunks.append(current)
                current = ""
            chunks.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        if not sentence:
            continue
        candidate = f"{current} {sentence}".strip()
        if len(candidate) > max_length:
            if current:
                chunks.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        chunks.append(current)
    return [chunk for chunk in chunks if chunk] or [text[:max_length]]


async def _google_tts(text: str, code: str) -> tuple[bytes, str, str]:
    if not code:
        raise TtsError("Google TTS does not support this language")
    pieces = split_text(text)
    audio = bytearray()
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
    try:
        client = _http()
        for index, piece in enumerate(pieces):
            response = await client.get(
                GOOGLE_TTS_URL,
                params={
                    "ie": "UTF-8",
                    "client": "tw-ob",
                    "tl": code,
                    "q": piece,
                    "total": str(len(pieces)),
                    "idx": str(index),
                    "textlen": str(len(piece)),
                },
                headers=headers,
                timeout=GOOGLE_TIMEOUT,
            )
            content_type = response.headers.get("content-type", "")
            if response.status_code != 200 or not response.content or not content_type.startswith("audio"):
                raise TtsError(f"Google TTS returned {response.status_code}")
            audio.extend(response.content)
    except TtsError:
        raise
    except Exception as error:
        raise TtsError(f"Google TTS failed: {type(error).__name__}") from error
    return bytes(audio), "audio/mpeg", f"google:{code}"


class _EdgeUnsupported(Exception):
    pass


class _EdgeConn:
    """One persistent Edge neural-TTS websocket that can speak several sentences."""

    def __init__(self, session, ws, voice: str):
        self.session = session
        self.ws = ws
        self.voice = voice
        self.last_used = time.monotonic()
        self.lock = asyncio.Lock()

    async def synthesize(self, text: str) -> bytes:
        import aiohttp
        from edge_tts.config import TTSConfig
        from edge_tts.protocol import connect_id, date_to_string, get_headers_and_data, mkssml, ssml_headers_plus_data

        config = TTSConfig(voice=self.voice, rate="+0%", volume="+0%", pitch="+0Hz", boundary="SentenceBoundary")
        await self.ws.send_str(ssml_headers_plus_data(connect_id(), date_to_string(), mkssml(config, text)))
        buffer = bytearray()
        turn_ended = False
        async for message in self.ws:
            if message.type == aiohttp.WSMsgType.TEXT:
                encoded = message.data.encode("utf-8")
                params, _ = get_headers_and_data(encoded, encoded.find(b"\r\n\r\n"))
                path = params.get(b"Path")
                if path == b"turn.end":
                    turn_ended = True
                    break
                if path not in (b"response", b"turn.start", b"audio.metadata"):
                    raise TtsError("Edge TTS returned an unexpected message")
            elif message.type == aiohttp.WSMsgType.BINARY:
                if len(message.data) < 2:
                    raise TtsError("Edge TTS returned an invalid audio chunk")
                header_length = int.from_bytes(message.data[:2], "big")
                if header_length > len(message.data):
                    raise TtsError("Edge TTS returned an invalid audio chunk")
                params, chunk = get_headers_and_data(message.data, header_length)
                if params.get(b"Path") == b"audio" and chunk:
                    buffer.extend(chunk)
            else:
                raise TtsError("Edge TTS connection closed early")
        if not turn_ended or not buffer:
            raise TtsError("Edge TTS returned no audio")
        self.last_used = time.monotonic()
        return bytes(buffer)

    async def close(self) -> None:
        try:
            await self.ws.close()
        except Exception:
            pass
        try:
            await self.session.close()
        except Exception:
            pass


async def _edge_connect(voice: str) -> _EdgeConn:
    try:
        import aiohttp
        from edge_tts.constants import SEC_MS_GEC_VERSION, WSS_HEADERS, WSS_URL
        from edge_tts.drm import DRM
        from edge_tts.network import SSL_CTX, ws_receive_timeout
        from edge_tts.protocol import connect_id, date_to_string
    except Exception as error:
        raise _EdgeUnsupported(str(error)) from error

    session = aiohttp.ClientSession(trust_env=True)

    async def open_socket():
        ws = await session.ws_connect(
            f"{WSS_URL}&ConnectionId={connect_id()}"
            f"&Sec-MS-GEC={DRM.generate_sec_ms_gec()}"
            f"&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}",
            compress=15,
            headers=DRM.headers_with_muid(WSS_HEADERS),
            ssl=SSL_CTX,
            **ws_receive_timeout(15),
        )
        await ws.send_str(
            f"X-Timestamp:{date_to_string()}\r\n"
            "Content-Type:application/json; charset=utf-8\r\n"
            "Path:speech.config\r\n\r\n"
            '{"context":{"synthesis":{"audio":{"metadataoptions":{'
            '"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"'
            "},"
            '"outputFormat":"audio-24khz-48kbitrate-mono-mp3"'
            "}}}}\r\n"
        )
        return ws

    try:
        ws = await asyncio.wait_for(open_socket(), timeout=EDGE_CONNECT_TIMEOUT)
    except BaseException:
        try:
            await session.close()
        except Exception:
            pass
        raise
    return _EdgeConn(session, ws, voice)


async def _close_stale_edge(voice: str) -> None:
    idle = _edge_pool.get(voice)
    if not idle:
        return
    now = time.monotonic()
    keep: list[_EdgeConn] = []
    for conn in idle:
        if conn.ws.closed or now - conn.last_used > EDGE_IDLE_TTL:
            await conn.close()
        else:
            keep.append(conn)
    if keep:
        _edge_pool[voice] = keep
    else:
        _edge_pool.pop(voice, None)


async def _pool_edge(voice: str, conn: _EdgeConn) -> None:
    if conn.ws.closed:
        await conn.close()
        return
    await _close_stale_edge(voice)
    idle = _edge_pool.setdefault(voice, [])
    if any(existing is conn for existing in idle):
        return
    if len(idle) >= EDGE_POOL_PER_VOICE:
        await conn.close()
        return
    conn.last_used = time.monotonic()
    idle.append(conn)


async def _get_edge_conn(voice: str) -> tuple[_EdgeConn, bool]:
    await _close_stale_edge(voice)
    idle = _edge_pool.get(voice)
    if idle:
        return idle.pop(), True
    task = _edge_connecting.get(voice)
    if task is None or task.done():
        task = asyncio.create_task(_edge_connect(voice))
        _edge_connecting[voice] = task
    try:
        return await asyncio.shield(task), False
    finally:
        if task.done() and _edge_connecting.get(voice) is task:
            _edge_connecting.pop(voice, None)


async def _edge_turn(conn: _EdgeConn, text: str) -> bytes:
    async with conn.lock:
        if conn.ws.closed or time.monotonic() - conn.last_used > EDGE_IDLE_TTL:
            raise TtsError("Edge TTS connection expired")
        return await asyncio.wait_for(conn.synthesize(text), timeout=EDGE_TIMEOUT)


async def _edge_pooled(text: str, voice: str) -> bytes:
    conn, reused = await _get_edge_conn(voice)
    started = time.monotonic()
    try:
        try:
            audio = await _edge_turn(conn, text)
        except Exception:
            await conn.close()
            # Only a reused link that died immediately is worth reconnecting once;
            # a stalled link should hand over to the next provider right away.
            if not reused or time.monotonic() - started > 2.0:
                raise
            conn = await _edge_connect(voice)
            audio = await _edge_turn(conn, text)
    except Exception:
        await conn.close()
        raise
    await _pool_edge(voice, conn)
    return audio


async def _edge_warm(voice: str) -> None:
    await _close_stale_edge(voice)
    if _edge_pool.get(voice):
        return
    task = _edge_connecting.get(voice)
    if task is not None and not task.done():
        return
    task = asyncio.create_task(_edge_connect(voice))
    _edge_connecting[voice] = task
    try:
        conn = await task
        await _pool_edge(voice, conn)
    except Exception as error:
        logger.info("Edge TTS warmup skipped for %s: %s", voice, error)
    finally:
        if task.done() and _edge_connecting.get(voice) is task:
            _edge_connecting.pop(voice, None)


async def warm_voice(lang: str, voice_gender: str = DEFAULT_VOICE_GENDER) -> None:
    try:
        canonical = canonical_lang(lang)
        gender = normalize_gender(voice_gender)
        native, _ = _plans(canonical, gender)
        if not native:
            return
        provider, voice = native[0]
        if provider != "edge":
            return
        await _edge_warm(voice)
    except Exception as error:
        logger.info("Voice warmup skipped for %s: %s", lang, error)


async def _edge_tts(text: str, voice: str) -> tuple[bytes, str, str]:
    try:
        audio = await _edge_pooled(text, voice)
        return audio, "audio/mpeg", voice
    except _EdgeUnsupported:
        pass
    except TtsError:
        raise
    except Exception as error:
        raise TtsError(f"Edge TTS failed: {type(error).__name__}") from error

    try:
        import edge_tts
    except Exception as error:
        raise TtsError("edge-tts is not installed") from error

    async def collect() -> bytes:
        communicate = edge_tts.Communicate(text, voice)
        buffer = bytearray()
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                buffer.extend(chunk["data"])
        return bytes(buffer)

    try:
        audio = await asyncio.wait_for(collect(), timeout=EDGE_TIMEOUT)
    except Exception as error:
        raise TtsError(f"Edge TTS failed: {type(error).__name__}") from error
    if not audio:
        raise TtsError("Edge TTS returned no audio")
    return audio, "audio/mpeg", voice


def _pcm_to_wav(audio: bytes, mime: str) -> tuple[bytes, str]:
    """Wrap raw 16-bit PCM from Gemini TTS in a WAV container browsers can decode."""
    lowered = (mime or "").lower()
    if "wav" in lowered or ("l16" not in lowered and "pcm" not in lowered):
        return audio, mime or "audio/wav"
    rate_match = re.search(r"rate=([0-9]+)", lowered)
    channels_match = re.search(r"channels=([0-9]+)", lowered)
    rate = int(rate_match.group(1)) if rate_match else 24000
    channels = int(channels_match.group(1)) if channels_match else 1
    channels = max(1, min(channels, 2))
    frame_width = channels * 2
    if len(audio) % frame_width:
        audio = audio[: len(audio) - (len(audio) % frame_width)]
    if not audio:
        raise TtsError("Gemini TTS returned empty audio")
    header = bytearray()
    header.extend(b"RIFF")
    header.extend((36 + len(audio)).to_bytes(4, "little"))
    header.extend(b"WAVEfmt ")
    header.extend((16).to_bytes(4, "little"))
    header.extend((1).to_bytes(2, "little"))
    header.extend(channels.to_bytes(2, "little"))
    header.extend(rate.to_bytes(4, "little"))
    header.extend((rate * frame_width).to_bytes(4, "little"))
    header.extend(frame_width.to_bytes(2, "little"))
    header.extend((16).to_bytes(2, "little"))
    header.extend(b"data")
    header.extend(len(audio).to_bytes(4, "little"))
    return bytes(header) + audio, "audio/wav"


async def _gemini_tts_model(
    model: str, text: str, gender: str = DEFAULT_VOICE_GENDER, timeout: float = GEMINI_TTS_TIMEOUT
) -> tuple[bytes, str, str]:
    voice_name = GEMINI_VOICES.get(normalize_gender(gender), GEMINI_VOICES[DEFAULT_VOICE_GENDER])
    # Send only the target-language text. Any instruction sentence written in English can be
    # read aloud first by the TTS model, which adds an unwanted English lead-in.
    payload = {
        "contents": [{"role": "user", "parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    try:
        client = _http()
        response = await client.post(url, params={"key": GEMINI_API_KEY}, json=payload, timeout=timeout)
    except Exception as error:
        _gemini_model_down_until[model] = time.monotonic() + 20
        raise TtsError(f"Gemini TTS failed: {type(error).__name__}") from error
    if response.status_code == 429:
        detail = ""
        try:
            detail = str(response.json().get("error", {}).get("message", ""))
        except Exception:
            detail = response.text[:500]
        # Daily free-tier quotas reset much later than per-minute limits.
        if re.search(r"per[_ ]day|daily|per-day", detail, re.I):
            cooldown = 1800
        elif re.search(r"per[_ ]minute|per-minute|rpm", detail, re.I):
            cooldown = 65
        else:
            cooldown = 120
        _gemini_model_down_until[model] = time.monotonic() + cooldown
        raise TtsError("Gemini TTS quota reached")
    if response.status_code != 200:
        _gemini_model_down_until[model] = time.monotonic() + (1800 if response.status_code in (400, 404) else 60)
        raise TtsError(f"Gemini TTS returned {response.status_code}")
    try:
        data = response.json()
        parts = data["candidates"][0]["content"]["parts"]
    except Exception as error:
        raise TtsError("Gemini TTS returned an unexpected response") from error
    for part in parts:
        inline = part.get("inlineData") or part.get("inline_data")
        if inline and inline.get("data"):
            try:
                audio = base64.b64decode(inline["data"])
            except Exception:
                continue
            mime = inline.get("mimeType") or inline.get("mime_type") or "audio/wav"
            if audio:
                audio, mime = _pcm_to_wav(audio, mime)
                return audio, mime, f"gemini:{model}:{voice_name}"
    raise TtsError("Gemini TTS returned no audio")


async def _gemini_tts(text: str, lang: str, gender: str = DEFAULT_VOICE_GENDER) -> tuple[bytes, str, str]:
    if not GEMINI_API_KEY:
        raise TtsError("GEMINI_API_KEY is not configured")
    now = time.monotonic()
    deadline = now + GEMINI_TTS_TOTAL_TIMEOUT
    errors: list[str] = []
    for model in GEMINI_TTS_MODELS:
        if now < _gemini_model_down_until.get(model, 0.0):
            continue
        remaining = deadline - time.monotonic()
        if remaining <= 0.5:
            break
        try:
            return await _gemini_tts_model(model, text, gender, min(GEMINI_TTS_TIMEOUT, remaining))
        except TtsError as error:
            errors.append(f"{model}: {error}")
    raise TtsError("Gemini TTS quota reached" if errors or _gemini_model_down_until else "Gemini TTS unavailable")


def _edge_voice(canonical: str, gender: str) -> Optional[str]:
    pair = EDGE_VOICES.get(canonical)
    if not pair:
        base = canonical.split("-")[0].lower()
        pair = EDGE_VOICES.get(CANONICAL.get(base, ""))
    if not pair:
        return None
    return pair.get(gender) or pair.get(DEFAULT_VOICE_GENDER) or next(iter(pair.values()), None)


def _plans(lang: str, gender: str = DEFAULT_VOICE_GENDER) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """Return (native providers, fallback providers) for a language and voice gender."""
    canonical = canonical_lang(lang)
    base = canonical.split("-")[0].lower()
    gender = normalize_gender(gender)
    native: list[tuple[str, str]] = []
    fallback: list[tuple[str, str]] = []
    google_code = GOOGLE_LANGS.get(base)
    edge_voice = _edge_voice(canonical, gender)
    gemini_ok = bool(GEMINI_API_KEY)

    if canonical == "ps-AF":
        # Pashto has native neural voices — never replace them with Urdu or another language.
        if edge_voice:
            native.append(("edge", edge_voice))
        if gemini_ok:
            native.append(("gemini", gender))
        return native, fallback

    # Natural neural voices always come first; robotic fallbacks are used only if neural fails.
    if edge_voice:
        native.append(("edge", edge_voice))
    if gemini_ok:
        native.append(("gemini", gender))
    if google_code:
        if native:
            fallback.append(("google", google_code))
        else:
            native.append(("google", google_code))

    # Last resort for the few languages with no other native provider: read the
    # target-language text with the closest same-script neural voice.
    if canonical in SCRIPT_FALLBACK_LANGS:
        script_voice = _edge_voice("ur-PK", gender)
        if script_voice:
            fallback.append(("script", script_voice))

    return native, fallback


async def _run_provider(
    provider: str, voice: str, text: str, canonical: str, gender: str
) -> tuple[bytes, str, str]:
    if provider == "google":
        return await _google_tts(text, voice)
    if provider == "edge":
        return await _edge_tts(text, voice)
    if provider == "gemini":
        return await _gemini_tts(text, canonical, gender)
    if provider == "script":
        return await _edge_tts(text, voice)
    raise TtsError(f"Unknown TTS provider: {provider}")


async def synthesize(text: str, lang: str, voice_gender: str = DEFAULT_VOICE_GENDER) -> dict:
    cleaned = clean_tts_text(text)
    if not cleaned:
        raise TtsError("No text to speak")
    canonical = canonical_lang(lang)
    gender = normalize_gender(voice_gender)
    key = (canonical, gender, cleaned)
    cached = _cache.get(key)
    if cached is not None:
        _cache.move_to_end(key)
        return dict(cached)

    native, fallback = _plans(canonical, gender)
    errors: list[str] = []
    result: Optional[dict] = None

    def store(audio: tuple[bytes, str, str], provider: str) -> dict:
        raw_audio, mime, used_voice = audio
        return {
            "audio": base64.b64encode(raw_audio).decode("ascii"),
            "mime": mime,
            "provider": provider,
            "voice": used_voice,
            "gender": gender,
            "lang": canonical,
        }

    for provider, voice in native + fallback:
        try:
            audio = await _run_provider(provider, voice, cleaned, canonical, gender)
            result = store(audio, provider)
            break
        except Exception as error:  # a provider failure must never crash the pipeline
            errors.append(f"{provider}: {error}")
            logger.info("TTS provider %s failed for %s: %s", provider, canonical, error)

    if result is None:
        raise TtsError("No voice could speak this sentence right now" + (f" ({'; '.join(errors)})" if errors else ""))

    _cache[key] = result
    while len(_cache) > CACHE_LIMIT:
        _cache.popitem(last=False)
    return dict(result)


async def warmup() -> None:
    """Pre-open a neural TTS connection so the first live sentence is fast."""
    await warm_voice("ur-PK")


async def attach_audio(payload: dict, text: str, lang: str, voice_gender: str = DEFAULT_VOICE_GENDER) -> dict:
    try:
        audio = await synthesize(text, lang, voice_gender)
    except Exception as error:
        logger.info("Audio unavailable for %s: %s", canonical_lang(lang), error)
        return payload
    payload.update(
        {
            "audio": audio["audio"],
            "audio_mime": audio["mime"],
            "audio_provider": audio["provider"],
            "audio_voice": audio["voice"],
            "audio_gender": audio["gender"],
            "audio_lang": audio["lang"],
        }
    )
    return payload


def _authorize(authorization: Optional[str] = Header(default=None)) -> bool:
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if token and (user_from_token(token) or teacher_from_token(token) or admin_from_token(token)):
        return True
    raise HTTPException(401, "Sign in to use spoken translation.")


class TtsBody(BaseModel):
    text: str
    lang: str = "en-US"
    voice_gender: str = DEFAULT_VOICE_GENDER


@router.post("/tts")
async def tts_endpoint(body: TtsBody, _: bool = Depends(_authorize)):
    text = clean_tts_text(body.text)
    if not text:
        raise HTTPException(400, "No text to speak.")
    try:
        return await synthesize(text, body.lang, body.voice_gender)
    except TtsError as error:
        raise HTTPException(503, str(error))
