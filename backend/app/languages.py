from datetime import datetime, timezone

from . import gemini

# (code, name, native, speech, rtl). Seeded on first run; admins can add or remove entries afterwards.
DEFAULT_LANGUAGES = [
    ("ur-PK", "Urdu", "اردو", 1, 1),
    ("hi-IN", "Hindi", "हिन्दी", 1, 0),
    ("ar-SA", "Arabic", "العربية", 1, 1),
    ("bn-IN", "Bengali", "বাংলা", 1, 0),
    ("fa-IR", "Persian", "فارسی", 1, 1),
    ("tr-TR", "Turkish", "Türkçe", 1, 0),
    ("id-ID", "Indonesian", "Bahasa Indonesia", 1, 0),
    ("en-US", "English", "English", 1, 0),
    ("fr-FR", "French", "Français", 1, 0),
    ("es-ES", "Spanish", "Español", 1, 0),
    ("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", 1, 0),
    ("sd-PK", "Sindhi", "سنڌي", 1, 1),
    ("zh-CN", "Chinese", "中文", 0, 0),
    ("ps-AF", "Pashto", "پښتو", 1, 1),
    ("skr-PK", "Saraiki", "سرائیکی", 0, 1),
    ("bal-PK", "Balochi", "بلوچی", 0, 1),
    ("ks-IN", "Kashmiri", "کٲشُر", 0, 1),
    ("ckb-IQ", "Kurdish (Sorani)", "کوردی", 0, 1),
    ("ne-NP", "Nepali", "नेपाली", 1, 0),
    ("ta-IN", "Tamil", "தமிழ்", 1, 0),
    ("sw-KE", "Swahili", "Kiswahili", 1, 0),
    ("de-DE", "German", "Deutsch", 1, 0),
    ("ja-JP", "Japanese", "日本語", 1, 0),
    ("pt-BR", "Portuguese", "Português", 1, 0),
    ("ru-RU", "Russian", "Русский", 1, 0),
]


def _language_dict(row) -> dict:
    return {
        "code": row["code"],
        "name": row["name"],
        "native": row["native"],
        "speech": bool(row["speech"]),
        "rtl": bool(row["rtl"]),
    }


def seed_languages(conn) -> None:
    existing = conn.execute("SELECT COUNT(*) FROM languages").fetchone()[0]
    if existing:
        return
    now = datetime.now(timezone.utc).isoformat()
    for position, (code, name, native, speech, rtl) in enumerate(DEFAULT_LANGUAGES):
        conn.execute(
            "INSERT OR IGNORE INTO languages (code, name, native, speech, rtl, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (code, name, native, speech, rtl, position, now),
        )


def list_languages(conn) -> list[dict]:
    rows = conn.execute("SELECT * FROM languages ORDER BY position, code").fetchall()
    return [_language_dict(row) for row in rows]


def sync_gemini_languages(conn) -> None:
    rows = conn.execute("SELECT code, name FROM languages").fetchall()
    names: dict[str, str] = {}
    for row in rows:
        code = str(row["code"]).lower()
        names[code] = row["name"]
    for row in rows:
        prefix = str(row["code"]).lower().split("-")[0]
        names.setdefault(prefix, row["name"])
    gemini.set_custom_lang_names(names)
