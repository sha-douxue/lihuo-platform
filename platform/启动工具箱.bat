@echo off
setlocal
cd /d "%~dp0"
title CTF Toolbox Platform

if exist "%~dp0runtime\python\python.exe" (
    "%~dp0runtime\python\python.exe" server.py %*
    goto :finish
)

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 server.py %*
    goto :finish
)

where python >nul 2>nul
if %errorlevel%==0 (
    python server.py %*
    goto :finish
)

echo.
echo [ERROR] No Python runtime found.
echo Please keep platform\runtime\python\python.exe or install Python 3.8+.
echo.
pause

:finish
endlocal
