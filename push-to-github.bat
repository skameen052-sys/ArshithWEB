@echo off
cd /d "%~dp0"
echo ========================================================
echo   Pushing Arshith Connect to GitHub:
echo   https://github.com/skameen052-sys/ArshithWEB
echo ========================================================
echo.
git push origin main
echo.
if %ERRORLEVEL% equ 0 (
    echo ========================================================
    echo   SUCCESS! All files and folders pushed to GitHub.
    echo ========================================================
) else (
    echo [ERROR] Push failed. If prompted, please authorize in the browser or check credentials.
)
pause
