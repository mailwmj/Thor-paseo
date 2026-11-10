# P2-29：冷启动第一次按 X 不弹键盘；项目页点行打不开

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话，真机）。基线：`origin/p2-14c-stick-native`（`dfb451399`，= thor + P2-14c）。
> 依据：`origin/p2-14c-stick-native` 的 `thor-results/P2-14c/SUMMARY.md` 第 4.1、4.2 节和 `evidence/`；`thor-results/thor-smallfix-1/SUMMARY.md` 第 1、2 节。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径（包括盘符路径）、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑或用造的数据替代。用户不在家，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启用户的 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【编译和真机】你独占设备和主工作区。调试用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro，JS 日志进得了 logcat）；改了 Kotlin 用 `build-fast.ps1`；最后用 `build-poc.ps1` 编一次 release 包装上确认。开始前 `logcat -b crash -c`，结束前清掉 `adb reverse`、停 Metro。真机步骤尽量写成一段脚本一次跑完，等待用轮询日志，不用固定 sleep。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): …`；不新增上游对 `@/dual-screen` 的静态 import。vitest 只跑改动的测试文件。收尾跑 typecheck、对改动文件 lint + format、`git diff --check` 各一次。

【分支】从 `origin/p2-14c-stick-native` 新建 `p2-29-focus-row`，在主工作区做。

【任务】

1. **冷启动第一次按 X 不弹键盘**（release 3/3 复现）：P2-14c 判断瓶颈是下屏窗口没有 window focus，按键是从上屏窗口派发的；原生补 `restartInput` + `showSoftInput` 无效。查清冷启动后下屏窗口的 focus 状态（`dumpsys window` 的 `mCurrentFocus`、`mFocusedApp`、下屏窗口的 flags），找出最小改法，例如在 X 聚焦输入框前，由原生让下屏窗口拿到 focus（`requestFocus`、窗口 flag 或 `moveTaskToFront` 这类，选副作用最小的），再请求输入法。验收：release 包冷启动 5 次，第一次按 X 都弹键盘；手点输入框、第二次按 X、上屏的键盘行为都不变。
2. **项目页点行打不开**（10/10 复现，输入页同一函数 10/10 正常）：用 debug 包看 `open-conversation.ts` 三处 `dualLog` 走的是哪个出口。P2-14c 怀疑和离线 host 的缓存数据有关：先确认 P2-18 留下的离线 dev host 是否影响（在应用里删掉它；注入触摸点"移除"没反应的话，用应用内已有的 JS 调试手段或 store 操作删除，不动用户的配对）。修根因，补测试。验收：在线 host 下项目页任意 3 行各点 3 次都打开。
3. 冒烟：冷启动停在"输入"；下屏对话打开和回复；右摇杆滚上屏；crash 缓冲区 0 行，无 ANR。

【收尾】只删本会话自己建的临时文件（绝不删 `.thor-tmp` 或别的会话的 worktree）；恢复设备设置和输入法；设备上留装最终 release 包。

【交付】`thor-results/P2-29/SUMMARY.md`（不超过 60 行）：两个问题的根因、改动、证据文件名、最终 APK 的 sha256 和提交号。提交并 push `p2-29-focus-row`。最后回复不超过 8 行。
