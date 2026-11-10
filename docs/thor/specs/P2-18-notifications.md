# P2-18 本地通知：完成、需要审批、出错

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`thor-v0.3.1`）。依据：`docs/thor/design/P2-UX.md` 第 8 节"通知方案"（`origin/main`）；P2-17 前台服务已在（`thor-results/P2-17/SUMMARY.md`）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑。用户不在家，造数据自己来，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`，只在双屏/Thor 构建下生效；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；不对 unistyles 的 `StyleSheet` 常量做展开或读取。UI 不加解释性文字，尺寸取 `THOR_BOTTOM` 常量（`docs/thor/design/ux-v2/cards.md` 第 0 节和 `review-round1.md` 第 2 节的字号规则）。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`，提交不跳过钩子。

【编译和真机】调试用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro 热更新）；改了 Kotlin 用 `build-fast.ps1`；`build-poc.ps1` 只在最终证据时编一次，结束前装回 release 包、清掉 `adb reverse`。

【分支】从 `origin/thor` 新建 `p2-18-notifications`，在主工作区做，独占真机。

【要做的】

1. 应用在后台（或下屏关着、屏幕灭着）时，三类事件发本地通知：agent 完成、需要审批（问答或工具权限）、出错。前台且用户正看着那个 agent 时不发。同一个 agent 的通知合并更新，不刷屏。
2. 通知标题"项目 · agent"，正文是一句状态（沿用应用里已有的状态文案和 i18n），不加解释性文字。点通知：回到应用，下屏打开这个 agent 的对话页（需要审批的直接显示审批卡）。
3. 先看上游 `docs/notifications.md` 和现有的通知点击处理，能复用就复用；推送（Expo/FCM）路径不动。
4. 权限：Android 13 的通知权限只在第一次需要时申请。
5. 测试：事件到通知的决策纯函数（前台/后台、正在看/没在看、合并）；点击路由。
6. 真机：后台时让一个 agent 完成、一个出错、一个发问答审批，三条通知都出现，点击各自打开对的页面；前台看着时不发；crash 缓冲区 0 行。

【交付】`thor-results/P2-18/SUMMARY.md` + 证据，最终 APK sha256 和提交号，提交并 push。回复不超过 10 行。
