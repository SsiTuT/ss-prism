#!/usr/bin/env bash
set -euo pipefail

if command -v systemctl >/dev/null 2>&1 && systemctl --user list-unit-files ssprism-helper.service >/dev/null 2>&1; then
  systemctl --user disable --now ssprism-helper.service || true
  rm -f "${HOME}/.config/systemd/user/ssprism-helper.service"
  systemctl --user daemon-reload || true
  echo "[OK] Removed systemd user service."
fi

if [ -f "${HOME}/.config/autostart/ssprism-helper.desktop" ]; then
  rm -f "${HOME}/.config/autostart/ssprism-helper.desktop"
  echo "[OK] Removed XDG autostart entry."
fi
