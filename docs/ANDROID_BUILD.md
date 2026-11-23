# Android build (Windows 11)

Kafal FM is currently a web app/PWA. Capacitor provides the native Android wrapper; it does not by itself prove that every browser-oriented feature works correctly inside Android WebView.

## Requirements
- Node.js 22 LTS and npm
- Android Studio (current stable)
- Android SDK Platform and Build Tools installed through Android Studio
- A JDK version supported by the generated Gradle/Android Gradle Plugin project

## First-time setup
Run these commands from the repository root in PowerShell:

```powershell
npm install
npm run build
npm run android:add
npm run android:sync
npm run android:open
```

The first `android:add` creates the native `android/` project. Commit that generated folder after reviewing it; do not run `android:add` again once it exists.

## Subsequent builds
```powershell
npm run android:build
npm run android:open
```

In Android Studio, wait for Gradle sync, choose Build > Generate Signed Bundle / APK, then follow the signing wizard. Keep the keystore and passwords out of Git.

## Release gates still required
- Test audio playback, background/lock-screen behavior, interruptions, and Bluetooth controls on real devices.
- Verify IndexedDB/offline cache quota and recovery after app updates.
- Verify external sign-in, deep links, network loss, and app resume.
- Test on at least one low-memory Android phone and a current Android emulator.
- Do not publish until a signed APK/AAB has been built and manually tested.

`npm run android:build` builds the web assets and syncs Capacitor; it does not create a signed APK or AAB.
