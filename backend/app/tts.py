import asyncio
import base64
import logging
import re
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

EDGE_VOICES = {
    "ur-PK": "ur-PK-UzmaNeural",
    "hi-IN": "hi-IN-SwaraNeural",
    "ar-SA": "ar-SA-ZariyahNeural",
    "bn-IN": "bn-IN-TanishaaNeural",
    "fa-IR": "fa-IR-DilaraNeural",
    "tr-TR": "tr-TR-EmelNeural",
    "id-ID": "id-ID-GadisNeural",
    "en-US": "en-US-AvaMultilingualNeural",
    "en-GB": "en-GB-SoniaNeural",
    "fr-FR": "fr-FR-YvetteNeural",
    "es-ES": "es-ES-XimenaNeural",
    "ps-AF": "ps-AF-GulNawazNeural",
    "ne-NP": "ne-NP-HemkalaNeural",
    "ta-IN": "ta-IN-PallaviNeural",
    "sw-KE": "sw-KE-ZuriNeural",
    "de-DE": "de-DE-TanjaNeural",
    "ja-JP": "ja-JP-NanamiNeural",
    "pt-BR": "pt-BR-FranciscaNeural",
    "ru-RU": "ru-RU-SvetlanaNeural",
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

# Languages without a dedicated neural voice fall back to a close script relative.
RELATED_VOICE = {
    "sd-PK": "ur-PK-UzmaNeural",
    "skr-PK": "ur-PK-AsadNeural",
    "bal-PK": "ur-PK-AsadNeural",
    "ks-IN": "ur-PK-UzmaNeural",
    "ckb-IQ": "fa-IR-DilaraNeural",
    "ps-AF": "ur-PK-AsadNeural",
}

RELATED_GOOGLE = {
    "sd-PK": "ur",
    "skr-PK": "ur",
    "bal-PK": "ur",
    "ks-IN": "ur",
    "ps-AF": "ur",
}

GEMINI_TTS_MODEL = "gemini-3.8-flash-lite-tts"
GEMINI_TTS_TIMEOUT = 15.0
GOOGLE_TIMEOUT = 5.0
EDGE_TIMEOUT = 9.0
CACHE_LIMIT = 200

_cache: "OrderedDict[tuple, dict]" = OrderedDict()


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
        async with httpx.AsyncClient(timeout=GOOGLE_TIMEOUT, follow_redirects=True) as client:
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


async def _edge_tts(text: str, voice: str) -> tuple[bytes, str, str]:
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


async def _gemini_tts(text: str, lang: str) -> tuple[bytes, str, str]:
    if not GEMINI_API_KEY:
        raise TtsError("GEMINI_API_KEY is not configured")
    base = _base(lang)
    language_name = LANGUAGE_NAMES.get(base, base)
    prompt = (
        f"Read the following {language_name} text aloud with clear, natural pronunciation. "
        f"Speak only the text, do not add anything.\n\n{text}"
    )
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Kore"}}},
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_TTS_MODEL}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=GEMINI_TTS_TIMEOUT) as client:
            response = await client.post(url, params={"key": GEMINI_API_KEY}, json=payload)
    except Exception as error:
        raise TtsError(f"Gemini TTS failed: {type(error).__name__}") from error
    if response.status_code == 429:
        raise TtsError("Gemini TTS quota reached")
    if response.status_code != 200:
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
                return audio, mime, f"gemini:{GEMINI_TTS_MODEL}"
    raise TtsError("Gemini TTS returned no audio")


def _plan(lang: str) -> list[tuple[str, str]]:
    canonical = canonical_lang(lang)
    base = canonical.split("-")[0].lower()
    steps: list[tuple[str, str]] = []
    google_supported = base in GOOGLE_LANGS
    edge_voice = EDGE_VOICES.get(canonical) or EDGE_VOICES.get(CANONICAL.get(base, ""))
    related = RELATED_VOICE.get(canonical) or RELATED_VOICE.get(CANONICAL.get(base, ""))

    if google_supported:
        steps.append(("google", GOOGLE_LANGS[base]))
        if edge_voice:
            steps.append(("edge", edge_voice))
        steps.append(("gemini", "kore"))
    elif canonical == "ps-AF":
        steps.append(("gemini", "kore"))
        if edge_voice:
            steps.append(("edge", edge_voice))
        if canonical in RELATED_GOOGLE:
            steps.append(("google", RELATED_GOOGLE[canonical]))
        if related:
            steps.append(("edge", related))
    elif canonical == "fa-IR":
        if edge_voice:
            steps.append(("edge", edge_voice))
        steps.append(("gemini", "kore"))
        if related:
            steps.append(("edge", related))
    else:
        # Rare locales without Edge/Google voices (Sindhi, Saraiki, Balochi, Kashmiri, Sorani).
        steps.append(("gemini", "kore"))
        if canonical in RELATED_GOOGLE:
            steps.append(("google", RELATED_GOOGLE[canonical]))
        if related:
            steps.append(("edge", related))
        if edge_voice:
            steps.append(("edge", edge_voice))
    return steps


async def synthesize(text: str, lang: str) -> dict:
    cleaned = clean_tts_text(text)
    if not cleaned:
        raise TtsError("No text to speak")
    canonical = canonical_lang(lang)
    key = (canonical, cleaned)
    cached = _cache.get(key)
    if cached is not None:
        _cache.move_to_end(key)
        return dict(cached)

    errors: list[str] = []
    result: Optional[dict] = None
    for provider, voice in _plan(canonical):
        try:
            if provider == "google":
                audio, mime, used_voice = await _google_tts(cleaned, voice)
            elif provider == "edge":
                audio, mime, used_voice = await _edge_tts(cleaned, voice)
            elif provider == "gemini":
                audio, mime, used_voice = await _gemini_tts(cleaned, canonical)
            else:
                continue
            result = {
                "audio": base64.b64encode(audio).decode("ascii"),
                "mime": mime,
                "provider": provider,
                "voice": used_voice,
                "lang": canonical,
            }
            break
        except TtsError as error:
            errors.append(f"{provider}: {error}")
            logger.info("TTS provider %s failed for %s: %s", provider, canonical, error)
        except Exception as error:  # a provider failure must never crash the pipeline
            errors.append(f"{provider}: {type(error).__name__}")
            logger.exception("Unexpected TTS failure (%s, %s)", provider, canonical)

    if result is None:
        raise TtsError("No voice could speak this sentence right now" + (f" ({'; '.join(errors)})" if errors else ""))

    _cache[key] = result
    while len(_cache) > CACHE_LIMIT:
        _cache.popitem(last=False)
    return dict(result)


async def attach_audio(payload: dict, text: str, lang: str) -> dict:
    try:
        audio = await synthesize(text, lang)
    except Exception as error:
        logger.info("Audio unavailable for %s: %s", canonical_lang(lang), error)
        return payload
    payload.update(
        {
            "audio": audio["audio"],
            "audio_mime": audio["mime"],
            "audio_provider": audio["provider"],
            "audio_voice": audio["voice"],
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


@router.post("/tts")
async def tts_endpoint(body: TtsBody, _: bool = Depends(_authorize)):
    text = clean_tts_text(body.text)
    if not text:
        raise HTTPException(400, "No text to speak.")
    try:
        return await synthesize(text, body.lang)
    except TtsError as error:
        raise HTTPException(503, str(error))
