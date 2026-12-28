#!/usr/bin/env bash
set -euo pipefail
if [ "$(uname -s)" != Linux ]; then echo 'Build the Arch package on Arch Linux.' >&2; exit 1; fi
command -v pacman >/dev/null || { echo 'This script must run on Arch Linux.' >&2; exit 1; }
sudo pacman -S --needed --noconfirm nodejs npm python
npm install
npm run dist:arch
find release -maxdepth 1 -type f -name '*.pkg.tar.zst' -print
