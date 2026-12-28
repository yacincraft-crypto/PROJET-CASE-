# Café Comptoir 3.0 — cross-platform build foundation

This source package is based on the uploaded 2.2.0 POS prototype. It now includes repeatable CI build jobs for an Arch Linux pacman package, an Android debug APK, and a Windows NSIS installer.

## Important status — not a production POS yet

The installers produced by these workflows package the current interface shell. They do **not** mean the full restaurant workflow is complete. The imported HTML still uses browser `localStorage`; the SQLite API is a separate prototype and the UI has not been migrated to it. There is no finished waiter-to-kitchen synchronization, authentication/roles, reliable offline command queue, kitchen/receipt ESC/POS printer service, payment integration, or production backup/restore. Do not use this build for live sales or expose its unauthenticated API to an untrusted network.

## Build Arch Linux package

On Arch Linux:

```bash
sudo pacman -S --needed nodejs npm python
npm install
npm run dist:arch
```

The pacman package is written to `release/`. Install it with `sudo pacman -U release/*.pkg.tar.zst`.

## Build Android APK

Install Node.js 22+, JDK 21, Android SDK platform 35 and build-tools 35.0.0. Set `ANDROID_HOME` (or `ANDROID_SDK_ROOT`), then:

```bash
npm install
npx cap add android   # only the first time
npx cap sync android
cd android
./gradlew assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

Or run `scripts/build-android.sh` after installing the prerequisites.

## Build Windows installer

On Windows with Node.js 22+:

```powershell
npm install
npm run dist:windows
```

## Automated builds

The GitHub Actions workflow `.github/workflows/build-installers.yml` builds the Arch package, Android debug APK, and Windows installer. Push this project to a GitHub repository and run **Actions → Build Café Comptoir installers → Run workflow**. The three outputs appear as downloadable workflow artifacts. A signed Android release APK still requires a release keystore and signing configuration.

## Local API prototype

```bash
python3 server/server.py --host 127.0.0.1 --port 8765
```

Health: `http://127.0.0.1:8765/health`

The API is a prototype only. It currently has no authentication, authorization, TLS, conflict-resolution protocol, or production hardening.


## Android APK (important)

The Android native project is generated during the build; the source ZIP itself does not contain an APK. See [ANDROID_BUILD.md](ANDROID_BUILD.md). The GitHub Actions workflow generates the Android project, compiles a debug APK, and uploads it as `cafe-comptoir-android-debug`.
