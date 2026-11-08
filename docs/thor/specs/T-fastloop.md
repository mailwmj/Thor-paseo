# T-fastloop：让家里电脑上的迭代变快、可复现

> 作者：总设计师。起因：每改一处代码都要用上游脚本完整编一次 release APK（约 7 分钟，没有 Gradle daemon，并发只有 2）；只改 JS 也要编 APK；新会话每次都要重新摸索 adb 和 Java，因为 `artifacts/*.ps1` 没有纳入版本管理；Windows 工作树是 CRLF，`format:check` 几乎全部报错。
> 范围：只做工具和文档，**不改**应用代码，**不改**上游的 `scripts/build-apk.mjs`。

## 要做的事

1. **把环境和工具脚本纳入版本管理**，放在 `scripts/thor/`（PowerShell）：
   - `env.ps1`：通过 mise 设置 JAVA_HOME、ANDROID_HOME、PATH（含 adb）。**被跟踪的文件里不能写本机的绝对路径或用户名。**本机特有的值（比如 mise 的数据目录）放进被 git 忽略的 `scripts/thor/local.ps1`，同时提供一个被跟踪的 `local.example.ps1` 说明需要哪些变量（只写变量名和示例占位符）。
   - `adb.ps1`：加载 env 后执行 `adb <参数>`。
   - `gradle.ps1`：加载 env 后在 `packages/app/android` 下执行 `.\gradlew.bat <参数>`。
   - `build-poc.ps1`：编译 **release** 版 PoC APK，用于最终验收和发布：`APP_VARIANT=development`、`EXPO_PUBLIC_THOR_POC=1`，清掉 Metro 缓存，最后打印 APK 路径、sha256 和当前提交号。
   - `build-fast.ps1`：**增量**编译 release 版 PoC APK：
     - 依赖和原生配置（`package-lock.json`、`app.config.js`、`packages/app/modules/**` 下的原生配置）没有变化时，跳过 `build:app-deps` 和 `expo prebuild`。用一个被忽略的 stamp 文件记录上次的哈希来判断。
     - Gradle 打开 daemon、`--parallel` 和 build cache；configuration cache 能用就用，不能用就在报告里说明原因。
     - `EXPO_PUBLIC_THOR_POC` 和上次不同时，自动清掉 Metro 缓存。
   - `dev-loop.ps1`：**Metro 调试流程**：编译并安装一次 debug 版（同为 `sh.paseo.debug`，带 PoC 开关），`adb reverse tcp:8081 tcp:8081`，用 PoC 开关启动 Metro。之后改 JS 时，上下屏都能热更新。要验证**下屏的第二个 Surface 在热更新后也能刷新**；不能的话，写明需要怎么操作（比如重新加载）。
   - 把 `artifacts/dev.ps1`、`poc-build.ps1` 等旧脚本里有用的部分迁移过来。旧脚本不用删（它们本来就没被跟踪），但所有文档都改为引用新脚本。
2. **换行符**：查看仓库的 `.gitattributes` 和上游的约定，在家里这个仓库做最小的**本地**调整（比如仓库级的 `git config core.autocrlf false`，然后重新检出工作树），让 `npm run format:check` 对没有改动过的文件不再报错。不改被跟踪的 `.gitattributes`，除非确实必须改；必须改时先停下来问。
3. **编译改动了被跟踪的文件**（`plugin-examples/markdown-panel/*`）：查清是编译的哪一步改的。把这些文件恢复原样；如果每次编译都会改，就在 BUILD.md 里写明，并在脚本结束时提醒，**不要**提交这些改动。
4. **测时间**，写进 `docs/thor/BUILD.md` 新的"快速迭代"一节：
   - (a) `build-poc.ps1` 完整编译；
   - (b) 不改任何代码，`build-fast.ps1`；
   - (c) 改一行 Kotlin（加一行日志），`build-fast.ps1`；测完撤销这行改动；
   - (d) Metro 流程下改一行 JS（比如下屏诊断页的一段文字），从保存到上下屏可见的秒数；测完撤销。
5. 更新 `docs/thor/BUILD.md`（"家里电脑"和"Thor PoC 构建"两节改为引用新脚本），并更新 `docs/thor/agents/DISPATCH.md` 里关于 adb、Java、编译的说明。

## 验收

- [ ] 新开一个 PowerShell 会话，不做任何手动设置，依次执行 `scripts/thor/adb.ps1 devices`、`gradle.ps1 --version`、`build-fast.ps1`，都能成功。
- [ ] 第 4 项的四个时间都已记录。目标：(c) ≤ 3 分钟、(d) ≤ 10 秒。达不到就写明瓶颈在哪里。
- [ ] `git grep` 检查被跟踪的文件里没有本机路径或用户名，把检查命令和结果写进报告。
- [ ] `npm run format:check` 对未改动的文件不报错，或者写明还剩什么问题。
- [ ] 编译之后 `git status` 是干净的，或者只剩已说明的忽略文件。

## 交付

基于 `origin/p1-f1` 新建分支 `p1-tools`。只提交 `scripts/thor/`、`.gitignore` 的相关行以及文档，然后 push。最后回复不超过 12 行：提交号、四个时间、Metro 流程下下屏能否热更新、换行符怎么处理的、`plugin-examples` 的原因、遗留问题。
