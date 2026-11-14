# Thor-paseo agent instructions

## Scope

- This repository ships the Thor dual-screen Android build. Treat `EXPO_PUBLIC_THOR_DUAL=1` and the dual-display implementation as the product baseline.
- Voice input is Ling-only. Keep Ling recording, WAV/AAC conversion, segmented upload, SSE recognition, focus routing, and the settings API-key flow. Preserve WeChat IME voice recognition as the device input method.
- Paseo's original dictation providers, Android `SpeechRecognizer`, OpenAI/local speech-provider settings, and single-screen packaging are outside the product scope.

## Before changing code

- Read `CLAUDE.md` and the relevant `docs/thor/` document. For Android build, installation, or device work, read `docs/thor/BUILD.md` first.
- Check `git status --short --branch` and preserve existing user changes. Do not clean, reset, or overwrite `.thor-tmp/`, `thor-results/`, or other unrelated work.
- Search with `rg` and enumerate with `rg --files`.

## Windows and Thor commands

- Use the current PowerShell 7 session. Load the repository toolchain before Android work:

  ```powershell
  . .\scripts\thor\env.ps1
  .\scripts\thor\adb.ps1 devices
  ```

- Use the repository wrappers so mise selects Java, Android SDK, Gradle, Node, and `adb`:

  ```powershell
  .\scripts\thor\build-fast.ps1 -Full
  .\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
  .\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
  ```

- Do not infer a missing toolchain from an unprepared shell. Verify the device is listed before installing or running the APK.

## Validation

- A code change is complete only after the relevant typecheck, focused tests or lint, and any applicable Android build pass.
- For device work, verify all of: Gradle success, APK path and SHA-256, successful install, app launch, both display surfaces, and the user-visible behavior.
- Check that the installed package is `sh.paseo.debug` and that the APK contains the current source change; an `install -r` success alone is insufficient.
- For Ling changes, verify the settings path `设置 → 主机 → <host> → 语音`, Ling API-key save/clear behavior, and the microphone interaction on the bottom screen.

## Git

- Keep `main` as the latest integrated product branch. Stage only the intended Ling and dual-screen changes.
- Do not commit generated artifacts or device captures under `.thor-tmp/` or `thor-results/` unless the task explicitly requests them.
- Before claiming completion, recheck `git status`, review the staged diff, and report tests, build, device package, and remaining limitations.
