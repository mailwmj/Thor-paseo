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
