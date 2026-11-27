@echo off
cd /d "%~dp0backend"
echo ========================================================
echo   Starting Arshith Connect FastAPI Backend (Port 8000)
echo   Docs: http://127.0.0.1:8000/docs
echo ========================================================
call .venv\Scripts\activate.bat
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
pause
