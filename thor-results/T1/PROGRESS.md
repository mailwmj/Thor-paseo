# P1 进度报告

> 执行者：本机 pi agent。分支 `p1-poc`。每节记录提交号、结果、证据与遗留问题。

## M0 分支、编译链路、包名 — 通过

提交：见本文件所在提交。

改动：

- `scripts/build-apk.mjs`：`APP_VARIANT` 允许环境变量覆盖（默认仍为 `production`）；`process.platform === "win32"` 时对 npm/npx 用 shell 启动、改用 `.\gradlew.bat`（Windows 关闭了当前目录查找，必须写 `.\`）。Linux/macOS 分支不变。
- `docs/thor/BUILD.md`：新增「Thor PoC 构建」一节（PowerShell 环境变量、切 variant 前删 `packages/app/android`、验包名命令），并把「官方脚本兼容性说明」改成现状。

构建：`APP_VARIANT=development EXPO_PUBLIC_THOR_POC=1 npm run build:apk:arm64`，产物 `artifacts/paseo-dogfood-arm64.apk`，Gradle `BUILD SUCCESSFUL`。

验收：

- [x] APK 编译成功。
- [x] 包名 `sh.paseo.debug`、显示名 `Paseo Debug` — `M0/apk-badging.txt`。
- [x] 设备上同时存在 `sh.paseo` 与 `sh.paseo.debug` — `M0/pm-list.txt`。
- [x] `monkey -p sh.paseo.debug 1` 能启动，上屏是原版 Paseo 界面 — `M0/top.png`。

遗留 / 环境注意：

1. 本机 shell 从 bash 继承环境，Windows 用户级环境变量（`MISE_DATA_DIR`、`ANDROID_HOME`、`JAVA_HOME`）不在其中。构建前必须把用户环境导回 `$env:`，否则 mise 会新建一份空的 SDK 目录并报 NDK 许可缺失。
2. `.mise.toml` 的 `ANDROID_HOME` 与 mise android-sdk 插件导出的 `ANDROID_SDK_ROOT` 文字不同但指向同一个 SDK，AGP 直接报错中止。构建前清掉 `ANDROID_SDK_ROOT`，已写进 BUILD.md。
3. 构建机首次编译 development variant 时，下载 `expo-dev-launcher` 相关 Gradle 依赖发生过一次 TLS 握手失败，重试即通过。

## M1 模块骨架、显示器枚举与监听 — 通过

改动（全部新增，只动上游 `index.ts` 三行）：

- `packages/app/modules/paseo-dual-display/`：`expo-module.config.json`（模块名 `PaseoDualDisplay`）、`package.json`、`android/build.gradle`、`DisplayTopology.kt`（角色/状态映射、下屏选取，纯函数可测）、`PaseoDualDisplayModule.kt`（`enable`、`getDisplays`、`DisplayListener`、事件声明、`PaseoDual` 日志）、`DisplayTopologyTest.kt`。
- `packages/app/src/dual-screen/native.ts`（契约 + 其他平台空实现）、`native.android.ts`（`requireNativeModule`）、`poc.ts`（`EXPO_PUBLIC_THOR_POC` 开关）。
- `packages/app/index.ts`：`startThorPoc()`。

验收：

- [x] logcat 有 `displays`：id 0 `内置屏幕` role=top 1920x1080 369dpi on，id 4 `Screen-2` role=bottom 1240x1080 369dpi on — `M1/m1-logcat.txt`。整行原文：
      `displays reason=changed 4 count=2 {displayId=4 name=Screen-2 state=on 1240x1080 369dpi role=bottom} {displayId=0 name=内置屏幕 state=on 1920x1080 369dpi role=top}`
- [x] 关屏/亮屏时 `DisplayListener.onDisplayChanged` 会重新上报（日志里 `reason=changed 4`，state 由 off 变 on），证实"关下屏只是状态变化"。
- [x] 单元测试 `:paseo-dual-display:testDebugUnitTest` BUILD SUCCESSFUL（角色分配、多显示器、下屏关闭不挂载）。
- [ ] 不开 PoC 开关时无 PaseoDual 日志（按计划合并到 M7 验证）。

关键发现：`createDisplayContext(display).getSystemService(WindowManager::class.java).maximumWindowMetrics.bounds`
对下屏（id 4）返回的是上屏的 1920x1080，不可用。尺寸改用 `display.mode` 加 `display.rotation` 换轴之后才正确
（下屏 1080x1240 旋转 90° → 1240x1080）。这行 bounds 值保留在日志里作证据。
