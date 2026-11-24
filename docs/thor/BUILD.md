# Thor 双屏 APK 构建与真机验证

仓库只构建双屏版本，构建脚本固定 `EXPO_PUBLIC_THOR_DUAL=1`。开发包 `APP_VARIANT=development`、`sh.paseo.debug`；正式包 `APP_VARIANT=thor`、`sh.paseo.thor`。编包只在家里电脑的主工作区（worktree 路径超 Windows MAX_PATH）。

## 工具链

在 PowerShell 7 会话里先加载仓库工具链（每个新会话一次），之后直接运行脚本、不要再套子 shell：

```powershell
. .\scripts\thor\env.ps1
```

`env.ps1` 通过 mise 选 Java、Android SDK、Node 和 adb（本机覆盖值写在 `scripts/thor/local.ps1`，模板 `local.example.ps1`）；Gradle 用 Android 工程自带的 wrapper。设备和 Gradle 命令走 `adb.ps1`、`gradle.ps1`，不要依赖机器上的其他版本。

- 没有 pwsh 7 的会话（家里的 agent 会话只有 git-bash 和 Windows PowerShell 5.1）：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/thor/<脚本>.ps1`（用正斜杠）。脚本保持 5.1 兼容。
- bash 里也可以用 `mise env` 导出同一套工具链，再跑同等命令（例如 `npm run build:apk:arm64`）。

## 开发包

| 命令                                  | 作用                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `.\scripts\thor\build-fast.ps1`       | 日常构建：原生配置输入没变时跳过依赖和 prebuild，只跑 Gradle release                                  |
| `.\scripts\thor\build-fast.ps1 -Full` | 重新执行依赖、prebuild、Gradle 并清 Metro 缓存。改了 Kotlin、原生模块、Expo module 配置或构建脚本时用 |
| `.\scripts\thor\build-poc.ps1`        | 完整构建（清 Metro 缓存、`npm run build:apk:arm64`），用于最终证据                                    |
| `.\scripts\thor\dev-loop.ps1`         | 只改 JS 时：装 debug client（`-SkipBuild` 跳过）、`adb reverse tcp:8081`、启动 Metro 热更新           |

产物 `artifacts\paseo-dogfood-arm64.apk`（ARM64 release，`sh.paseo.debug`，可与商店包并存）。脚本结束时打印路径、大小、SHA-256 和提交号。编包约 8 分钟，增量和 `-Full` 差不多。

## 正式包

签名密钥放在仓库外并自行备份，不提交密钥或密码。只需生成一次：

```powershell
keytool -genkeypair -v -keystore C:\secure\paseo-thor.jks -alias paseo-thor -keyalg RSA -keysize 4096 -validity 10000
```

keytool 默认生成 PKCS12，只有一个口令：`THOR_RELEASE_KEY_PASSWORD` 必须和 `THOR_RELEASE_KEYSTORE_PASSWORD` 相同。keytool 的 stderr 警告在 PS 5.1 `$ErrorActionPreference = "Stop"` 下会变成终止错误，生成时临时放宽并检查 `$LASTEXITCODE`。家里的正式密钥在 `E:\thor-keys\`（2026-11-20 生成，证书 `CN=Paseo Thor`，SHA-256 `f5502cec…4015fe`），四个变量已设为用户级环境变量。

```powershell
$env:THOR_RELEASE_KEYSTORE = "C:\secure\paseo-thor.jks"
$env:THOR_RELEASE_KEYSTORE_PASSWORD = Read-Host "Keystore password"
$env:THOR_RELEASE_KEY_ALIAS = "paseo-thor"
$env:THOR_RELEASE_KEY_PASSWORD = Read-Host "Key password"
.\scripts\thor\build-release.ps1
```

- 版本：`packages/app/thor-release.json`（当前 `0.4.2`），`app.config.js` 和脚本共用。versionCode = `major * 10000 + minor * 100 + patch`（当前 `402`），可用 `THOR_VERSION_CODE` 覆盖。
- 执行顺序：构建工作区依赖（`build:app-deps`）→ 运行 app `unit` 全量单元测试关口 → 清 Metro 缓存 → 重新生成 Android 工程（`prebuild --clean`）→ Gradle 编包签名。任一单测失败即打印摘要并终止，不编包；完整测试日志写入 `thor-results/release/<版本>-unit.log`（不进 git）。
- 脚本完整重新生成 Android 工程、清 Metro 缓存，输出 `artifacts\paseo-thor-<版本>.apk` 并报告 SHA-256 和包名。切回开发包时构建脚本会重新生成工程。
- `sh.paseo.thor` 与 `sh.paseo.debug`、官方包可并存，数据独立：要重新配对主机、重填 Ling 密钥。
- scheme 是 `paseo-thor`。日常配对在 App 内扫码或粘贴 `https://app.paseo.sh/#offer=…`；adb 投递时保留完整 offer：

```powershell
.\scripts\thor\adb.ps1 install -r artifacts\paseo-thor-0.4.2.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.thor/.MainActivity
.\scripts\thor\adb.ps1 shell am start -a android.intent.action.VIEW -d 'paseo-thor://pair#offer=…' sh.paseo.thor
.\scripts\thor\smoke.ps1 apk-sha -Package sh.paseo.thor -Apk artifacts\paseo-thor-0.4.2.apk
```

## 安装和确认

```powershell
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 shell input keyevent KEYCODE_WAKEUP
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
```

安装成功不等于当前源码已经运行：同时核对包名、SHA-256、提交号和界面行为。

## 双屏验收

- 上屏工作区、对话和上屏标签正常显示。
- 下屏输入、项目、状态、用量、更多和下屏焦点正常显示。
- 下屏窗口在双屏开关、Activity 重建和前后台切换后状态正确。
- 实体按键、两根摇杆、焦点环、菜单和 sheet 的路由符合 SPEC §5。
- 下屏输入框、键盘和微信输入法不会遮住或丢失当前输入。

`smoke.ps1` 子命令：

| 子命令                                              | 作用                                                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shots -Name <名> -Out thor-results\… [-AllowSame]` | 两块屏截图、校验 PNG 头并与同屏上一张比对 SHA-256（基线按屏幕存 `.thor-tmp/state/`，跨 `-Name`/`-Out` 共用；相同判无效，`-AllowSame` 仍打印 `INVALID` 但不判失败） |
| `crash [-Clear]`                                    | 读崩溃缓冲（不按包过滤，按包看时另外 grep 包名）                                                                                                                   |
| `cold [-Package] [-Timeout]`                        | 冷启动                                                                                                                                                             |
| `keys "X,DPAD_DOWN,A,B"`                            | 注入按键                                                                                                                                                           |
| `wait-log <模式> [-Timeout 60]`                     | 等日志出现                                                                                                                                                         |
| `settings-save` / `settings-restore`                | 改设备系统设置前保存、测试后恢复原值                                                                                                                               |
| `ime-en` / `ime-restore`                            | 临时切到英文输入法、恢复原输入法                                                                                                                                   |
| `apk-sha -Apk <文件> [-Package]`                    | 对比设备上安装的 APK 与本地产物的 SHA-256                                                                                                                          |

所有子命令支持 `-DryRun`。手柄原始事件抓取用 `pad-diag.ps1 start|stop`。

## Ling 语音验收

1. `设置 → 主机 → <主机> → 语音` 能显示 Ling API key 配置；保存后重进仍能读取，清除后为空。
2. 下屏麦克风和按住 Y 的开始、停止、取消都能回到 idle。
3. partial 文本不重复已提交的分段，最终文本按顺序进入当前输入框。
4. 缺少 key、麦克风权限等待、WAV fallback、AAC 分段上传和 SSE 结束都能结束当前会话。
5. 微信输入法自带的语音识别仍能使用。

## 日志和证据

```powershell
.\scripts\thor\adb.ps1 shell "logcat -d -v time -s PaseoDual:* PaseoDualDisplay:*"
```

本地证据放 `.thor-tmp/` 或 `thor-results/`，APK 放 `artifacts/`，都不进提交。

## 构建故障

- 安装后下屏功能消失：确认包名、设备 APK SHA-256 与本地产物一致，构建设置了 `EXPO_PUBLIC_THOR_DUAL=1`（Metro 缓存会把旧值写死，必要时 `-Full`）。
- Ling 功能消失：确认当前提交包含 `LingAudio.kt`、`LingAacEncoder.kt`、`LingKeyStore.kt`、`LingSegmenter.kt`、`LingSpeechRecognition.kt`，没有把旧的系统 `SpeechRecognizer` 方案从 stash 或旧 worktree 带回来。
- 改了原生配置但 APK 没变化：用 `build-fast.ps1 -Full`。
- `install -r` 报签名不一致：先确认设备上的包名和签名来源，不要用商店包覆盖。
