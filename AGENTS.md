# Thor APK agent instructions

## Scope

This repository ships one product: the AYN Thor dual-screen Android APK, a fork of Paseo. Keep these features together:

- top-screen workspace and conversation UI;
- bottom-screen input, projects, status, usage, more, conversation, approval, focus, overlays and window lifecycle;
- Thor hardware key and dual-stick routing, and the pad key bindings under `设置 → 手柄` (dual mode only);
- Ling-only voice input with local recording, WAV/AAC conversion, segmented upload and SSE results;
- Ling API-key save and clear under `设置 → 主机 → <主机> → 语音`;
- background keep-alive service and local notifications;
- WeChat IME and its system voice recognition.

Build scripts set `EXPO_PUBLIC_THOR_DUAL=1`. Development builds use `APP_VARIANT=development` and `sh.paseo.debug`; the signed Thor release uses `APP_VARIANT=thor` and `sh.paseo.thor`, built by `scripts/thor/build-release.ps1` with its version in `packages/app/thor-release.json`.

## Where things are

Start at `docs/thor/README.md`. It has the document index and the code map.

- Thor TypeScript: `packages/app/src/dual-screen/`. Thin hooks that upstream files may import: `packages/app/src/dual-*.ts(x)`.
- Thor native module: `packages/app/modules/paseo-dual-display/`.
- Current behavior and key contract: `docs/thor/SPEC.md`. Lower-screen visual rules: `docs/thor/DESIGN.md`.
- Build, install and device checks: `docs/thor/BUILD.md`. Porting an upstream feature: `docs/thor/UPSTREAM-PORT.md`.
- App conventions inherited from Paseo (still binding for code under `packages/app`): `docs/coding-standards.md`, `docs/testing.md`, `docs/design.md`, `docs/unistyles.md`, `docs/floating-panels.md`, `docs/menus.md`, `docs/hover.md`, `docs/forms.md`. The rest of `docs/*.md` covers app subsystems (terminal, timeline sync, protocol compatibility, i18n, router).

## Before changing code

1. Run `git status --short --branch` and preserve existing user changes.
2. For Android, APK, installation or device work, read `docs/thor/BUILD.md`.
3. Search with `rg` and enumerate files with `rg --files`.
4. Put Thor logic in `dual-screen/` or the native module. When an upstream file must change, keep the change thin, effective only in dual mode, and mark it `// THOR(<topic>): <why>` (see `docs/thor/UPSTREAM-PORT.md` §8).
5. Keep generated captures and local evidence under `.thor-tmp/` or `thor-results/`. Both paths are ignored and stay out of commits.

## Windows commands

In a PowerShell 7 session, run the scripts directly and do not start a nested shell. Sessions without pwsh 7 (the home agent sessions have only git-bash and Windows PowerShell 5.1) run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/thor/<script>.ps1`. The scripts stay 5.1-compatible.

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-fast.ps1 -Full
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

Use `scripts/thor/adb.ps1`, `scripts/thor/gradle.ps1` and the build scripts so the repository toolchain selects Java, Android SDK, Node and adb (Gradle comes from the project wrapper). Build APKs in the main checkout: worktree paths exceed the Windows MAX_PATH limit.

## Validation

A change is complete only after the checks that match its impact pass:

- TypeScript or Kotlin changes: focused tests, lint and formatting. Run only the test files you touched, not the whole `--project unit`.
- APK changes: build success, APK path, SHA-256 and package id.
- Device changes: successful install, app launch, both display surfaces and the user-visible behavior.
- Ling changes: Ling key save/clear, missing-key handling, recording, WAV/AAC fallback, partial results, final results, cancellation and the bottom-screen microphone interaction.

Day-to-day device work uses `sh.paseo.debug`; release checks use `sh.paseo.thor`. Do not treat a successful `install -r` as proof that the new source is installed.

## Git

`main` is the only long-lived branch and holds both code and docs. Branch each card from `origin/main`, merge back when it passes, then delete the branch. Never push to `upstream`.

Stage only intended Thor source, configuration, tests and documentation. Do not commit APKs, generated assets, device screenshots, logs, raw captures, `.thor-tmp/` or `thor-results/`. For docs-only commits, run `npm run format:files -- <files>` first and commit with `LEFTHOOK=0`.

When comparing branches or stashes, preserve the Ling native classes, WAV support, Ling key handling and the dual-screen path. Check the resulting diff before integrating it.

## Task cards

The coordinator dispatches work as task cards; its dispatch config is in `docs/thor/agents/DISPATCH.md`. A card's scope, acceptance and stop conditions take precedence over the general conventions here. Finish the whole card before replying; put conclusions and evidence in the last reply.
