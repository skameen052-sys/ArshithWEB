@echo off
cd /d "%~dp0"
echo ========================================================
echo   Starting Arshith Connect Full-Stack Application
echo   FastAPI Backend: http://127.0.0.1:8000
echo   React Frontend:  http://localhost:5173
echo ========================================================
echo.

:: Start FastAPI backend in its own cmd window with virtual environment
echo Starting FastAPI Backend server...
start "Arshith Connect - FastAPI Backend (Port 8000)" cmd /k "cd /d %~dp0backend && call .venv\Scripts\activate.bat && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

:: Give backend a moment to spin up
timeout /t 2 /nobreak >nul

:: Start Frontend dev server in this window
echo Starting Vite Frontend development server...
echo.
npm --prefix frontend run dev
pause
