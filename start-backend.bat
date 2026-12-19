@echo off
setlocal
cd /d "%~dp0backend"

if not exist .env copy .env.example .env >nul

if not exist .venv\Scripts\python.exe (
  echo Creating Python environment...
  python -m venv .venv
  if errorlevel 1 (
    echo Python was not found. Install Python 3.12 from python.org and run this again.
    pause
    exit /b 1
  )
  .venv\Scripts\python.exe -m pip install --upgrade pip
  .venv\Scripts\python.exe -m pip install -r requirements.txt
)

echo.
echo Starting EchoCare AI backend on http://127.0.0.1:8000 ...
echo Keep this window open. Press Ctrl+C to stop.
echo.
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload