# UX-v2 第一波：真机截图、菜单不显示的根因

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/ux-v2`（`3ad424440`，第一波四个分支已合并：T-01～T-06、F-01、F-04、F-05、F-06、U-01～U-03）。
> 卡片：`docs/thor/design/ux-v2/cards.md`（`origin/main`）。各会话的说明在 `origin/ux-v2` 的 `thor-results/ux-v2/*/SUMMARY.md`。现状截图（改之前）在 `origin/ux-map` 的 `docs/thor/ux-map/shots/`，编号和状态以它为准。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑或用造的数据替代。用户不在家，造数据自己来，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。

【编译和真机】调试用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro 热更新）；改了 Kotlin 用 `build-fast.ps1`；最终截图前用 `build-poc.ps1` 编一次 release 包装上，截图用 release 包拍。结束前清掉 `adb reverse`。**不要覆盖或删除 `artifacts/thor-v0.2.0.apk`**（回滚包）。

【规范】遵守 cards.md 第 0 节。上游文件只做薄接入，带 `// THOR(ux-v2): …`，只在双屏下生效。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/ux-v2` 新建 `ux2-wave1-device`，在主工作区做。

【任务】

1. **菜单在下屏不显示（先查根因）**：F-05 的会话查到，下屏输入框"+"的附件菜单状态已经翻转，但 `MenuSheetSurface` 在下屏没有画出来；同一块屏的模型 sheet 和确认框能画出来，差别在菜单用了 `enableDynamicSizing`。用热更新加临时日志在真机上确认根因并修复，只在双屏下屏生效。修好后把 F-05 里藏掉的"+"恢复（按卡片 F-05 的第 1、2 条），并确认文件页、Git 页里用同一机制的菜单也能在下屏弹出。补测试，删掉临时日志。
2. **小收尾**：F-06 历史行的 64dp 换成 `THOR_BOTTOM.rowHeightTwoLine`；全局搜一下第一波里还有没有写死、应当取 `THOR_BOTTOM` 常量的尺寸，有就换掉。
3. **截图**：按 ux-map 的编号和状态，用 release 包重拍上下屏成对截图，放在 `docs/thor/ux-v2/shots-wave1/`（在本分支），文件名和 ux-map 一致。每组旁边对照第一波卡片的验收项，在 `docs/thor/ux-v2/shots-wave1/README.md` 里逐张卡写：验收项、实测（px 或 dp）、通过与否。卡片里新增的状态编号（例如 T-04 的 25a～25c 焦点光标）也要拍。拍之前按 ux-map 的方法造同样的数据，看起来像真实使用。
4. **测一个尺寸**：拍一张下屏和尺子同框的照片做不了（不能用屏幕操控工具，也没有人在场），所以改为：用 `wm size`、`wm density` 和 `dumpsys display` 读出物理尺寸或 xdpi/ydpi，算出下屏宽度的毫米数，写进 README。设计方案的"下屏字号升一级"依据是约 75mm。
5. 冒烟：冷启动停在"输入"；下屏对话打开和回复；审批卡一轮（用手点卡片按钮）；"+"开草稿再关掉；"更多 → 历史"；终端直通 `echo thor`；crash 缓冲区 0 行。

【收尾】先把上屏切回原有工作区，再归档造的 agent 和工作区；删临时目录；恢复设备设置和输入法；设备上留装最终的 release 包。

【交付】提交并 push `ux2-wave1-device`。最后回复不超过 12 行：菜单的根因和修法、截图数量、第一波卡片验收的通过/不通过统计、测出的下屏宽度、最终 APK 的 sha256。
