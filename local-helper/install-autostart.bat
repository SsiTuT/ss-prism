@echo off
cd /d "%~dp0"
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS_PATH=%STARTUP_DIR%\PrismEdgeHelper.vbs"

(
  echo Set WshShell = CreateObject("WScript.Shell"^)
  echo WshShell.CurrentDirectory = "%~dp0"
  echo WshShell.Run "node ""%~dp0server.mjs""", 0, False
) > "%VBS_PATH%"

echo [OK] Auto-start installed: %VBS_PATH%
echo Starting helper silently in background now...
wscript "%VBS_PATH%"
echo Done!
pause
