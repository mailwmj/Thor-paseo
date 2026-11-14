# Thor 듀얼 스크린 APK

이 저장소는 AYN Thor용 듀얼 스크린 Android APK만 관리합니다. 위 화면에는 작업 공간과 대화를 표시하고, 아래 화면에는 입력, 프로젝트, 상태, 사용량, 더 보기, 포커스와 음성 입력을 표시합니다.

## 빌드

Windows PowerShell 7에서 실행합니다.

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

일상적인 증분 빌드에는 다음 명령을 사용합니다.

```powershell
.\scripts\thor\build-fast.ps1
```

빌드는 `EXPO_PUBLIC_THOR_DUAL=1`, `APP_VARIANT=development`, 패키지 이름 `sh.paseo.debug`를 고정으로 사용합니다. APK는 `artifacts\paseo-dogfood-arm64.apk`에 생성됩니다. 자세한 내용은 [`docs/thor/BUILD.md`](docs/thor/BUILD.md)를 확인하세요.

## 설치

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

설치 후 패키지 이름, APK SHA-256, 위·아래 화면과 변경한 기능을 확인하세요.

## 음성 입력

앱 내부 음성 입력은 Ling만 사용합니다. 로컬에서 녹음한 음성을 WAV/AAC 세그먼트로 업로드하고 SSE로 partial 결과와 최종 결과를 받습니다. Ling API key는 `设置 → 主机 → <主机> → 语音`에서 저장하거나 삭제할 수 있습니다. 기기의 WeChat 입력기와 시스템 음성 입력도 계속 사용할 수 있습니다.

## 문서

- [`AGENTS.md`](AGENTS.md): 에이전트 작업 규칙과 검수 조건.
- [`CLAUDE.md`](CLAUDE.md): Thor APK 작업 범위.
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md): 빌드, 설치와 실기기 검수.
- [`scripts/thor/`](scripts/thor/): 환경, 빌드, ADB와 smoke 스크립트.
