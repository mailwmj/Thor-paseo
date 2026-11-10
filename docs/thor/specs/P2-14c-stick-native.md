# P2-14c：右摇杆原生事件 + 两个小问题的真机定性

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话，真机）。基线：`origin/thor`（P2-14、P2-14b、smallfix-1、P2-18 已合并，`d8b88ae90`）。
> 依据：`thor-results/P2-14/SUMMARY.md` 第 5 节、`thor-results/P2-14b/SUMMARY.md`、`thor-results/thor-smallfix-1/SUMMARY.md` 第 2、3、5 节（都在 `origin/thor`）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑或用造的数据替代。用户不在家，造数据自己来，不问用户；物理操作做不了的记为"待补测"。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【编译和真机】调试用 `scripts/thor/dev-loop.ps1` 热更新；改了 Kotlin 用 `build-fast.ps1`；最终证据前用 `build-poc.ps1` 编一次 release 包装上。结束前清掉 `adb reverse`。开始前 `logcat -b crash -c`。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): …`，只在双屏下生效；不新增上游对 `@/dual-screen` 的静态 import。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从最新 `origin/thor` 新建 `p2-14c-stick-native`，在主工作区做。

【任务】

1. **原生右摇杆**：按 P2-14 SUMMARY 第 5 节 1～5 条做（声明 `onGamepadStick`、包 `dispatchGenericMotionEvent`、`release()` 后停止发射、按住期间约 50ms 重复发、回中立即发 0）。用临时日志在真机上确认右摇杆竖直轴的实际轴号和符号，约定"+1 = 朝用户方向推下"，反向在原生侧取负。补 Kotlin 单测（如果模块已有测试结构），删掉临时日志。
2. **真机验证滚动**：上屏会话时间线（流式输出中上推不回弹，推回底部恢复跟随）、文件预览、终端回滚区，三处都能滚，速度随推的幅度变化；审批卡或弹层在场时不滚；下屏键盘弹起时照样滚上屏。
3. **两处审查意见**（合并时的审查，未在真机确认）：
   - 文件预览 `file-panels/source/readonly/view.native.tsx` 的 `scrollBy` 只在 0 处夹紧，不在内容末尾夹紧；到底后继续推再反推会有一段"不动"。照时间线的 `maxOffsetY` 做法夹紧，补测试。
   - `components/terminal-pane.tsx` 挂接用的是 `retainedPanelActive`，而面板呈现要求 `retainedPanelActive && isWorkspaceFocused`。确认未聚焦工作区的终端会不会抢到摇杆；会就改成同一条件。
4. **smallfix-1 遗留**：
   - 冷启动第一次按 X 弹键盘：在 release 包上冷启动 3 次确认已修。
   - 项目行偶尔打不开：复现 10 次，看 `open-conversation.ts` 三处 `dualLog` 走的是哪个出口，30 行内原因清楚的直接修并补测试，否则记录。
   - 对话页按 B 闪黑：按 smallfix SUMMARY 第 3 节的方法用时间戳和录屏或连拍判读，原因清楚、改动小的就修，否则记录证据。
5. **P2-18 遗留**（`thor-results/P2-18/SUMMARY.md` 第 4、6 节）：在 release 包上，后台时造一条完成、一条出错通知，各点一次，确认上屏切到该 agent、下屏打开它的对话页（P2-18 在 dev 包热重载后点通知不再分发，看 release 包冷启动后是否复现；复现就查 `whenReadyToNavigate` 门禁，原因清楚、改动小的修，否则记录）。造事件的方式照 P2-18：仓库内 dev daemon + mock provider，不碰用户的 daemon。收尾时把 P2-18 留在应用 host 列表里的那个不可达的本地 dev host 删掉，本卡新加的也一样，不要动用户原来的配对。
6. 冒烟：冷启动停在"输入"；下屏对话打开和回复；"+"开草稿再关掉；关下屏再开；crash 缓冲区 0 行，无 ANR。

【收尾】先把上屏切回原有工作区，再归档造的 agent 和工作区；删临时目录；恢复设备设置和输入法；设备上留装最终 release 包。

【交付】`thor-results/P2-14c/SUMMARY.md`：轴号和符号、每项通过/部分/不通过、证据文件名、最终 APK 的 sha256 和提交号。提交并 push `p2-14c-stick-native`。最后回复不超过 10 行。
