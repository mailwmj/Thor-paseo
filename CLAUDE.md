# Thor APK

This checkout is maintained for the AYN Thor dual-screen Android APK only.

## Source of truth

- `AGENTS.md` contains the agent workflow, product boundary and completion gate.
- `docs/thor/BUILD.md` contains Windows toolchain, build, install and device procedures.
- `docs/thor/` contains Thor-specific design, specifications, research and acceptance records.
- `scripts/thor/` contains the repository wrappers for environment setup, APK builds, ADB and smoke checks.

## Product boundary

The APK always targets Thor dual-screen hardware. The build scripts set `EXPO_PUBLIC_THOR_DUAL=1`, `APP_VARIANT=development`, and `sh.paseo.debug`.

The voice path is Ling-only. Keep the native recorder, WAV/AAC encoding, segmented upload, SSE recognition, Ling key storage and the bottom-screen interaction together. The settings path is `设置 → 主机 → <主机> → 语音`. WeChat IME voice recognition is a device input method and remains available.

## Work loop

Before editing, read `AGENTS.md` and, for Android work, `docs/thor/BUILD.md`. Check the worktree and preserve local evidence. Use the Thor scripts instead of manually selecting SDK, Java, Gradle or adb binaries.

After editing, run the focused tests, lint and formatting checks. Build and install the APK when the change affects native code, build configuration or device behavior. Verify the package, SHA-256, both screens and the changed interaction before claiming completion.

## Useful commands

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-fast.ps1 -Full
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

Keep `.thor-tmp/`, `thor-results/` and `artifacts/` out of commits. The first two hold local evidence; the last holds generated APKs.
