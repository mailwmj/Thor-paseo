# 在家用电脑构建和安装 Android APK

在有足够内存和磁盘空间的电脑上执行。此仓库的上游构建脚本生成 ARM64 dogfood APK，内嵌 JS bundle，无需 Metro；它使用生产包名 `sh.paseo`，和商店版不能并存。生成工程默认使用 debug 密钥签名，签名不同时不能覆盖安装商店版；卸载现有应用会删除其数据。诊断构建说明见 [上游 Android 文档](../android.md)。

## 准备

Linux x86_64 示例，在仓库根目录运行；Java 和 Android SDK 按 `.tool-versions` 和 `.mise.toml` 安装。确保设备的 Android 版本满足生成工程的最低版本要求。

```bash
curl https://mise.run | sh
eval "$(~/.local/bin/mise activate bash)"
mise trust
mise install nodejs@22.20.0 java@21 android-sdk@21.0
sdkmanager --licenses
sdkmanager 'platform-tools' 'platforms;android-35' 'build-tools;35.0.0' \
  'platforms;android-36' 'build-tools;36.0.0' 'ndk;27.1.12297006' 'cmake;3.22.1'
npm ci
```

`npm run build:apk:arm64` 自行运行 `npm run build:app-deps`、Expo prebuild 和 Gradle，无需单独运行这些步骤。Gradle 也可能下载其他所需组件。若 `packages/app/android` 来自不同的 `APP_VARIANT`，先运行 `npm run android:clear --workspace=@getpaseo/app`；该命令删除整个生成的 Android 目录，先保存其中需要保留的手工修改。

## 构建

构建会消耗大量内存和 CPU。**这台家里电脑资源充足（48 GiB RAM、2 TiB 磁盘），不需要限核限并发**，Gradle 默认按 CPU 核数并发即可；下面只保留堆上限，避免一次编译吃光内存。

```bash
export GRADLE_OPTS='-Dorg.gradle.jvmargs=-Xmx8g\ -XX:MaxMetaspaceSize=2048m -Dkotlin.daemon.jvm.options=-Xmx2g -Dorg.gradle.caching=true'
export NODE_OPTIONS='--max-old-space-size=8192' CI=1
nice -n 15 npm run build:apk:arm64
sha256sum artifacts/paseo-dogfood-arm64.apk
```

输出路径为 `artifacts/paseo-dogfood-arm64.apk`。本机的构建被主动中止，尚未验证构建完成、APK 签名、内嵌 bundle 或设备启动；请在家用电脑核实这些结果。

## 在另一台电脑上安装

如果构建和安装使用不同电脑，复制 APK 并在安装电脑准备 Android platform-tools。Thor 开启开发者选项和 USB 调试，连接 USB 并在设备上确认调试授权：

```bash
adb devices
adb install -r paseo-dogfood-arm64.apk
adb shell am start -n sh.paseo/sh.paseo.MainActivity
```

在构建电脑直接安装时，使用 `adb install -r artifacts/paseo-dogfood-arm64.apk`。无线调试可在同一网络下用 `adb pair IP:配对端口` 输入设备上的配对码，再用 `adb connect IP:调试端口` 连接。无需事先通过 adb 授予应用权限。

卸载会删除应用数据：

```bash
adb uninstall sh.paseo
```

启动应用后采集该进程的日志（应用重启后重新取得 PID）：

```bash
adb shell pidof sh.paseo
adb logcat --pid="$(adb shell pidof sh.paseo | tr -d '\r')" -v threadtime > paseo-logcat.txt
```

用 Ctrl+C 结束采集。日志可能包含个人信息，分享前请检查。若另行使用开发 debug 构建，Metro 和 daemon 网络连接方法见 [上游 Android 文档](../android.md)。

## 家里电脑（Windows）

### 编译方式

采用 **Windows 原生环境** 编译。因这台机器未安装 WSL2 分发版，且无系统提权权限安装 WSL2，故直接在 Windows 原生命令行中完成配置与编译。

### 工具版本

- mise: 2026.11.2
- Node.js: 22.20.0
- npm: 10.9.3
- Java: OpenJDK 21.0.13 (Temurin-21.0.13+9)
- Rust: 1.85.1
- Android SDK Platform-Tools: 37.0.1
- Android SDK Build-Tools: 35.0.0, 36.0.0
- CMake: 3.22.1
- NDK: 27.1.12297006
- Android SDK Platforms: android-35, android-36

### 官方脚本兼容性说明

官方 `scripts/build-apk.mjs` 原本在 Windows 原生环境下无法直接运行，原因：

1. 脚本使用 `child_process.spawnSync("npm", ...)` 与 `spawnSync("npx", ...)`，未设置 `{ shell: true }`，在 Windows 下直接抛出 `spawnSync npm ENOENT`。
2. 脚本直接调用 Unix 可执行脚本 `./gradlew`，而 Windows 原生需调用 `gradlew.bat`。

`p1-poc` 分支已修补这两点（`process.platform === "win32"` 时用 shell 启动 npm/npx，并改用 `gradlew.bat`），Linux 与 macOS 的行为不变。日常构建不要再照抄长命令序列，用下面的脚本。

### 工具脚本（`scripts/thor/`）

Windows 上的环境准备、编译和调试都走这几个受版本管理的脚本。它们自己通过 mise 加载工具链（JAVA_HOME、ANDROID_HOME、PATH 含 adb），**新开的 PowerShell 会话不需要任何手动设置**：

| 脚本                          | 用途                                                                                                                                                                           | 典型耗时                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| `scripts/thor/env.ps1`        | 通过 mise 加载 Java / Android SDK / Node / adb；其他脚本内部复用它。直接运行可看解析结果，点号引入可改当前会话（`. .\scripts\thor\env.ps1`）                                   | —                                     |
| `scripts/thor/adb.ps1`        | 加载环境后执行 adb，参数原样传递：`adb.ps1 devices`、`adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk`、`adb.ps1 shell "logcat -d -v time -s PaseoDual:*"`                | —                                     |
| `scripts/thor/gradle.ps1`     | 加载环境后在 `packages/app/android` 下执行 `gradlew.bat`：`gradle.ps1 --version`、`gradle.ps1 assembleDebug`                                                                   | —                                     |
| `scripts/thor/build-poc.ps1`  | **完整**编译 release 版 PoC APK：清 Metro 缓存 → `build:app-deps` → `expo prebuild` → 上游 `scripts/build-apk.mjs` → 打印路径、sha256、提交号                                  | 6 分 45 秒                            |
| `scripts/thor/build-fast.ps1` | **增量**编译同一个 release PoC APK：依赖和原生配置没变时跳过 `build:app-deps` 与 `expo prebuild`，Gradle 开 daemon + `--parallel` + build cache                                | 什么都不改 40 秒；改一行 Kotlin 50 秒 |
| `scripts/thor/dev-loop.ps1`   | Metro 调试流程：装一次 debug 版（同为 `sh.paseo.debug`、带 PoC 开关）、`adb reverse tcp:8081`、起 Metro 并自动打开 dev client。之后改 JS 保存即热更新。`-SkipBuild` 只起 Metro | 改一行 JS 到屏幕上可见约 0.8 秒       |

本机特有的值（mise 数据目录、`HOME`、`GRADLE_USER_HOME`）放在**被 git 忽略**的 `scripts/thor/local.ps1`，变量清单见受跟踪的 `local.example.ps1`；被跟踪的文件里不写任何本机路径。增量编译的 stamp 在 `scripts/thor/.state/build-stamp.json`，同样不提交。

开关关闭的对照包用 `build-poc.ps1 -NoDual`（不设 `EXPO_PUBLIC_THOR_DUAL`），验收前必须核对设备上的包：
`adb.ps1 shell "sha256sum $(pm path sh.paseo.debug | sed s/package://)"`，签名校验失败时 `install -r` 只会留下旧包，
看起来像"开关没生效"。

V2 的"关下屏 → 开下屏"可以直接用命令做，不用手按：`adb.ps1 shell "settings put system dual_screen_display_mode 1"`
关、`... 0` 开（间隔 2 秒）。**测完必须恢复原值**：先 `settings get system dual_screen_display_mode` 记下，测完写回；
原来是 null 就用 `settings delete system dual_screen_display_mode`。

`build-fast.ps1` 判断"要不要重新 prebuild"看的是内容哈希：`package-lock.json`、`packages/app/app.config.js`、`packages/app/metro.config.cjs`、`packages/app/plugins/**`，以及 `packages/app/modules/*/` 下的 `expo-module.config.json`、`app.plugin.js`、`package.json`。Kotlin/C++ 源码不算在内——改它们由 Gradle 增量处理，不需要重新 prebuild（脚本会打印"跳过 build:app-deps 和 expo prebuild"）。`-Full` 可以强制全部重跑。

```powershell
.\scripts\thor\smoke.ps1 shots -Name sample -Out thor-results/shots
.\scripts\thor\smoke.ps1 crash
.\scripts\thor\smoke.ps1 crash -Clear
.\scripts\thor\smoke.ps1 cold
.\scripts\thor\smoke.ps1 keys "X,DPAD_DOWN,A,B"
.\scripts\thor\smoke.ps1 wait-log "PaseoDual" -Timeout 60
.\scripts\thor\smoke.ps1 ime-en
.\scripts\thor\smoke.ps1 ime-restore
.\scripts\thor\smoke.ps1 settings-save
.\scripts\thor\smoke.ps1 settings-restore
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts/paseo-dogfood-arm64.apk
.\scripts\thor\smoke.ps1 cold -DryRun
```

### 快速迭代的实测时间（2026-11-08，同一台电脑）

用记录开始/结束时间的方式计时，四次都跑在同一天的同一份代码上：

| 场景                                  | 命令                                  | 实测                                                                        |
| ------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------- |
| (a) 完整编译                          | `build-poc.ps1`                       | **405.1 秒**（Gradle 内部 6m15s，1569 个任务里 910 个执行、627 个命中缓存） |
| (b) 不改任何代码                      | `build-fast.ps1`                      | **39.7 秒**（Gradle 38s，61 个执行、1496 个 up-to-date）                    |
| (c) 改一行 Kotlin（加一行 `Log.i`）   | `build-fast.ps1`                      | **50.0 秒**（Gradle 48s）                                                   |
| (d) 改一行 JS（下屏诊断页的一段文字） | `dev-loop.ps1` 起的 Metro，保存后截图 | **761 ms / 778 ms** 两次                                                    |

说明：

- (b) 有个前置条件：紧接在 `build-poc.ps1`（走 `--no-daemon`）之后跑第一次 `build-fast.ps1` 要 159.6 秒，因为原生库的 CMake 需要重新配置；daemon 热起来之后才是 39.7 秒。所以稳定的值是 39.7 秒，第一次会慢约两分钟。
- 后续复测 (b) 在 30～90 秒之间波动，差异来自这次构建里有哪些原生库需要重新链接（Gradle 报 50 个执行 vs 61 个执行）；(a) 和 (c) 没有测第二次。
- (c) 远低于"≤ 3 分钟"的目标。(d) 低于"≤ 10 秒"的目标；截图本身就要约 0.7 秒，所以实际刷新时间 ≤ 0.8 秒，分辨率受限于截图延迟。
- 剩余开销主要在原生库：13 个 `buildCMakeRelWithDebInfo` 任务每次构建都会执行（ninja 增量，但 configure 和重新链接仍在），加上打 APK、签名、拷贝。
- **configuration cache 用不了**，原因已查明：加 `--configuration-cache` 后 Gradle 报 `8 problems were found storing the configuration cache`，全部是"在配置阶段启动外部进程"——`app/build.gradle`、`modules/paseo-diff-prototype/android/build.gradle` 和 `node_modules/react-native-enriched-markdown/android/build.gradle` 里 expo autolinking 用 `node -e ...` 解析路径。这些是上游和应用的构建文件，本任务不改应用代码，所以暂不启用。
- (d) 的验证方式是：改 `packages/app/src/dual-screen/bottom-screen-root.tsx` 里 `displays {displays.length}` 一行 → 下屏第二个 Surface 出现新文字；改 `poc-badge.tsx` → 上屏的 `PoC` 徽标变成新文字。**上下屏都能热更新**，不需要额外 reload。截图对比时要去掉底部输入框区域，那里有光标闪烁，会让整屏哈希一直变。

### 换行符（`npm run format:check`）

这台电脑的 Git for Windows 系统配置里 `core.autocrlf=true`，工作树全是 CRLF，导致 `npm run format:check` 对**没有改动过**的文件也报错（当时 5843 个文件里 5828 个报错）。既没有 `.gitattributes`（上游按 LF 提交），也不需要改全局配置，只改这个仓库的本地设置，然后重新检出工作树：

```powershell
# 仓库内
git config --local core.autocrlf false

# 确认没有未提交的改动，然后删掉被跟踪的文件、让 git 按新设置写回来
git ls-files | ForEach-Object { Remove-Item -LiteralPath $_ -Force }
git checkout -- .
```

（实际执行时用的是 git bash，等价命令是 `git ls-files -z | xargs -0 rm -f && git checkout -- .`。）仓库的 `.git/config` 不跟着代码走，所以其他人、CI 不受影响。

结果：`format:check` 的报错从 5828 个降到 **16 个**，剩下的全是 `docs/thor/**` 和 `thor-results/**` 里手写的 Markdown 表格对齐问题（未过 oxfmt），与换行符无关，没有处理。`git status` 保持干净，`.gitattributes` 没有改动。

### 踩坑与解决办法

1. **`.ps1` 文件必须是 UTF-8 with BOM**：Windows PowerShell 5.1 没有 BOM 时按本地代码页读脚本，中文注释和报错文案会变成乱码，并且直接报语法错误。
2. **调用 `npm` / `npx` 要写 `npm.cmd` / `npx.cmd`**：mise 装的 Node 里 `npm.ps1` 垫片用 `$MyInvocation.InvocationName` 截取命令文本，用 `& npm ...` 调用时会截错一个字符（`run` 变成 `pm`，报 `Unknown command: "pm"`）。脚本里统一用 `.cmd`。
3. **脚本参数要用 `$args` 接收**：`adb.ps1`、`gradle.ps1` 如果用 `param()` 声明参数，`-d`、`-r`、`-PreactNativeArchitectures=...` 这类以减号开头的参数会被 PowerShell 当成脚本参数而报错。
4. **PowerShell 参数拆分导致 Gradle Task 找不到**：直接敲 `.\gradlew.bat assembleRelease -Dorg.gradle.parallel=false` 时 PowerShell 会把属性拆开，Gradle 报 `Task '.gradle.parallel=false' not found`。用 `gradle.ps1` 传参（内部走 `$args`）或给属性加引号。
5. **`.mise.toml` 里的 `{{ env.HOME }}`**：Windows 默认没有 `HOME`，mise 解析配置会失败。`env.ps1` 先铺 Windows 用户环境变量、再引入 `local.ps1`，`HOME` 缺失时由 `local.ps1` 兜底。
6. **`ANDROID_HOME` 与 `ANDROID_SDK_ROOT` 指向同一个 SDK 的不同写法**：Android Gradle Plugin 会报 "Several environment variables ... contain different paths to the SDK" 并中止。mise 的 android-sdk 插件和 `.mise.toml` 正好各设一个，`env.ps1` 统一删掉 `ANDROID_SDK_ROOT`、只留 `ANDROID_HOME`。
7. **磁盘空间**：`%LOCALAPPDATA%` 和 Gradle 缓存默认在系统盘。系统盘紧张时用 `MISE_DATA_DIR`、`MISE_CACHE_DIR`、`GRADLE_USER_HOME`、`npm config set cache` 重定向到大容量数据盘（这台电脑已经这么做，值写在 `local.ps1` 和 Windows 用户环境变量里）。
8. **Git 长路径**：`git config --global core.longpaths true`，避免 Android 原生和 node_modules 的深层路径超限。

### 编译会改动被跟踪的文件吗

不会。2026-11-08 实测：跑完 `build-poc.ps1`、`build-fast.ps1`、`dev-loop.ps1`（含 `build:app-deps`、`expo prebuild`、Gradle debug/release）之后，`git status` 里没有任何被跟踪的文件被改动。

`plugin-examples/markdown-panel/package.json` 和 `package-lock.json` 一度带着一个未提交的改动（给示例加 `"@getpaseo/plugin": "file:../../packages/plugin"` 依赖）。查清了：它**不是编译改的**，是有人在那个目录手动跑过 `npm install`——`node_modules/@getpaseo` 链接和 `package.json` 的修改时间是同一秒，而编译和 `npm run typecheck` 里的 `npm --prefix ../../plugin-examples/markdown-panel install` 都不会往 `package.json` 里加依赖（实测该命令只输出 `removed 1 package`，两个文件保持干净）。那个依赖也不需要：恢复原文件后 `npm run typecheck:examples` 仍然通过。已恢复原样。

脚本结束时会检查一次 `git status`，如果有被跟踪的文件被改动会打印提醒，别顺手提交。

### 真机安装与调试

```powershell
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

设备屏幕睡着时 `am start` 会成功但界面上什么都不会发生，先 `adb.ps1 shell input keyevent KEYCODE_WAKEUP`。`dev-loop.ps1` 里已经处理了这一点。

## Thor 双屏构建

Thor 双屏版用一条命令构建，固定 `APP_VARIANT=development`（包名 `sh.paseo.debug`，显示名 Paseo Debug，可以和商店版 `sh.paseo` 并存）加 `EXPO_PUBLIC_THOR_DUAL=1`。这些值和 Metro 缓存、Gradle 参数都由脚本处理，不用手敲：

```powershell
# 最终验收、发布：完整编译（约 6 分 45 秒）
.\scripts\thor\build-poc.ps1

# 原生代码日常迭代：增量编译（什么都不改约 40 秒，改一行 Kotlin 约 50 秒）
.\scripts\thor\build-fast.ps1

# 改 JS：装一次 debug 版 + 起 Metro，保存后上下屏都热更新
.\scripts\thor\dev-loop.ps1
```

产物都在 `artifacts/paseo-dogfood-arm64.apk`（`dev-loop.ps1` 装的是 debug 版，不覆盖它），脚本结束时会打印路径、大小、sha256 和当前提交号。`EXPO_PUBLIC_THOR_DUAL` 在打包时内联：不设这个变量编出的 APK 与上游行为一致，`src/dual-screen/` 下的模块和原生模块的 Activity 回调都不会被求值或注册，logcat 里也不会出现 `PaseoDual`。

**切换 variant 前必须先删掉 `packages/app/android`**，否则 prebuild 残留的旧包名不会更新。`build-poc.ps1` 和 `build-fast.ps1` 会先读生成工程里的 `applicationId`，不一致时直接报错并给出该跑的命令（`npm run android:clear --workspace=@getpaseo/app`），不会在错误的工程上编下去。

`EXPO_PUBLIC_*` 是在打包时由 Babel 内联的，**改动这个变量后必须清 Metro 缓存**（`<临时目录>/metro-cache`），否则会编出沿用旧内联值、依旧带双屏的包。`build-poc.ps1` 每次都清；`build-fast.ps1` 在发现 `EXPO_PUBLIC_THOR_DUAL` 的值和上次不同时自动清，并删掉上一次的 JS 产物强制重打。

验包名（APK 已装上设备时最省事）：

```powershell
.\scripts\thor\adb.ps1 shell "pm list packages | grep paseo"
```

`aapt` 不在 `env.ps1` 的 PATH 里（只有 SDK 的 platform-tools、cmdline-tools 和 emulator），要看 APK 内的包名需要额外加 build-tools 的 bin 路径。
