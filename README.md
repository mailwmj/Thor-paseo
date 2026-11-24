<div align="center">

<img src="docs/thor/assets/brand-mark.svg" width="84" height="84" alt="Thor Paseo icon">

<h1 align="center">Thor Paseo</h1>

<p>
  <strong>Your coding agents, in your hands.</strong><br>
  Dual-screen AI coding console for <strong>AYN Thor</strong> — read on top, act below, and drive every step with physical controls.
</p>

<p>
  <strong>English</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p>
  <a href="packages/app/thor-release.json"><img src="https://img.shields.io/badge/version-v0.4.1-20744A?style=flat-square" alt="Version v0.4.1"></a>
  <a href="docs/thor/SPEC.md"><img src="https://img.shields.io/badge/device-AYN%20Thor%20%C2%B7%20Android%2013-1f2937?style=flat-square&logo=android&logoColor=3DDC84" alt="AYN Thor Android 13"></a>
  <a href="#dual-screen-workspace"><img src="https://img.shields.io/badge/display-Native%20Dual--Screen-20744A?style=flat-square" alt="Native Dual-Screen"></a>
  <a href="https://github.com/getpaseo/paseo"><img src="https://img.shields.io/badge/based%20on-Paseo-18181b?style=flat-square" alt="Based on Paseo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-2563eb?style=flat-square" alt="Apache 2.0 License"></a>
</p>

<p>
  <a href="#why-dual-screen">Dual Screen</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#hardware-controls">Controls</a> ·
  <a href="#voice-input">Voice</a> ·
  <a href="#build--install">Build &amp; Install</a> ·
  <a href="#faq">FAQ</a>
</p>

<br>

<img src="docs/thor/assets/hero-showcase.jpg" width="100%" alt="Thor Paseo running on an AYN Thor dual-screen handheld — code diff workspace on top, companion console on bottom">

</div>

---

> [!NOTE]
> **Unofficial community fork:** Thor Paseo is an unofficial dual-screen Android edition built on open-source [Paseo](https://github.com/getpaseo/paseo) (Apache 2.0), dedicated specifically to the **AYN Thor** handheld. Agents continue to run on your computer — your source code never leaves your machine.

## Leave the desk. Keep the work moving.

Directing AI coding agents is mostly four moves: **pick** the agent waiting on you, **read** its diff or terminal output, **approve** or answer its prompt, and **say** what comes next. A laptop is heavy away from your desk; a phone loses half its screen the moment a keyboard pops up.

**Thor Paseo** turns the AYN Thor clamshell into a tactile AI coding console:

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🖥️ Read on Top, Act Below</h3>
      The 6" 1080p upper screen stays a clean desktop-style workspace for diffs, conversations, terminals, and dev previews. The 3.92" lower screen hosts queues, approvals, and input — keyboards never block what you're reading.
    </td>
    <td width="50%" valign="top">
      <h3>🎮 Zero-Touch-Screen Loop</h3>
      Press <code>L1</code>/<code>R1</code> to jump to the next agent needing you, scroll diffs with the left stick, approve with <code>A</code> or deny with <code>B</code>, and hold <code>Y</code> to dictate your next instruction.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔔 Approvals Reach You First</h3>
      A foreground keep-alive service maintains your daemon connection in the background and fires local notifications for completions, approvals, and errors. Permission cards take over the bottom screen without disturbing the top.
    </td>
    <td width="50%" valign="top">
      <h3>🛠️ Complete Pocket Dev Console</h3>
      Includes a 2×6 terminal key bar + <code>L3</code> gamepad pass-through, one-tap Git commit confirmation, file browser, usage dashboard, and top-screen dev browser preview over LAN or Tailscale.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/thor/assets/away-from-desk.jpg" width="100%" alt="Developer holding an AYN Thor away from the desk, reviewing a diff on top and approving an agent action on the bottom screen">
</p>

---

## Why Dual Screen

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/dual-screen-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/dual-screen-en-light.svg">
    <img src="docs/thor/assets/dual-screen-en-light.svg" width="100%" alt="Comparison between a regular smartphone keyboard covering half the diff vs AYN Thor native dual-screen layout">
  </picture>
</p>

### Dual-Screen Workspace

| Surface                                  | Role                 | What Lives Here                                                                                                                                                                                                                                                                                                                                             |
| :--------------------------------------- | :------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Top Screen**<br>`6" · 1920×1080`       | **Read & Inspect**   | Desktop-style tab bar (agent chats, terminals, Markdown/HTML previews, LAN/Tailscale dev browser), live draft mirror when starting a new agent, `Project · Branch` badge, and automatic screen-awake in dual mode. Sidebars stay hidden so content gets 100% of the canvas.                                                                                 |
| **Bottom Screen**<br>`3.92" · 1240×1080` | **Triage & Command** | Five tabs — **Input** (priority queue: _Needs Input / Approval_ → _Failed_ → _Ready to Review_), **Projects**, **Status**, **Usage**, and **More** (_Files, Git, Hosts, History, Schedules, Open URL, Search, Settings_) plus `+` for new agents. Always-docked composer automatically targets the active top tab (or the lower quick-chat view when open). |

---

## How It Works

Your coding agents (**Claude Code**, **Codex**, **GitHub Copilot**, **OpenCode**, **Pi**, **Antigravity**, **Muse Code**, and plugins) run on your computer through the open-source [Paseo](https://paseo.sh) daemon using your own local environment and subscriptions. Thor connects over your LAN, Tailscale, or Paseo's encrypted relay.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/architecture-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/architecture-en-light.svg">
    <img src="docs/thor/assets/architecture-en-light.svg" width="100%" alt="Thor Paseo 4-move command loop and local-first dual-surface Android architecture diagram">
  </picture>
</p>

<details>
<summary><strong>Under the hood: Native dual-screen Android architecture</strong></summary>

- **Single `ReactHost`, two live surfaces:** The bottom console is a second React Native `ReactSurface` hosted in an Android `Presentation` window (`BottomPresentation.kt`, `BottomScreenHost.kt`) sharing the exact same Zustand stores, `DaemonClient`, drafts, and command registry as the top `MainActivity`.
- **Vendor panel awareness & graceful fallback:** `DisplayTopology.kt` selects the built-in secondary display dynamically and tracks AYN Thor's `Settings.System.dual_screen_display_mode`. Turning off the bottom screen falls back cleanly to standard single-screen Paseo without losing drafts or tabs.
- **Per-window overlay stacks:** Bottom menus, tooltips, sheets, and confirmation dialogs render inside a dedicated `BOTTOM_PORTAL_HOST` and per-window Gorhom sheet stack so overlays never jump unexpectedly to the top screen.
- **Thin upstream integration:** All Thor logic lives in `packages/app/src/dual-screen/` and `packages/app/modules/paseo-dual-display/`, wired into upstream Paseo behind `EXPO_PUBLIC_THOR_DUAL=1` and tracked by automated marker checks (`scripts/thor/upstream-report.mjs`).

</details>

---

## Hardware Controls

Every navigation, review, approval, and input flow is mapped to AYN Thor's physical controls (Nintendo diamond face layout: **X** top, **Y** left, **A** right, **B** bottom). Both windows feed a single native `GamepadKeyRouter`, and a crisp high-contrast focus ring tracks your position on the bottom screen.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/controls-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/controls-en-light.svg">
    <img src="docs/thor/assets/controls-en-light.svg" width="100%" alt="AYN Thor hardware gamepad keymap and dual-stick bindings for Thor Paseo">
  </picture>
</p>

### Context-Aware Modes

| Context                          | Key Behavior                                                                                                                                                                                                                                                                                                                                                                                   |
| :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Normal Console**               | `L1`/`R1` waiting agents · `L2`/`R2` workspaces · `D-Pad` focus ring (`←`/`→` switches tabs inside lists) · `A` activate (long-press `⋮` menu) · `B` layered back (**never exits app**) · `X` send to top screen · `Y` tap to focus / hold to speak · `Left Stick` top scroll & tabs · `Right Stick` bottom scroll & tabs · `Select` previous top tab · `Start` new agent · `R3` jump to Input |
| **Approval / Question Card**     | `A` Allow / Submit · `B` Deny / Cancel · `L1`/`R1` inspect other pending agents · Hold `Y` still records voice                                                                                                                                                                                                                                                                                 |
| **Terminal Pass-Through (`L3`)** | `A` = `Enter` · `B` = `Esc` · `X` = `Tab` · `Y` = `Ctrl+C` · `D-Pad` = Arrow keys · Lower 2×6 terminal key bar (`Esc`, `Tab`, sticky `Ctrl`, arrows, `Enter`, `\|`, `~`, `/`, `-`) stays active                                                                                                                                                                                                |
| **Overlays & Sheets**            | `B` first dismisses keyboard, then closes the active bottom/top sheet                                                                                                                                                                                                                                                                                                                          |
| **Custom Bindings**              | Open **Settings → Gamepad** (dual mode only) to swap `A`/`B` globally and rebind 11 actions with live in-app key hints                                                                                                                                                                                                                                                                         |

---

## Voice Input

Hold **`Y`** (or tap the lower-screen mic button) to dictate instructions without touching a keyboard:

- **Words appear as you speak:** Audio is recorded locally (`16 kHz` mono), split by pauses into WAV/AAC segments, and streamed via SSE partial + final results.
- **Draft-first safety:** Recognized text inserts at the cursor in your current composer and **never auto-sends**, so you can review or tweak before sending.
- **Encrypted key storage:** Configure your **Ling** API key under **Settings → Host → `<Host>` → Voice** — stored locally in `AndroidKeyStore` (AES-GCM), with one-tap clear.
- **IME voice preserved:** Don't want an API key? Your system keyboard's built-in voice recognition (including WeChat IME on Thor) stays completely untouched.

---

## Build & Install

> [!IMPORTANT]
> Prebuilt release APKs are **coming soon** (watch this repository for Releases). In the meantime, you can build and install directly from source on **Windows** (PowerShell 7 or 5.1). All Thor build scripts fix `EXPO_PUBLIC_THOR_DUAL=1`.

### Prerequisites

1. **Your computer** running [Paseo](https://paseo.sh/download) (desktop app or `npm install -g @getpaseo/cli && paseo`) with at least one coding agent CLI configured.
2. **AYN Thor** verified on firmware `V02.09.001` (Android 13) with USB debugging enabled.
3. **Windows build host** with [mise](https://mise.jdx.dev) / JDK / Android SDK / Node configured (see [`docs/thor/BUILD.md`](docs/thor/BUILD.md)).

### 1. Build Development APK (`sh.paseo.debug`)

Load the repo toolchain once per PowerShell session, then run a full build (first time or after native changes):

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

For fast day-to-day incremental builds (or `-Full` to clean Metro & rebuild native):

```powershell
.\scripts\thor\build-fast.ps1
# Force clean dependencies, prebuild & Gradle:
.\scripts\thor\build-fast.ps1 -Full
```

Output ARM64 APK: `artifacts\paseo-dogfood-arm64.apk` (coexists alongside upstream Paseo).

### 2. Install & Verify on AYN Thor

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity

# Verify the device is running the exact APK you just built:
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
```

### 3. Pair With Your Computer

In Paseo on your computer, open **Settings → your host → Pair Device**, then scan the QR code or paste the pairing offer link inside Thor Paseo.

<details>
<summary><strong>Signed Release APK (<code>sh.paseo.thor</code>, v0.4.1)</strong></summary>

The standalone signed release package (`sh.paseo.thor`, URL scheme `paseo-thor`) coexists cleanly with `sh.paseo.debug` and upstream Paseo. Set your signing keystore variables outside the repo and run:

```powershell
$env:THOR_RELEASE_KEYSTORE = "C:\secure\paseo-thor.jks"
$env:THOR_RELEASE_KEYSTORE_PASSWORD = Read-Host "Keystore password"
$env:THOR_RELEASE_KEY_ALIAS = "paseo-thor"
$env:THOR_RELEASE_KEY_PASSWORD = Read-Host "Key password"
.\scripts\thor\build-release.ps1
```

Outputs `artifacts\paseo-thor-0.4.1.apk` (version sourced from [`packages/app/thor-release.json`](packages/app/thor-release.json)). See [`docs/thor/BUILD.md`](docs/thor/BUILD.md) for keystore creation, SHA-256 verification, and device checklists.

</details>

---

## FAQ

<details>
<summary><strong>Does my computer need to stay on?</strong></summary>

Yes. Thor Paseo is a dual-screen client — your coding agents, git repositories, terminals, and build tools stay on your computer running the Paseo daemon.

</details>

<details>
<summary><strong>Can I use it away from home Wi-Fi?</strong></summary>

Yes. Connect directly over Tailscale/VPN or through Paseo's end-to-end encrypted relay — the same connectivity options supported by upstream Paseo.

</details>

<details>
<summary><strong>Is Thor Paseo free?</strong></summary>

Yes, Thor Paseo is free and open source under Apache 2.0. You use your own coding agent subscriptions (Claude Code, Codex, Copilot, etc.) on your computer, and an optional Ling API key if you enable in-app push-to-talk voice.

</details>

<details>
<summary><strong>Which Thor device &amp; firmware are verified?</strong></summary>

Verified on **AYN Thor** running firmware **`V02.09.001`** (**Android 13**). Secondary panel on/off detection reads the vendor setting `Settings.System.dual_screen_display_mode` with a fallback to Android `Display.State`, so future firmware updates should be re-verified.

</details>

<details>
<summary><strong>What happens if I turn off the bottom screen?</strong></summary>

Thor Paseo automatically detects the panel change and falls back to standard single-screen Paseo behavior without intercepting gamepad keys or losing your tabs and drafts.

</details>

<details>
<summary><strong>Is this an official AYN or Paseo product?</strong></summary>

No. This is an independent, unofficial fork of [Paseo](https://github.com/getpaseo/paseo) tailored for the AYN Thor dual-screen form factor.

</details>

---

## Documentation & Repo Map

| Path                                                       | Description                                                                          |
| :--------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| [`docs/thor/README.md`](docs/thor/README.md)               | Complete Thor documentation index & TS/Kotlin code map                               |
| [`docs/thor/SPEC.md`](docs/thor/SPEC.md)                   | Current product specification: device facts, dual-screen, keys, voice, notifications |
| [`docs/thor/DESIGN.md`](docs/thor/DESIGN.md)               | Bottom-screen visual system, color tokens, typography & focus ring rules             |
| [`docs/thor/BUILD.md`](docs/thor/BUILD.md)                 | Windows toolchain, dev & signed release builds, ADB, smoke & Ling verification       |
| [`docs/thor/UPSTREAM-PORT.md`](docs/thor/UPSTREAM-PORT.md) | Porting upstream Paseo changes, conflict rules & `THOR` marker checks                |
| [`scripts/thor/`](scripts/thor/)                           | PowerShell build, ADB, smoke, gamepad diagnostic & upstream report scripts           |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)                       | Scope, validation requirements & commit boundaries                                   |

---

## Disclaimer & License

Thor Paseo is an **unofficial fork** based on [Paseo](https://github.com/getpaseo/paseo) (Apache License 2.0) and is not affiliated with, endorsed by, or sponsored by AYN or the Paseo team. "AYN", "Thor", and "Paseo" are trademarks of their respective owners.

Licensed under the [Apache License 2.0](LICENSE).
