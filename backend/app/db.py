import sqlite3

from .config import database_path

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    preferences TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lectures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    source_lang TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    summary TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    ended_at TEXT
);

CREATE TABLE IF NOT EXISTS segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lecture_id INTEGER NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    original TEXT NOT NULL,
    translation TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lecture_id INTEGER REFERENCES lectures(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'New conversation',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS flashcards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lecture_id INTEGER NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    learned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vocabulary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    word TEXT NOT NULL,
    meaning TEXT NOT NULL DEFAULT '',
    translation TEXT NOT NULL DEFAULT '',
    example TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS planner_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'violet',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS planner_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id INTEGER REFERENCES planner_subjects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS bookmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lecture_id INTEGER NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
    segment_id INTEGER REFERENCES segments(id) ON DELETE SET NULL,
    label TEXT NOT NULL DEFAULT '',
    excerpt TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS moods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mood TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 3,
    note TEXT NOT NULL DEFAULT '',
    logged_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    mood TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS diary_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lecture_id INTEGER REFERENCES lectures(id) ON DELETE SET NULL,
    lecture_title TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'task',
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL DEFAULT '',
    due_text TEXT NOT NULL DEFAULT '',
    steps TEXT NOT NULL DEFAULT '[]',
    done_steps TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL DEFAULT 'lecture',
    mention TEXT NOT NULL DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS languages (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    native TEXT NOT NULL DEFAULT '',
    speech INTEGER NOT NULL DEFAULT 1,
    rtl INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classroom_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    admin_email TEXT NOT NULL DEFAULT '',
    admin_name TEXT NOT NULL DEFAULT '',
    teacher_id INTEGER NOT NULL DEFAULT 0,
    subject_id INTEGER,
    class_name TEXT NOT NULL DEFAULT '',
    deck_name TEXT NOT NULL,
    deck_kind TEXT NOT NULL,
    deck_path TEXT NOT NULL,
    deck_size INTEGER NOT NULL DEFAULT 0,
    total_slides INTEGER NOT NULL DEFAULT 0,
    slide_index INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    ended_at TEXT
);

CREATE TABLE IF NOT EXISTS teacher_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    school TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    token_version INTEGER NOT NULL DEFAULT 1,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT,
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_login_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER REFERENCES teacher_accounts(id) ON DELETE SET NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    success INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL REFERENCES teacher_accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'violet',
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(teacher_id, name COLLATE NOCASE)
);

CREATE TABLE IF NOT EXISTS teacher_students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL REFERENCES teacher_accounts(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    roll_no TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    invite_code TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'invited',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(teacher_id, email)
);

CREATE TABLE IF NOT EXISTS teacher_student_subjects (
    student_id INTEGER NOT NULL REFERENCES teacher_students(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES teacher_subjects(id) ON DELETE CASCADE,
    PRIMARY KEY (student_id, subject_id)
);

CREATE TABLE IF NOT EXISTS teacher_tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL REFERENCES teacher_accounts(id) ON DELETE CASCADE,
    subject_id INTEGER REFERENCES teacher_subjects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    instructions TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    opens_at TEXT NOT NULL DEFAULT '',
    due_at TEXT NOT NULL DEFAULT '',
    max_attempts INTEGER NOT NULL DEFAULT 1,
    access_code TEXT NOT NULL DEFAULT '',
    shuffle_questions INTEGER NOT NULL DEFAULT 0,
    questions_per_attempt INTEGER NOT NULL DEFAULT 0,
    show_results INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    published_at TEXT
);

CREATE TABLE IF NOT EXISTS teacher_test_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_id INTEGER NOT NULL REFERENCES teacher_tests(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'mcq',
    prompt TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]',
    correct_answer TEXT NOT NULL DEFAULT '',
    points REAL NOT NULL DEFAULT 1,
    explanation TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS teacher_test_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_id INTEGER NOT NULL REFERENCES teacher_tests(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES teacher_students(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    answers TEXT NOT NULL DEFAULT '{}',
    question_ids TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL DEFAULT 0,
    max_score REAL NOT NULL DEFAULT 0,
    tab_switches INTEGER NOT NULL DEFAULT 0,
    auto_submitted INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    submitted_at TEXT
);
"""

# Indexes run after column migrations so older databases gain new columns first.
INDEXES = """
CREATE INDEX IF NOT EXISTS idx_contact_created ON contact_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_classroom_status ON classroom_sessions(status);
CREATE INDEX IF NOT EXISTS idx_classroom_teacher ON classroom_sessions(teacher_id, status);
CREATE INDEX IF NOT EXISTS idx_teacher_events_email ON teacher_login_events(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_students_teacher ON teacher_students(teacher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_students_user ON teacher_students(user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_subjects_teacher ON teacher_subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_tests_teacher ON teacher_tests(teacher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_questions_test ON teacher_test_questions(test_id, position);
CREATE INDEX IF NOT EXISTS idx_teacher_attempts_test ON teacher_test_attempts(test_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_attempts_student ON teacher_test_attempts(student_id, test_id);
CREATE INDEX IF NOT EXISTS idx_segments_lecture ON segments(lecture_id, seq);
CREATE INDEX IF NOT EXISTS idx_lectures_user ON lectures(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_flashcards_lecture ON flashcards(lecture_id);
CREATE INDEX IF NOT EXISTS idx_planner_tasks_user ON planner_tasks(user_id, completed, due_date);
CREATE INDEX IF NOT EXISTS idx_bookmarks_lecture ON bookmarks(lecture_id);
CREATE INDEX IF NOT EXISTS idx_moods_user ON moods(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_journals_user ON journals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diary_user ON diary_entries(user_id, due_date, completed);
CREATE INDEX IF NOT EXISTS idx_diary_lecture ON diary_entries(lecture_id);
"""

# Columns added to `lectures` after the original release; applied idempotently.
LECTURE_COLUMNS = {
    "kind": "TEXT NOT NULL DEFAULT 'live'",
    "subject": "TEXT NOT NULL DEFAULT ''",
    "description": "TEXT NOT NULL DEFAULT ''",
    "audio_path": "TEXT NOT NULL DEFAULT ''",
    "audio_mime": "TEXT NOT NULL DEFAULT ''",
    "audio_size": "INTEGER NOT NULL DEFAULT 0",
    "processing_error": "TEXT NOT NULL DEFAULT ''",
    "duration_seconds": "INTEGER NOT NULL DEFAULT 0",
    "progress": "INTEGER NOT NULL DEFAULT 0",
}

# Columns added after the original release; applied idempotently.
ADMIN_COLUMNS = {
    "role": "TEXT NOT NULL DEFAULT 'admin'",
}

CLASSROOM_COLUMNS = {
    "teacher_id": "INTEGER NOT NULL DEFAULT 0",
    "subject_id": "INTEGER",
    "class_name": "TEXT NOT NULL DEFAULT ''",
}

TEST_COLUMNS = {
    "questions_per_attempt": "INTEGER NOT NULL DEFAULT 0",
}

ATTEMPT_COLUMNS = {
    "question_ids": "TEXT NOT NULL DEFAULT ''",
}


def get_conn() -> sqlite3.Connection:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    conn.execute("PRAGMA synchronous = NORMAL")
    return conn


def _add_missing_columns(conn: sqlite3.Connection, table: str, columns: dict[str, str]) -> None:
    existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
    for name, ddl in columns.items():
        if name not in existing:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")


def _migrate(conn: sqlite3.Connection) -> None:
    _add_missing_columns(conn, "lectures", LECTURE_COLUMNS)
    _add_missing_columns(conn, "admins", ADMIN_COLUMNS)
    _add_missing_columns(conn, "classroom_sessions", CLASSROOM_COLUMNS)
    _add_missing_columns(conn, "teacher_tests", TEST_COLUMNS)
    _add_missing_columns(conn, "teacher_test_attempts", ATTEMPT_COLUMNS)


def init_db() -> None:
    from . import languages

    conn = get_conn()
    try:
        try:
            conn.execute("PRAGMA journal_mode = WAL")
        except sqlite3.DatabaseError:
            pass
        conn.executescript(SCHEMA)
        _migrate(conn)
        conn.executescript(INDEXES)
        languages.seed_languages(conn)
        languages.sync_gemini_languages(conn)
        conn.commit()
    finally:
        conn.close()
