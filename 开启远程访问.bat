@echo off
cd /d "%~dp0"
if not defined ACCESS_KEY set "ACCESS_KEY=qcs2027"
set "HOST=0.0.0.0"

set "NODE_EXE=node"
if exist "%~dp0runtime\node\node.exe" set "NODE_EXE=%~dp0runtime\node\node.exe"
if exist "%~dp0runtime\ffmpeg\ffmpeg.exe" set "FFMPEG_PATH=%~dp0runtime\ffmpeg\ffmpeg.exe"

set "CF_EXE=%~dp0runtime\cloudflared\cloudflared.exe"
if not exist "%CF_EXE%" (
  echo [*] Downloading cloudflared into runtime\cloudflared ...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-portable.ps1" -WithTunnel -NoStart
)

echo ========================================================
echo  Quick Cards Studio Remote Access (HTTPS Tunnel)
echo  Local URL  : http://127.0.0.1:4173  (no password)
echo  Remote Key : %ACCESS_KEY%
echo  Copy the https://*.trycloudflare.com URL printed below!
echo ========================================================

start "QCS-Server" /min cmd /c "cd /d ""%~dp0studio"" && set HOST=0.0.0.0 && set ACCESS_KEY=%ACCESS_KEY% && ""%NODE_EXE%"" server.mjs"
timeout /t 2 /nobreak >nul
"%CF_EXE%" tunnel --url http://127.0.0.1:4173
pause
