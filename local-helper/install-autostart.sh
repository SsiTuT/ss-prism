#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
  echo "[Error] Node.js not found. Please install Node.js 18+."
  exit 1
fi

if command -v systemctl >/dev/null 2>&1 && systemctl --user status >/dev/null 2>&1; then
  UNIT_DIR="${HOME}/.config/systemd/user"
  UNIT_FILE="${UNIT_DIR}/ssprism-helper.service"
  mkdir -p "$UNIT_DIR"
  cat > "$UNIT_FILE" <<EOF
[Unit]
Description=SsPrism Local Wallpaper Engine Helper
After=graphical-session.target

[Service]
Type=simple
WorkingDirectory=${SCRIPT_DIR}
ExecStart=${NODE_BIN} ${SCRIPT_DIR}/server.mjs
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now ssprism-helper.service
  echo "[OK] Installed & started systemd user service: ${UNIT_FILE}"
else
  AUTO_DIR="${HOME}/.config/autostart"
  DESKTOP_FILE="${AUTO_DIR}/ssprism-helper.desktop"
  mkdir -p "$AUTO_DIR"
  cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=SsPrism Wallpaper Helper
Exec=${NODE_BIN} ${SCRIPT_DIR}/server.mjs
X-GNOME-Autostart-enabled=true
NoDisplay=true
EOF
  nohup "$NODE_BIN" "${SCRIPT_DIR}/server.mjs" >/dev/null 2>&1 &
  echo "[OK] Installed XDG autostart entry: ${DESKTOP_FILE}"
fi
