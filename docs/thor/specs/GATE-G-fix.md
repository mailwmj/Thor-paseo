# 关口 G 修复：语音识别服务、网址输入框、补验通知和审批

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话，真机）。基线：`origin/gate-g-device`（`2f1cedde2`）。
> 依据：`origin/gate-g-device` 的 `thor-results/GATE-G/SUMMARY.md`。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、主机名、仓库以外的路径、环境变量的值、adb 地址；带主机名的截图不提交。用户不在家，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启用户的 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `thor-v0.2.0`、`thor-v0.3.0`、`thor-v0.3.1` 的 apk；`artifacts/thor-v0.4.0.apk` 是关口 G 提前存的，本卡结束时用最终包覆盖它。

【编译和真机】独占设备和主工作区。调试用 `dev-loop.ps1`；改了 Kotlin 或 manifest 用 `build-fast.ps1`；最后 `build-poc.ps1` 编一次 release。重复步骤用 `scripts/thor/smoke.ps1`。关口 G 记下的两个编译环境问题（esbuild.exe 占用、enriched-markdown 的 postinstall）照它的办法处理。**目标 1 小时**，单项卡住超过 15 分钟记"待用户实测"，接着做下一项。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): …`；不新增上游对 `@/dual-screen` 的静态 import。vitest 只跑改动的测试文件；收尾 typecheck、改动文件 lint + format、`git diff --check` 各一次。

【分支】从 `origin/gate-g-device` 新建 `gate-g-fix`，在主工作区做。

【任务】

1. **语音：设备上找不到 `RecognitionService`**。先查是不是 Android 11+ 的包可见性问题：manifest 里没有 `<queries><intent><action android:name="android.speech.RecognitionService" /></intent></queries>` 时，`SpeechRecognizer.isRecognitionAvailable` 会返回假。用 `cmd package query-services -a android.speech.RecognitionService` 看设备上实际有没有识别服务。
   - 有：补 `<queries>`（在 `paseo-dual-display` 模块的 manifest 里），重编，验点麦克风说一句（能播测试音频就播，不能就记"待用户实测"，但要确认识别会话真的启动了，有日志）。
   - 确实没有：麦克风回到原版行为（`isSpeechSupported()` 为假的那条路径），长按 X 不启动，在 SUMMARY 写明，并列出设备上有哪些语音相关的包（只列包名）。
2. **网址输入框被键盘顶出下屏**：键盘弹起后"打开网址"的单行输入框要贴在键盘上方，完整可见，和下屏输入区的处理一致。修好后输入一个地址，真的在上屏打开一个页面。测试页用本机起的静态服务，地址在文件里写成造的。
3. **补验通知和审批（G5、G6）**：release 包连不上仓库内的 dev daemon，所以这两项改用 debug 包（`dev-loop.ps1`，带本地 daemon 的方式照 P2-18 的 SUMMARY 第 3 节）。G5：后台时造完成、出错、审批三类通知，同一个 agent 的通知连点三次都打开它的对话页。G6：用 mock provider 造一个工具权限审批（不是问答），下屏审批卡出现，手点"允许"；再造一个，用手柄键 A/B 和十字键处理。
4. **G4 项目页**：任意 2 行、工作区组头行各点 2 次，都打开下屏对话。
5. 最后用 release 包冒烟：冷启动停在"输入"、下屏对话打开、crash 0 行、无 ANR。

【收尾】只删本会话自己建的临时文件（绝不删 `.thor-tmp`）；删掉为测试加进应用的 dev host（删不掉就记下）；恢复设备设置和输入法；设备上留装最终 release 包，复制为 `artifacts/thor-v0.4.0.apk` 并核对 sha256。

【交付】`thor-results/GATE-G-fix/SUMMARY.md`（不超过 60 行）：每项通过/部分/不通过/待用户实测、证据文件名、最终 APK sha256 和提交号。提交并 push `gate-g-fix`。最后回复不超过 10 行，第一行写"可以发 v0.4.0"或"不可以，阻断项：…"。
