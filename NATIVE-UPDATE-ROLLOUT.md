# Native update rollout

## Windows
The Electron desktop shell now uses electron-updater. Packaged Windows builds check GitHub Releases on launch and every four hours, download updates in the background, and offer a restart prompt when the update is ready. The installed app can update without a manual reinstall after it has been replaced by a build containing this updater.

A tagged release (for example v3.0.1) runs .github/workflows/native-releases.yml. The Windows job publishes the NSIS installer, latest.yml, and blockmap files to the public GitHub Release. Do not publish a release until the Windows job has passed.

## Arch Linux
The release workflow builds and attaches a .pacman package to the GitHub Release. This is not yet a configured pacman repository, so existing Arch installations do not silently update. Users still need to install a newer package manually until a signed repository and one-time repository configuration are deployed.

## Android
The current CI output is explicitly a debug/test APK. It is not a safe update channel for an installed production APK: Android requires updates to be signed with the same persistent signing key. The repository does not contain a production keystore, and the workflow must not generate a new public debug key for production releases. A Play Store track or a securely configured release keystore is required before Android can receive reliable in-app update prompts.

## Release verification
- Check the native release workflow result and confirm the Windows installer plus latest.yml exist in the release.
- Install the new Windows build once; later Windows updates can be downloaded and applied by the app.
- Do not advertise Android or Arch as automatic until their signing/repository prerequisites are completed and tested on existing installations.
