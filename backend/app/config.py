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

# Strict admin allowlist: only the accounts configured here can sign in to the admin console.
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@echocare.ai").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "").strip()
ADMIN_NAME = os.getenv("ADMIN_NAME", "Administrator").strip() or "Administrator"

ADMIN_EMAIL_2 = os.getenv("ADMIN_EMAIL_2", "").strip().lower()
ADMIN_PASSWORD_2 = os.getenv("ADMIN_PASSWORD_2", "").strip()
ADMIN_NAME_2 = os.getenv("ADMIN_NAME_2", "Administrator").strip() or "Administrator"


def _build_admin_accounts() -> list[dict]:
    accounts: list[dict] = []
    if ADMIN_EMAIL and ADMIN_PASSWORD:
        accounts.append(
            {"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD, "name": ADMIN_NAME, "is_primary": True, "role": "super_admin"}
        )
    if ADMIN_EMAIL_2 and ADMIN_PASSWORD_2 and ADMIN_EMAIL_2 != ADMIN_EMAIL:
        accounts.append(
            {"email": ADMIN_EMAIL_2, "password": ADMIN_PASSWORD_2, "name": ADMIN_NAME_2, "is_primary": False, "role": "super_admin"}
        )
    return accounts


ADMIN_ACCOUNTS = _build_admin_accounts()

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

# Optional Gmail SMTP for teacher enrollment invites. When unset, the teacher
# panel falls back to opening a prefilled Gmail compose window.
GMAIL_SMTP_USER = os.getenv("GMAIL_SMTP_USER", "").strip()
GMAIL_SMTP_APP_PASSWORD = os.getenv("GMAIL_SMTP_APP_PASSWORD", "").strip()
GMAIL_FROM_NAME = os.getenv("GMAIL_FROM_NAME", "EchoCare AI Teachers").strip() or "EchoCare AI Teachers"
PUBLIC_APP_URL = os.getenv("PUBLIC_APP_URL", "").strip().rstrip("/")


def database_path() -> Path:
    if DATABASE_URL.startswith("sqlite:///"):
        raw = DATABASE_URL[len("sqlite:///"):]
        path = Path(raw)
        if not path.is_absolute():
            path = BASE_DIR / path
        return path
    return BASE_DIR / "echocare.db"