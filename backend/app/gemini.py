import json
import re
from typing import Optional

import httpx

from .config import GEMINI_API_KEY, GEMINI_MODEL

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

# Tried in order when the configured model is overloaded or unavailable.
FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
REQUEST_TIMEOUT = 20

LANG_NAMES = {
    "ur": "Urdu", "ur-pk": "Urdu", "hi": "Hindi", "hi-in": "Hindi",
    "en": "English", "en-us": "English", "en-gb": "English",
    "ar": "Arabic", "ar-sa": "Arabic", "bn": "Bengali", "bn-in": "Bengali",
    "fa": "Persian", "fa-ir": "Persian", "tr": "Turkish", "tr-tr": "Turkish",
    "id": "Indonesian", "id-id": "Indonesian", "fr": "French", "fr-fr": "French",
    "es": "Spanish", "es-es": "Spanish", "zh": "Chinese", "zh-cn": "Chinese",
    "pa": "Punjabi", "pa-in": "Punjabi", "sd": "Sindhi", "sd-pk": "Sindhi",
    "ps": "Pashto", "ps-af": "Pashto",
}


class GeminiError(Exception):
    pass


def lang_name(code: str) -> str:
    return LANG_NAMES.get(code.lower(), code)


async def _generate(
    prompt: str,
    *,
    json_mode: bool = True,
    temperature: float = 0.3,
    max_output: int = 1024,
) -> str:
    if not GEMINI_API_KEY:
        raise GeminiError(
            "Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env and restart the server."
        )

    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_output,
        },
    }
    if json_mode:
        payload["generationConfig"]["responseMimeType"] = "application/json"

    models = [GEMINI_MODEL] + [m for m in FALLBACK_MODELS if m != GEMINI_MODEL]
    last_problem = ""
    for model in models:
        config = dict(payload["generationConfig"])
        if model.startswith("gemini-2.5"):
            config["thinkingConfig"] = {"thinkingBudget": 0}
        body = {**payload, "generationConfig": config}

        try:
            async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT) as client:
                response = await client.post(
                    API_URL.format(model=model),
                    params={"key": GEMINI_API_KEY},
                    json=body,
                )
                if response.status_code == 400 and "thinking" in response.text.lower():
                    config.pop("thinkingConfig", None)
                    response = await client.post(
                        API_URL.format(model=model),
                        params={"key": GEMINI_API_KEY},
                        json={**payload, "generationConfig": config},
                    )
        except httpx.TimeoutException:
            last_problem = f"{model} timed out"
            continue
        except httpx.HTTPError as error:
            raise GeminiError(f"Could not reach the Gemini API: {error}") from error

        if response.status_code == 200:
            try:
                parts = response.json()["candidates"][0]["content"]["parts"]
                return "".join(part.get("text", "") for part in parts)
            except (KeyError, IndexError, TypeError):
                raise GeminiError("Gemini returned an unexpected response.")

        detail = ""
        try:
            detail = response.json().get("error", {}).get("message", "")
        except Exception:
            detail = response.text[:300]

        if response.status_code in (404, 429, 500, 503):
            last_problem = f"{model}: {detail or response.status_code}"
            continue
        raise GeminiError(f"Gemini API error ({response.status_code}): {detail or 'request failed'}")

    raise GeminiError(f"Gemini is busy right now ({last_problem}). Please try again in a moment.")


def _parse_json(text: str) -> dict:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


async def translate_and_explain(
    text: str,
    source_lang: str,
    target_lang: str,
    context: Optional[list[str]] = None,
) -> dict:
    src = lang_name(source_lang)
    tgt = lang_name(target_lang)
    context_text = "\n".join(context[-4:]) if context else "(none yet)"

    prompt = f"""You are EchoCare AI, an educational assistant for students attending lectures in a language they struggle with.

A student is listening to a lecture in {src}. For each segment you receive:
1. "translation": a faithful, natural {tgt} translation. Keep names, numbers and technical terms accurate (the original term may appear in parentheses). Do not add content.
2. "explanation": one or two short, simple sentences in {tgt} that explain what the speaker means so a beginner student understands. If the segment is only a filler sound or greeting, return an empty string.

Recent context (already translated, most recent last):
{context_text}

New segment in {src}:
"{text}"

Respond ONLY with JSON in this exact shape: {{"translation": "...", "explanation": "..."}}"""

    raw = await _generate(prompt, json_mode=True, temperature=0.2, max_output=800)
    data = _parse_json(raw)
    translation = str(data.get("translation") or "").strip()
    explanation = str(data.get("explanation") or "").strip()
    if not translation:
        # Model returned plain text instead of JSON — use it as the translation.
        fallback = re.sub(r"```\w*", "", raw).strip()
        translation = fallback if fallback and len(fallback) < 2000 else "(translation unavailable)"
    return {"translation": translation, "explanation": explanation}


async def generate_notes(segments: list[tuple[str, str]], source_lang: str, target_lang: str) -> dict:
    src = lang_name(source_lang)
    tgt = lang_name(target_lang)
    transcript = "\n".join(
        f"{i + 1}. [{src}] {original}\n   [{tgt}] {translation}"
        for i, (original, translation) in enumerate(segments)
    )
    if len(transcript) > 24_000:
        transcript = transcript[:24_000] + "\n… (truncated)"

    prompt = f"""You are EchoCare AI. A student recorded a lecture that was spoken in {src} and translated to {tgt}.
Below is the bilingual transcript. Build study material for the student.

Transcript:
{transcript}

Respond ONLY with JSON:
{{
  "summary": "A clear 3-5 sentence summary in {tgt}.",
  "notes": "Study notes in {tgt} formatted as Markdown. Use '## Key points' followed by short bullet lines, and add '## Definitions' or '## Examples' only when the lecture contains them. Keep every bullet under 25 words."
}}"""

    raw = await _generate(prompt, json_mode=True, temperature=0.4, max_output=2048)
    data = _parse_json(raw)
    summary = str(data.get("summary") or "").strip()
    notes = str(data.get("notes") or "").strip()
    if not summary and not notes:
        fallback = re.sub(r"```\w*", "", raw).strip()
        summary = fallback[:1200]
        notes = ""
    return {"summary": summary, "notes": notes}