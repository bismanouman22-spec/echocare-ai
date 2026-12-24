import asyncio
import hmac
import io
import json
import random
import re
import secrets
import smtplib
import sqlite3
import zipfile
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Optional
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from .auth import (
    create_teacher_token,
    create_token,
    current_admin,
    current_teacher,
    current_user,
    hash_password,
    verify_password,
)
from .config import (
    GMAIL_FROM_NAME,
    GMAIL_SMTP_APP_PASSWORD,
    GMAIL_SMTP_USER,
    PUBLIC_APP_URL,
)
from .db import get_conn

router = APIRouter(prefix="/api")

LOGIN_WINDOW_MINUTES = 15
MAX_FAILED_LOGINS = 5
INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
GMAIL_DOMAINS = {"gmail.com", "googlemail.com"}
EMAIL_RE = re.compile(r"^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$", re.IGNORECASE)
SUBJECT_COLORS = {"violet", "sky", "emerald", "amber", "rose", "cyan", "indigo", "orange", "slate"}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_dt(value: str) -> Optional[datetime]:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def clean_text(value: str, limit: int) -> str:
    return re.sub(r"\s+", " ", value or "").strip()[:limit]


def normalize_email(value: str) -> str:
    return (value or "").strip().lower()


def valid_email(email: str) -> bool:
    return bool(EMAIL_RE.match(email)) and len(email) <= 254


def gmail_problem(email: str) -> Optional[str]:
    if not valid_email(email):
        return "Enter a valid email address."
    domain = email.rsplit("@", 1)[-1]
    if domain not in GMAIL_DOMAINS:
        return "Students must be enrolled with a Gmail address (@gmail.com)."
    return None


def name_from_email(email: str) -> str:
    local = email.split("@", 1)[0]
    words = [piece for piece in re.split(r"[._\-+0-9]+", local) if piece]
    if not words:
        return "Student"
    return " ".join(word.capitalize() for word in words)[:80]


def password_problem(password: str) -> Optional[str]:
    if len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 200:
        return "Password is too long."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must include at least one letter and one number."
    return None


def generate_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(8))


def unique_invite_code(conn) -> str:
    for _ in range(20):
        code = generate_invite_code()
        exists = conn.execute("SELECT 1 FROM teacher_students WHERE invite_code = ?", (code,)).fetchone()
        if not exists:
            return code
    raise HTTPException(500, "Could not generate an enrollment code. Please try again.")


def teacher_public(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "school": row["school"] or "",
        "phone": row["phone"] or "",
        "is_active": bool(row["is_active"]),
        "must_change_password": bool(row["must_change_password"]),
        "last_login_at": row["last_login_at"],
        "created_at": row["created_at"],
    }


def log_login_event(conn, teacher_id: Optional[int], email: str, request: Request, success: bool, reason: str = "") -> None:
    ip = request.client.host if request.client else ""
    agent = (request.headers.get("user-agent") or "")[:300]
    conn.execute(
        "INSERT INTO teacher_login_events (teacher_id, email, ip, user_agent, success, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (teacher_id, normalize_email(email), ip, agent, 1 if success else 0, reason[:60], now_iso()),
    )


def recent_failures(conn, email: str) -> list:
    window_start = (datetime.now(timezone.utc) - timedelta(minutes=LOGIN_WINDOW_MINUTES)).isoformat()
    last_success = conn.execute(
        "SELECT created_at FROM teacher_login_events WHERE email = ? AND success = 1 ORDER BY created_at DESC, id DESC LIMIT 1",
        (email,),
    ).fetchone()
    cutoff = window_start
    if last_success and last_success["created_at"] > cutoff:
        cutoff = last_success["created_at"]
    return conn.execute(
        "SELECT created_at FROM teacher_login_events WHERE email = ? AND success = 0 AND created_at > ? ORDER BY created_at ASC",
        (email, cutoff),
    ).fetchall()


def login_bundle(conn, row, request: Request, reason: str = "login") -> dict:
    timestamp = now_iso()
    conn.execute("UPDATE teacher_accounts SET last_login_at = ? WHERE id = ?", (timestamp, row["id"]))
    log_login_event(conn, row["id"], row["email"], request, True, reason)
    conn.commit()
    refreshed = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (row["id"],)).fetchone()
    token = create_teacher_token(refreshed["id"], refreshed["token_version"])
    return {"token": token, "teacher": teacher_public(refreshed)}


# ------------------------------------------------------------------ auth


class TeacherSetupBody(BaseModel):
    name: str
    email: str
    password: str
    school: str = ""


class TeacherRegisterBody(TeacherSetupBody):
    phone: str = ""


class TeacherLoginBody(BaseModel):
    email: str
    password: str


class TeacherProfileBody(BaseModel):
    name: str
    school: str = ""
    phone: str = ""


class TeacherPasswordBody(BaseModel):
    current_password: str
    new_password: str


@router.get("/teacher/auth/status")
async def teacher_auth_status():
    conn = get_conn()
    try:
        total = conn.execute("SELECT COUNT(*) FROM teacher_accounts").fetchone()[0]
    finally:
        conn.close()
    return {
        "setup_required": total == 0,
        "registration_enabled": True,
        "smtp_configured": bool(GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD),
    }


@router.post("/teacher/auth/setup")
async def teacher_setup(body: TeacherSetupBody, request: Request):
    conn = get_conn()
    try:
        total = conn.execute("SELECT COUNT(*) FROM teacher_accounts").fetchone()[0]
        if total > 0:
            raise HTTPException(403, "Teacher setup has already been completed. Please sign in instead.")
        name = clean_text(body.name, 80)
        email = normalize_email(body.email)
        if len(name) < 2:
            raise HTTPException(400, "Please enter your full name.")
        if not valid_email(email):
            raise HTTPException(400, "Enter a valid email address.")
        problem = password_problem(body.password)
        if problem:
            raise HTTPException(400, problem)
        timestamp = now_iso()
        cursor = conn.execute(
            """INSERT INTO teacher_accounts
               (name, email, password_hash, school, phone, is_active, token_version, must_change_password, created_by, created_at, updated_at)
               VALUES (?, ?, ?, ?, '', 1, 1, 0, 'first-run setup', ?, ?)""",
            (name, email, hash_password(body.password), clean_text(body.school, 120), timestamp, timestamp),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return login_bundle(conn, row, request, "setup")
    finally:
        conn.close()


@router.post("/teacher/auth/register")
async def teacher_register(body: TeacherRegisterBody, request: Request):
    name = clean_text(body.name, 80)
    email = normalize_email(body.email)
    if len(name) < 2:
        raise HTTPException(400, "Please enter your full name.")
    if not valid_email(email):
        raise HTTPException(400, "Enter a valid email address.")
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(400, problem)
    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM teacher_accounts WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(409, "A teacher account with this email already exists. Please sign in instead.")
        timestamp = now_iso()
        try:
            cursor = conn.execute(
                """INSERT INTO teacher_accounts
                   (name, email, password_hash, school, phone, is_active, token_version, must_change_password, created_by, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 1, 1, 0, 'self-registration', ?, ?)""",
                (
                    name,
                    email,
                    hash_password(body.password),
                    clean_text(body.school, 120),
                    clean_text(body.phone, 30),
                    timestamp,
                    timestamp,
                ),
            )
            conn.commit()
        except sqlite3.IntegrityError:
            conn.rollback()
            raise HTTPException(409, "A teacher account with this email already exists. Please sign in instead.")
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return login_bundle(conn, row, request, "register")
    finally:
        conn.close()


@router.post("/teacher/auth/login")
async def teacher_login(body: TeacherLoginBody, request: Request):
    email = normalize_email(body.email)
    password = body.password or ""
    conn = get_conn()
    try:
        failures = recent_failures(conn, email)
        if len(failures) >= MAX_FAILED_LOGINS:
            oldest = parse_dt(failures[0]["created_at"]) or datetime.now(timezone.utc)
            retry_after = max(1, int((oldest + timedelta(minutes=LOGIN_WINDOW_MINUTES) - datetime.now(timezone.utc)).total_seconds()))
            raise HTTPException(
                429,
                f"Too many failed sign-in attempts. Please try again in {max(1, (retry_after + 59) // 60)} minute(s).",
            )
        row = conn.execute("SELECT * FROM teacher_accounts WHERE email = ?", (email,)).fetchone()
        password_ok = bool(row) and verify_password(password, row["password_hash"])
        if row is None or not password_ok:
            log_login_event(conn, row["id"] if row else None, email, request, False, "invalid_credentials")
            conn.commit()
            await asyncio.sleep(0.35)
            raise HTTPException(401, "Invalid email or password.")
        if not row["is_active"]:
            log_login_event(conn, row["id"], email, request, False, "account_disabled")
            conn.commit()
            await asyncio.sleep(0.35)
            raise HTTPException(403, "This teacher account has been disabled. Contact your administrator.")
        return login_bundle(conn, row, request, "password")
    finally:
        conn.close()


@router.get("/teacher/me")
async def teacher_me(teacher: dict = Depends(current_teacher)):
    payload = teacher_public(teacher)
    if teacher.get("via_admin"):
        payload["super_admin"] = True
    return payload


@router.patch("/teacher/me")
async def teacher_update_profile(body: TeacherProfileBody, teacher: dict = Depends(current_teacher)):
    name = clean_text(body.name, 80)
    if len(name) < 2:
        raise HTTPException(400, "Please enter your full name.")
    conn = get_conn()
    try:
        conn.execute(
            "UPDATE teacher_accounts SET name = ?, school = ?, phone = ?, updated_at = ? WHERE id = ?",
            (name, clean_text(body.school, 120), clean_text(body.phone, 30), now_iso(), teacher["id"]),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (teacher["id"],)).fetchone()
    finally:
        conn.close()
    return teacher_public(row)


@router.post("/teacher/me/password")
async def teacher_change_password(body: TeacherPasswordBody, request: Request, teacher: dict = Depends(current_teacher)):
    if not verify_password(body.current_password, teacher["password_hash"]):
        raise HTTPException(400, "Your current password is incorrect.")
    problem = password_problem(body.new_password)
    if problem:
        raise HTTPException(400, problem)
    if body.current_password == body.new_password:
        raise HTTPException(400, "Choose a password that is different from your current one.")
    conn = get_conn()
    try:
        conn.execute(
            """UPDATE teacher_accounts
               SET password_hash = ?, must_change_password = 0, token_version = token_version + 1, updated_at = ?
               WHERE id = ?""",
            (hash_password(body.new_password), now_iso(), teacher["id"]),
        )
        log_login_event(conn, teacher["id"], teacher["email"], request, True, "password_changed")
        conn.commit()
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (teacher["id"],)).fetchone()
    finally:
        conn.close()
    return {"token": create_teacher_token(row["id"], row["token_version"]), "teacher": teacher_public(row)}


@router.post("/teacher/me/logout-all")
async def teacher_logout_all(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        conn.execute(
            "UPDATE teacher_accounts SET token_version = token_version + 1, updated_at = ? WHERE id = ?",
            (now_iso(), teacher["id"]),
        )
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.get("/teacher/security")
async def teacher_security(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        events = conn.execute(
            """SELECT ip, user_agent, success, reason, created_at
               FROM teacher_login_events
               WHERE teacher_id = ? OR email = ?
               ORDER BY created_at DESC, id DESC LIMIT 30""",
            (teacher["id"], teacher["email"]),
        ).fetchall()
    finally:
        conn.close()
    return {
        "teacher": teacher_public(teacher),
        "session": {
            "issued_at": datetime.fromtimestamp(teacher["token_issued_at"], timezone.utc).isoformat()
            if teacher.get("token_issued_at")
            else None,
            "expires_at": datetime.fromtimestamp(teacher["token_expires_at"], timezone.utc).isoformat()
            if teacher.get("token_expires_at")
            else None,
            "lifetime_hours": 12,
        },
        "security": {
            "max_failed_attempts": MAX_FAILED_LOGINS,
            "lockout_minutes": LOGIN_WINDOW_MINUTES,
            "password_min_length": 8,
            "smtp_configured": bool(GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD),
            "token_version": teacher["token_version"],
        },
        "events": [
            {
                "ip": row["ip"] or "Unknown",
                "user_agent": row["user_agent"] or "Unknown device",
                "success": bool(row["success"]),
                "reason": row["reason"],
                "created_at": row["created_at"],
            }
            for row in events
        ],
    }


# ------------------------------------------------------------------ overview


@router.get("/teacher/overview")
async def teacher_overview(teacher: dict = Depends(current_teacher)):
    teacher_id = teacher["id"]
    conn = get_conn()
    try:
        def count(sql: str, params: tuple = ()) -> int:
            return conn.execute(sql, params).fetchone()[0]

        students = count("SELECT COUNT(*) FROM teacher_students WHERE teacher_id = ?", (teacher_id,))
        active_students = count(
            "SELECT COUNT(*) FROM teacher_students WHERE teacher_id = ? AND user_id IS NOT NULL", (teacher_id,)
        )
        subjects = count("SELECT COUNT(*) FROM teacher_subjects WHERE teacher_id = ?", (teacher_id,))
        tests = count("SELECT COUNT(*) FROM teacher_tests WHERE teacher_id = ?", (teacher_id,))
        published = count(
            "SELECT COUNT(*) FROM teacher_tests WHERE teacher_id = ? AND status = 'published'", (teacher_id,)
        )
        submissions = count(
            """SELECT COUNT(*) FROM teacher_test_attempts a
               JOIN teacher_tests t ON t.id = a.test_id
               WHERE t.teacher_id = ? AND a.status = 'submitted'""",
            (teacher_id,),
        )
        avg_row = conn.execute(
            """SELECT a.score, a.max_score FROM teacher_test_attempts a
               JOIN teacher_tests t ON t.id = a.test_id
               WHERE t.teacher_id = ? AND a.status = 'submitted' AND a.max_score > 0""",
            (teacher_id,),
        ).fetchall()
        avg_percent = (
            round(sum((row["score"] / row["max_score"]) * 100 for row in avg_row) / len(avg_row), 1) if avg_row else 0
        )
        live_row = conn.execute(
            "SELECT * FROM classroom_sessions WHERE teacher_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
            (teacher_id,),
        ).fetchone()
        recent_students = conn.execute(
            "SELECT id, name, email, roll_no, class_name, status, user_id, created_at FROM teacher_students WHERE teacher_id = ? ORDER BY created_at DESC, id DESC LIMIT 5",
            (teacher_id,),
        ).fetchall()
        recent_tests = conn.execute(
            """SELECT t.id, t.title, t.status, t.created_at, t.duration_minutes, s.name AS subject_name,
                      (SELECT COUNT(*) FROM teacher_test_questions q WHERE q.test_id = t.id) AS question_count,
                      (SELECT COUNT(*) FROM teacher_test_attempts a WHERE a.test_id = t.id AND a.status = 'submitted') AS submission_count
               FROM teacher_tests t LEFT JOIN teacher_subjects s ON s.id = t.subject_id
               WHERE t.teacher_id = ? ORDER BY t.created_at DESC, t.id DESC LIMIT 5""",
            (teacher_id,),
        ).fetchall()
        recent_attempts = conn.execute(
            """SELECT a.id, a.score, a.max_score, a.submitted_at, a.tab_switches,
                      st.name AS student_name, t.title AS test_title
               FROM teacher_test_attempts a
               JOIN teacher_tests t ON t.id = a.test_id
               JOIN teacher_students st ON st.id = a.student_id
               WHERE t.teacher_id = ? AND a.status = 'submitted'
               ORDER BY a.submitted_at DESC, a.id DESC LIMIT 6""",
            (teacher_id,),
        ).fetchall()
    finally:
        conn.close()

    return {
        "totals": {
            "students": students,
            "active_students": active_students,
            "pending_invites": max(0, students - active_students),
            "subjects": subjects,
            "tests": tests,
            "published_tests": published,
            "submissions": submissions,
            "avg_score_percent": avg_percent,
        },
        "live": {
            "active": live_row is not None,
            "title": live_row["title"] if live_row else None,
            "deck_name": live_row["deck_name"] if live_row else None,
            "deck_kind": live_row["deck_kind"] if live_row else None,
        },
        "recent_students": [dict(row) for row in recent_students],
        "recent_tests": [dict(row) for row in recent_tests],
        "recent_attempts": [dict(row) for row in recent_attempts],
    }


# ------------------------------------------------------------------ subjects


class SubjectBody(BaseModel):
    name: str
    code: str = ""
    color: str = "violet"
    description: str = ""


def _get_subject(conn, teacher_id: int, subject_id: int):
    row = conn.execute("SELECT * FROM teacher_subjects WHERE id = ? AND teacher_id = ?", (subject_id, teacher_id)).fetchone()
    if row is None:
        raise HTTPException(404, "Subject not found.")
    return row


def _subject_payload(row, student_count: int = 0, test_count: int = 0) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "code": row["code"],
        "color": row["color"],
        "description": row["description"],
        "created_at": row["created_at"],
        "student_count": student_count,
        "test_count": test_count,
    }


@router.get("/teacher/subjects")
async def list_subjects(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT s.*,
                      (SELECT COUNT(*) FROM teacher_student_subjects ss WHERE ss.subject_id = s.id) AS student_count,
                      (SELECT COUNT(*) FROM teacher_tests t WHERE t.subject_id = s.id) AS test_count
               FROM teacher_subjects s WHERE s.teacher_id = ? ORDER BY s.name COLLATE NOCASE ASC""",
            (teacher["id"],),
        ).fetchall()
    finally:
        conn.close()
    return [_subject_payload(row, row["student_count"], row["test_count"]) for row in rows]


@router.post("/teacher/subjects")
async def create_subject(body: SubjectBody, teacher: dict = Depends(current_teacher)):
    name = clean_text(body.name, 80)
    code = clean_text(body.code, 20).upper()
    color = body.color if body.color in SUBJECT_COLORS else "violet"
    description = clean_text(body.description, 240)
    if len(name) < 2:
        raise HTTPException(400, "Subject name must be at least 2 characters.")
    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT id FROM teacher_subjects WHERE teacher_id = ? AND name = ? COLLATE NOCASE", (teacher["id"], name)
        ).fetchone()
        if existing:
            raise HTTPException(409, "You already have a subject with this name.")
        cursor = conn.execute(
            "INSERT INTO teacher_subjects (teacher_id, name, code, color, description, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (teacher["id"], name, code, color, description, now_iso()),
        )
        conn.commit()
        row = _get_subject(conn, teacher["id"], int(cursor.lastrowid or 0))
    finally:
        conn.close()
    return _subject_payload(row)


@router.patch("/teacher/subjects/{subject_id}")
async def update_subject(subject_id: int, body: SubjectBody, teacher: dict = Depends(current_teacher)):
    name = clean_text(body.name, 80)
    code = clean_text(body.code, 20).upper()
    color = body.color if body.color in SUBJECT_COLORS else "violet"
    description = clean_text(body.description, 240)
    if len(name) < 2:
        raise HTTPException(400, "Subject name must be at least 2 characters.")
    conn = get_conn()
    try:
        _get_subject(conn, teacher["id"], subject_id)
        duplicate = conn.execute(
            "SELECT id FROM teacher_subjects WHERE teacher_id = ? AND name = ? COLLATE NOCASE AND id != ?",
            (teacher["id"], name, subject_id),
        ).fetchone()
        if duplicate:
            raise HTTPException(409, "You already have a subject with this name.")
        conn.execute(
            "UPDATE teacher_subjects SET name = ?, code = ?, color = ?, description = ? WHERE id = ? AND teacher_id = ?",
            (name, code, color, description, subject_id, teacher["id"]),
        )
        conn.commit()
        row = _get_subject(conn, teacher["id"], subject_id)
        student_count = conn.execute(
            "SELECT COUNT(*) FROM teacher_student_subjects WHERE subject_id = ?", (subject_id,)
        ).fetchone()[0]
        test_count = conn.execute("SELECT COUNT(*) FROM teacher_tests WHERE subject_id = ?", (subject_id,)).fetchone()[0]
    finally:
        conn.close()
    return _subject_payload(row, student_count, test_count)


@router.delete("/teacher/subjects/{subject_id}")
async def delete_subject(subject_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        _get_subject(conn, teacher["id"], subject_id)
        conn.execute("DELETE FROM teacher_subjects WHERE id = ? AND teacher_id = ?", (subject_id, teacher["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": subject_id}


# ------------------------------------------------------------------ students / Gmail enrollment


class StudentBody(BaseModel):
    name: str = ""
    email: str
    roll_no: str = ""
    class_name: str = ""
    subject_ids: list[int] = Field(default_factory=list)


class BulkStudentRow(BaseModel):
    name: str = ""
    email: str
    roll_no: str = ""
    class_name: str = ""
    subject_ids: list[int] = Field(default_factory=list)


class BulkStudentsBody(BaseModel):
    students: list[BulkStudentRow] = Field(default_factory=list)
    default_class_name: str = ""
    default_subject_ids: list[int] = Field(default_factory=list)


class InviteEmailBody(BaseModel):
    origin: str = ""


class AcceptEnrollmentBody(BaseModel):
    code: str
    password: str = ""
    name: str = ""


def _valid_subject_ids(conn, teacher_id: int, ids: list[int]) -> list[int]:
    wanted = sorted({int(item) for item in ids if isinstance(item, int) or str(item).isdigit()})
    if not wanted:
        return []
    placeholders = ",".join("?" for _ in wanted)
    rows = conn.execute(
        f"SELECT id FROM teacher_subjects WHERE teacher_id = ? AND id IN ({placeholders})", (teacher_id, *wanted)
    ).fetchall()
    found = {row["id"] for row in rows}
    if len(found) != len(wanted):
        raise HTTPException(400, "One or more selected subjects do not exist.")
    return sorted(found)


def _student_subjects(conn, student_id: int) -> list[dict]:
    rows = conn.execute(
        """SELECT s.id, s.name, s.code, s.color FROM teacher_student_subjects ss
           JOIN teacher_subjects s ON s.id = ss.subject_id
           WHERE ss.student_id = ? ORDER BY s.name COLLATE NOCASE ASC""",
        (student_id,),
    ).fetchall()
    return [dict(row) for row in rows]


def _student_payload(conn, row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "roll_no": row["roll_no"] or "",
        "class_name": row["class_name"] or "",
        "user_id": row["user_id"],
        "status": row["status"],
        "invite_code": row["invite_code"] if row["user_id"] is None else None,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "subjects": _student_subjects(conn, row["id"]),
    }


def _set_student_subjects(conn, student_id: int, subject_ids: list[int]) -> None:
    conn.execute("DELETE FROM teacher_student_subjects WHERE student_id = ?", (student_id,))
    for subject_id in subject_ids:
        conn.execute(
            "INSERT OR IGNORE INTO teacher_student_subjects (student_id, subject_id) VALUES (?, ?)",
            (student_id, subject_id),
        )


def _student_by_id(conn, teacher_id: int, student_id: int):
    row = conn.execute(
        "SELECT * FROM teacher_students WHERE id = ? AND teacher_id = ?", (student_id, teacher_id)
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Student enrollment not found.")
    return row


def _enroll_rows(conn, teacher_id: int, rows: list[BulkStudentRow], default_class: str, default_subjects: list[int]):
    if not rows:
        raise HTTPException(400, "Add at least one student Gmail address.")
    if len(rows) > 200:
        raise HTTPException(400, "You can enroll up to 200 students at a time.")
    default_subjects = _valid_subject_ids(conn, teacher_id, default_subjects)
    created: list[dict] = []
    skipped: list[dict] = []
    seen: set[str] = set()
    timestamp = now_iso()
    for raw in rows:
        email = normalize_email(raw.email)
        problem = gmail_problem(email)
        if problem:
            skipped.append({"email": raw.email, "reason": problem})
            continue
        if email in seen:
            skipped.append({"email": email, "reason": "Duplicate email in this batch."})
            continue
        seen.add(email)
        existing = conn.execute(
            "SELECT id FROM teacher_students WHERE teacher_id = ? AND email = ?", (teacher_id, email)
        ).fetchone()
        if existing:
            skipped.append({"email": email, "reason": "Already enrolled in your class."})
            continue
        subject_ids = default_subjects
        if raw.subject_ids:
            wanted = _valid_subject_ids(conn, teacher_id, raw.subject_ids)
            subject_ids = wanted or default_subjects
        class_name = clean_text(raw.class_name, 60) or clean_text(default_class, 60)
        name = clean_text(raw.name, 80) or name_from_email(email)
        user_row = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        user_id = user_row["id"] if user_row else None
        status = "active" if user_id else "invited"
        invite_code = None if user_id else unique_invite_code(conn)
        cursor = conn.execute(
            """INSERT INTO teacher_students
               (teacher_id, user_id, name, email, roll_no, class_name, invite_code, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                teacher_id,
                user_id,
                name,
                email,
                clean_text(raw.roll_no, 30),
                class_name,
                invite_code,
                status,
                timestamp,
                timestamp,
            ),
        )
        student_id = cursor.lastrowid
        _set_student_subjects(conn, student_id, subject_ids)
        row = _student_by_id(conn, teacher_id, student_id)
        created.append(_student_payload(conn, row))
    return created, skipped


@router.get("/teacher/students")
async def list_students(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM teacher_students WHERE teacher_id = ? ORDER BY created_at DESC, id DESC", (teacher["id"],)
        ).fetchall()
        students = [_student_payload(conn, row) for row in rows]
    finally:
        conn.close()
    return {"students": students, "total": len(students)}


@router.post("/teacher/students")
async def enroll_student(body: StudentBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        created, skipped = _enroll_rows(
            conn,
            teacher["id"],
            [
                BulkStudentRow(
                    name=body.name,
                    email=body.email,
                    roll_no=body.roll_no,
                    class_name=body.class_name,
                    subject_ids=body.subject_ids,
                )
            ],
            body.class_name,
            body.subject_ids,
        )
        if skipped and not created:
            raise HTTPException(409, skipped[0]["reason"])
        conn.commit()
    finally:
        conn.close()
    return {"student": created[0], "skipped": skipped}


@router.post("/teacher/students/bulk")
async def enroll_students_bulk(body: BulkStudentsBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        created, skipped = _enroll_rows(conn, teacher["id"], body.students, body.default_class_name, body.default_subject_ids)
        conn.commit()
    finally:
        conn.close()
    return {"created": created, "skipped": skipped, "created_count": len(created), "skipped_count": len(skipped)}


@router.patch("/teacher/students/{student_id}")
async def update_student(student_id: int, body: StudentBody, teacher: dict = Depends(current_teacher)):
    email = normalize_email(body.email)
    problem = gmail_problem(email)
    if problem:
        raise HTTPException(400, problem)
    name = clean_text(body.name, 80) or name_from_email(email)
    conn = get_conn()
    try:
        current = _student_by_id(conn, teacher["id"], student_id)
        subject_ids = _valid_subject_ids(conn, teacher["id"], body.subject_ids)
        duplicate = conn.execute(
            "SELECT id FROM teacher_students WHERE teacher_id = ? AND email = ? AND id != ?",
            (teacher["id"], email, student_id),
        ).fetchone()
        if duplicate:
            raise HTTPException(409, "Another student in your class already uses this Gmail address.")
        user_id = current["user_id"]
        invite_code = current["invite_code"]
        status = current["status"]
        if email != current["email"]:
            user_row = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
            user_id = user_row["id"] if user_row else None
            if user_id:
                invite_code = None
                status = "active"
            else:
                invite_code = unique_invite_code(conn)
                status = "invited"
        conn.execute(
            """UPDATE teacher_students
               SET name = ?, email = ?, roll_no = ?, class_name = ?, user_id = ?, invite_code = ?, status = ?, updated_at = ?
               WHERE id = ? AND teacher_id = ?""",
            (
                name,
                email,
                clean_text(body.roll_no, 30),
                clean_text(body.class_name, 60),
                user_id,
                invite_code,
                status,
                now_iso(),
                student_id,
                teacher["id"],
            ),
        )
        _set_student_subjects(conn, student_id, subject_ids)
        conn.commit()
        row = _student_by_id(conn, teacher["id"], student_id)
        payload = _student_payload(conn, row)
    finally:
        conn.close()
    return {"student": payload}


@router.delete("/teacher/students/{student_id}")
async def delete_student(student_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        _student_by_id(conn, teacher["id"], student_id)
        conn.execute("DELETE FROM teacher_students WHERE id = ? AND teacher_id = ?", (student_id, teacher["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": student_id}


@router.post("/teacher/students/{student_id}/invite/regenerate")
async def regenerate_invite(student_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = _student_by_id(conn, teacher["id"], student_id)
        if row["user_id"] is not None:
            raise HTTPException(400, "This student already has an EchoCare account — no invite code is needed.")
        code = unique_invite_code(conn)
        conn.execute(
            "UPDATE teacher_students SET invite_code = ?, status = 'invited', updated_at = ? WHERE id = ? AND teacher_id = ?",
            (code, now_iso(), student_id, teacher["id"]),
        )
        conn.commit()
        refreshed = _student_by_id(conn, teacher["id"], student_id)
        return {"student": _student_payload(conn, refreshed)}
    finally:
        conn.close()


def _invite_message(teacher_name: str, student: dict, invite_link: str) -> tuple[str, str]:
    subject = f"Join {teacher_name}'s class on EchoCare AI"
    class_line = f" for {student['class_name']}" if student.get("class_name") else ""
    body = (
        f"Hi {student['name']},\n\n"
        f"{teacher_name} has enrolled you in their class{class_line} on EchoCare AI.\n\n"
        f"Accept your enrollment and set your password here:\n{invite_link}\n\n"
        f"Your enrollment code: {student['invite_code']}\n\n"
        "With EchoCare AI you can join live classes, follow your teacher's slides, take class tests and study with AI notes.\n\n"
        "If you were not expecting this invitation, you can ignore this email.\n"
    )
    return subject, body


def _send_gmail_message(to_email: str, subject: str, body: str) -> None:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = f"{GMAIL_FROM_NAME} <{GMAIL_SMTP_USER}>"
    message["To"] = to_email
    message.set_content(body)
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as smtp:
        smtp.login(GMAIL_SMTP_USER, GMAIL_SMTP_APP_PASSWORD)
        smtp.send_message(message)


@router.post("/teacher/students/{student_id}/invite/email")
async def send_student_invite(student_id: int, body: InviteEmailBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = _student_by_id(conn, teacher["id"], student_id)
        student = _student_payload(conn, row)
    finally:
        conn.close()
    if student["user_id"] is not None or not student["invite_code"]:
        raise HTTPException(400, "This student already has an EchoCare account — no invitation is needed.")
    origin = (body.origin or PUBLIC_APP_URL or "http://localhost:5173").strip().rstrip("/")
    if not (origin.startswith("http://") or origin.startswith("https://")):
        origin = PUBLIC_APP_URL or "http://localhost:5173"
    invite_link = f"{origin}/login?invite={student['invite_code']}"
    subject, text = _invite_message(teacher["name"], student, invite_link)
    compose_url = "https://mail.google.com/mail/?" + urlencode(
        {"view": "cm", "fs": "1", "to": student["email"], "su": subject, "body": text}
    )
    if GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD:
        try:
            await asyncio.to_thread(_send_gmail_message, student["email"], subject, text)
        except Exception:
            raise HTTPException(
                502,
                "Gmail could not send the invitation. Check the Gmail app password in backend/.env, or use the Gmail compose button.",
            )
        return {"sent": True, "to": student["email"], "invite_link": invite_link, "compose_url": compose_url}
    return {
        "sent": False,
        "to": student["email"],
        "invite_link": invite_link,
        "compose_url": compose_url,
        "reason": "Gmail SMTP is not configured on the server. Opened a prefilled Gmail compose window instead.",
    }


@router.get("/teacher/enrollment/invite/{code}")
async def enrollment_invite_preview(code: str):
    normalized = re.sub(r"[^A-Za-z0-9]", "", code or "").upper()
    conn = get_conn()
    try:
        row = conn.execute(
            """SELECT ts.name, ts.email, ts.class_name, ts.user_id, ts.status, ta.name AS teacher_name, ta.school
               FROM teacher_students ts JOIN teacher_accounts ta ON ta.id = ts.teacher_id
               WHERE ts.invite_code = ?""",
            (normalized,),
        ).fetchone()
    finally:
        conn.close()
    if row is None:
        return {"valid": False}
    return {
        "valid": row["user_id"] is None,
        "name": row["name"],
        "email": row["email"],
        "class_name": row["class_name"],
        "teacher_name": row["teacher_name"],
        "school": row["school"],
        "linked": row["user_id"] is not None,
    }


@router.post("/teacher/enrollment/accept")
async def enrollment_accept(body: AcceptEnrollmentBody):
    normalized = re.sub(r"[^A-Za-z0-9]", "", body.code or "").upper()
    if not normalized:
        raise HTTPException(400, "Enter your enrollment code.")
    conn = get_conn()
    try:
        row = conn.execute(
            """SELECT ts.*, ta.name AS teacher_name FROM teacher_students ts
               JOIN teacher_accounts ta ON ta.id = ts.teacher_id
               WHERE ts.invite_code = ?""",
            (normalized,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "This enrollment code is invalid or has already been used.")
        email = row["email"]
        existing = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if existing is not None:
            conn.execute(
                "UPDATE teacher_students SET user_id = ?, invite_code = NULL, status = 'active', updated_at = ? WHERE id = ?",
                (existing["id"], now_iso(), row["id"]),
            )
            conn.execute(
                "UPDATE teacher_students SET user_id = ?, invite_code = NULL, status = 'active', updated_at = ? WHERE email = ? AND user_id IS NULL",
                (existing["id"], now_iso(), email),
            )
            conn.commit()
            return {
                "linked": True,
                "requires_login": True,
                "email": email,
                "message": "Your EchoCare account already exists. Sign in with your existing password — your classes are now linked.",
            }
        name = clean_text(body.name, 80) or row["name"]
        if len(name) < 2:
            raise HTTPException(400, "Please enter your full name.")
        if len(body.password or "") < 6:
            raise HTTPException(400, "Password must be at least 6 characters.")
        if len(body.password) > 200:
            raise HTTPException(400, "Password is too long.")
        timestamp = now_iso()
        cursor = conn.execute(
            "INSERT INTO users (name, email, password_hash, preferences, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, hash_password(body.password), "{}", timestamp),
        )
        user_id = cursor.lastrowid
        conn.execute(
            "UPDATE teacher_students SET user_id = ?, invite_code = NULL, status = 'active', updated_at = ? WHERE email = ? AND user_id IS NULL",
            (user_id, timestamp, email),
        )
        conn.execute(
            "UPDATE users SET preferences = ? WHERE id = ?",
            (
                json.dumps(
                    {
                        "sourceLang": "ur-PK",
                        "targetLang": "en-US",
                        "showExplanations": True,
                        "fontSize": "md",
                        "theme": "dark",
                        "notifications": {"processing": True, "studyReminders": True, "productUpdates": False},
                    }
                ),
                user_id,
            ),
        )
        conn.commit()
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        preferences = json.loads(user_row["preferences"] or "{}")
    finally:
        conn.close()
    return {
        "linked": False,
        "requires_login": False,
        "token": create_token(user_row["id"]),
        "user": {
            "id": user_row["id"],
            "name": user_row["name"],
            "email": user_row["email"],
            "preferences": preferences,
            "created_at": user_row["created_at"],
        },
    }


# ------------------------------------------------------------------ tests (teacher)


class TestQuestionIn(BaseModel):
    kind: str = "mcq"
    prompt: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str
    points: float = 1
    explanation: str = ""


class TestBody(BaseModel):
    title: str
    description: str = ""
    instructions: str = ""
    subject_id: Optional[int] = None
    class_name: str = ""
    duration_minutes: int = 0
    opens_at: str = ""
    due_at: str = ""
    max_attempts: int = 1
    access_code: str = ""
    shuffle_questions: bool = False
    questions_per_attempt: int = 0
    show_results: bool = True
    questions: list[TestQuestionIn] = Field(default_factory=list)


class TestSubmitBody(BaseModel):
    attempt_id: int
    answers: dict[str, str] = Field(default_factory=dict)
    tab_switches: int = 0
    auto_submitted: bool = False


class StudentStartBody(BaseModel):
    access_code: str = ""


def _clean_questions(raw_questions: list[TestQuestionIn]) -> list[dict]:
    if not raw_questions:
        raise HTTPException(400, "Add at least one question to the test.")
    if len(raw_questions) > 100:
        raise HTTPException(400, "A test can contain at most 100 questions.")
    cleaned: list[dict] = []
    for index, question in enumerate(raw_questions, start=1):
        prompt = clean_text(question.prompt, 1200)
        if len(prompt) < 2:
            raise HTTPException(400, f"Question {index}: enter the question text.")
        kind = question.kind if question.kind in ("mcq", "true_false") else "mcq"
        points = round(float(question.points or 0), 2)
        if points <= 0 or points > 100:
            raise HTTPException(400, f"Question {index}: points must be between 0.5 and 100.")
        if kind == "true_false":
            options = ["True", "False"]
            answer = clean_text(question.correct_answer, 10).capitalize()
            if answer not in options:
                raise HTTPException(400, f"Question {index}: choose True or False as the correct answer.")
        else:
            options = [clean_text(option, 300) for option in question.options if clean_text(option, 300)]
            if len(options) < 2 or len(options) > 6:
                raise HTTPException(400, f"Question {index}: add between 2 and 6 answer options.")
            if len(set(option.lower() for option in options)) != len(options):
                raise HTTPException(400, f"Question {index}: answer options must be unique.")
            answer = str(question.correct_answer).strip()
            if not answer.isdigit() or not (0 <= int(answer) < len(options)):
                raise HTTPException(400, f"Question {index}: select a valid correct option.")
            answer = str(int(answer))
        cleaned.append(
            {
                "kind": kind,
                "prompt": prompt,
                "options": options,
                "correct_answer": answer,
                "points": points,
                "explanation": clean_text(question.explanation, 500),
            }
        )
    return cleaned


def _validate_test_body(conn, teacher_id: int, body: TestBody):
    title = clean_text(body.title, 140)
    if len(title) < 3:
        raise HTTPException(400, "Test title must be at least 3 characters.")
    subject_id = body.subject_id
    if subject_id is not None:
        subject = conn.execute(
            "SELECT id FROM teacher_subjects WHERE id = ? AND teacher_id = ?", (subject_id, teacher_id)
        ).fetchone()
        if subject is None:
            raise HTTPException(400, "The selected subject does not exist.")
    opens = parse_dt(body.opens_at)
    due = parse_dt(body.due_at)
    if body.opens_at and opens is None:
        raise HTTPException(400, "The opening date/time is invalid.")
    if body.due_at and due is None:
        raise HTTPException(400, "The due date/time is invalid.")
    if opens and due and due <= opens:
        raise HTTPException(400, "The due date must be after the opening date.")
    duration = int(body.duration_minutes or 0)
    if duration < 0 or duration > 600:
        raise HTTPException(400, "Duration must be between 0 and 600 minutes (0 means no timer).")
    attempts = int(body.max_attempts or 1)
    if attempts < 1 or attempts > 10:
        raise HTTPException(400, "Maximum attempts must be between 1 and 10.")
    access_code = clean_text(body.access_code, 24)
    questions = _clean_questions(body.questions)
    per_attempt = int(body.questions_per_attempt or 0)
    if per_attempt < 0:
        raise HTTPException(400, "Questions per attempt cannot be negative.")
    if per_attempt > len(questions):
        raise HTTPException(400, f"Questions per attempt cannot exceed the total number of questions ({len(questions)}).")
    return {
        "title": title,
        "description": clean_text(body.description, 800),
        "instructions": clean_text(body.instructions, 1200),
        "subject_id": subject_id,
        "class_name": clean_text(body.class_name, 60),
        "duration_minutes": duration,
        "opens_at": opens.isoformat() if opens else "",
        "due_at": due.isoformat() if due else "",
        "max_attempts": attempts,
        "access_code": access_code,
        "shuffle_questions": 1 if body.shuffle_questions else 0,
        "questions_per_attempt": per_attempt,
        "show_results": 1 if body.show_results else 0,
        "questions": questions,
    }


def _question_payload(row, reveal: bool = True) -> dict:
    try:
        options = json.loads(row["options"] or "[]")
    except (TypeError, ValueError):
        options = []
    payload = {
        "id": row["id"],
        "position": row["position"],
        "kind": row["kind"],
        "prompt": row["prompt"],
        "options": options,
        "points": row["points"],
    }
    if reveal:
        payload["correct_answer"] = row["correct_answer"]
        payload["explanation"] = row["explanation"]
    return payload


def _test_stats(conn, test_id: int) -> dict:
    row = conn.execute(
        """SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) AS submitted,
                  SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress
           FROM teacher_test_attempts WHERE test_id = ?""",
        (test_id,),
    ).fetchone()
    scores = conn.execute(
        "SELECT score, max_score FROM teacher_test_attempts WHERE test_id = ? AND status = 'submitted' AND max_score > 0",
        (test_id,),
    ).fetchall()
    avg = round(sum((item["score"] / item["max_score"]) * 100 for item in scores) / len(scores), 1) if scores else 0
    return {
        "attempts": row["total"] or 0,
        "submissions": row["submitted"] or 0,
        "in_progress": row["in_progress"] or 0,
        "avg_percent": avg,
    }


def _test_payload(conn, row, include_questions: bool = True) -> dict:
    subject = None
    if row["subject_id"]:
        subject = conn.execute("SELECT id, name, color FROM teacher_subjects WHERE id = ?", (row["subject_id"],)).fetchone()
    questions = conn.execute(
        "SELECT * FROM teacher_test_questions WHERE test_id = ? ORDER BY position ASC, id ASC", (row["id"],)
    ).fetchall()
    stats = _test_stats(conn, row["id"])
    total_points = sum(question["points"] for question in questions)
    payload = {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "instructions": row["instructions"],
        "subject_id": row["subject_id"],
        "subject_name": subject["name"] if subject else None,
        "subject_color": subject["color"] if subject else None,
        "class_name": row["class_name"],
        "duration_minutes": row["duration_minutes"],
        "opens_at": row["opens_at"],
        "due_at": row["due_at"],
        "max_attempts": row["max_attempts"],
        "access_code": row["access_code"],
        "shuffle_questions": bool(row["shuffle_questions"]),
        "questions_per_attempt": int(row["questions_per_attempt"] or 0),
        "show_results": bool(row["show_results"]),
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "published_at": row["published_at"],
        "question_count": len(questions),
        "total_points": round(total_points, 2),
        "stats": stats,
    }
    if include_questions:
        payload["questions"] = [_question_payload(question, True) for question in questions]
    return payload


@router.get("/teacher/tests")
async def teacher_list_tests(teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM teacher_tests WHERE teacher_id = ? ORDER BY created_at DESC, id DESC", (teacher["id"],)
        ).fetchall()
        tests = [_test_payload(conn, row, include_questions=False) for row in rows]
    finally:
        conn.close()
    return {"tests": tests, "total": len(tests)}


@router.get("/teacher/tests/{test_id}")
async def teacher_get_test(test_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Test not found.")
        payload = _test_payload(conn, row, include_questions=True)
    finally:
        conn.close()
    return payload


@router.post("/teacher/tests")
async def teacher_create_test(body: TestBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        data = _validate_test_body(conn, teacher["id"], body)
        timestamp = now_iso()
        cursor = conn.execute(
            """INSERT INTO teacher_tests
               (teacher_id, subject_id, title, description, instructions, class_name, duration_minutes, opens_at, due_at,
                max_attempts, access_code, shuffle_questions, questions_per_attempt, show_results, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)""",
            (
                teacher["id"],
                data["subject_id"],
                data["title"],
                data["description"],
                data["instructions"],
                data["class_name"],
                data["duration_minutes"],
                data["opens_at"],
                data["due_at"],
                data["max_attempts"],
                data["access_code"],
                data["shuffle_questions"],
                data["questions_per_attempt"],
                data["show_results"],
                timestamp,
                timestamp,
            ),
        )
        test_id = cursor.lastrowid
        for position, question in enumerate(data["questions"]):
            conn.execute(
                """INSERT INTO teacher_test_questions (test_id, position, kind, prompt, options, correct_answer, points, explanation)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    test_id,
                    position,
                    question["kind"],
                    question["prompt"],
                    json.dumps(question["options"]),
                    question["correct_answer"],
                    question["points"],
                    question["explanation"],
                ),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        payload = _test_payload(conn, row, include_questions=True)
    finally:
        conn.close()
    return payload


@router.patch("/teacher/tests/{test_id}")
async def teacher_update_test(test_id: int, body: TestBody, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Test not found.")
        attempts = conn.execute("SELECT COUNT(*) FROM teacher_test_attempts WHERE test_id = ?", (test_id,)).fetchone()[0]
        if attempts > 0:
            raise HTTPException(409, "This test already has student attempts. Close it and create a new test to change it.")
        data = _validate_test_body(conn, teacher["id"], body)
        conn.execute(
            """UPDATE teacher_tests
               SET subject_id = ?, title = ?, description = ?, instructions = ?, class_name = ?, duration_minutes = ?,
                   opens_at = ?, due_at = ?, max_attempts = ?, access_code = ?, shuffle_questions = ?,
                   questions_per_attempt = ?, show_results = ?, updated_at = ?
               WHERE id = ? AND teacher_id = ?""",
            (
                data["subject_id"],
                data["title"],
                data["description"],
                data["instructions"],
                data["class_name"],
                data["duration_minutes"],
                data["opens_at"],
                data["due_at"],
                data["max_attempts"],
                data["access_code"],
                data["shuffle_questions"],
                data["questions_per_attempt"],
                data["show_results"],
                now_iso(),
                test_id,
                teacher["id"],
            ),
        )
        conn.execute("DELETE FROM teacher_test_questions WHERE test_id = ?", (test_id,))
        for position, question in enumerate(data["questions"]):
            conn.execute(
                """INSERT INTO teacher_test_questions (test_id, position, kind, prompt, options, correct_answer, points, explanation)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    test_id,
                    position,
                    question["kind"],
                    question["prompt"],
                    json.dumps(question["options"]),
                    question["correct_answer"],
                    question["points"],
                    question["explanation"],
                ),
            )
        conn.commit()
        refreshed = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        payload = _test_payload(conn, refreshed, include_questions=True)
    finally:
        conn.close()
    return payload


@router.post("/teacher/tests/{test_id}/publish")
async def teacher_publish_test(test_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Test not found.")
        question_count = conn.execute("SELECT COUNT(*) FROM teacher_test_questions WHERE test_id = ?", (test_id,)).fetchone()[0]
        if question_count == 0:
            raise HTTPException(400, "Add at least one question before publishing.")
        timestamp = now_iso()
        conn.execute(
            "UPDATE teacher_tests SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?",
            (timestamp, timestamp, test_id),
        )
        conn.commit()
        refreshed = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        payload = _test_payload(conn, refreshed, include_questions=True)
    finally:
        conn.close()
    return payload


@router.post("/teacher/tests/{test_id}/close")
async def teacher_close_test(test_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Test not found.")
        conn.execute("UPDATE teacher_tests SET status = 'closed', updated_at = ? WHERE id = ?", (now_iso(), test_id))
        conn.commit()
        refreshed = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        payload = _test_payload(conn, refreshed, include_questions=True)
    finally:
        conn.close()
    return payload


@router.delete("/teacher/tests/{test_id}")
async def teacher_delete_test(test_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT id FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Test not found.")
        conn.execute("DELETE FROM teacher_tests WHERE id = ?", (test_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": test_id}


@router.get("/teacher/tests/{test_id}/attempts")
async def teacher_test_attempts(test_id: int, teacher: dict = Depends(current_teacher)):
    conn = get_conn()
    try:
        test = conn.execute("SELECT * FROM teacher_tests WHERE id = ? AND teacher_id = ?", (test_id, teacher["id"])).fetchone()
        if test is None:
            raise HTTPException(404, "Test not found.")
        rows = conn.execute(
            """SELECT a.*, st.name AS student_name, st.email AS student_email, st.roll_no, st.class_name
               FROM teacher_test_attempts a JOIN teacher_students st ON st.id = a.student_id
               WHERE a.test_id = ? ORDER BY (a.status = 'submitted') DESC, a.submitted_at DESC, a.id DESC""",
            (test_id,),
        ).fetchall()
        payload = []
        for row in rows:
            percent = round((row["score"] / row["max_score"]) * 100, 1) if row["max_score"] else 0
            payload.append(
                {
                    "id": row["id"],
                    "student_id": row["student_id"],
                    "student_name": row["student_name"],
                    "student_email": row["student_email"],
                    "roll_no": row["roll_no"],
                    "class_name": row["class_name"],
                    "status": row["status"],
                    "score": row["score"],
                    "max_score": row["max_score"],
                    "percent": percent,
                    "tab_switches": row["tab_switches"],
                    "auto_submitted": bool(row["auto_submitted"]),
                    "started_at": row["started_at"],
                    "submitted_at": row["submitted_at"],
                }
            )
        stats = _test_stats(conn, test_id)
    finally:
        conn.close()
    return {"test": {"id": test["id"], "title": test["title"]}, "attempts": payload, "stats": stats}


# ------------------------------------------------------------------ test import (PDF / DOCX / text)


DOC_MAX_BYTES = 8 * 1024 * 1024
_NUMBERED_Q_RE = re.compile(r"^\s*(?:Q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[\).:\-]\s*(.+)$", re.IGNORECASE)
_OPTION_RE = re.compile(r"^\s*[\(\[]?([A-Fa-f])[\)\].:\-]\s*(.+?)\s*$")
_ANSWER_RE = re.compile(r"^\s*(?:Correct\s+answer|Answer\s+key|Answer|Ans(?:wer)?|Key|Correct\s+option)\s*[:=\-]?\s*(.+?)\s*$", re.IGNORECASE)
_EXPLANATION_RE = re.compile(r"^\s*(?:Explanation|Reason|Why)\s*[:=\-]\s*(.+?)\s*$", re.IGNORECASE)
_INLINE_MARKER_RE = re.compile(r"(?<=\S)[ \t]+(?=[\(\[]?[A-F][\)\].][ \t]+\S)")
_KEY_LINE_RE = re.compile(r"^\s*(\d{1,3})\s*[\).:\-]?\s*(?:[\(\[]?([A-Fa-f])[\)\].:\-]?|(True|False|T|F))\s*$", re.IGNORECASE)


def _extract_document_text(filename: str, data: bytes) -> str:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext in ("txt", "md", "markdown", "csv", "text"):
        for encoding in ("utf-8-sig", "utf-16", "latin-1"):
            try:
                return data.decode(encoding)
            except UnicodeDecodeError:
                continue
        raise HTTPException(400, "Could not read this text file.")
    if ext == "docx":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                xml_bytes = archive.read("word/document.xml")
        except (zipfile.BadZipFile, KeyError):
            raise HTTPException(400, "This doesn't look like a valid .docx document.")
        namespace = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        root = ET.fromstring(xml_bytes)
        paragraphs = []
        for paragraph in root.iter(f"{namespace}p"):
            text = "".join(node.text or "" for node in paragraph.iter(f"{namespace}t"))
            paragraphs.append(text)
        return "\n".join(paragraphs)
    if ext == "pdf":
        try:
            from pypdf import PdfReader
        except ImportError:
            raise HTTPException(503, "PDF import is not available on this server right now. Upload DOCX or TXT instead.")
        try:
            reader = PdfReader(io.BytesIO(data))
            pages = []
            for page in reader.pages:
                try:
                    pages.append(page.extract_text() or "")
                except Exception:
                    pages.append("")
            return "\n".join(pages)
        except Exception:
            raise HTTPException(400, "Could not read this PDF. Make sure it is not password-protected or image-only (scanned).")
    if ext == "doc":
        raise HTTPException(400, "Legacy .doc files aren't supported. Save the document as .docx or PDF and upload it again.")
    raise HTTPException(400, "Unsupported file type. Upload a PDF, DOCX, TXT, MD or CSV file.")


def _split_inline_options(line: str) -> list[str]:
    matches = list(_INLINE_MARKER_RE.finditer(line))
    if len(matches) < 2:
        return [line]
    parts: list[str] = []
    last = 0
    for match in matches:
        parts.append(line[last:match.start()].strip())
        last = match.start()
    parts.append(line[last:].strip())
    return [part for part in parts if part]


def _resolve_option_answer(raw: str, options: list[str]) -> Optional[int]:
    value = (raw or "").strip().strip("*_`\"' ")
    if not value:
        return None
    low = value.lower()
    for index, option in enumerate(options):
        if option.lower() == low:
            return index
    letter_match = re.match(r"^(?:option\s*)?[\(\[]?([a-f])(?:[\)\].:\-,]|\s|$)", low)
    if letter_match:
        index = ord(letter_match.group(1)) - 97
        if 0 <= index < len(options):
            return index
    digit_match = re.match(r"^(\d{1,2})(?:[\)\].:\-,]|\s|$)", low)
    if digit_match:
        number = int(digit_match.group(1))
        if number == 0:
            return 0
        if 1 <= number <= len(options):
            return number - 1
    return None


def _resolve_tf_answer(raw: str) -> Optional[str]:
    value = (raw or "").strip().strip("*_`\"' ").lower()
    if not value:
        return None
    if value in ("true", "t"):
        return "True"
    if value in ("false", "f"):
        return "False"
    letter_match = re.match(r"^[\(\[]?([a-f])(?:[\)\].:\-,]|\s|$)", value)
    if letter_match:
        if letter_match.group(1) == "a":
            return "True"
        if letter_match.group(1) == "b":
            return "False"
    return None


def _parse_questions_from_text(text: str) -> tuple[list[dict], list[str]]:
    normalized = text.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ").replace("\u200b", "")
    raw_lines = normalized.split("\n")

    # Optional trailing answer key: "Answer Key" header followed by "1. B", "2. True" rows.
    answer_key: dict[int, str] = {}
    key_start = None
    for index, raw in enumerate(raw_lines):
        if re.match(r"^\s*(?:answer\s+key|answers\s+key|answers)\s*:?\s*$", raw, re.IGNORECASE):
            key_start = index
            break
    if key_start is not None:
        for raw in raw_lines[key_start + 1:]:
            match = _KEY_LINE_RE.match(raw.strip())
            if not match:
                continue
            number = int(match.group(1))
            if match.group(2):
                answer_key[number] = match.group(2).upper()
            elif match.group(3):
                answer_key[number] = "True" if match.group(3).lower() in ("true", "t") else "False"
        raw_lines = raw_lines[:key_start]

    lines: list[str] = []
    for raw in raw_lines:
        cleaned = re.sub(r"[ \t]+", " ", raw).strip()
        if not cleaned:
            continue
        if re.match(r"^\s*(?:page\s+)?\d{1,3}\s*(?:of\s*\d{1,3})?\s*$", cleaned, re.IGNORECASE):
            continue
        for part in _split_inline_options(cleaned):
            lines.append(part)

    blocks: list[list[str]] = []
    current: Optional[list[str]] = None
    for line in lines:
        if _ANSWER_RE.match(line) or _EXPLANATION_RE.match(line) or _OPTION_RE.match(line):
            if current is not None:
                current.append(line)
            continue
        if _NUMBERED_Q_RE.match(line):
            current = [line]
            blocks.append(current)
        elif current is not None:
            current.append(line)

    questions: list[dict] = []
    warnings: list[str] = []

    for block in blocks:
        first = block[0]
        start_match = _NUMBERED_Q_RE.match(first)
        if not start_match:
            continue
        number = int(start_match.group(1))
        prompt_parts = [start_match.group(2).strip()]
        option_map: dict[int, str] = {}
        answer_raw = ""
        explanation = ""
        for line in block[1:]:
            answer_match = _ANSWER_RE.match(line)
            if answer_match and not answer_raw:
                answer_raw = answer_match.group(1).strip()
                continue
            explanation_match = _EXPLANATION_RE.match(line)
            if explanation_match and not explanation:
                explanation = explanation_match.group(1).strip()
                continue
            option_match = _OPTION_RE.match(line)
            if option_match:
                index = ord(option_match.group(1).upper()) - 65
                if 0 <= index < 6 and index not in option_map:
                    option_map[index] = option_match.group(2).strip()
                    continue
            if not answer_raw and not explanation:
                prompt_parts.append(line)
        prompt = re.sub(r"\s+", " ", " ".join(prompt_parts)).strip()
        if len(prompt) < 2:
            continue
        options = [option_map[key] for key in sorted(option_map)]
        if not answer_raw and number in answer_key:
            answer_raw = answer_key[number]

        if len(options) >= 2 and {option.lower() for option in options} == {"true", "false"}:
            answer = _resolve_tf_answer(answer_raw)
            if answer is None:
                warnings.append(f"Question {number} skipped: could not detect a True/False answer.")
                continue
            questions.append(
                {
                    "kind": "true_false",
                    "prompt": prompt[:1200],
                    "options": ["True", "False"],
                    "correct_answer": answer,
                    "points": 1,
                    "explanation": explanation[:500],
                }
            )
            continue

        if len(options) >= 2:
            correct_index = _resolve_option_answer(answer_raw, options)
            if correct_index is None:
                warnings.append(f"Question {number} skipped: could not detect which option is correct.")
                continue
            questions.append(
                {
                    "kind": "mcq",
                    "prompt": prompt[:1200],
                    "options": [option[:300] for option in options[:6]],
                    "correct_answer": str(correct_index),
                    "points": 1,
                    "explanation": explanation[:500],
                }
            )
            continue

        tf_answer = _resolve_tf_answer(answer_raw)
        if tf_answer is not None:
            questions.append(
                {
                    "kind": "true_false",
                    "prompt": prompt[:1200],
                    "options": ["True", "False"],
                    "correct_answer": tf_answer,
                    "points": 1,
                    "explanation": explanation[:500],
                }
            )
        else:
            warnings.append(f"Question {number} skipped: no answer options were found.")
        if len(questions) >= 100:
            warnings.append("Only the first 100 questions were imported.")
            break

    return questions, warnings


async def _ai_import_questions(text: str) -> list[dict]:
    from .gemini import _generate, _parse_json

    excerpt = text.strip()[:12000]
    if len(excerpt) < 40:
        return []
    prompt = f"""You are EchoCare AI. Build a multiple-choice test from the study document below.
Rules:
- Create up to 20 questions (fewer if the document is short).
- If the document already contains questions with answers, keep them and fix the formatting.
- Otherwise write questions that are answerable from the document content.
- Each question has exactly 4 options and exactly one correct answer.
- "answer" is the 0-based index (0-3) of the correct option.
- "explanation" is one short sentence explaining the answer.
- "kind" is "mcq" (or "true_false" with options ["True","False"] and answer 0 for True or 1 for False).

Document:
{excerpt}

Respond ONLY with JSON: {{"questions": [{{"kind": "mcq", "question": "...", "options": ["...", "...", "...", "..."], "answer": 0, "explanation": "..."}}]}}"""
    raw = await _generate(prompt, json_mode=True, temperature=0.3, max_output=6000, timeout=90)
    data = _parse_json(raw)
    items = data.get("questions")
    if not isinstance(items, list):
        return []
    incoming: list[TestQuestionIn] = []
    for item in items[:20]:
        if not isinstance(item, dict):
            continue
        kind = "true_false" if str(item.get("kind") or "").lower() == "true_false" else "mcq"
        question_text = clean_text(str(item.get("question") or ""), 1200)
        if len(question_text) < 2:
            continue
        explanation = clean_text(str(item.get("explanation") or ""), 500)
        if kind == "true_false":
            raw_answer = item.get("answer", 0)
            answer_text = str(raw_answer).strip().lower()
            if answer_text in ("1", "false", "f", "b"):
                correct = "False"
            else:
                correct = "True"
            incoming.append(
                TestQuestionIn(kind="true_false", prompt=question_text, options=["True", "False"], correct_answer=correct, explanation=explanation)
            )
            continue
        raw_options = item.get("options")
        options = [clean_text(str(option), 300) for option in raw_options] if isinstance(raw_options, list) else []
        options = [option for option in options if option]
        try:
            answer_index = int(item.get("answer", 0))
        except (TypeError, ValueError):
            answer_index = 0
        if len(options) != 4 or not (0 <= answer_index < len(options)):
            continue
        incoming.append(
            TestQuestionIn(
                kind="mcq",
                prompt=question_text,
                options=options,
                correct_answer=str(answer_index),
                explanation=explanation,
            )
        )
    if not incoming:
        return []
    try:
        return _clean_questions(incoming)
    except HTTPException:
        return []


@router.post("/teacher/tests/import")
async def teacher_import_test(file: UploadFile = File(...), teacher: dict = Depends(current_teacher)):
    filename = (file.filename or "document").strip()
    data = await file.read(DOC_MAX_BYTES + 1)
    if len(data) > DOC_MAX_BYTES:
        raise HTTPException(413, "File is too large. The maximum size is 8 MB.")
    if not data:
        raise HTTPException(400, "The uploaded file is empty.")
    text = _extract_document_text(filename, data)[:200000]
    if len(text.strip()) < 10:
        raise HTTPException(400, "No readable text was found in this file. If it is a scanned PDF, try a text-based document.")
    questions, warnings = _parse_questions_from_text(text)
    source = "document"
    if not questions:
        try:
            questions = await _ai_import_questions(text)
            if questions:
                source = "ai"
                warnings.insert(0, "Questions were generated by Echo AI from the document content. Review them before saving.")
        except Exception:
            questions = []
    if not questions:
        raise HTTPException(
            422,
            "No questions with answers were detected. Format each question as '1. Question?', options as 'A) ... B) ...', "
            "and the answer as 'Answer: B'. You can also type questions manually.",
        )
    stem = re.sub(r"[_\-.]+", " ", filename.rsplit(".", 1)[0]).strip() or "Imported test"
    return {
        "filename": filename,
        "title": stem[:120],
        "count": len(questions),
        "source": source,
        "warnings": warnings[:12],
        "questions": questions,
        "chars": len(text),
    }


# ------------------------------------------------------------------ tests (student)


def _student_for_user(conn, teacher_id: int, user_id: int):
    return conn.execute(
        "SELECT * FROM teacher_students WHERE teacher_id = ? AND user_id = ?", (teacher_id, user_id)
    ).fetchone()


def _test_applies_to_enrollment(conn, test, enrollment) -> bool:
    if test["teacher_id"] != enrollment["teacher_id"]:
        return False
    if test["class_name"]:
        if (enrollment["class_name"] or "").strip().lower() != test["class_name"].strip().lower():
            return False
    if test["subject_id"] is not None:
        linked = conn.execute(
            "SELECT 1 FROM teacher_student_subjects WHERE student_id = ? AND subject_id = ?",
            (enrollment["id"], test["subject_id"]),
        ).fetchone()
        if not linked:
            return False
    return True


def _test_availability(test, now: datetime) -> tuple[str, Optional[str]]:
    if test["status"] == "closed":
        return "closed", "This test has been closed by your teacher."
    if test["status"] != "published":
        return "hidden", "This test is not published yet."
    opens = parse_dt(test["opens_at"])
    due = parse_dt(test["due_at"])
    if opens and now < opens:
        return "upcoming", f"This test opens {opens.strftime('%d %b %Y, %I:%M %p UTC')}."
    if due and now > due:
        return "expired", "The deadline for this test has passed."
    return "open", None


def _attempt_summary(conn, test_id: int, enrollment_id: int) -> dict:
    rows = conn.execute(
        "SELECT id, status, score, max_score, submitted_at, started_at FROM teacher_test_attempts WHERE test_id = ? AND student_id = ? ORDER BY id ASC",
        (test_id, enrollment_id),
    ).fetchall()
    submitted = [row for row in rows if row["status"] == "submitted"]
    in_progress = next((row for row in rows if row["status"] == "in_progress"), None)
    best = max((round((row["score"] / row["max_score"]) * 100, 1) if row["max_score"] else 0 for row in submitted), default=None)
    return {
        "attempts_used": len(rows),
        "submissions": len(submitted),
        "in_progress_attempt_id": in_progress["id"] if in_progress else None,
        "best_percent": best,
        "attempts": [
            {
                "id": row["id"],
                "status": row["status"],
                "score": row["score"],
                "max_score": row["max_score"],
                "percent": round((row["score"] / row["max_score"]) * 100, 1) if row["max_score"] else 0,
                "started_at": row["started_at"],
                "submitted_at": row["submitted_at"],
            }
            for row in rows
        ],
    }


def _student_tests_for_user(conn, user_id: int) -> list[dict]:
    enrollments = conn.execute("SELECT * FROM teacher_students WHERE user_id = ?", (user_id,)).fetchall()
    now = datetime.now(timezone.utc)
    seen: set[int] = set()
    result: list[dict] = []
    for enrollment in enrollments:
        tests = conn.execute(
            """SELECT * FROM teacher_tests WHERE teacher_id = ? AND status IN ('published', 'closed') ORDER BY created_at DESC, id DESC""",
            (enrollment["teacher_id"],),
        ).fetchall()
        for test in tests:
            if test["id"] in seen or not _test_applies_to_enrollment(conn, test, enrollment):
                continue
            seen.add(test["id"])
            summary = _attempt_summary(conn, test["id"], enrollment["id"])
            availability, reason = _test_availability(test, now)
            if availability == "closed" and summary["attempts_used"] == 0:
                continue
            can_attempt = summary["in_progress_attempt_id"] is not None or (
                availability == "open" and summary["attempts_used"] < test["max_attempts"]
            )
            subject = (
                conn.execute("SELECT name, color FROM teacher_subjects WHERE id = ?", (test["subject_id"],)).fetchone()
                if test["subject_id"]
                else None
            )
            teacher = conn.execute("SELECT name FROM teacher_accounts WHERE id = ?", (test["teacher_id"],)).fetchone()
            questions = conn.execute(
                "SELECT id, points FROM teacher_test_questions WHERE test_id = ?", (test["id"],)
            ).fetchall()
            result.append(
                {
                    "id": test["id"],
                    "title": test["title"],
                    "description": test["description"],
                    "instructions": test["instructions"],
                    "subject_id": test["subject_id"],
                    "subject_name": subject["name"] if subject else None,
                    "subject_color": subject["color"] if subject else None,
                    "teacher_name": teacher["name"] if teacher else "Teacher",
                    "class_name": test["class_name"],
                    "duration_minutes": test["duration_minutes"],
                    "opens_at": test["opens_at"],
                    "due_at": test["due_at"],
                    "max_attempts": test["max_attempts"],
                    "access_code_required": bool(test["access_code"]),
                    "shuffle_questions": bool(test["shuffle_questions"]),
                    "questions_per_attempt": int(test["questions_per_attempt"] or 0),
                    "show_results": bool(test["show_results"]),
                    "status": test["status"],
                    "availability": availability,
                    "availability_reason": reason,
                    "can_attempt": can_attempt,
                    "question_count": len(questions),
                    "total_points": round(sum(q["points"] for q in questions), 2),
                    **summary,
                }
            )
    result.sort(key=lambda item: (0 if item["can_attempt"] else 1, item["availability"] != "upcoming", item["title"].lower()))
    return result


@router.get("/tests")
async def student_list_tests(user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        tests = _student_tests_for_user(conn, user["id"])
    finally:
        conn.close()
    return {"tests": tests, "total": len(tests)}


def _attempt_question_ids(attempt) -> list[int]:
    try:
        raw = attempt["question_ids"] or ""
    except (IndexError, KeyError):
        return []
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    ids: list[int] = []
    for value in parsed:
        try:
            ids.append(int(value))
        except (TypeError, ValueError):
            continue
    return ids


def _select_test_questions(test, questions) -> list:
    items = list(questions)
    limit = int(test["questions_per_attempt"] or 0)
    if limit > 0 and limit < len(items):
        return random.sample(items, limit)
    if test["shuffle_questions"]:
        random.shuffle(items)
    return items


def _ordered_attempt_questions(questions, ids: list[int]) -> list:
    if not ids:
        return []
    by_id = {question["id"]: question for question in questions}
    return [by_id[question_id] for question_id in ids if question_id in by_id]


def _attempt_start_payload(conn, test, enrollment, attempt) -> dict:
    started = parse_dt(attempt["started_at"]) or datetime.now(timezone.utc)
    expires_at = None
    if test["duration_minutes"] > 0:
        expires_at = (started + timedelta(minutes=test["duration_minutes"])).isoformat()
    all_questions = conn.execute(
        "SELECT * FROM teacher_test_questions WHERE test_id = ? ORDER BY position ASC, id ASC", (test["id"],)
    ).fetchall()
    stored_ids = _attempt_question_ids(attempt)
    ordered = _ordered_attempt_questions(all_questions, stored_ids)
    if ordered:
        questions = ordered
    else:
        questions = _select_test_questions(test, all_questions)
        stored_ids = [question["id"] for question in questions]
        selected_max = round(sum(question["points"] for question in questions), 2)
        conn.execute(
            "UPDATE teacher_test_attempts SET question_ids = ?, max_score = ? WHERE id = ?",
            (json.dumps(stored_ids), selected_max, attempt["id"]),
        )
        conn.commit()
    question_items = [
        {"id": q["id"], "kind": q["kind"], "prompt": q["prompt"], "options": json.loads(q["options"] or "[]"), "points": q["points"]}
        for q in questions
    ]
    teacher = conn.execute("SELECT name FROM teacher_accounts WHERE id = ?", (test["teacher_id"],)).fetchone()
    saved_answers = {}
    try:
        saved_answers = json.loads(attempt["answers"] or "{}")
    except (TypeError, ValueError):
        pass
    return {
        "attempt": {
            "id": attempt["id"],
            "started_at": attempt["started_at"],
            "expires_at": expires_at,
            "saved_answers": saved_answers,
        },
        "test": {
            "id": test["id"],
            "title": test["title"],
            "description": test["description"],
            "instructions": test["instructions"],
            "teacher_name": teacher["name"] if teacher else "Teacher",
            "duration_minutes": test["duration_minutes"],
            "show_results": bool(test["show_results"]),
            "questions": question_items,
        },
        "server_now": now_iso(),
    }


@router.post("/tests/{test_id}/start")
async def student_start_test(test_id: int, body: StudentStartBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        test = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        if test is None:
            raise HTTPException(404, "Test not found.")
        enrollment = _student_for_user(conn, test["teacher_id"], user["id"])
        if enrollment is None or not _test_applies_to_enrollment(conn, test, enrollment):
            raise HTTPException(403, "This test is not assigned to you.")
        existing = conn.execute(
            "SELECT * FROM teacher_test_attempts WHERE test_id = ? AND student_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1",
            (test_id, enrollment["id"]),
        ).fetchone()
        if existing is not None:
            return _attempt_start_payload(conn, test, enrollment, existing)
        now = datetime.now(timezone.utc)
        availability, reason = _test_availability(test, now)
        if availability != "open":
            raise HTTPException(409, reason or "This test is not available right now.")
        used = conn.execute(
            "SELECT COUNT(*) FROM teacher_test_attempts WHERE test_id = ? AND student_id = ?", (test_id, enrollment["id"])
        ).fetchone()[0]
        if used >= test["max_attempts"]:
            raise HTTPException(409, f"You have already used all {test['max_attempts']} attempt(s) for this test.")
        if test["access_code"]:
            supplied = (body.access_code or "").strip()
            if not hmac.compare_digest(supplied.encode(), test["access_code"].encode()):
                raise HTTPException(403, "The test access code is incorrect.")
        max_score = conn.execute(
            "SELECT COALESCE(SUM(points), 0) FROM teacher_test_questions WHERE test_id = ?", (test_id,)
        ).fetchone()[0]
        cursor = conn.execute(
            """INSERT INTO teacher_test_attempts (test_id, student_id, user_id, status, answers, score, max_score, started_at)
               VALUES (?, ?, ?, 'in_progress', '{}', 0, ?, ?)""",
            (test_id, enrollment["id"], user["id"], max_score, now.isoformat()),
        )
        conn.commit()
        attempt = conn.execute("SELECT * FROM teacher_test_attempts WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return _attempt_start_payload(conn, test, enrollment, attempt)
    finally:
        conn.close()


def _result_payload(test, attempt, review: Optional[list[dict]] = None) -> dict:
    percent = round((attempt["score"] / attempt["max_score"]) * 100, 1) if attempt["max_score"] else 0
    payload = {
        "attempt_id": attempt["id"],
        "test_id": test["id"],
        "title": test["title"],
        "status": attempt["status"],
        "score": attempt["score"],
        "max_score": attempt["max_score"],
        "percent": percent,
        "tab_switches": attempt["tab_switches"],
        "auto_submitted": bool(attempt["auto_submitted"]),
        "submitted_at": attempt["submitted_at"],
        "show_results": bool(test["show_results"]),
    }
    if test["show_results"] and review is not None:
        payload["review"] = review
    return payload


@router.post("/tests/{test_id}/submit")
async def student_submit_test(test_id: int, body: TestSubmitBody, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        test = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        if test is None:
            raise HTTPException(404, "Test not found.")
        attempt = conn.execute("SELECT * FROM teacher_test_attempts WHERE id = ? AND test_id = ?", (body.attempt_id, test_id)).fetchone()
        if attempt is None or attempt["user_id"] != user["id"]:
            raise HTTPException(404, "Test attempt not found.")
        if attempt["status"] == "submitted":
            raise HTTPException(409, "This attempt has already been submitted.")
        questions = conn.execute(
            "SELECT * FROM teacher_test_questions WHERE test_id = ? ORDER BY position ASC, id ASC", (test_id,)
        ).fetchall()
        attempt_ids = _attempt_question_ids(attempt)
        ordered_questions = _ordered_attempt_questions(questions, attempt_ids)
        if ordered_questions:
            questions = ordered_questions
        normalized_answers: dict[str, str] = {}
        for key, value in (body.answers or {}).items():
            if not str(key).isdigit():
                continue
            normalized_answers[str(int(key))] = str(value if value is not None else "").strip()[:400]
        score = 0.0
        max_score = 0.0
        review: list[dict] = []
        for question in questions:
            max_score += question["points"]
            try:
                options = json.loads(question["options"] or "[]")
            except (TypeError, ValueError):
                options = []
            given = normalized_answers.get(str(question["id"]), "")
            correct = str(question["correct_answer"])
            is_correct = bool(given) and hmac.compare_digest(given.encode(), correct.encode())
            if is_correct:
                score += question["points"]
            review.append(
                {
                    "question_id": question["id"],
                    "prompt": question["prompt"],
                    "kind": question["kind"],
                    "options": options,
                    "given": given,
                    "correct_answer": correct,
                    "is_correct": is_correct,
                    "points": question["points"],
                    "earned": question["points"] if is_correct else 0,
                    "explanation": question["explanation"],
                }
            )
        submitted_at = datetime.now(timezone.utc)
        late = False
        if test["duration_minutes"] > 0:
            started = parse_dt(attempt["started_at"])
            if started and submitted_at > started + timedelta(minutes=test["duration_minutes"], seconds=30):
                late = True
        auto_submitted = 1 if (body.auto_submitted or late) else 0
        tab_switches = max(0, min(int(body.tab_switches or 0), 999))
        conn.execute(
            """UPDATE teacher_test_attempts
               SET status = 'submitted', answers = ?, score = ?, max_score = ?, tab_switches = ?, auto_submitted = ?, submitted_at = ?
               WHERE id = ? AND status = 'in_progress'""",
            (
                json.dumps(normalized_answers),
                round(score, 2),
                round(max_score, 2),
                tab_switches,
                auto_submitted,
                submitted_at.isoformat(),
                attempt["id"],
            ),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM teacher_test_attempts WHERE id = ?", (attempt["id"],)).fetchone()
        return _result_payload(test, updated, review)
    finally:
        conn.close()


@router.get("/tests/{test_id}/result/{attempt_id}")
async def student_test_result(test_id: int, attempt_id: int, user: dict = Depends(current_user)):
    conn = get_conn()
    try:
        test = conn.execute("SELECT * FROM teacher_tests WHERE id = ?", (test_id,)).fetchone()
        attempt = conn.execute(
            "SELECT * FROM teacher_test_attempts WHERE id = ? AND test_id = ?", (attempt_id, test_id)
        ).fetchone()
        if test is None or attempt is None or attempt["user_id"] != user["id"]:
            raise HTTPException(404, "Test result not found.")
        if attempt["status"] != "submitted":
            raise HTTPException(409, "This attempt has not been submitted yet.")
        review = None
        if test["show_results"]:
            try:
                saved = json.loads(attempt["answers"] or "{}")
            except (TypeError, ValueError):
                saved = {}
            questions = conn.execute(
                "SELECT * FROM teacher_test_questions WHERE test_id = ? ORDER BY position ASC, id ASC", (test_id,)
            ).fetchall()
            ordered_questions = _ordered_attempt_questions(questions, _attempt_question_ids(attempt))
            if ordered_questions:
                questions = ordered_questions
            review = []
            for question in questions:
                try:
                    options = json.loads(question["options"] or "[]")
                except (TypeError, ValueError):
                    options = []
                given = str(saved.get(str(question["id"]), ""))
                correct = str(question["correct_answer"])
                is_correct = bool(given) and hmac.compare_digest(given.encode(), correct.encode())
                review.append(
                    {
                        "question_id": question["id"],
                        "prompt": question["prompt"],
                        "kind": question["kind"],
                        "options": options,
                        "given": given,
                        "correct_answer": correct,
                        "is_correct": is_correct,
                        "points": question["points"],
                        "earned": question["points"] if is_correct else 0,
                        "explanation": question["explanation"],
                    }
                )
        return _result_payload(test, attempt, review)
    finally:
        conn.close()


# ------------------------------------------------------------------ admin teacher management


class AdminTeacherCreateBody(BaseModel):
    name: str
    email: str
    password: str
    school: str = ""


class AdminTeacherUpdateBody(BaseModel):
    is_active: Optional[bool] = None
    password: str = ""
    name: Optional[str] = None
    school: Optional[str] = None


def _admin_teacher_payload(conn, row) -> dict:
    payload = teacher_public(row)
    payload["student_count"] = conn.execute(
        "SELECT COUNT(*) FROM teacher_students WHERE teacher_id = ?", (row["id"],)
    ).fetchone()[0]
    payload["subject_count"] = conn.execute(
        "SELECT COUNT(*) FROM teacher_subjects WHERE teacher_id = ?", (row["id"],)
    ).fetchone()[0]
    payload["test_count"] = conn.execute("SELECT COUNT(*) FROM teacher_tests WHERE teacher_id = ?", (row["id"],)).fetchone()[0]
    payload["created_by"] = row["created_by"] or ""
    return payload


@router.get("/admin/teachers")
async def admin_list_teachers(_admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM teacher_accounts ORDER BY created_at DESC, id DESC").fetchall()
        teachers = [_admin_teacher_payload(conn, row) for row in rows]
    finally:
        conn.close()
    return teachers


@router.post("/admin/teachers")
async def admin_create_teacher(body: AdminTeacherCreateBody, admin: dict = Depends(current_admin)):
    name = clean_text(body.name, 80)
    email = normalize_email(body.email)
    if len(name) < 2:
        raise HTTPException(400, "Please enter the teacher's full name.")
    if not valid_email(email):
        raise HTTPException(400, "Enter a valid email address.")
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(400, problem)
    conn = get_conn()
    try:
        existing = conn.execute("SELECT id FROM teacher_accounts WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(409, "A teacher account with this email already exists.")
        timestamp = now_iso()
        cursor = conn.execute(
            """INSERT INTO teacher_accounts
               (name, email, password_hash, school, phone, is_active, token_version, must_change_password, created_by, created_at, updated_at)
               VALUES (?, ?, ?, ?, '', 1, 1, 1, ?, ?, ?)""",
            (name, email, hash_password(body.password), clean_text(body.school, 120), admin["email"], timestamp, timestamp),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (cursor.lastrowid,)).fetchone()
        payload = _admin_teacher_payload(conn, row)
    finally:
        conn.close()
    return payload


@router.patch("/admin/teachers/{teacher_id}")
async def admin_update_teacher(teacher_id: int, body: AdminTeacherUpdateBody, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (teacher_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Teacher account not found.")
        updates = []
        params: list = []
        revoke = False
        if body.name is not None:
            name = clean_text(body.name, 80)
            if len(name) < 2:
                raise HTTPException(400, "Please enter the teacher's full name.")
            updates.append("name = ?")
            params.append(name)
        if body.school is not None:
            updates.append("school = ?")
            params.append(clean_text(body.school, 120))
        if body.is_active is not None:
            updates.append("is_active = ?")
            params.append(1 if body.is_active else 0)
            if not body.is_active:
                revoke = True
        if body.password:
            problem = password_problem(body.password)
            if problem:
                raise HTTPException(400, problem)
            updates.append("password_hash = ?")
            params.append(hash_password(body.password))
            updates.append("must_change_password = 1")
            revoke = True
        if revoke:
            updates.append("token_version = token_version + 1")
        if not updates:
            raise HTTPException(400, "Nothing to update.")
        updates.append("updated_at = ?")
        params.append(now_iso())
        params.append(teacher_id)
        conn.execute(f"UPDATE teacher_accounts SET {', '.join(updates)} WHERE id = ?", tuple(params))
        if revoke and body.is_active is not True:
            conn.execute(
                "UPDATE classroom_sessions SET status = 'ended', ended_at = ? WHERE teacher_id = ? AND status = 'active'",
                (now_iso(), teacher_id),
            )
        conn.commit()
        refreshed = conn.execute("SELECT * FROM teacher_accounts WHERE id = ?", (teacher_id,)).fetchone()
        payload = _admin_teacher_payload(conn, refreshed)
    finally:
        conn.close()
    return payload


@router.delete("/admin/teachers/{teacher_id}")
async def admin_delete_teacher(teacher_id: int, _admin: dict = Depends(current_admin)):
    conn = get_conn()
    try:
        row = conn.execute("SELECT id FROM teacher_accounts WHERE id = ?", (teacher_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Teacher account not found.")
        conn.execute(
            "UPDATE classroom_sessions SET status = 'ended', ended_at = ? WHERE teacher_id = ? AND status = 'active'",
            (now_iso(), teacher_id),
        )
        conn.execute("DELETE FROM teacher_accounts WHERE id = ?", (teacher_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "id": teacher_id}
