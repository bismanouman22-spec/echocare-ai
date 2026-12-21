import hashlib
import hmac
import os
import time
from typing import Optional

import jwt
from fastapi import Header, HTTPException

from .config import ADMIN_ACCOUNTS, SECRET_KEY
from .db import get_conn

TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 30
ADMIN_TOKEN_LIFETIME_SECONDS = 60 * 60 * 12


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120_000)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        salt = bytes.fromhex(salt_hex)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120_000)
    return hmac.compare_digest(digest.hex(), digest_hex)


def create_token(user_id: int) -> str:
    payload = {"sub": str(user_id), "exp": int(time.time()) + TOKEN_LIFETIME_SECONDS}
    return jwt.encode(payload, SECRET_KEY, algorithm="HS256")


def user_from_token(token: str) -> Optional[dict]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        if payload.get("role") == "admin":
            return None
        user_id = int(payload["sub"])
    except Exception:
        return None
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    finally:
        conn.close()
    return dict(row) if row else None


def create_admin_token(email: str, name: str = "", is_primary: bool = False) -> str:
    email = email.strip().lower()
    payload = {
        "sub": "admin" if is_primary else f"admin:{email}",
        "role": "admin",
        "email": email,
        "name": name,
        "is_primary": bool(is_primary),
        "exp": int(time.time()) + ADMIN_TOKEN_LIFETIME_SECONDS,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm="HS256")


def admin_from_token(token: str) -> Optional[dict]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
    except Exception:
        return None
    if payload.get("role") != "admin":
        return None
    email = str(payload.get("email") or "").strip().lower()
    sub = str(payload.get("sub") or "")
    account = next((item for item in ADMIN_ACCOUNTS if item["email"] == email), None)
    if account is not None:
        expected_sub = "admin" if account["is_primary"] else f"admin:{account['email']}"
        if sub != expected_sub:
            return None
        return {
            "id": None,
            "email": account["email"],
            "name": account["name"],
            "role": "admin",
            "is_primary": account["is_primary"],
        }
    if sub != f"admin:{email}":
        return None
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM admins WHERE email = ?", (email,)).fetchone()
    finally:
        conn.close()
    if row is None:
        return None
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "role": "admin",
        "is_primary": False,
    }


async def current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = user_from_token(authorization[7:].strip())
    if not user:
        raise HTTPException(status_code=401, detail="Session expired — please sign in again")
    return user


async def current_admin(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin authentication required")
    admin = admin_from_token(authorization[7:].strip())
    if not admin:
        raise HTTPException(status_code=401, detail="Admin session expired — please sign in again")
    return admin