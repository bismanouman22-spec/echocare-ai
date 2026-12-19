import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./echocare.db").strip()
SECRET_KEY = os.getenv("SECRET_KEY", "").strip()

if not SECRET_KEY:
    # Dev fallback: stable per install so tokens survive restarts.
    key_file = BASE_DIR / ".secret_key"
    if key_file.exists():
        SECRET_KEY = key_file.read_text(encoding="utf-8").strip()
    if not SECRET_KEY:
        SECRET_KEY = secrets.token_urlsafe(48)
        key_file.write_text(SECRET_KEY, encoding="utf-8")

_DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# Extra allowed origins for production, comma-separated in FRONTEND_ORIGINS
# e.g. FRONTEND_ORIGINS=https://echocare.vercel.app
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
MAX_UPLOAD_BYTES = 20 * 1024 * 1024

FRONTEND_ORIGINS = _DEFAULT_ORIGINS + [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if origin.strip() and origin.strip() not in _DEFAULT_ORIGINS
]


def database_path() -> Path:
    if DATABASE_URL.startswith("sqlite:///"):
        raw = DATABASE_URL[len("sqlite:///"):]
        path = Path(raw)
        if not path.is_absolute():
            path = BASE_DIR / path
        return path
    return BASE_DIR / "echocare.db"