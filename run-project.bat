@echo off
cd /d "%~dp0"
echo ========================================================
echo   Starting Arshith Connect Web Frontend
echo ========================================================
echo.
npm --prefix frontend run dev
pause
