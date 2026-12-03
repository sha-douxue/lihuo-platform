#!/bin/bash
# macOS 双击启动脚本（.command 会由“终端”打开）
cd "$(dirname "$0")" || exit 1
chmod +x "./@@EXE@@" 2>/dev/null || true
"./@@EXE@@"
status=$?
if [ $status -ne 0 ]; then
  echo
  echo "启动失败，请查看上方错误信息，或阅读 README.md 中的常见问题。"
  read -r -p "按回车键关闭窗口..." _
fi
