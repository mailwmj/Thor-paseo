# Thor APK contribution guide

This repository accepts changes for the AYN Thor dual-screen Android APK.

## Change scope

Keep changes inside the Thor product boundary:

- dual-screen UI and lifecycle;
- Thor keys, sticks and focus routing;
- Ling-only voice recording and recognition;
- Ling API-key settings;
- Windows build, install and device verification tooling;
- focused tests and Thor documentation.

The build scripts always produce the dual-screen `sh.paseo.debug` APK.

## Before opening a change

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-fast.ps1 -Full
.\scripts\thor\adb.ps1 devices
```

Read `AGENTS.md` and `docs/thor/BUILD.md`, check `git status --short --branch`, and preserve existing local work.

## Validation

Use focused tests for changed code. Run lint, formatting and `git diff --check`. For native, build or device changes, install the resulting APK on Thor and record:

- commit id;
- APK path and SHA-256;
- installed package id;
- top-screen and bottom-screen result;
- the user-visible behavior that was checked.

For voice changes, check Ling key save/clear, recording, partial and final text, cancellation, missing-key handling and WeChat IME voice recognition.

## Commit contents

Commit source, tests, build configuration and documentation only. Keep generated APKs, `.thor-tmp/`, `thor-results/`, screenshots, logs and raw device captures out of commits. The root `.gitignore` protects the local evidence directories; still review the staged diff before committing.
