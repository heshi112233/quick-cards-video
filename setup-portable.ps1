param(
  [switch]$WithTunnel,
  [switch]$NoStart
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root 'runtime'
New-Item -ItemType Directory -Force -Path $Runtime | Out-Null

# 1. 便携版 Node.js（仅在本地 runtime 和系统 PATH 都缺失时下载到当前目录 runtime\node）
$NodeExe = Join-Path $Runtime 'node\node.exe'
$SysNode = Get-Command node -ErrorAction SilentlyContinue
if (-not (Test-Path $NodeExe) -and -not $SysNode) {
  Write-Host '⬇️ 未检测到 Node.js，正在下载便携版到当前目录 runtime\node ...' -ForegroundColor Yellow
  $NodeDir = Join-Path $Runtime 'node'
  $NodeZip = Join-Path $Runtime 'node-portable.zip'
  Invoke-WebRequest -Uri 'https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip' -OutFile $NodeZip
  $ExtractTmp = Join-Path $Runtime '_node_tmp'
  if (Test-Path $ExtractTmp) { Remove-Item $ExtractTmp -Recurse -Force }
  Expand-Archive -Path $NodeZip -DestinationPath $ExtractTmp -Force
  New-Item -ItemType Directory -Force -Path $NodeDir | Out-Null
  $Inner = Get-ChildItem $ExtractTmp -Directory | Select-Object -First 1
  Copy-Item -Path (Join-Path $Inner.FullName '*') -Destination $NodeDir -Recurse -Force
  Remove-Item $ExtractTmp, $NodeZip -Recurse -Force
  Write-Host '✅ Node.js 便携版已就绪' -ForegroundColor Green
}

# 2. 便携版 FFmpeg（仅在本地 runtime 和系统 PATH 都缺失时下载到当前目录 runtime\ffmpeg）
$FfmpegExe = Join-Path $Runtime 'ffmpeg\ffmpeg.exe'
$SysFfmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
if (-not (Test-Path $FfmpegExe) -and -not $SysFfmpeg) {
  Write-Host '⬇️ 未检测到 FFmpeg，正在下载便携版到当前目录 runtime\ffmpeg ...' -ForegroundColor Yellow
  $FfDir = Join-Path $Runtime 'ffmpeg'
  $FfZip = Join-Path $Runtime 'ffmpeg-portable.zip'
  Invoke-WebRequest -Uri 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip' -OutFile $FfZip
  $ExtractTmp = Join-Path $Runtime '_ff_tmp'
  if (Test-Path $ExtractTmp) { Remove-Item $ExtractTmp -Recurse -Force }
  Expand-Archive -Path $FfZip -DestinationPath $ExtractTmp -Force
  New-Item -ItemType Directory -Force -Path $FfDir | Out-Null
  $Found = Get-ChildItem $ExtractTmp -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1
  Copy-Item -Path $Found.FullName -Destination $FfmpegExe -Force
  Remove-Item $ExtractTmp, $FfZip -Recurse -Force
  Write-Host '✅ FFmpeg 便携版已就绪' -ForegroundColor Green
}

# 3. Cloudflare Tunnel 工具（仅在传入 -WithTunnel 且缺失时下载到当前目录 runtime\cloudflared）
if ($WithTunnel) {
  $CfExe = Join-Path $Runtime 'cloudflared\cloudflared.exe'
  if (-not (Test-Path $CfExe)) {
    Write-Host '⬇️ 正在下载 cloudflared 到当前目录 runtime\cloudflared ...' -ForegroundColor Yellow
    $CfDir = Join-Path $Runtime 'cloudflared'
    New-Item -ItemType Directory -Force -Path $CfDir | Out-Null
    Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $CfExe
    Write-Host '✅ cloudflared 已就绪' -ForegroundColor Green
  }
}

Write-Host '🎉 运行环境已全部就绪（未占用 C 盘）！' -ForegroundColor Green
if (-not $NoStart) {
  Start-Process -FilePath (Join-Path $Root '启动工作台.bat')
}
