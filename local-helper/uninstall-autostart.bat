@echo off
set "VBS_PATH=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\PrismEdgeHelper.vbs"
if exist "%VBS_PATH%" (
  del /f /q "%VBS_PATH%"
  echo [OK] Removed auto-start entry.
) else (
  echo [Info] Auto-start entry not found.
)
pause
