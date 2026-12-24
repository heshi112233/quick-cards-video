@echo off
cd /d "%~dp0studio"
echo Starting Quick Cards Studio on http://127.0.0.1:4173 ...
start "" cmd /c "timeout /t 1 /nobreak >nul & start "" http://127.0.0.1:4173"
node server.mjs
pause
