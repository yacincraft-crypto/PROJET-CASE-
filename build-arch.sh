#!/usr/bin/env bash
set -euo pipefail
mkdir -p desktop shared server
cp main.cjs desktop/main.cjs
cp index.html shared/index.html
cp tenant-config.js shared/tenant-config.js
cp supabase-client-config.js shared/supabase-client-config.js
cp account-auth.js shared/account-auth.js
cp shared-pos-sync.js shared/shared-pos-sync.js
cp -R themes shared/themes
cp server.py server/server.py
command -v node >/dev/null || { echo 'Node.js is required' >&2; exit 1; }
command -v npm >/dev/null || { echo 'npm is required' >&2; exit 1; }
command -v python3 >/dev/null || { echo 'Python 3 is required' >&2; exit 1; }
npm install --no-audit --no-fund
npm run dist:arch -- --publish never
PKG="$(find release -maxdepth 1 -type f -name '*.pacman' -print -quit)"
if [ -z "$PKG" ] || [ ! -s "$PKG" ]; then
  echo 'Arch pacman package was not produced.' >&2
  exit 1
fi
echo "Arch package created: $PKG"
