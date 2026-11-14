CLAUDE.md

## Android / 真机工作流

- 涉及 Android 编译、安装、运行或真机验证时，先阅读 [docs/thor/BUILD.md](docs/thor/BUILD.md)。
- 执行构建前，在当前 PowerShell 会话加载仓库工具链：`. .\scripts\thor\env.ps1`。该脚本通过 mise 设置 `JAVA_HOME`、`ANDROID_HOME`、Gradle 缓存和 `adb` PATH；不要根据当前 shell 的 `java` 或 `adb` 探测结果直接判断工具链缺失。
- 加载后先验证 `java -version` 和 `adb devices`；确认设备在线后再执行 `npm run android:development --workspace=@getpaseo/app`、`scripts/thor/build-fast.ps1` 或其他 Android 命令。
- 真机构建的完成条件包括：Gradle 成功、APK 已安装、应用已启动，并取得设备侧验证结果；不能把 `prebuild` 或 Gradle 启动视为完成。
