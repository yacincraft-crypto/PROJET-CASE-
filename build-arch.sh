#!/usr/bin/env bash
set -euo pipefail

# The repository stores its source files at the root. Electron Builder expects
# the application entry point, web assets, and local API under these folders.
mkdir -p desktop shared server
cp main.cjs desktop/main.cjs
cp index.html shared/index.html
cp server.py server/server.py

command -v node >/dev/null || { echo 'Node.js is required' >&2; exit 1; }
command -v npm >/dev/null || { echo 'npm is required' >&2; exit 1; }
command -v python3 >/dev/null || { echo 'Python 3 is required' >&2; exit 1; }

npm install --no-audit --no-fund
npm run dist:arch -- --publish never

PKG="$(find release -maxdepth 1 -type f -name '*.pkg.tar.zst' -print -quit)"
if [ -z "$PKG" ] || [ ! -s "$PKG" ]; then
  echo 'Arch package was not produced.' >&2
  exit 1
fi
echo "Arch package created: $PKG"
