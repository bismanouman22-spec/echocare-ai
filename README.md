# EchoCare AI 2.0

**Understand Every Lecture.**

An AI educational assistant for students who cannot follow lectures in another language.
A teacher speaks a lecture language (Urdu, Pashto, Hindi, Arabic and 20+ more) → EchoCare transcribes it live → translates each sentence into the language the student chooses →
adds a simple AI explanation → saves the lecture with AI-generated study notes. You can also
upload recorded lectures, ask an AI assistant grounded in your own transcripts, generate quizzes,
flashcards, summaries and revision packs, plan your study and search everything you have learned.

> **Purple Dream 2.0** — the whole interface was redesigned with a deep-purple glassmorphism
> look, an optional light theme, a collapsible sidebar, animated charts, skeletons and
> reduced-motion support. Dark mode is the default for first-time visitors.

## Stack

| Layer     | Technology |
|-----------|------------|
| Frontend  | React 19 + TypeScript + Vite 8 + Tailwind CSS v4, Lucide icons, React Router v7 |
| Backend   | Python FastAPI + WebSockets (uvicorn) |
| Database  | SQLite (local file, zero setup) |
| STT       | Browser Web Speech API for live lectures; Gemini audio transcription for uploaded recordings |
| AI        | Google Gemini (`gemini-3.5-flash-lite`) for translation, explanations, notes, chat, quizzes and study tools |

## Quick start

Prerequisites installed on this machine: **Node.js** and **Python 3.12**.

1. **Install backend dependencies once** (python-multipart was added for uploads):
   ```
   cd backend
   .venv\Scripts\python -m pip install -r requirements.txt
   ```
2. **Backend** — double-click `start-backend.bat`
   (or run `cd backend && .venv\Scripts\python -m uvicorn app.main:app --port 8000`).
   It creates `backend/echocare.db` (and applies safe, idempotent schema upgrades) automatically.
3. **Frontend** — double-click `start-frontend.bat` (or `cd frontend && npm install && npm run dev`).
4. Open **http://localhost:5173** in **Google Chrome or Microsoft Edge**, create an account,
   allow the microphone, and press **Start live lecture**.

## Gemini API key (required for translation & all AI features)

Speech recognition in the live classroom works without any key. Translation, explanations, AI notes,
the assistant, quizzes, flashcards, summaries, vocabulary and revision packs need a free Gemini key:

1. Open https://aistudio.google.com/apikey and create a free API key.
2. Put it in `backend/.env`:
   ```
   GEMINI_API_KEY=your-key-here
   ```
3. Restart the backend.

The key is only read by the backend — it is never exposed to the browser and never stored in the
frontend build.

## Features

### Part 1–2 — Redesign & themes
- Deep-purple/midnight "Purple Dream 2.0" UI: glass cards, aurora background, gradient buttons,
  Lucide icons, page transitions, hover/press effects, skeleton loaders, animated empty states,
  collapsible sidebar (state remembered), responsive layout down to mobile.
- **Dark and Light themes** via CSS variables (`html[data-theme]`). Dark is default. The Sun/Moon
  toggle is in the header on every page and on the login screen; the choice is saved to
  `localStorage` and to the account (`PATCH /api/me`), so it survives refresh and login.

### Part 3 — Smart Dashboard (`/`)
- Personalized greeting, total lectures, recorded lectures, study time, AI notes generated,
  words heard, sentences and subjects — all computed from the database (`GET /api/stats`).
- Weekly learning activity bar chart, study-progress bars (notes coverage, planner, flashcards),
  recent lectures, recent notes, recent activity timeline, AI engine status (`GET /api/health`),
  quick actions and pipeline shortcuts to every major feature.

### Part 4–5 — Recorded lectures & Lecture Library (`/library`)
- Upload MP3, WAV, M4A, MP4, OGG, WEBM, FLAC, AAC (max 20 MB) by drag & drop or file picker,
  with title, subject, description, spoken/translation language, audio duration detection,
  upload progress and processing progress.
- Files are validated (extension, size), stored privately in `backend/uploads/` with randomised
  names, owned by the uploading user and streamed/downloaded only through authenticated endpoints.
- Background processing transcribes audio with Gemini, translates in batches, generates summary
  and notes, and records errors honestly (`status = error`, `processing_error`). Failed uploads are
  never shown as successful; lectures can be reprocessed with one click.
- Library cards with search, subject/type/date filters, processing status, audio player,
  download audio, rename/edit metadata, delete, transcript (Urdu + English + explanation),
  AI notes and bookmarks. Everything persists after refresh/login.

### Part 6 — Live Classroom (`/live`)
- Preserves the original real-time pipeline: Web Speech API (language chosen from the admin-managed
  list) → WebSocket `/ws/live` → Gemini translation + explanation per sentence → auto-saved lecture
  with summary and notes.
- New: animated waveform, live **REC** indicator, session timer, **Pause / Resume / Stop**,
  side-by-side transcript cards, status panel (backend, microphone, AI engine,
  state, duration, segments, auto-save), semantic error alerts, embedded-browser guidance,
  and links to the saved lecture's notes, assistant and library after finishing.
- **Side-by-side lecture slides**: open **Lecture Slides** inside the Live Classroom to view PDF or
  PowerPoint (`.pptx`) decks next to the live translation — translation on the left, slides on the
  right. Previous/Next buttons + slide counter, keyboard arrow navigation, a draggable resizer
  (also keyboard-accessible, double-click resets to 50/50), responsive stacking on small screens,
  saved decks and the last opened deck/slide remembered locally in the browser. Slides are parsed
  and rendered entirely in the browser, so switching slides never pauses, restarts or interrupts the
  live microphone/translation stream. Legacy binary `.ppt` files are rejected with a clear message.

### Floating AI Chatbot (every page)
- Bottom-right **Echo AI** button opens a compact chat window on any student page; minimize, close
  and reopen, with the conversation kept for the browser session.
- Context-aware: the page publishes a small, whitelisted summary of what is on screen (current
  slides, live transcript, open lecture, editor content), which is truncated and sanitized by the
  backend before reaching Gemini (`POST /api/assistant/quick`). Slide/chat context is treated as
  untrusted reference text and never exposes private data from other pages or other users.

### Part 7 — Echo AI Assistant (`/assistant`)
- Modern chat persisted in SQLite (conversations + messages), conversation history sidebar,
  new chat, rename and delete.
- **General tutor** mode: explains concepts simply, translates Urdu ↔ English, explains vocabulary,
  summarizes — powered by the real Gemini API, Markdown rendering, copy button, typing indicator.
- **Ask My Lecture** mode: answers from the selected lecture's real transcript; extra knowledge is
  clearly separated under *"Extra explanation (beyond the lecture)"*.

### Part 8 — AI Notes Helper (`/notes`)
- Lectures grouped by subject; one-click note styles: **Short, Detailed, Bullets, Definitions,
  Key concepts, Questions**, plus *Regenerate summary + notes*.
- Document-style editor (Markdown), edit/save, copy, download `.md`, and **Export PDF** (opens a
  print-ready document with summary + notes; use the browser's "Save as PDF").
- Links to flashcards, the transcript, the assistant and study tools for the same lecture.

### Part 9 — AI Study Tools (`/tools`)
- **MCQ Generator** — 3–10 questions, four options each, correct/incorrect feedback with
  explanations and live score.
- **Flashcards** — 4–12 cards, 3D flip animation, previous/next, mark as learned (persisted),
  delete, learned-progress bar.
- **Lecture Summarizer** — short and detailed summaries with copy.
- **Vocabulary Builder** — word/phrase + optional context → meaning, Urdu translation, example;
  search, copy, delete; persisted per user.
- **Revision Assistant** — important topics, revision questions and a quick summary pack.

### Part 10–12 — Planner, Smart Search, Bookmarks
- **Study Planner** (`/planner`): subjects with colours, tasks with subject + due date, complete /
  un-complete, delete, pending/completed lists, overdue and due-today detection, progress bar.
- **Smart Search & Bookmarks** (`/search`): search titles, Urdu transcripts, English translations
  and AI notes (highlighted matches, previews), filter by subject; bookmark transcript moments in
  the Library and manage them from Search.

### Part 13 — Settings (`/settings`) & Languages (`/languages`)
- Profile (name), appearance (Dark/Light cards), learning preferences (explanations toggle,
  transcript text size, default languages), notification preferences, **password change**
  (current/new/confirm, PBKDF2-hashed), backend & Gemini health status, sign out.
- Languages page for choosing spoken and translation languages. The catalogue is loaded from the
  backend (`GET /api/languages`) and seeded with 25 languages: Urdu, Hindi, Arabic, Bengali,
  Persian, Turkish, Indonesian, English, French, Spanish, Punjabi, Sindhi, Chinese, **Pashto**,
  Saraiki, Balochi, Kashmiri, Kurdish (Sorani), Nepali, Tamil, Swahili, German, Japanese,
  Portuguese and Russian. Each language carries a speech-recognition flag (for live lectures) and
  an RTL flag, so right-to-left languages render correctly in transcripts and notes.
- Gemini prompts receive the language's name from this catalogue, so translations, explanations,
  notes and chat replies work for every language in the list — including any new language an admin
  adds later.

### Wellbeing — Mood Tracker (`/mood`) & Journal (`/journal`)
- **Mood Tracker**: log one of 8 moods (happy, motivated, calm, okay, tired, stressed, sad, angry)
  with an optional note; stats for total check-ins, average score, current streak and today's mood;
  last-7-days strip, mood breakdown bars and a deletable history timeline.
- **Journal**: write entries with a title, optional mood and comma-separated tags; search across
  title/text/tags/mood; edit, read-more toggle and delete with confirmation. Saved per user.

## Admin Console (`/admin/login` → `/admin`)

- Separate **Admin Login** page (soft pink/purple split-screen design) — completely separate from
  student accounts. **Strict access control**: admins sign in with an email and password that are
  either configured in the environment (`ADMIN_EMAIL`/`ADMIN_PASSWORD` and
  `ADMIN_EMAIL_2`/`ADMIN_PASSWORD_2`) or added by another admin from the console (stored in the
  `admins` table with a PBKDF2 password hash). Any other email is rejected with `403` and the
  message **"Access Denied. Only authorized admins allowed."**
  Admin JWTs carry `role: "admin"` plus the admin email, expire after 12 hours, are signed with the
  same `SECRET_KEY`, and are rejected by every student endpoint (and vice-versa). Every admin
  request re-validates the token against the server allowlist or the `admins` table, so tokens for
  removed admins are rejected immediately.
- **Overview**: total users, total chats, mood entries, journal entries, secondary platform totals
  (lectures, messages, flashcards, vocabulary, planner tasks, bookmarks), mood distribution,
  7-day mood trend and recent users/moods/journals.
- **Users**: searchable list of every registered student with join date, languages, activity counts
  (lectures, chats, moods, journals, flashcards, tasks) and last-active time. Admins can **Add
  student** (name, email, password of at least 6 characters), **Edit** a student (name, email,
  optional password reset) and **Remove** a student (deletes the account and cascades their
  lectures, chats, moods, journals and planner data; their existing tokens are rejected
  immediately).
- **Chats**: master-detail browser for every Echo AI conversation, with full message history
  rendered in the chat style (Markdown for assistant replies).
- **Mood Tracker**: overall mood stats and distribution, mood filters, search and all check-ins
  with student details.
- **Journals**: searchable journal cards with a modal to read the full entry.
- **Languages**: manage the student language catalogue — add a language (code such as `ps-AF`,
  English name, optional native name, speech-recognition and RTL flags) or remove any language.
  New languages are immediately available to students after they reload; Gemini is told the
  language's name automatically. Safeguards prevent removing the last language or the last
  speech-capable language.
- **Admins**: lists every admin account — server-configured admins (marked *Server config*, locked)
  and console-added admins. Admins can **Add admin** (name, email, password of at least 6
  characters); the new admin can sign in at `/admin/login` right away. Console-added admins can be
  **removed** at any time (their tokens stop working immediately). Admins cannot remove their own
  account, and server-configured admins cannot be removed from the console — update the admin
  environment variables for those.
- Admins can create, edit and delete student accounts and manage admins and languages; all other
  student data in the console is read-only.

### Part 14–17 — Data, security, performance
- Every table is scoped by `user_id`; ownership is enforced on every endpoint. Audio is served
  only to its owner. API keys live only in `backend/.env`.
- Frontend production build verified (`npm run build`), TypeScript clean (`tsc --noEmit`),
  no console errors or failed API calls during the E2E browser pass.

## Database changes (applied automatically, non-destructive)

New columns on `lectures` (added with `ALTER TABLE` only if missing):
`kind`, `subject`, `description`, `audio_path`, `audio_mime`, `audio_size`,
`processing_error`, `duration_seconds`, `progress`.

New tables: `conversations`, `messages`, `flashcards`, `vocabulary`, `planner_subjects`,
`planner_tasks`, `bookmarks`, `moods`, `journals`, `admins`, `languages` — all with `ON DELETE CASCADE` where appropriate.
`languages` is seeded once (only when empty) with the default catalogue, so admin removals persist
across restarts; `admins` stores console-added admin accounts.

## API overview (all under `/api`, JWT required except register/login/health)

| Area | Endpoints |
|------|-----------|
| Auth & profile | `POST /auth/register`, `POST /auth/login`, `GET/PATCH /me`, `POST /me/password` |
| Lectures | `GET /lectures` (`search`, `subject`, `kind`, `date_filter`), `POST /lectures/upload`, `GET/PATCH/DELETE /lectures/{id}`, `GET /lectures/{id}/audio?download=0\|1`, `POST /lectures/{id}/reprocess` |
| Notes & AI tools | `POST /lectures/{id}/notes`, `POST /lectures/{id}/notes/generate` (`short\|detailed\|bullets\|definitions\|concepts\|questions`), `POST /lectures/{id}/mcqs`, `GET/POST /lectures/{id}/flashcards`, `PATCH/DELETE /flashcards/{id}`, `POST /lectures/{id}/summary`, `POST /lectures/{id}/revision` |
| Assistant | `GET/POST /conversations`, `GET/PATCH/DELETE /conversations/{id}`, `POST /conversations/{id}/messages` |
| Vocabulary | `GET/POST /vocabulary`, `DELETE /vocabulary/{id}` |
| Planner | `GET /planner`, `POST/PATCH/DELETE /planner/subjects`, `POST/PATCH/DELETE /planner/tasks` |
| Bookmarks & stats | `GET /bookmarks`, `POST /lectures/{id}/bookmarks`, `DELETE /bookmarks/{id}`, `GET /stats`, `GET /health` |
| Languages | `GET /languages` (public — active language catalogue and default languages) |
| Assistant chatbot | `POST /assistant/quick` (floating chat widget; optional sanitized page context) |
| Mood Tracker | `GET/POST /moods`, `DELETE /moods/{id}` |
| Journal | `GET/POST /journals` (`?q=`), `GET/PATCH/DELETE /journals/{id}` |
| Admin | `POST /admin/login` (no JWT), `GET /admin/stats`, `GET /admin/users` (`?q=`), `POST /admin/users`, `PATCH /admin/users/{id}`, `DELETE /admin/users/{id}`, `GET /admin/chats` (`?q=`), `GET /admin/chats/{id}`, `GET /admin/moods`, `GET /admin/journals` (`?q=`), `GET/POST /admin/admins`, `DELETE /admin/admins/{id}`, `GET/POST /admin/languages`, `DELETE /admin/languages/{code}` — admin JWT required (server-configured or console-added admin) |
| Realtime | `WS /ws/live?token=…` |

## Configuration (`backend/.env`)

| Variable | Purpose |
|----------|---------|
| `GEMINI_API_KEY` | Required for translation, explanations, notes and all AI features |
| `GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite` (falls back to other flash-lite models) |
| `DATABASE_URL` | Defaults to `sqlite:///./echocare.db` |
| `UPLOAD_DIR` | Directory for uploaded audio (defaults to `backend/uploads`) |
| `SECRET_KEY` | JWT signing secret (a random one is generated and stored in `.secret_key` if empty) |
| `FRONTEND_ORIGINS` | Optional comma-separated extra allowed origins for production |
| `ADMIN_EMAIL` | Primary authorized admin email (defaults to `admin@echocare.ai`); only emails in the admin allowlist can sign in |
| `ADMIN_PASSWORD` | Primary authorized admin password; leave empty to disable the primary admin login |
| `ADMIN_NAME` | Display name shown for the primary admin (defaults to `Administrator`) |
| `ADMIN_EMAIL_2` | Optional second authorized admin email; non-allowlisted emails receive "Access Denied. Only authorized admins allowed." |
| `ADMIN_PASSWORD_2` | Password for the second authorized admin (both email and password must be set to enable) |
| `ADMIN_NAME_2` | Display name shown for the second authorized admin (defaults to `Administrator`) |

Optional frontend build variables: `VITE_API_URL`, `VITE_WS_URL` (for split frontend/backend hosting).
**No new environment variables were required for version 2.0.** No speech API key is needed.

## Testing checklist

1. Register / log in; confirm Dark is default and the header toggle switches to Light and persists
   after refresh.
2. Dashboard shows real counts and updates after adding lectures, notes, flashcards and planner tasks.
3. Upload `sample.wav` in **Lecture Library** → watch progress → open the lecture → play audio,
   download audio, read transcript, open notes, bookmark a moment.
4. **Live Classroom** in Chrome/Edge: start, speak Urdu, confirm live transcript + English
   translation + explanation; try Pause / Resume / Stop; confirm saved lecture appears in Library.
5. **Echo AI Assistant**: general question, then Ask My Lecture on the uploaded lecture; check that
   extra explanation is separated and the conversation stays in history.
6. **AI Notes Helper**: generate each style, edit + save, Export PDF, verify the print document.
7. **Study Tools**: MCQs, flashcards (flip + mark learned), summarizer, vocabulary add, revision pack.
8. **Planner**: add subject + task, complete it, reload to confirm persistence.
9. **Search**: search `water cycle`, confirm highlighted results, filter by subject, delete bookmark.
10. **Settings**: change name, preferences, notifications, password; sign out and log back in.

## Deployment (Vercel frontend + Railway backend)

Live app: **https://echocare-web.vercel.app** · API: **https://echocare-api-production.up.railway.app**

- **Backend (Railway)**: `backend/Dockerfile` builds the FastAPI image and listens on `$PORT`.
  The service `echocare-api` is deployed from the `backend` directory with a persistent volume
  mounted at `/app/data`, so the SQLite database (`/app/data/echocare.db`) and uploaded audio
  (`/app/data/uploads`) survive restarts. Required variables: `GEMINI_API_KEY`, `SECRET_KEY`,
  `GEMINI_MODEL`, `DATABASE_URL=sqlite:////app/data/echocare.db`, `UPLOAD_DIR=/app/data/uploads`,
  `FRONTEND_ORIGINS=https://echocare-web.vercel.app`, plus `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
  `ADMIN_EMAIL_2`, `ADMIN_PASSWORD_2` (and optionally `ADMIN_NAME`/`ADMIN_NAME_2`) for the
  authorized admin allowlist. Railway serves `/api/*` and `/ws/live`
  over HTTPS/WSS and sets `PORT` automatically. On the free plan the service sleeps after a few
  minutes without traffic and wakes on the next request (first load may take a few seconds).
- **Frontend (Vercel)**: `frontend/vercel.json` handles SPA routing. Build variables:
  `VITE_API_URL=https://echocare-api-production.up.railway.app` and
  `VITE_WS_URL=wss://echocare-api-production.up.railway.app` (they are inlined at build time,
  so rebuild/redeploy after changing them).
- **CORS**: `*.vercel.app` origins are allowed automatically; add custom domains via `FRONTEND_ORIGINS`.

## Troubleshooting

- **"Gemini key missing" banner** — add `GEMINI_API_KEY` to `backend/.env` and restart the backend.
- **No microphone prompts / Live Classroom says this browser can't reach speech** — use Chrome or
  Edge in a normal browser tab (the Qoder in-app browser is not supported for the microphone).
- **Recognition language unavailable** — Chrome's speech engine decides which locales it serves.
  Urdu `ur-PK` is supported; other speech-capable languages fall back gracefully but quality varies.
  Admins can mark a language as translation-only if the browser does not recognise its speech.
- **A language an admin added/removed is not showing** — students see catalogue changes after
  reloading the app (the list is fetched from `/api/languages` on load).
- **Upload rejected** — only the listed audio/video extensions are accepted and files must be ≤ 20 MB.
- **Backend unreachable** — make sure port 8000 is free and the backend window is open.
- **Speech recognition needs internet** — Chrome's speech service is cloud-based.
