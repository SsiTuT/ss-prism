#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[Error] Node.js not found. Please install Node.js 18+."
  exit 1
fi

echo "Starting SsPrism Helper on http://127.0.0.1:43196 ..."
exec node server.mjs
