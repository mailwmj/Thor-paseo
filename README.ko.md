<div align="center">

<img src="docs/thor/assets/brand-mark.svg" width="84" height="84" alt="Thor Paseo 아이콘">

<h1 align="center">Thor Paseo</h1>

<p>
  <strong>내 손안의 AI 코딩 에이전트 콘솔.</strong><br>
  <strong>AYN Thor</strong> 전용 네이티브 듀얼 스크린 클라이언트 — 위 화면에서 읽고, 아래 화면에서 지휘하며, 물리 버튼만으로 모든 작업을 완료하세요.
</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>한국어</strong>
</p>

<p>
  <a href="packages/app/thor-release.json"><img src="https://img.shields.io/badge/version-v0.4.2-20744A?style=flat-square" alt="Version v0.4.2"></a>
  <a href="docs/thor/SPEC.md"><img src="https://img.shields.io/badge/device-AYN%20Thor%20%C2%B7%20Android%2013-1f2937?style=flat-square&logo=android&logoColor=3DDC84" alt="AYN Thor Android 13"></a>
  <a href="#듀얼-스크린-설계"><img src="https://img.shields.io/badge/display-Native%20Dual--Screen-20744A?style=flat-square" alt="Native Dual-Screen"></a>
  <a href="https://github.com/getpaseo/paseo"><img src="https://img.shields.io/badge/based%20on-Paseo-18181b?style=flat-square" alt="Based on Paseo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-2563eb?style=flat-square" alt="Apache 2.0 License"></a>
</p>

<br>

<img src="docs/thor/assets/hero-showcase.jpg" width="100%" alt="AYN Thor 듀얼 스크린에서 실행 중인 Thor Paseo">

</div>

---

> [!NOTE]
> **비공식 커뮤니티 포크:** Thor Paseo는 오픈소스 [Paseo](https://github.com/getpaseo/paseo)(Apache 2.0)를 기반으로 제작된 **AYN Thor** 전용 비공식 듀얼 스크린 Android 앱입니다. 모든 코딩 에이전트는 사용자의 PC에서 실행되며 소스코드는 컴퓨터 밖으로 나가지 않습니다.

## 책상을 떠나도 작업은 계속됩니다

AI 코딩 에이전트를 지휘하는 일은 **선택·읽기·승인·지시**의 4단계입니다. 노트북은 들고 다니기 무겁고, 스마트폰은 키보드가 올라오는 순간 대화와 코드 Diff의 절반을 가려버립니다.

- **위에서 보고, 아래서 조작**: 6인치 1080p 상단 화면에는 대화·Diff·터미널·브라우저 미리보기를 온전히 띄우고, 3.92인치 하단 화면에는 대기열·승인 카드·입력창을 배치했습니다.
- **화면을 터치하지 않고 한 사이클 완료**: `L1`/`R1`으로 나를 기다리는 에이전트로 이동, 왼쪽 스틱으로 코드 스크롤, `A`/`B`로 승인 또는 거절, `Y` 길게 눌러 음성으로 다음 지시 입력.
- **백그라운드 연결 유지 & 로컬 알림**: 포그라운드 서비스가 PC 데몬과 연결을 유지하며 완료·승인 요청·오류 시 로컬 알림을 전송합니다. 승인 카드는 상단 화면을 가리지 않고 하단 화면에 표시됩니다.
- **포켓 개발 콘솔**: 2×6 터미널 키 바 + `L3` 게임패드 터미널 패스스루, Git 커밋 확인, 파일 탐색기, 사용량 대시보드, LAN/Tailscale 웹 미리보기 지원.

<p align="center">
  <img src="docs/thor/assets/away-from-desk.jpg" width="100%" alt="책상 밖에서 AYN Thor를 들고 코드 Diff 확인 및 에이전트 승인 처리">
</p>

---

## 듀얼 스크린 설계

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/dual-screen-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/dual-screen-en-light.svg">
    <img src="docs/thor/assets/dual-screen-en-light.svg" width="100%" alt="일반 스마트폰 단일 화면과 AYN Thor 네이티브 듀얼 스크린 비교">
  </picture>
</p>

## 작동 방식 및 아키텍처

Claude Code, Codex, GitHub Copilot, OpenCode, Pi, Antigravity, Muse Code 등 코딩 에이전트는 PC의 [Paseo](https://paseo.sh) 데몬에서 실행됩니다. AYN Thor 앱은 단일 `ReactHost` 위에서 상단 `MainActivity`와 하단 `Presentation` 서피스를 동시에 구동하여 상태와 초안을 실시간으로 공유합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/architecture-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/architecture-en-light.svg">
    <img src="docs/thor/assets/architecture-en-light.svg" width="100%" alt="Thor Paseo 4단계 워크플로 및 로컬 우선 듀얼 스크린 아키텍처">
  </picture>
</p>

## 물리 버튼 및 듀얼 스틱 조작

AYN Thor의 닌텐도 배열(위 **X** · 왼쪽 **Y** · 오른쪽 **A** · 아래 **B**)을 그대로 따르며, **설정 → 게임패드**(듀얼 모드 전용)에서 `A`/`B` 스왑 및 11개 동작 키 리매핑을 지원합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/controls-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/controls-en-light.svg">
    <img src="docs/thor/assets/controls-en-light.svg" width="100%" alt="AYN Thor 물리 버튼 및 듀얼 스틱 키맵">
  </picture>
</p>

## 음성 입력 (`Y` 길게 누르기)

- **`Y` 버튼을 길게 누르거나** 하단 마이크 버튼을 탭하면 로컬 녹음 후 WAV/AAC 분할 업로드 및 SSE 스트리밍으로 말하는 즉시 텍스트가 나타납니다.
- 인식된 텍스트는 현재 입력창 커서 위치에 들어가며 **자동 전송되지 않아** 확인 후 안전하게 보낼 수 있습니다.
- Ling API 키는 **설정 → 호스트 → `<호스트>` → 음성**에서 `AndroidKeyStore`(AES-GCM) 암호화 저장·삭제할 수 있으며, 기기 기본 입력기의 음성 입력도 그대로 사용할 수 있습니다.

## 빌드 및 설치 (Windows PowerShell)

모든 Android 빌드는 Windows PowerShell 7(또는 5.1)에서 실행하며 `EXPO_PUBLIC_THOR_DUAL=1`이 고정 적용됩니다. (검증 기기: AYN Thor 펌웨어 `V02.09.001`, Android 13)

```powershell
# 툴체인 로드 및 최초 전체 빌드 (개발용: sh.paseo.debug)
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1

# 일상 증분 빌드 (-Full 옵션으로 클린 빌드)
.\scripts\thor\build-fast.ps1

# AYN Thor 설치 및 SHA-256 검증
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
```

서명된 릴리스 빌드(`sh.paseo.thor`, v0.4.2, `.\scripts\thor\build-release.ps1`)와 전체 검증 절차는 [`docs/thor/BUILD.md`](docs/thor/BUILD.md)를 참고하세요.

## 문서

- [`docs/thor/README.md`](docs/thor/README.md): 전체 문서 색인 및 코드 맵
- [`docs/thor/SPEC.md`](docs/thor/SPEC.md): 제품 명세(듀얼 스크린, 물리 키, 음성, 알림)
- [`docs/thor/DESIGN.md`](docs/thor/DESIGN.md): 하단 화면 시각 디자인 및 포커스 링 가이드
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md): 빌드·설치·실기기 검증 가이드
- [`CONTRIBUTING.md`](CONTRIBUTING.md): 기여 및 커밋 가이드라인

---

이 프로젝트는 [Paseo](https://github.com/getpaseo/paseo)(Apache License 2.0) 기반의 비공식 포크이며, AYN 및 Paseo 팀과 무관합니다. "AYN", "Thor", "Paseo"는 각 소유자의 상표입니다.
