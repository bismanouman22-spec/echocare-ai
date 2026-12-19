@echo off
setlocal
cd /d "%~dp0frontend"

if not exist node_modules (
  echo Installing frontend packages...
  call npm install
)

echo.
echo Starting EchoCare AI frontend on http://localhost:5173 ...
echo Keep this window open. Press Ctrl+C to stop.
echo.
call npm run dev