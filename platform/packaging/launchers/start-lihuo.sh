#!/usr/bin/env bash
# 离火 Linux / macOS 启动脚本
set -e
cd "$(dirname "$0")"
chmod +x "./@@EXE@@" 2>/dev/null || true
exec "./@@EXE@@" "$@"
