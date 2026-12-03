@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

rem 清理解释器环境变量，确保使用内置运行时
set "PYTHONHOME="
set "PYTHONPATH="

echo 正在启动离火，请稍候...
echo 启动后浏览器会自动打开；若未打开，请手动访问控制台提示的地址。
"%~dp0@@EXE@@" %*

if errorlevel 1 (
  echo.
  echo 启动失败，请查看上方错误信息，或阅读 README.md 中的常见问题。
  pause
)
endlocal
