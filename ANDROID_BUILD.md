# Android APK build

**Important:** the `android/` native project is generated during the build; it is not an APK and is not included as an empty placeholder in this source archive.

## Build locally

Requirements: Node.js 20+, npm, JDK 17 or 21, Android SDK (API 35 and build-tools 35.0.0), and `ANDROID_HOME` or `ANDROID_SDK_ROOT`.

From this directory:

```bash
chmod +x scripts/build-android.sh
./scripts/build-android.sh
```

The debug APK will be at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Build on GitHub

Push this project to GitHub, open **Actions**, run **Build Café Comptoir installers**, and download the `cafe-comptoir-android-debug` artifact from the completed workflow run. The workflow creates the native Android project with `npx cap add android`, syncs the `shared/` app assets, builds the APK, and uploads it.

A source ZIP is not an APK. This environment currently cannot produce the APK because Android SDK/build dependencies are not available and npm dependency installation timed out.
