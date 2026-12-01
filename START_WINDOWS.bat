@echo off
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Install and start Docker Desktop first, then run this file again.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Set ADMIN_EMAIL to your email in the file that opens. Save and close it to continue.
  start /wait notepad.exe .env
)
docker compose up --build -d
if errorlevel 1 (
  echo Startup did not complete. Read the error above; see README.md for help.
  pause
  exit /b 1
)
echo The app is ready. The first audio note may take longer while Whisper downloads.
echo To create your administrator account, run: docker compose exec app python manage.py admin
start http://localhost:8000
pause
