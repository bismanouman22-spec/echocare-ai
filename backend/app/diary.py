"""Study diary: finds quizzes, assignments, projects and deadlines announced in lectures."""

import json
import logging
import re
from datetime import date, datetime, timedelta, timezone

from . import gemini
from .db import get_conn

logger = logging.getLogger("echocare.diary")

KINDS = (
    "quiz",
    "test",
    "exam",
    "assignment",
    "homework",
    "project",
    "presentation",
    "submission",
    "task",
)

# Display order also acts as priority when one sentence mentions several keywords.
KIND_PATTERNS: list[tuple[str, re.Pattern]] = [
    ("exam", re.compile(r"\b(?:exam(?:ination)?s?|mid[\s-]?term|finals?)\b|امتحان|فائنل", re.I)),
    ("quiz", re.compile(r"\bquiz(?:zes|zed)?\b|کوئز|کوائز", re.I)),
    ("test", re.compile(r"\btest(?:s|ed)?\b|\bclass\s+test\b|ٹیسٹ|ٹسٹ|پیپر", re.I)),
    ("presentation", re.compile(r"\bpresentations?\b|\bpresent(?:ing)?\b|\bspeech\b|\bviva\b|\bseminar\b|پریزنٹیشن|تقریر", re.I)),
    ("project", re.compile(r"\bprojects?\b|پروجیکٹ", re.I)),
    ("assignment", re.compile(r"\bassignments?\b|\bworksheet\b|\bexercise\b|اسائنمنٹ", re.I)),
    ("homework", re.compile(r"\bhome\s?work\b|ہوم\s?ورک", re.I)),
    ("submission", re.compile(r"\bsubmissions?\b|\bsubmit(?:ted|ting)?\b|\bhand\s+(?:it\s+)?in\b|\bdeadline\b|جمع\s+کر|ڈیڈ\s?لائن", re.I)),
    ("task", re.compile(r"\btasks?\b|\bactivity\b|ٹاسک", re.I)),
]

# Stronger signals that the sentence is actually giving the class something to do.
ACTION_HINT = re.compile(
    r"\b(?:tomorrow|today|tonight|next\s+week|next\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day|"
    r"monday|tuesday|wednesday|thursday|friday|saturday|sunday|submit|submission|deadline|"
    r"prepare|complete|finish|bring|submit|hand\s+in|will\s+be|going\s+to\s+be|there\s+will\s+be|"
    r"make\s+sure|don'?t\s+forget|remember\s+to|due|by\s+|on\s+\d|in\s+\d+\s+days?)\b|"
    r"کل|پرسوں|آج|اگلے\s+ہفتے|جمع|لے\s+کر\s+آ|تیار|یاد\s+رکھ",
    re.I,
)

STEPS = {
    "quiz": [
        "Reread today's lecture notes and highlight key definitions",
        "Write 5 likely quiz questions and answer them without looking",
        "Revise flashcards or vocabulary for 15 minutes",
        "Do a quick final review the evening before",
    ],
    "test": [
        "Make a one-page summary of the topic",
        "Practise past paper or textbook questions",
        "List the formulas, dates or terms you must memorise",
        "Do a timed practice run the day before",
    ],
    "exam": [
        "Split the syllabus into small daily revision chunks",
        "Solve past papers under exam timing",
        "Revise weak topics first, then quick-review strong ones",
        "Prepare notes, stationery and ID the night before",
    ],
    "assignment": [
        "Read the question carefully and note exactly what is asked",
        "Collect the notes, examples and references you need",
        "Write a first draft, then check it against the marking criteria",
        "Proofread and submit at least one day before the deadline",
    ],
    "homework": [
        "Check each question and make sure you understand it",
        "Complete the easy parts first, then the harder ones",
        "Ask Echo AI about anything you are unsure of",
        "Review your answers before the next class",
    ],
    "project": [
        "Break the project into small milestones with mini-deadlines",
        "Gather the material, data or examples you need",
        "Build the main parts, then polish the final output",
        "Check it against the requirements and submit early",
    ],
    "presentation": [
        "Write a clear outline: opening, main points and closing",
        "Prepare slides or cue notes with short bullet points",
        "Rehearse aloud twice and time yourself",
        "Test any setup or material you need the day before",
    ],
    "submission": [
        "Confirm exactly what must be submitted and in what format",
        "Finish the work and check it against the instructions",
        "Name the file correctly and keep a backup copy",
        "Submit at least one day early to avoid last-minute problems",
    ],
    "task": [
        "Note exactly what the task asks for and when it is due",
        "Do the first small step today to get started",
        "Finish the main work and double-check it",
        "Mark it complete here once done",
    ],
}

MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9, "oct": 10,
    "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}
MONTH_RE = "(?:" + "|".join(sorted(MONTHS, key=len, reverse=True)) + ")"

WEEKDAYS = {
    "mon": 0, "monday": 0, "tue": 1, "tues": 1, "tuesday": 1, "wed": 2, "wednesday": 2,
    "thu": 3, "thur": 3, "thurs": 3, "thursday": 3, "fri": 4, "friday": 4,
    "sat": 5, "saturday": 5, "sun": 6, "sunday": 6,
}

NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "couple": 2, "few": 3, "ek": 1, "do": 2, "teen": 3,
}

ISO_DATE_RE = re.compile(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b")
DAY_MONTH_RE = re.compile(r"\b(\d{1,2})(?:st|nd|rd|th)?\s+(" + MONTH_RE + r")\.?(?:,?\s+(20\d{2}))?\b", re.I)
MONTH_DAY_RE = re.compile(r"\b(" + MONTH_RE + r")\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b", re.I)
NUMERIC_DATE_RE = re.compile(r"\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b")
IN_N_RE = re.compile(
    r"\bin\s+(\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|couple|few|ek|do|teen)\s+"
    r"(day|days|week|weeks|month|months)\b",
    re.I,
)
N_DAYS_LATER_RE = re.compile(r"\b(\d{1,3})\s+(?:days?|weeks?)\s+(?:from\s+now|later|left|remaining)\b", re.I)
WEEKDAY_RE = re.compile(
    r"\b(?:(next|coming|this)\s+)?(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b",
    re.I,
)


def _safe_date(year: int, month: int, day: int) -> str:
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return ""


def _add_days(base: date, days: int) -> str:
    return (base + timedelta(days=days)).isoformat()


def _next_weekday(base: date, weekday: int, force_next: bool) -> str:
    delta = (weekday - base.weekday()) % 7
    if delta == 0:
        delta = 7
    return _add_days(base, delta)


def resolve_due_date(text: str, base: date) -> tuple[str, str]:
    """Return (ISO due date or "", the phrase it was derived from)."""
    if not text:
        return "", ""
    lowered = text.lower()

    match = ISO_DATE_RE.search(text)
    if match:
        resolved = _safe_date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
        if resolved:
            return resolved, match.group(0)

    match = DAY_MONTH_RE.search(text)
    if match:
        year = int(match.group(3)) if match.group(3) else base.year
        month = MONTHS.get(match.group(2).lower()[:9], 0) or MONTHS.get(match.group(2).lower()[:4], 0) or MONTHS.get(match.group(2).lower()[:3], 0)
        resolved = _safe_date(year, month, int(match.group(1)))
        if resolved:
            if not match.group(3) and date.fromisoformat(resolved) < base - timedelta(days=30):
                resolved = _safe_date(year + 1, month, int(match.group(1))) or resolved
            return resolved, match.group(0)

    match = MONTH_DAY_RE.search(text)
    if match:
        year = int(match.group(3)) if match.group(3) else base.year
        month = MONTHS.get(match.group(1).lower()[:9], 0) or MONTHS.get(match.group(1).lower()[:4], 0) or MONTHS.get(match.group(1).lower()[:3], 0)
        resolved = _safe_date(year, month, int(match.group(2)))
        if resolved:
            if not match.group(3) and date.fromisoformat(resolved) < base - timedelta(days=30):
                resolved = _safe_date(year + 1, month, int(match.group(2))) or resolved
            return resolved, match.group(0)

    relative_rules: list[tuple[re.Pattern, int]] = [
        (re.compile(r"\bday\s+after\s+tomorrow\b|\bparso?n?\b|پرسوں", re.I), 2),
        (re.compile(r"\btomorrow\b|\btomm?or+ow\b|\btmrw\b|\btmrw\b|\bkal\b|کل", re.I), 1),
        (re.compile(r"\btoday\b|\btonight\b|\baaj\b|آج", re.I), 0),
    ]
    for pattern, offset in relative_rules:
        match = pattern.search(lowered) or pattern.search(text)
        if match:
            return _add_days(base, offset), match.group(0)

    match = re.search(r"\bnext\s+week\b|\bagle\s+hafte\b|اگلے\s+ہفتے", lowered) or re.search(r"\bnext\s+week\b|\bagle\s+hafte\b|اگلے\s+ہفتے", text)
    if match:
        return _add_days(base, 7), match.group(0)

    for match in WEEKDAY_RE.finditer(text):
        prefix = (match.group(1) or "").lower()
        token = match.group(2).lower()
        weekday = None
        for name, index in WEEKDAYS.items():
            if token.startswith(name[:3]) and name.startswith(token[:3]):
                weekday = index
                break
        if token.startswith("tue"):
            weekday = 1
        elif token.startswith("wed"):
            weekday = 2
        elif token.startswith("thu"):
            weekday = 3
        elif token.startswith("fri"):
            weekday = 4
        elif token.startswith("sat"):
            weekday = 5
        elif token.startswith("sun"):
            weekday = 6
        elif token.startswith("mon"):
            weekday = 0
        if weekday is not None:
            # "this Monday" is only a date when the sentence also signals a deadline.
            if prefix == "this" and not ACTION_HINT.search(text):
                continue
            return _next_weekday(base, weekday, prefix in ("next", "coming")), match.group(0)

    match = NUMERIC_DATE_RE.search(text)
    if match:
        day = int(match.group(1))
        month = int(match.group(2))
        if day > 12 and month <= 12:
            pass
        elif month > 12 and day <= 12:
            day, month = month, day
        else:
            # Prefer day/month (common in Pakistan/UK); fall back to month/day if invalid.
            if not _safe_date(base.year, month, day) or month > 12:
                day, month = month, day
        year_text = match.group(3)
        if year_text:
            year = int(year_text)
            if year < 100:
                year += 2000
        else:
            year = base.year
        resolved = _safe_date(year, month, day)
        if resolved:
            if not year_text and date.fromisoformat(resolved) < base - timedelta(days=30):
                resolved = _safe_date(year + 1, month, day) or resolved
            return resolved, match.group(0)

    match = IN_N_RE.search(lowered)
    if match:
        raw = match.group(1).lower()
        amount = int(raw) if raw.isdigit() else NUMBER_WORDS.get(raw, 0)
        unit = match.group(2).lower()
        if amount:
            days = amount * 7 if unit.startswith("week") else amount * 30 if unit.startswith("month") else amount
            return _add_days(base, min(days, 365)), match.group(0)

    match = N_DAYS_LATER_RE.search(lowered)
    if match:
        amount = int(match.group(1))
        unit_match = re.search(r"week", match.group(0))
        return _add_days(base, min(amount * (7 if unit_match else 1), 365)), match.group(0)

    return "", ""


def normalize_kind(value: str) -> str:
    kind = (value or "").strip().lower().replace("-", "_").replace(" ", "_")
    aliases = {
        "test": "test", "class_test": "test", "surprise_test": "test", "paper": "test",
        "midterm": "exam", "final": "exam", "exams": "exam", "mid_term": "exam",
        "quizzes": "quiz", "assignment": "assignment", "assignments": "assignment",
        "hw": "homework", "home_work": "homework", "projects": "project",
        "presentations": "presentation", "speech": "presentation", "viva": "presentation",
        "deadline": "submission", "submit": "submission", "submissions": "submission",
        "tasks": "task", "activity": "task",
    }
    kind = aliases.get(kind, kind)
    return kind if kind in KINDS else "task"


def detect_kind(text: str) -> str:
    for kind, pattern in KIND_PATTERNS:
        if pattern.search(text):
            return kind
    return ""


def _clean_sentence(text: str) -> str:
    cleaned = re.sub(r"^\s*(?:\d+[.)]|[-•*])\s*", "", (text or "").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _shorten(text: str, limit: int = 110) -> str:
    text = _clean_sentence(text)
    if len(text) <= limit:
        return text
    clipped = text[: limit + 1].rsplit(" ", 1)[0].rstrip(",;:. ")
    return clipped + "…"


def _title_for(kind: str, sentence: str) -> str:
    title = _shorten(sentence, 96)
    if not title:
        title = kind.capitalize() + " announced in lecture"
    return title


def _mention_for(sentence: str) -> str:
    return _shorten(sentence, 220)


def heuristic_items(
    segments: list[tuple[str, str]],
    base_date: date,
    lecture_title: str = "",
    subject: str = "",
) -> list[dict]:
    """Keyword + date based extraction that works without any AI key."""
    items: list[dict] = []
    sentence_count = len(segments)
    for index, (original, translation) in enumerate(segments):
        translation = _clean_sentence(translation)
        original = _clean_sentence(original)
        combined = f"{translation}\n{original}".strip()
        if not combined:
            continue
        kind = detect_kind(combined)
        if not kind:
            continue
        # Prefer the translation for reading; if it doesn't carry the keyword use the original.
        primary = translation if detect_kind(translation) else original
        secondary = original if primary is translation else translation
        if not ACTION_HINT.search(combined) and kind not in ("exam", "quiz") and len(primary) > 140:
            # Long explanatory sentences that only mention the word in passing.
            continue

        due_iso, due_text = resolve_due_date(primary, base_date)
        used_text = primary
        if not due_iso:
            due_iso, due_text = resolve_due_date(secondary, base_date)
            if due_iso:
                used_text = secondary
        if not due_iso and index + 1 < sentence_count:
            next_original, next_translation = segments[index + 1]
            next_primary = _clean_sentence(next_translation) or _clean_sentence(next_original)
            next_kind = detect_kind(f"{next_translation} {next_original}")
            if not next_kind:
                t_iso, t_text = resolve_due_date(next_primary, base_date)
                if t_iso and re.search(r"\b(?:it|that|this|the\s+(?:quiz|test|assignment|task|project|presentation))\b|\b(?:iska|iski|yeh|ye)\b", primary + " " + next_primary, re.I):
                    due_iso, due_text = t_iso, t_text

        title = _title_for(kind, used_text)
        item = {
            "kind": kind,
            "title": title,
            "subject": subject or "",
            "details": _shorten(used_text, 240),
            "due_date": due_iso,
            "due_text": _shorten(due_text, 60) if due_text else "",
            "steps": list(STEPS.get(kind, STEPS["task"])),
            "mention": _mention_for(used_text),
            "source": "lecture",
        }
        items.append(item)
    return items


def _dedupe_key(item: dict) -> tuple:
    return (item.get("kind", ""), (item.get("due_date") or "").strip(), re.sub(r"\W+", " ", (item.get("title") or "").lower()).strip()[:70])


def _normalize_item(raw: dict, base_date: date, lecture_title: str, subject: str) -> dict | None:
    if not isinstance(raw, dict):
        return None
    title = _shorten(str(raw.get("title") or "").strip(), 120)
    if not title:
        return None
    kind = normalize_kind(str(raw.get("kind") or ""))
    due_date = str(raw.get("due_date") or "").strip()
    due_text = _shorten(str(raw.get("due_text") or "").strip(), 60)
    if due_date:
        try:
            due_date = date.fromisoformat(due_date[:10]).isoformat()
        except ValueError:
            resolved, resolved_text = resolve_due_date(due_date + " " + due_text, base_date) if (due_date or due_text) else ("", "")
            due_date, due_text = resolved, due_text or resolved_text
    elif due_text:
        resolved, _ = resolve_due_date(due_text, base_date)
        due_date = resolved
    steps_raw = raw.get("steps")
    steps: list[str] = []
    if isinstance(steps_raw, list):
        for step in steps_raw:
            text = _shorten(str(step or "").strip(), 140)
            if text and text not in steps:
                steps.append(text)
    if not steps:
        steps = list(STEPS.get(kind, STEPS["task"]))
    details = _shorten(str(raw.get("details") or "").strip(), 300)
    mention = _shorten(str(raw.get("mention") or "").strip(), 220)
    return {
        "kind": kind,
        "title": title,
        "subject": _shorten(str(raw.get("subject") or "").strip() or subject or "", 60),
        "details": details or mention or title,
        "due_date": due_date,
        "due_text": due_text,
        "steps": steps[:6],
        "mention": mention or details,
        "source": "lecture",
    }


def merge_items(primary: list[dict], secondary: list[dict]) -> list[dict]:
    seen: dict[tuple, dict] = {}
    ordered: list[dict] = []
    for item in primary + secondary:
        key = _dedupe_key(item)
        loose_key = (item.get("kind", ""), (item.get("due_date") or ""))
        if key in seen:
            continue
        if item.get("due_date") and any(
            existing.get("kind") == loose_key[0] and (existing.get("due_date") or "") == loose_key[1]
            and abs(len(existing.get("title", "")) - len(item.get("title", ""))) < 12
            and _token_overlap(existing.get("title", ""), item.get("title", "")) >= 0.5
            for existing in ordered
        ):
            continue
        seen[key] = item
        ordered.append(item)
    return ordered


def _token_overlap(a: str, b: str) -> float:
    left = set(re.findall(r"[a-z0-9]+", a.lower()))
    right = set(re.findall(r"[a-z0-9]+", b.lower()))
    if not left or not right:
        return 0.0
    return len(left & right) / min(len(left), len(right))


async def extract_from_lecture(
    segments: list[tuple[str, str]],
    source_lang: str,
    target_lang: str,
    lecture_date: str,
    lecture_title: str = "",
    subject: str = "",
) -> tuple[list[dict], str]:
    """Return (items, warning). Uses Gemini when available and always keeps keyword hits."""
    try:
        base = date.fromisoformat(lecture_date[:10])
    except ValueError:
        base = date.today()

    heuristic = heuristic_items(segments, base, lecture_title, subject)
    ai_items: list[dict] = []
    warning = ""
    try:
        raw_items = await gemini.extract_diary_events(
            segments, source_lang, target_lang, base.isoformat(), lecture_title, subject
        )
        for raw in raw_items[:12]:
            item = _normalize_item(raw, base, lecture_title, subject)
            if item:
                ai_items.append(item)
    except gemini.GeminiError as error:
        if not heuristic:
            warning = f"Diary scan used basic keyword detection: {error}"
    except Exception:
        logger.exception("Diary AI extraction failed for lecture %s", lecture_title)

    # AI knows context better; keyword hits fill gaps when the key is missing or AI misses one.
    return merge_items(ai_items, heuristic), warning


def entry_row(row) -> dict:
    try:
        steps = json.loads(row["steps"] or "[]")
    except (TypeError, ValueError):
        steps = []
    if not isinstance(steps, list):
        steps = []
    try:
        done_steps = json.loads((row["done_steps"] if "done_steps" in row.keys() else "[]") or "[]")
    except (TypeError, ValueError):
        done_steps = []
    if not isinstance(done_steps, list):
        done_steps = []
    item = {
        "id": row["id"],
        "user_id": row["user_id"],
        "lecture_id": row["lecture_id"],
        "lecture_title": row["lecture_title"] or "",
        "kind": row["kind"],
        "title": row["title"],
        "subject": row["subject"] or "",
        "details": row["details"] or "",
        "due_date": row["due_date"] or "",
        "due_text": row["due_text"] or "",
        "steps": [str(step) for step in steps],
        "done_steps": [int(step) for step in done_steps if isinstance(step, (int, float)) and 0 <= int(step) < len(steps)],
        "source": row["source"] or "lecture",
        "mention": row["mention"] or "",
        "completed": bool(row["completed"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "completed_at": row["completed_at"],
    }
    for extra in ("user_name", "user_email"):
        if extra in row.keys():
            item[extra] = row[extra]
    return item


def _lecture_date(created_at: str, ended_at: str = "") -> date:
    raw = (created_at or "").strip()
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(timezone.utc)
        return parsed.date()
    except ValueError:
        return date.today()


def save_lecture_items(
    user_id: int,
    lecture_id: int,
    lecture_title: str,
    items: list[dict],
    *,
    replace_unfinished: bool = False,
) -> list[dict]:
    """Store extracted items for a lecture, skipping duplicates. Returns newly created entries."""
    timestamp = datetime.now(timezone.utc).isoformat()
    conn = get_conn()
    try:
        if replace_unfinished:
            conn.execute(
                "DELETE FROM diary_entries WHERE lecture_id = ? AND source = 'lecture' AND completed = 0",
                (lecture_id,),
            )
        existing_rows = conn.execute(
            "SELECT * FROM diary_entries WHERE lecture_id = ?", (lecture_id,)
        ).fetchall()
        existing_titles = {re.sub(r"\W+", " ", (row["title"] or "").lower()).strip() for row in existing_rows}
        existing_live = {(row["kind"], row["due_date"]) for row in existing_rows if row["due_date"]}
        created: list[dict] = []
        new_rows: list[dict] = []
        for item in items:
            title = (item.get("title") or "").strip()
            if not title:
                continue
            norm_title = re.sub(r"\W+", " ", title.lower()).strip()
            if norm_title in existing_titles:
                continue
            kind = item.get("kind") or "task"
            due_date = item.get("due_date") or ""
            if due_date and (kind, due_date) in existing_live:
                continue
            steps = item.get("steps") or STEPS.get(kind, STEPS["task"])
            cursor = conn.execute(
                """INSERT INTO diary_entries
                   (user_id, lecture_id, lecture_title, kind, title, subject, details, due_date, due_text, steps, source, mention, completed, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""",
                (
                    user_id,
                    lecture_id,
                    lecture_title or "",
                    kind,
                    title,
                    item.get("subject") or "",
                    item.get("details") or "",
                    due_date,
                    item.get("due_text") or "",
                    json.dumps(steps, ensure_ascii=False),
                    item.get("source") or "lecture",
                    item.get("mention") or "",
                    timestamp,
                    timestamp,
                ),
            )
            existing_titles.add(norm_title)
            if due_date:
                existing_live.add((kind, due_date))
            new_rows.append({"id": cursor.lastrowid})
        conn.commit()
        for row_ref in new_rows:
            row = conn.execute("SELECT * FROM diary_entries WHERE id = ?", (row_ref["id"],)).fetchone()
            if row:
                created.append(entry_row(row))
        return created
    finally:
        conn.close()


async def scan_lecture(lecture_id: int, *, replace_unfinished: bool = False) -> tuple[list[dict], str]:
    """Extract diary items from a saved lecture's segments and store them."""
    conn = get_conn()
    try:
        lecture = conn.execute("SELECT * FROM lectures WHERE id = ?", (lecture_id,)).fetchone()
        if not lecture:
            return [], ""
        rows = conn.execute(
            "SELECT original, translation FROM segments WHERE lecture_id = ? ORDER BY seq ASC",
            (lecture_id,),
        ).fetchall()
    finally:
        conn.close()
    segments = [(row["original"] or "", row["translation"] or "") for row in rows]
    if not segments:
        return [], ""
    lecture_day = _lecture_date(lecture["created_at"], lecture["ended_at"] or "")
    items, warning = await extract_from_lecture(
        segments,
        lecture["source_lang"],
        lecture["target_lang"],
        lecture_day.isoformat(),
        lecture["title"] or "",
        (lecture["subject"] or "") if "subject" in lecture.keys() else "",
    )
    created = save_lecture_items(
        lecture["user_id"],
        lecture_id,
        lecture["title"] or "",
        items,
        replace_unfinished=replace_unfinished,
    )
    return created, warning


def reminder_phrase(kind: str, title: str, days_left: int) -> str:
    label = kind.replace("_", " ").capitalize()
    short_title = _shorten(title, 80)
    if days_left < 0:
        days = abs(days_left)
        return f"{label} overdue by {days} day{'s' if days != 1 else ''}: {short_title}"
    if days_left == 0:
        return f"{label} today: {short_title}"
    if days_left == 1:
        return f"{label} tomorrow: {short_title}"
    return f"{label} in {days_left} days: {short_title}"


def _upcoming_entries(conn, user_id: int | None = None) -> list[dict]:
    today = date.today()
    window_start = (today - timedelta(days=14)).isoformat()
    window_end = (today + timedelta(days=2)).isoformat()
    sql = """
        SELECT d.*, u.name AS user_name, u.email AS user_email
        FROM diary_entries d JOIN users u ON u.id = d.user_id
        WHERE d.completed = 0 AND d.due_date != '' AND d.due_date >= ? AND d.due_date <= ?
    """
    params: list = [window_start, window_end]
    if user_id is not None:
        sql += " AND d.user_id = ?"
        params.append(user_id)
    sql += " ORDER BY d.due_date ASC, d.id ASC"
    rows = conn.execute(sql, params).fetchall()
    result: list[dict] = []
    for row in rows:
        entry = entry_row(row)
        try:
            due = date.fromisoformat(entry["due_date"][:10])
        except ValueError:
            continue
        days_left = (due - today).days
        if days_left > 2 or days_left < -14:
            continue
        urgency = "overdue" if days_left < 0 else "today" if days_left == 0 else "tomorrow" if days_left == 1 else "soon"
        entry.update({
            "days_left": days_left,
            "urgency": urgency,
            "when": due.strftime("%a, %d %b %Y"),
            "message": reminder_phrase(entry["kind"], entry["title"], days_left),
            "expects": "yesterday" if days_left == -1 else f"{-days_left} days ago" if days_left < 0 else "today" if days_left == 0 else "tomorrow" if days_left == 1 else f"in {days_left} days",
        })
        result.append(entry)
    return result


def student_reminders(user_id: int) -> list[dict]:
    conn = get_conn()
    try:
        return _upcoming_entries(conn, user_id)
    finally:
        conn.close()


def admin_reminders() -> list[dict]:
    conn = get_conn()
    try:
        reminders = _upcoming_entries(conn)
    finally:
        conn.close()
    for item in reminders:
        item["student_name"] = item.get("user_name", "")
        item["student_email"] = item.get("user_email", "")
        item["admin_message"] = f"{item.get('user_name') or 'A student'} — {item['message']}"
    return reminders
