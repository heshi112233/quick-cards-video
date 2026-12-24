#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="$HOME/.gemini/config/skills/quick-cards-video"

mkdir -p "$TARGET_DIR"
cp "$SOURCE_DIR/SKILL.md" "$TARGET_DIR/"
cp "$SOURCE_DIR/README.md" "$TARGET_DIR/"
rm -rf "$TARGET_DIR/studio"
cp -R "$SOURCE_DIR/studio" "$TARGET_DIR/studio"
rm -rf "$TARGET_DIR/studio/output"

echo "✅ 已安装 quick-cards-video 到: $TARGET_DIR"
echo "🚀 启动工作台: node \"$TARGET_DIR/studio/server.mjs\""
echo "🌐 启动后访问: http://127.0.0.1:4173"
