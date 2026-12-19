# EchoCare AI

**Understand Every Lecture.**

An AI educational assistant for students who cannot follow lectures in another language.
A teacher speaks Urdu → EchoCare transcribes it live → translates each sentence into English →
adds a simple AI explanation → saves the lecture with AI-generated study notes.

## Stack

| Layer     | Technology |
|-----------|------------|
| Frontend  | React 19 + TypeScript + Vite + Tailwind CSS v4, Lucide icons |
| Backend   | Python FastAPI + WebSockets (uvicorn) |
| Database  | SQLite (local file, zero setup) |
| STT       | Browser Web Speech API (Google streaming engine, Urdu `ur-PK` supported) |
| AI        | Google Gemini (`gemini-3.5-flash-lite`) for translation, explanations and notes |

## Quick start

Prerequisites installed on this machine: **Node.js** and **Python 3.12**.

1. **Backend** — double-click `start-backend.bat`
   (or run `cd backend && .venv\Scripts\python -m uvicorn app.main:app --port 8000`).
   It creates `backend/echocare.db` automatically.
2. **Frontend** — double-click `start-frontend.bat` (or `cd frontend && npm run dev`).
3. Open **http://localhost:5173** in **Google Chrome or Microsoft Edge**, create an account,
   allow the microphone, and press **Start live lecture**.

## Gemini API key (required for translation)

Speech recognition works without any key. Translation, explanations and AI notes need a free Gemini key:

1. Open https://aistudio.google.com/apikey and create a free API key.
2. Put it in `backend/.env`:
   ```
   GEMINI_API_KEY=your-key-here
   ```
3. Restart the backend.

The key is only read by the backend — it is never exposed to the browser.

## Live classroom flow

1. `POST` auth token → WebSocket `/ws/live?token=…`.
2. Client starts browser speech recognition (`ur-PK`, continuous, interim results).
3. Interim words are shown instantly in the Urdu transcript panel.
4. Each **finalized** sentence is sent over the WebSocket.
5. The backend deduplicates it, translates + explains via Gemini, stores it in SQLite,
   and pushes the result back for the English panel.
6. On **Stop**, the backend generates a summary + Markdown study notes for the lecture.

## Configuration (backend/.env)

| Variable         | Purpose |
|------------------|---------|
| `GEMINI_API_KEY` | Required for translation/explanations/notes |
| `GEMINI_MODEL`   | Defaults to `gemini-3.5-flash` |
| `DATABASE_URL`   | Defaults to `sqlite:///./echocare.db` |
| `SECRET_KEY`     | JWT signing secret (a random one is generated if empty) |

No speech API key is needed — speech-to-text runs in Chrome/Edge via the Web Speech API.

## Deployment (Vercel frontend + Render backend)

- **Backend (Render)**: `render.yaml` describes the web service (`uvicorn`, free plan).
  Set `GEMINI_API_KEY` in the Render dashboard (it is never committed). Render serves
  `/api/*` and `/ws/live` over HTTPS/WSS.
- **Frontend (Vercel)**: deploy the `frontend` directory; `vercel.json` handles SPA
  routing. Set these build-time environment variables in Vercel:
  - `VITE_API_URL` = `https://<your-render-service>.onrender.com`
  - `VITE_WS_URL` = `wss://<your-render-service>.onrender.com`
- **CORS**: the API allows `*.vercel.app` origins automatically; add custom domains
  via `FRONTEND_ORIGINS`.
- **Note**: on the Render free plan the filesystem is ephemeral, so the SQLite
  database resets when the service restarts or redeploys.

## Troubleshooting

- **"Gemini key missing" banner** — add `GEMINI_API_KEY` to `backend/.env` and restart the backend.
- **No microphone prompts** — use Chrome or Edge; allow the microphone in the address bar.
- **Recognition language unavailable** — Chrome's speech engine decides which locales it serves;
  Urdu `ur-PK` is supported. Other languages fall back gracefully but quality varies.
- **Backend unreachable** — make sure port 8000 is free and the backend window is open.
- **Speech recognition needs internet** — Chrome's speech service is cloud-based.