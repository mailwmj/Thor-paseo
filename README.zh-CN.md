# Thor 双屏 APK

本仓库只维护 AYN Thor 的双屏 Android APK。上屏提供工作区和对话，下屏提供输入、项目、状态、用量、更多、焦点和语音入口。

## 构建

在 Windows PowerShell 7 中运行：

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

日常增量构建：

```powershell
.\scripts\thor\build-fast.ps1
```

构建脚本固定使用 `EXPO_PUBLIC_THOR_DUAL=1`、`APP_VARIANT=development` 和包名 `sh.paseo.debug`。APK 输出到 `artifacts\paseo-dogfood-arm64.apk`。完整说明见 [`docs/thor/BUILD.md`](docs/thor/BUILD.md)。

## 安装

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

安装后核对包名、APK SHA-256、上下屏界面和本次改动对应的行为。

## 语音

应用内语音只使用 Ling：本地录音后按 WAV/AAC 分段上传，通过 SSE 接收 partial 和最终结果。Ling API key 位于 `设置 → 主机 → <主机> → 语音`，支持保存和清除。设备上的微信输入法及其系统语音识别保持可用。

## 文档

- [`AGENTS.md`](AGENTS.md)：代理工作规则和验收门槛。
- [`CLAUDE.md`](CLAUDE.md)：Thor APK 工作范围。
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md)：构建、安装和真机验收。
- [`scripts/thor/`](scripts/thor/)：环境、构建、ADB 和 smoke 脚本。
