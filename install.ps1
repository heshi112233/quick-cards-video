# 一键安装 quick-cards-video 到当前 Windows 电脑的 Antigravity 全局技能目录
$ErrorActionPreference = 'Stop'
$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetDir = Join-Path $env:USERPROFILE '.gemini\config\skills\quick-cards-video'

New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
Copy-Item -Path (Join-Path $SourceDir 'SKILL.md') -Destination $TargetDir -Force
Copy-Item -Path (Join-Path $SourceDir 'README.md') -Destination $TargetDir -Force
Copy-Item -Path (Join-Path $SourceDir '启动工作台.bat') -Destination $TargetDir -Force

$TargetStudio = Join-Path $TargetDir 'studio'
if (Test-Path $TargetStudio) { Remove-Item $TargetStudio -Recurse -Force }
Copy-Item -Path (Join-Path $SourceDir 'studio') -Destination $TargetStudio -Recurse -Force

# 清理可能残留的输出目录
$OutDir = Join-Path $TargetStudio 'output'
if (Test-Path $OutDir) { Remove-Item $OutDir -Recurse -Force }

Write-Host "✅ 已安装 quick-cards-video 到: $TargetDir" -ForegroundColor Green
Write-Host "🚀 双击启动工作台: $(Join-Path $TargetDir '启动工作台.bat')" -ForegroundColor Cyan
Write-Host "🌐 启动后访问: http://127.0.0.1:4173" -ForegroundColor Cyan
