# UX-11：用户 11-10 反馈的五个优化点

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek，三个新会话（A、B、C），各做一节。基线：`origin/v040-rc`（`86327e2bd`）。
> 用户原话：①点了"上屏打开"，除了内容在上屏出现，上屏的标签也要定位到这个对话；②下屏"项目"排版不好，没有收起项目的功能；③下屏很多地方可以加长按弹出菜单，比如首页；④上屏最后的内容可以再往下一点，最下面空白有点多；⑤应用打开一会儿就进入系统的屏幕保护。

## 通用条款（三个会话都适用）

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、主机名、仓库以外的路径、环境变量的值、adb 地址；带主机名、真实项目名的截图不提交。不问用户。改过的设备设置结束时恢复原值。绝不重启用户的 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。收尾只删自己建的临时文件，绝不删 `.thor-tmp` 或别的会话的 worktree。

【规范】上游文件只做薄接入，带 `// THOR(ux-11): …`，只在双屏下生效；不新增上游对 `@/dual-screen` 的静态 import；不对 unistyles 的 `StyleSheet` 常量做展开或读取；尺寸取 `dual-screen/shared/thor-ui.ts` 的 `THOR_BOTTOM`。界面上不加解释性文字。vitest 只跑改动的测试文件；收尾 typecheck、改动文件 lint + format、`git diff --check` 各一次。SUMMARY 不超过 40 行。

## A：上屏标签定位、上屏底部留白、屏幕常亮（真机，主工作区，分支 `ux11-a`）

编译和真机：独占设备和主工作区。调试用 `dev-loop.ps1` 热更新，最终 `build-poc.ps1` 一次。重复步骤用 `scripts/thor/smoke.ps1`。目标 1 小时。

1. **"↑ 上屏打开"定位上屏标签**：入口 `dual-screen/console/conversation/bottom-conversation.tsx:121-124`，调用 `navigateToAgent` → `navigateToWorkspace` → `prepareWorkspaceTab` → `revealWorkspaceTab`（`workspace-tabs/navigation.ts:7-25`）。代码上看会 focus 标签，但用户看到的是标签没定位。先在真机复现：上屏开着别的工作区或别的标签、目标标签在标签栏可视范围外这两种情况。可能原因：`navigation.ts:93-99` 在工作区未知或布局没水合时延迟打开且不 reveal；标签已激活但标签栏没滚到它。修到：内容出现在上屏，同时标签栏里这个对话的标签被选中并滚到可见。补测试。
2. **上屏底部留白**：代码里双屏下不给输入框留位置（`panels/agent-panel.tsx:1059-1066`，`agent-stream/view.tsx:1087-1092`），留白来自别处。在真机上量：最后一条内容的下沿到屏幕下沿有多少 px，是哪一层撑出来的（安全区、`strategy-native.tsx` 的 padding、列表 footer、`view.tsx:261-263` 的最小 16）。修到最后一条内容下方只留 16dp 左右，滚到底时内容贴近屏幕下沿。前后截图对比。
3. **屏幕常亮**：仓库已有 `expo-keep-awake`（`package.json:99`）。双屏构建里，应用在前台时保持屏幕常亮，退到后台、或下屏关闭时释放。挂在上屏 host（`dual-screen/top-host.tsx`）。真机验：前台放置时间超过 `screen_off_timeout` 后屏幕不灭、不进屏保；退到后台后按系统设置正常灭屏。

## B：下屏"项目"标签重排 + 收起项目（worktree `.thor-tmp/ux11-b`，分支 `ux11-b`，不碰设备）

入口：`dual-screen/console/console-workspaces-tab.tsx`（`ConsoleWorkspacesTab` :55、`ConsoleProjectSection` :116、`ConsoleWorkspaceBlock` :159、`ConsoleAgentBlock` :239），数据 `console/workspaces-model.ts:35-61`（项目 → 工作区 → agent）。照上游侧边栏的分组做：`components/sidebar-workspace-list.tsx`，收起状态用上游的 `stores/sidebar-collapsed-sections-store`（持久化）。

1. **排版**：对齐上游侧边栏的层级。项目标题行：左边收起箭头、项目名、右边 agent 数；工作区行缩进一级；agent 行再缩进一级，状态点、标题、右侧时间或状态词。行高 `THOR_BOTTOM.rowHeight` / `rowHeightTwoLine`；同级对齐在一条竖线上；项目之间留一个分组间距，不加分隔线以外的装饰。
2. **收起**：点项目标题行（或焦点在标题行时按 A）收起、展开；状态和上游侧边栏共用同一个 store，上屏侧边栏和下屏同步。收起时只显示标题行和 agent 数。
3. 十字键焦点在收起和展开后都落在合理的位置（标题行本身）。
4. 测试：分组和缩进的数据模型、收起状态读写、收起后行列表、焦点落点。截图留给后面的真机会话。

## C：下屏长按菜单（worktree `.thor-tmp/ux11-c`，分支 `ux11-c`，不碰设备）

上游现成的：工作区菜单 `components/sidebar/sidebar-workspace-menu.tsx`（复制路径/分支、重命名、已读/未读、置顶、标签、打开目录、归档），下屏已经通过 `console/workspace-menu-button.tsx` 复用；长按交互 `use-long-press-drag-interaction`；菜单原件 `components/ui/context-menu.tsx`、`dropdown-menu.tsx`。上游 agent 行没有菜单（`components/agent-list.tsx` 只有一键归档）。

1. **哪些地方加长按**：首页（"输入"）的提醒行 `console/home-reminder-row.tsx`、"项目"的工作区行和 agent 行（`console-workspaces-tab.tsx:210`、`:308`）、"状态"标签的 agent 行。
2. **菜单内容**：
   - 工作区行：直接弹上游工作区菜单（和 ⋮ 同一个）。
   - agent 行、提醒行：一个小菜单，"上屏打开"、"标为已读"（agent 有未读时才显示，复用已读逻辑）、"归档"（复用上游归档，带上游已有的确认方式）；最后一项"工作区…"打开该 agent 所在工作区的上游菜单。
3. **手柄**：焦点在这些行上时，**长按 A**（约 500ms）弹同一个菜单，短按 A 不变。Y 和 SELECT 已被占用，不要用。菜单弹出后十字键和 A/B 在菜单内走（下屏浮层已有的规则）。
4. 菜单在下屏弹出，不跑到上屏；长按时有上游已有的按压反馈，不加新的动效。
5. 测试：长按与短按区分（触摸和 A 键）、各行菜单项、归档和已读调用上游函数。截图留给后面的真机会话。

## 交付

各自 `thor-results/UX-11-<A|B|C>/SUMMARY.md`，提交并 push 自己的分支。最后回复不超过 6 行。A 另附最终 APK 的 sha256 和前后截图文件名。

## 改方向（用户 11-10，看了 Paseo 移动端侧边栏）

- B：下屏"项目"直接复用上游移动端侧边栏列表，包括已置顶分组、筛选和分组按钮、彩色字母头像，以及工作区行的"+"和 ⋮、agent 行的 ⋮。双屏下只改两处：点 agent 行在下屏打开对话，工作区行的"+"在下屏开草稿。不再自己重排。
- C：用上游 agent 行的 ⋮ 菜单，不另做菜单。只改首页提醒行和"状态"的 agent 行：加 ⋮，长按和长按 A 弹出同一个菜单。"项目"标签归 B。
