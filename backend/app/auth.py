import hashlib
import hmac
import os
import time
from datetime import datetime, timezone
from typing import Optional

import jwt
from fastapi import Depends, Header, HTTPException

from .config import ADMIN_ACCOUNTS, SECRET_KEY
from .db import get_conn

TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 30
ADMIN_TOKEN_LIFETIME_SECONDS = 60 * 60 * 12
TEACHER_TOKEN_LIFETIME_SECONDS = 60 * 60 * 12
ADMIN_ROLES = ("admin", "super_admin")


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
        if payload.get("role") in ("admin", "teacher"):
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


def create_admin_token(email: str, name: str = "", is_primary: bool = False, admin_role: str = "admin") -> str:
    email = email.strip().lower()
    payload = {
        "sub": "admin" if is_primary else f"admin:{email}",
        "role": "admin",
        "admin_role": admin_role,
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
            "role": account.get("role", "super_admin"),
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
    role = row["role"] if "role" in row.keys() and row["role"] in ADMIN_ROLES else "admin"
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "role": role,
        "is_primary": False,
    }


def create_teacher_token(teacher_id: int, token_version: int = 1) -> str:
    now = int(time.time())
    payload = {
        "sub": str(teacher_id),
        "role": "teacher",
        "tv": int(token_version),
        "iat": now,
        "exp": now + TEACHER_TOKEN_LIFETIME_SECONDS,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm="HS256")


def teacher_from_token(token: str) -> Optional[dict]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        if payload.get("role") != "teacher":
            return None
        teacher_id = int(payload["sub"])
        token_version = int(payload.get("tv", 0))
        issued_at = int(payload.get("iat", 0))
    except Exception:
        return None
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (teacher_id,)).fetchone()
    finally:
        conn.close()
    if row is None or not row["is_active"]:
        return None
    if int(row["token_version"]) != token_version:
        return None
    account = dict(row)
    account["token_issued_at"] = issued_at
    account["token_expires_at"] = issued_at + TEACHER_TOKEN_LIFETIME_SECONDS
    return account


def _admin_teacher_workspace(admin: dict, token: str) -> Optional[dict]:
    """Map an admin account to a teacher workspace so admins can use every teacher-panel feature."""
    email = str(admin.get("email") or "").strip().lower()
    if not email:
        return None
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_accounts WHERE email = ?", (email,)).fetchone()
        if row is None:
            now = datetime.now(timezone.utc).isoformat()
            cursor = conn.execute(
                """INSERT INTO teacher_accounts
                   (name, email, password_hash, school, phone, is_active, token_version, must_change_password, created_by, created_at, updated_at)
                   VALUES (?, ?, ?, '', '', 1, 1, 0, ?, ?, ?)""",
                (
                    admin.get("name") or "Administrator",
                    email,
                    hash_password(os.urandom(24).hex()),
                    "admin" if admin.get("role") != "super_admin" else "super_admin",
                    now,
                    now,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (cursor.lastrowid,)).fetchone()
        elif not row["is_active"]:
            now = datetime.now(timezone.utc).isoformat()
            conn.execute("UPDATE teacher_accounts SET is_active = 1, updated_at = ? WHERE id = ?", (now, row["id"]))
            conn.commit()
            row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (row["id"],)).fetchone()
    finally:
        conn.close()
    if row is None:
        return None
    account = dict(row)
    account["via_admin"] = True
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        expires = int(payload.get("exp") or 0)
    except Exception:
        expires = 0
    if expires:
        account["token_expires_at"] = expires
        account["token_issued_at"] = expires - ADMIN_TOKEN_LIFETIME_SECONDS
    return account


async def current_teacher(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Teacher authentication required")
    token = authorization[7:].strip()
    teacher = teacher_from_token(token)
    if teacher:
        return teacher
    admin = admin_from_token(token)
    if admin:
        workspace = _admin_teacher_workspace(admin, token)
        if workspace:
            return workspace
    raise HTTPException(status_code=401, detail="Teacher session expired — please sign in again")


async def current_classroom_principal(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization[7:].strip()
    user = user_from_token(token)
    if user:
        return {"kind": "user", "id": user["id"], "email": user["email"], "name": user["name"]}
    admin = admin_from_token(token)
    if admin:
        return {"kind": "admin", "id": admin.get("id"), "email": admin["email"], "name": admin["name"]}
    teacher = teacher_from_token(token)
    if teacher:
        return {"kind": "teacher", "id": teacher["id"], "email": teacher["email"], "name": teacher["name"]}
    raise HTTPException(status_code=401, detail="Session expired — please sign in again")


async def current_student_or_admin(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization[7:].strip()
    user = user_from_token(token)
    if user:
        return {"kind": "user", "email": user["email"], "name": user["name"]}
    admin = admin_from_token(token)
    if admin:
        return {"kind": "admin", "email": admin["email"], "name": admin["name"], "role": admin.get("role", "admin")}
    raise HTTPException(status_code=401, detail="Session expired — please sign in again")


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


async def current_super_admin(admin: dict = Depends(current_admin)) -> dict:
    if admin.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Only super admins can perform this action")
    return admin