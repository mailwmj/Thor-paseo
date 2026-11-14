# Thor APK agent instructions

## Scope

This repository ships one product: the AYN Thor dual-screen Android APK. Treat the dual-screen build as the only supported product baseline.

Keep these features together:

- top-screen workspace and conversation UI;
- bottom-screen input, projects, status, usage, more, focus, overlays and window lifecycle;
- Thor hardware key and dual-stick routing;
- Ling-only voice input with local recording, WAV/AAC conversion, segmented upload and SSE results;
- Ling API-key save and clear under `设置 → 主机 → <主机> → 语音`;
- WeChat IME and its system voice recognition.

Build scripts always set `EXPO_PUBLIC_THOR_DUAL=1`, `APP_VARIANT=development`, and package id `sh.paseo.debug`. Keep the repository aligned with this product boundary.

## Before changing code

1. Read `CLAUDE.md`.
2. For Android, APK, installation or device work, read `docs/thor/BUILD.md`.
3. Run `git status --short --branch` and preserve existing user changes.
4. Search with `rg` and enumerate files with `rg --files`.
5. Keep generated captures and local evidence under `.thor-tmp/` or `thor-results/`; those paths are ignored and stay out of product commits.

## Windows commands

Use the current PowerShell 7 session. Do not start Windows PowerShell 5.1 or a nested shell.

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-fast.ps1 -Full
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

Use `scripts/thor/adb.ps1`, `scripts/thor/gradle.ps1` and the build scripts so the repository toolchain selects Java, Android SDK, Gradle, Node and adb.

## Validation

A change is complete only after the checks that match its impact pass:

- TypeScript or Kotlin changes: focused tests, lint and formatting.
- APK changes: build success, APK path, SHA-256 and package id.
- Device changes: successful install, app launch, both display surfaces and the user-visible behavior.
- Ling changes: Ling key save/clear, missing-key handling, recording, WAV/AAC fallback, partial results, final results, cancellation and the bottom-screen microphone interaction.

For the device package, use `sh.paseo.debug`. Do not treat a successful `install -r` as proof that the new source is installed.

## Git

Keep `main` as the latest integrated Thor product branch. Stage only intended Thor source, configuration, tests and documentation. Do not commit APKs, generated assets, device screenshots, logs, raw captures, `.thor-tmp/` or `thor-results/`.

When comparing branches or stashes, preserve the Ling native classes, WAV support, Ling key handling and the dual-screen path. Check the resulting diff before integrating it.
