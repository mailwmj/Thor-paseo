# Thor 双屏 APK

本仓库只维护 AYN Thor 的双屏 Android APK。

上屏显示工作区和对话内容，下屏提供输入、项目、状态、用量、更多和语音入口。双屏交互包含 Thor 实体按键、双摇杆、下屏焦点和下屏窗口生命周期。

语音输入只使用 Ling：本地录音后按 WAV/AAC 分段上传，通过 SSE 接收识别结果。Ling API key 在应用内保存和清除。设备上的微信输入法及其语音识别保持可用。

## 构建

在 Windows PowerShell 7 中运行。首次构建或修改原生配置后使用完整构建：

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

日常修改使用增量构建：

```powershell
.\scripts\thor\build-fast.ps1
```

需要强制重新生成依赖、原生工程和 APK 时：

```powershell
.\scripts\thor\build-fast.ps1 -Full
```

构建脚本固定使用双屏配置 `EXPO_PUBLIC_THOR_DUAL=1`、development variant 和包名 `sh.paseo.debug`。ARM64 APK 输出到：

```text
artifacts\paseo-dogfood-arm64.apk
```

完整的工具链、缓存、增量构建和故障处理说明见 [`docs/thor/BUILD.md`](docs/thor/BUILD.md)。

## 安装到 Thor

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

确认设备上运行的是当前 APK：

```powershell
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell "pm path sh.paseo.debug"
```

`install -r` 成功只表示安装命令返回成功；验收时还要核对包名、APK SHA-256、上下屏界面和本次改动对应的用户行为。

## 语音验收

在设备上检查：

1. 打开 `设置 → 主机 → <主机> → 语音`。
2. 保存 Ling API key，重新进入页面确认仍能读取；清除后确认状态恢复为空。
3. 在下屏按住麦克风录音，确认 partial 和最终文本进入当前输入框。
4. 确认停止、取消、缺少 key、麦克风权限等待和分段上传不会卡住输入状态。
5. 确认微信输入法的系统语音入口仍可使用。

## 仓库入口

- [`AGENTS.md`](AGENTS.md)：代理执行规则和验收门槛。
- [`CLAUDE.md`](CLAUDE.md)：Thor APK 工作范围和常用路径。
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md)：Windows 构建、安装、日志和设备验证。
- [`docs/thor/`](docs/thor/)：Thor 的设计、规格、研究和验收记录。
- [`scripts/thor/`](scripts/thor/)：环境、构建、ADB、开发循环和 smoke 脚本。

## 提交边界

`.thor-tmp/`、`thor-results/`、`artifacts/` 和设备截图、日志、原始采证属于本地工作产物。产品提交只包含 Thor 源码、构建配置、必要测试和维护文档。
