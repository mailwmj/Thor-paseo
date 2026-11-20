# Thor 双屏 APK 构建与真机验证

本文件是 AYN Thor 双屏 APK 的构建、安装和设备验证说明。仓库只构建双屏版本，构建脚本固定使用 `EXPO_PUBLIC_THOR_DUAL=1`。开发包使用 `APP_VARIANT=development` 和 `sh.paseo.debug`；正式包使用 `APP_VARIANT=thor` 和 `sh.paseo.thor`。

## 工具链

在 Windows PowerShell 7 中运行，不要另起 Windows PowerShell 5.1。先加载仓库工具链：

```powershell
. .\scripts\thor\env.ps1
```

该脚本通过 mise 选择仓库所需的 Java、Android SDK、Gradle、Node 和 adb。新 PowerShell 会话重新执行一次。用 `adb.ps1` 和 `gradle.ps1` 运行设备及 Gradle 命令，不要依赖机器上的其他版本。没有 PowerShell 7 的会话在 bash 里工作，用 `mise env` 导出同一套工具链，再直接跑脚本里的同等命令（例如 `npm run build:apk:arm64`）。

## 构建 APK

完整构建会清理 Metro 缓存，重新生成应用依赖和 Android 工程，再执行 release 构建：

```powershell
.\scripts\thor\build-poc.ps1
```

日常增量构建：

```powershell
.\scripts\thor\build-fast.ps1
```

强制重新执行依赖、prebuild 和 Gradle：

```powershell
.\scripts\thor\build-fast.ps1 -Full
```

产物固定为：

```text
artifacts\paseo-dogfood-arm64.apk
```

这是 development variant 的 ARM64 release APK，包名为 `sh.paseo.debug`，可以与商店包并存。构建结束时脚本会打印 APK 路径、大小、SHA-256 和当前提交号。

修改 Kotlin、原生模块、Expo module 配置或构建脚本后使用 `-Full`。只修改普通 JS 时，可以使用开发循环：

```powershell
.\scripts\thor\dev-loop.ps1
```

开发循环安装 debug client、启动 Metro，并通过 `adb reverse tcp:8081` 提供热更新。

## 正式包

在仓库外安全保存签名密钥及其备份；不要提交密钥或密码。只需生成一次，例如：

```powershell
keytool -genkeypair -v -keystore C:\secure\paseo-thor.jks -alias paseo-thor -keyalg RSA -keysize 4096 -validity 10000
```

keytool 默认生成 PKCS12，它只有一个口令：`-keypass` 会被忽略，`THOR_RELEASE_KEY_PASSWORD` 必须和 `THOR_RELEASE_KEYSTORE_PASSWORD` 相同。keytool 往 stderr 打的警告在 Windows PowerShell 5.1 的 `$ErrorActionPreference = "Stop"` 下会被当成终止错误，生成密钥时临时放宽并检查 `$LASTEXITCODE`。家里的正式密钥在 `E:\thor-keys\`（2026-11-20 生成，证书 `CN=Paseo Thor`，SHA-256 `f5502cec…4015fe`），四个变量已设为用户级环境变量。

在家里电脑主工作区的 PowerShell 中设置以下变量（密码从安全存储读取，不要写入仓库）：

```powershell
$env:THOR_RELEASE_KEYSTORE = "C:\secure\paseo-thor.jks"
$env:THOR_RELEASE_KEYSTORE_PASSWORD = Read-Host "Keystore password"
$env:THOR_RELEASE_KEY_ALIAS = "paseo-thor"
$env:THOR_RELEASE_KEY_PASSWORD = Read-Host "Key password"
.\scripts\thor\build-release.ps1
```

正式包使用 `paseo-thor` scheme。日常配对在 App 内扫码或粘贴 daemon 生成的 `https://app.paseo.sh/#offer=…`；通过 adb 投递时，保留完整 offer 并使用 `paseo-thor://pair#offer=…`，例如：

```powershell
.\scripts\thor\adb.ps1 shell am start -a android.intent.action.VIEW -d 'paseo-thor://pair#offer=…' sh.paseo.thor
```

Expo 配置和构建脚本都从 `packages/app/thor-release.json` 读取正式包版本。当前版本为 `0.4.1`，默认 versionCode 为 `401`，按 `major * 10000 + minor * 100 + patch` 计算。需要时可通过 `THOR_VERSION_CODE` 覆盖 versionCode。

脚本完整重新生成 Android 工程、清除 Metro 缓存，按版本命名 APK。当前输出为 `artifacts\paseo-thor-0.4.1.apk`，并报告 SHA-256 和包名。`sh.paseo.thor` 与 `sh.paseo.debug`、官方包可并存，正式包的数据独立，需要重新配对主机并重填 Ling 密钥。切换回开发包时构建脚本会重新生成 Android 工程并清缓存。

```powershell
.\scripts\thor\adb.ps1 install -r artifacts\paseo-thor-0.4.1.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.thor/.MainActivity
.\scripts\thor\smoke.ps1 apk-sha -Package sh.paseo.thor -Apk artifacts\paseo-thor-0.4.1.apk
```

## 安装和启动

```powershell
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

设备屏幕休眠时先唤醒：

```powershell
.\scripts\thor\adb.ps1 shell input keyevent KEYCODE_WAKEUP
```

确认设备安装的 APK：

```powershell
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell "pm path sh.paseo.debug"
.\scripts\thor\adb.ps1 shell "dumpsys package sh.paseo.debug | grep version"
```

安装成功不等于当前源码已经运行。必须同时核对包名、SHA-256、提交号和界面行为。

## 双屏验收

至少检查：

- 上屏工作区、对话和上屏标签正常显示。
- 下屏输入、项目、状态、用量、更多和下屏焦点正常显示。
- 下屏窗口在双屏开启、关闭、Activity 重建和应用前后台切换后状态正确。
- Thor 实体按键、两根摇杆、焦点环、菜单和 sheet 的路由符合当前键位约定。
- 下屏输入框、键盘和微信输入法不会遮住或丢失当前输入。

常用 smoke 命令：

```powershell
.\scripts\thor\smoke.ps1 shots -Name sample -Out thor-results\shots
.\scripts\thor\smoke.ps1 crash
.\scripts\thor\smoke.ps1 cold
.\scripts\thor\smoke.ps1 keys "X,DPAD_DOWN,A,B"
.\scripts\thor\smoke.ps1 wait-log "PaseoDual" -Timeout 60
```

需要修改设备系统设置时，先读取并记录原值，测试后逐项恢复：

```powershell
.\scripts\thor\smoke.ps1 settings-save
# 执行测试
.\scripts\thor\smoke.ps1 settings-restore
```

## Ling 语音验收

Ling 是 APK 唯一的应用内语音识别路径。检查：

1. `设置 → 主机 → <主机> → 语音` 能显示 Ling API key 配置。
2. 保存 key 后重新进入页面仍能读取，清除后状态为空。
3. 下屏麦克风开始录音、停止和取消都能回到 idle。
4. partial 文本不会重复已提交的分段，最终文本按顺序进入当前输入框。
5. 缺少 key、麦克风权限等待、WAV fallback、AAC 分段上传和 SSE 结束都能结束当前会话。
6. 微信输入法自带的系统语音识别仍能使用。

## 日志和证据

```powershell
.\scripts\thor\adb.ps1 shell "logcat -d -v time -s PaseoDual:* PaseoDualDisplay:*"
.\scripts\thor\smoke.ps1 crash -Clear
```

本地证据放在 `.thor-tmp/` 或 `thor-results/`，生成 APK 放在 `artifacts/`。这些目录不进入产品提交。

## 构建故障

- 安装后下屏功能消失：先确认安装包是 `sh.paseo.debug`，再核对设备 APK SHA-256 与本地产物；确认构建脚本设置了 `EXPO_PUBLIC_THOR_DUAL=1`。
- Ling 功能消失：检查当前提交是否包含 `LingAudio.kt`、`LingAacEncoder.kt`、`LingKeyStore.kt`、`LingSegmenter.kt` 和 `LingSpeechRecognition.kt`，再确认没有把旧的系统 `SpeechRecognizer` 方案从 stash 或旧 worktree 带回来。
- 改了原生配置但 APK 没变化：使用 `build-fast.ps1 -Full`，不要只安装旧的 `artifacts` 文件。
- `install -r` 报签名不一致：先确认设备上的包名和签名来源；不要把商店包当作当前 Thor debug 包覆盖安装。
