#!/usr/bin/env bash
set -euo pipefail
command -v node >/dev/null || { echo 'Node.js is required' >&2; exit 1; }
command -v npm >/dev/null || { echo 'npm is required' >&2; exit 1; }
command -v java >/dev/null || { echo 'JDK is required' >&2; exit 1; }
: "${ANDROID_HOME:=${ANDROID_SDK_ROOT:-}}"
[ -n "$ANDROID_HOME" ] || { echo 'Set ANDROID_HOME or ANDROID_SDK_ROOT to your Android SDK directory' >&2; exit 1; }
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
mkdir -p shared
cp index.html shared/index.html
cp tenant-config.js shared/tenant-config.js
if [ ! -d android ]; then npx cap add android; fi
npx cap sync android
cd android
chmod +x gradlew
./gradlew assembleDebug
APK="$PWD/app/build/outputs/apk/debug/app-debug.apk"
test -s "$APK" || { echo 'Build did not produce a non-empty APK' >&2; exit 1; }
printf '\nAPK created: %s\n' "$APK"
