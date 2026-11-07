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

构建会消耗大量内存和 CPU。之前在 20 GiB RAM、4 GiB swap 且有其他任务运行的机器上构建期间发生重启；具体原因尚未确认。在家用电脑关闭其他大型任务，预留充足内存和磁盘空间。以下限制 Gradle 堆为 4 GiB、Kotlin 堆为 1 GiB、Java 可见 CPU 为 2，官方脚本自身将 Gradle worker 限为 2。内存上限并非整个构建的总内存上限：Node、原生编译器及其他进程还会使用内存。

```bash
export GRADLE_OPTS='-Dorg.gradle.jvmargs=-Xmx4g\ -XX:MaxMetaspaceSize=1024m -Dkotlin.daemon.jvm.options=-Xmx1024m'
export JAVA_TOOL_OPTIONS='-XX:ActiveProcessorCount=2'
export CMAKE_BUILD_PARALLEL_LEVEL=2 MAX_JOBS=2 NODE_OPTIONS='--max-old-space-size=2048' CI=1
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

`p1-poc` 分支已修补这两点（`process.platform === "win32"` 时用 shell 启动 npm/npx，并改用 `gradlew.bat`），Linux 与 macOS 的行为不变。现在 `mise exec -- npm run build:apk:arm64` 在 PowerShell 下可用，见文末「Thor PoC 构建」。下面的命令序列是逐条执行的验证记录。

### 实际验证通过的确切命令序列

在仓库根目录下执行（PowerShell）：

```powershell
# 1. 安装项目依赖
mise exec -- npm ci

# 2. 构建应用底层依赖
mise exec -- npm run build:app-deps

# 3. 生成 Android 原生工程（在 packages/app 目录）
cd packages/app
$env:APP_VARIANT = "production"
$env:PASEO_WATCHDOG_BUILD = "1"
mise exec -- npx expo prebuild --platform android --no-install
cd ../..

# 4. 清理旧生成的 assets
Remove-Item -Recurse -Force "packages/app/android/app/build/generated/assets" -ErrorAction SilentlyContinue

# 5. 原生 Gradle 编译（在 packages/app/android 目录）
cd packages/app/android
$env:GRADLE_OPTS = "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1024m -Dkotlin.daemon.jvm.options=-Xmx1024m"
$env:JAVA_TOOL_OPTIONS = "-XX:ActiveProcessorCount=2"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "2"
$env:MAX_JOBS = "2"
$env:NODE_OPTIONS = "--max-old-space-size=2048"
$env:CI = "1"
mise exec -- .\gradlew.bat assembleRelease --no-daemon --max-workers=2 "-Dorg.gradle.parallel=false" "-PreactNativeArchitectures=arm64-v8a"
cd ../../..

# 6. 归档 APK 产物
New-Item -ItemType Directory -Force -Path artifacts
Copy-Item "packages/app/android/app/build/outputs/apk/release/app-release.apk" "artifacts/paseo-dogfood-arm64.apk"
```

### 验证产物

- Gradle 输出路径：`packages/app/android/app/build/outputs/apk/release/app-release.apk`
- 归档目标路径：`artifacts/paseo-dogfood-arm64.apk`
- 文件大小：166,542,023 字节（约 158.83 MiB）
- 编译状态：验证通过（BUILD SUCCESSFUL）

### Gradle 与环境资源限制

构建过程中使用以下限制避免内存溢出与系统卡顿：

- `org.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1024m`
- `kotlin.daemon.jvm.options=-Xmx1024m`
- `org.gradle.parallel=false`
- `org.gradle.workers.max=2`
- `JAVA_TOOL_OPTIONS=-XX:ActiveProcessorCount=2`
- `CMAKE_BUILD_PARALLEL_LEVEL=2`
- `MAX_JOBS=2`
- `NODE_OPTIONS=--max-old-space-size=2048`
- `CI=1`

### 踩坑与解决办法

1. **PowerShell 参数拆分导致 Gradle Task 找不到**：
   在 PowerShell 下执行 `.\gradlew.bat assembleRelease -Dorg.gradle.parallel=false` 时，PowerShell 会将以点号连接的属性拆解，导致 Gradle 将 `.gradle.parallel=false` 判定为 Task 名并报错 `Task '.gradle.parallel=false' not found in root project`。
   **解决**：必须使用双引号包裹属性参数，如 `"-Dorg.gradle.parallel=false"`。
2. **.mise.toml 中的 env.HOME 模板解析**：
   `.mise.toml` 包含 `{{ env.HOME }}`，在 Windows 环境下若无 `HOME` 环境变量会导致 mise 解析配置失败。
   **解决**：设置 `HOME` 环境变量，并通过目录联接（junction）将 Unix 风格的 SDK 路径映射到实际存储位置。
3. **磁盘空间管理**：
   Windows 默认的 `%LOCALAPPDATA%` 和 Gradle 缓存均在系统盘。若系统盘空间紧张，应通过配置 `MISE_DATA_DIR`、`MISE_CACHE_DIR`、`GRADLE_USER_HOME` 及 `npm config set cache` 将数据重定向至大容量数据盘。
4. **Git 长路径限制**：
   执行 `git config --global core.longpaths true` 以免 Android 原生及 node_modules 较深路径触发长度超限。

### 真机安装与调试（未验证）

由于当前环境为构建验证环境，真机安装步骤未在本机连接验证：

- `adb devices`（未验证）
- `adb install -r artifacts/paseo-dogfood-arm64.apk`（未验证）
- `adb shell am start -n sh.paseo/sh.paseo.MainActivity`（未验证）

## Thor PoC 构建

`p1-poc` 分支上，`scripts/build-apk.mjs` 已能在 Windows 原生环境直接跑（PowerShell 下 npm、npx、gradlew.bat 经 shell 启动），因此 PoC 版用一条命令构建。真机需要和商店版 `sh.paseo` 并存，所以固定用 `APP_VARIANT=development`（包名 `sh.paseo.debug`，显示名 Paseo Debug）。

**切换 variant 前必须先删掉 `packages/app/android`**，否则 prebuild 残留的旧包名不会更新：

```powershell
Remove-Item -Recurse -Force "packages/app/android" -ErrorAction SilentlyContinue
```

然后在仓库根目录执行（PowerShell）：

```powershell
$env:APP_VARIANT = "development"
$env:EXPO_PUBLIC_THOR_POC = "1"
$env:GRADLE_OPTS = "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1024m -Dkotlin.daemon.jvm.options=-Xmx1024m"
$env:JAVA_TOOL_OPTIONS = "-XX:ActiveProcessorCount=2"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "2"
$env:MAX_JOBS = "2"
$env:NODE_OPTIONS = "--max-old-space-size=2048"
$env:CI = "1"
mise exec -- npm run build:apk:arm64
```

产物在 `artifacts/paseo-dogfood-arm64.apk`。`EXPO_PUBLIC_THOR_POC` 在打包时内联，不设这个变量编出的 APK 与上游行为一致。

如果 shell 里同时有 `ANDROID_HOME` 和 `ANDROID_SDK_ROOT`，且两者指向同一个 SDK 但写法不同，Gradle 会报 "Several environment variables ... contain different paths to the SDK" 并中止。构建前清掉一个：

```powershell
Remove-Item Env:ANDROID_SDK_ROOT -ErrorAction SilentlyContinue
```

验包名：

```powershell
mise exec -- aapt dump badging artifacts/paseo-dogfood-arm64.apk | Select-String "package:"
mise exec -- adb shell pm list packages | Select-String "paseo"
```
