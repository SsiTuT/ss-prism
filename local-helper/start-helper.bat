@echo off
title Prism Edge Wallpaper Helper
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [Error] Node.js not found. Please install Node.js 18+ or use the standalone exe.
  pause
  exit /b 1
)
echo Starting Prism Helper on http://127.0.0.1:43196 ...
node server.mjs
pause
