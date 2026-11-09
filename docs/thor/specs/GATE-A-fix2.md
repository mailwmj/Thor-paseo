# 关口 A 第二批修复（真机第三轮发现）

> 作者：总设计师（2026-11-09）。基线：`origin/thor` `a3876ef4f`（含启动崩溃修复和审批接管修复）。
> 证据：origin `gate-a` 分支的 `thor-results/GATE-A/SUMMARY.md` 和 `evidence/`（`git show origin/gate-a:<路径>`；截图手段已校准可靠，`evidence/verify-bottom-screenshots.txt`）。第二轮的错误结论在 `attempts/round2/`，不要用。
> 三张卡并行，各开分支，互不改对方的文件。实现完由总设计师派核对（实现者是 Terra 的由 Sol 核对）。

## 通用边界

公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑（`cd packages/app && npx vitest run <file> --bail=1`）。上游文件只做薄接入：双屏代码放 `src/dual-screen/`，上游只经 `src/` 根级条件 require 文件接入，**不得新增 `from "@/dual-screen` 的静态 import**；上游接入处加 `// THOR(<主题>): <原因>`；开关关闭和单屏行为和原版一致。带平台后缀的文件不得按基名导入同族文件。收尾：`npm run typecheck`、对改动文件 `npm run lint -- <files>` 和 `npm run format:files -- <files>`、`git diff --check`、无 CRLF。报告写 `thor-results/<分支名>/SUMMARY.md`：根因（带 文件:行号 和证据文件名）、改法、测试、需真机验证的步骤（写成家里可直接照做的清单）。提交并 push。**长任务：全部完成前不要结束回合。**

## B1 审批：下屏不显示审批卡，请求无人可处理（阻断）

分支 `gate-a-fix2-approval`，实现：Terra。

现象（`evidence/run3/A8-question-bottom.png`、`A8-question-top.png`、`A8-question-radio-tap-no-effect-top.png`、`run3/logcat-dual-timeline.txt`）：pi agent 的问答请求（`ask_user_question`）到达后，上屏切到了该 agent（接管已开始），但下屏停在"文件"标签，没有审批卡；上屏问答表单的选项点了没反应（只读）。结果是这个请求两屏都处理不了。

1. 找根因：host 设了只读 identity，但卡片为什么没有画出来或看不见（`console-shell.tsx` 的覆盖层、`CurrentApproval` 对 question 类请求的渲染、高度/布局、标签内容）。根因先用测试复现（真实 `BottomComposerScreen` 组装，问答类请求），确认测试会失败，再修。
2. **不变式**：上屏只读必须以下屏审批卡真正挂载为前提。卡片没挂上（或渲染失败）时，上屏不能只读。用测试锁住。
3. 问答类请求在下屏的卡片里能选、能填"其他"、能提交，提交按钮在下屏可视区内（下屏 surface 约 538×468dp，见 `evidence/A4-ime-data-r3.txt`）；内容超高时可滚动。
4. 允许/拒绝类请求同样检查一遍（家里没有能弹工具审批的 provider，靠测试覆盖）。

## B2 下屏输入区：键盘、权限模式、子 agent 名字

分支 `gate-a-fix2-composer`，实现：Terra。

1. **A4 键盘把输入区顶出屏幕**（`evidence/run3/A4-ime-bottom.png`、`evidence/A4-ime-data-r3.txt`）：下屏 surface 468.3dp，IME 261.5dp，剩 206.8dp，但输入框被推到屏幕上方外面。找出位移算了几次（系统 adjustResize/窗口 inset 加 JS 的 `BottomKeyboardShiftProvider`？），或者位移量和容器高度之间的关系不对。修到：键盘弹出时输入框贴着键盘上沿，标签栏可以被遮住但输入框完整可见；上屏会话视口不变。用测试锁住位移的计算（给定 surface 高度和 IME 高度）。原生侧如需改，写清楚改动并标"需家里编译验证"。
2. **A6 权限模式点了没反应**（模型、思考、"+"都正常，`evidence/run3/A6-*`）：沿调用链找原因，修好，补测试。
3. **子 agent 标签下输入框的名字写成父 agent**（SUMMARY 缺陷 4：占位文字和"已送达"旁的名字是 `GA5 parent`，实际投递给子 agent `reply-hi`）：名字要和实际收件 agent 一致，补测试。

## B3 上屏：状态栏压在标签栏上

分支 `gate-a-fix2-statusbar`，实现：agy。

现象：双屏包的上屏，系统状态栏（时间、电量）画在标签栏上面，标签的点击区域比画出来的位置低约 18px；对照包（开关关闭）不重叠（`evidence/run3/DUAL-top-statusbar-overlap.png`、`CTL-single-screen-top.png`、`evidence/top-tap-and-status-bar.txt`）。

1. 找出 P2-04（上屏去掉侧边栏和头部）之后，上屏顶部的安全区 inset 是在哪里丢掉的。原版由哪个组件负责顶部 inset，就让同一个组件（或同一个 inset 来源）继续负责；**不准新写 inset 计算，不准硬编码高度，不准新增组件**。
2. 修到：双屏上屏的标签栏在状态栏下方，点击区域和画面一致；开关关闭时完全不变。
3. 补测试：开关打开时顶部 inset 生效。报告里列出你调用的原版函数和组件名（文件:行号），核对会逐条抽查。
