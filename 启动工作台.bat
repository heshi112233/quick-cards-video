@echo off
cd /d "%~dp0"
set "NODE_EXE=node"
if exist "%~dp0runtime\node\node.exe" set "NODE_EXE=%~dp0runtime\node\node.exe"

"%NODE_EXE%" -v >nul 2>&1
if errorlevel 1 (
  echo [!] Node.js not found. Please run "一键准备环境并启动.bat" first.
  pause
  exit /b 1
)

if exist "%~dp0runtime\ffmpeg\ffmpeg.exe" set "FFMPEG_PATH=%~dp0runtime\ffmpeg\ffmpeg.exe"
if not defined HOST set "HOST=127.0.0.1"

cd /d "%~dp0studio"
echo Starting Quick Cards Studio on http://127.0.0.1:4173 ...
start "" cmd /c "timeout /t 1 /nobreak >nul & start "" http://127.0.0.1:4173"
"%NODE_EXE%" server.mjs
pause
