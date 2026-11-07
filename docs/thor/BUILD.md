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
