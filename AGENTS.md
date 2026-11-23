# Thor APK agent instructions

## Scope

This repository ships one product: the AYN Thor dual-screen Android APK, a fork of Paseo. Keep these features together:

- top-screen workspace and conversation UI;
- bottom-screen console (input, projects, status, usage, more, conversation, approval, focus, overlays, window lifecycle);
- Thor hardware key and dual-stick routing, plus `设置 → 手柄` bindings (dual mode only);
- Ling-only voice input (local recording, WAV/AAC conversion, segmented upload, SSE) and API-key save/clear under `设置 → 主机 → <主机> → 语音`;
- background keep-alive service, local notifications, and WeChat IME with its system voice recognition.

Build scripts always set `EXPO_PUBLIC_THOR_DUAL=1`. Development builds use `APP_VARIANT=development` (`sh.paseo.debug`); signed releases use `APP_VARIANT=thor` (`sh.paseo.thor`), built by `scripts/thor/build-release.ps1` with its version in `packages/app/thor-release.json`.

## Where to look

- Start here (doc index & code map): `docs/thor/README.md`.
- Thor code: `packages/app/src/dual-screen/` (TS), `packages/app/src/dual-*.ts(x)` (thin hooks upstream files may import), and `packages/app/modules/paseo-dual-display/` (native).
- Current behavior & hardware keys: `docs/thor/SPEC.md`. Lower-screen visual rules: `docs/thor/DESIGN.md`.
- Android builds, Windows scripts, adb, device & Ling verification: `docs/thor/BUILD.md`.
- Porting upstream features & marker rules: `docs/thor/UPSTREAM-PORT.md`.
- Paseo conventions inherited for `packages/app`: `docs/coding-standards.md`, `docs/testing.md`, `docs/design.md`, `docs/unistyles.md`, `docs/floating-panels.md`, `docs/menus.md`, `docs/hover.md`, `docs/forms.md` (other `docs/*.md` cover app subsystems).

## Before changing code

1. **Never run Gradle or APK builds on the Linux office machine** — all Android, Gradle, and APK builds run on the Windows Home-PC main checkout per `docs/thor/BUILD.md`.
2. Run `git status --short --branch` and preserve existing user changes; search with `rg` and enumerate files with `rg --files`.
3. Isolate Thor logic in `dual-screen/` or the native module. When an upstream file must change, keep it thin, dual-mode-only, and marked `// THOR(<topic>): <why>` (`docs/thor/UPSTREAM-PORT.md` §8).
4. Keep generated captures and local evidence under `.thor-tmp/` or `thor-results/` (both git-ignored).

## Validation

A change is complete only after checks matching its impact pass:

- TypeScript or Kotlin changes: run focused tests (touched test files only, not the whole `--project unit`), lint, and formatting.
- Android, APK, device, or Ling voice changes: follow the build, SHA-256 verification, dual-screen, and Ling checklists in `docs/thor/BUILD.md` (`sh.paseo.debug` for day-to-day checks, `sh.paseo.thor` for release checks; `install -r` alone does not prove new source is installed).

## Git

- `main` is the only long-lived branch (code and docs). Branch each card from `origin/main`, merge back when checks pass, then delete the branch. Never push to `upstream`.
- Stage only intended source, config, tests, and docs — keep APKs, generated assets, device screenshots, logs, `.thor-tmp/`, and `thor-results/` out of commits.
- When comparing branches or stashes, preserve the Ling native classes, WAV support, Ling key handling, and the dual-screen path; inspect the diff before integrating.

## Task cards

Coordinator dispatch config lives in `docs/thor/agents/DISPATCH.md`. A card's scope, acceptance, and stop conditions take precedence over this file. Finish the whole card before replying; put conclusions and evidence in the last reply.
