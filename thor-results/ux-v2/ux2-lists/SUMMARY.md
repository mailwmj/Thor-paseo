# UX-v2 会话 6（`ux2-lists`）：S-01、S-02、S-03、S-08

基线 `origin/ux-v2`（`3ad424440`）。分支 `ux2-lists`，四张卡各一个提交。真机、编包、daemon 都没碰；桌面/仓库外目录也没碰。

## 提交

| 卡   | 提交        | 内容                                          |
| ---- | ----------- | --------------------------------------------- |
| S-01 | `81cad3b08` | 输入页提醒行、状态词、相对时间、「还有 N 条」 |
| S-02 | `7c6dc7175` | 状态页分组计数、隐藏空分组、64dp 两行行       |
| S-03 | `e028ef0a2` | 项目页分组头计数、单 agent 工作区不出重复行   |
| S-08 | `269f6381a` | 对话页页头两行标题 + 1px 下边线               |

## 每张卡做了什么

### S-01 输入页提醒行（`81cad3b08`）

- `console/reminders-model.ts`：`ConsoleReminder` 去掉拼好的 `title`/`summary`，改成 `agentName` + `projectName` + 新的 `needsInputKind`（`question`/`approval`，由 pending permission 的 `kind` 决定）。排序不变（`needs_input` > `failed` > `attention`，同类按时间倒序）。
- `console/home-reminder-row.tsx`：64dp 透明行、无描边；左 28dp 状态圆（`statusWarning/Danger/Success` + 对应 tint，图标 `MessageCircleQuestion`/`ShieldQuestion`/`CircleAlert`/`CircleCheck`，18dp）；主行 agent 标题 `lg`；次行「项目 · 状态词 · 相对时间」（状态词用状态色，其余 `foregroundMuted`）；尾部 `ChevronRight` 16dp；按下 `interactionHighlight`。T-04 的焦点注册和 `reminderRowFocusId` 保留。
- `console/console-shell.tsx`：「+2」胶囊换成 48dp 的「还有 N 条」行（左对齐到标题文字列，`fontSize.base`/`foregroundMuted`），点击 `setActiveTab("status")`；列表改成左右 `gutter`、上 8、行间 4。
- 新增 `console/agent-status-word.ts`（状态词与状态色、`consoleAgentBucket`、`consoleNeedsInputKind`）和 `shared/relative-time.ts`（本地化相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前，超过一周用日期；用已有的 `subscribeToRelativeTimeTick` 保持新鲜）。
- i18n：10 个语言资源加 `console.reminder.*`、`console.time.*`（各 5 + 4 个键）。

### S-02 状态页（`7c6dc7175`）

- `console/tabs/status-tab.tsx` 改为 Thor 自己画列表：分组仍来自 `useConsoleStatusModel`（侧边栏的 status 投影），分组头 36dp = 图标（新 `console/status-bucket-icon.tsx`）+ 名称（`sm` `medium`）+ 6dp + 计数（`sm`）；`rows.length === 0` 的分组整组不渲染；分组间距 12dp，无分隔线。
- 行 64dp 两行：行首沿用侧边栏的 `ProjectStatusIndicator`（项目图标 + 状态点），主行工作区标题（`lg`，标题来源沿用 `workspaceTitleSource` 设置），次行「项目 · 相对时间」（时间取 `statusEnteredAt`）；尾部 ⋮ 用 `console/workspace-menu-button.tsx`（侧边栏的同一套工作区菜单：复制路径/分支、重命名、标记已读、归档、在文件管理器中打开），点击行按原逻辑打开下屏对话，没有 agent 时切上屏工作区。
- 保留置顶分组（用同一套行，标题「置顶」+ 计数）和侧边栏的「过滤后为空」状态。
- 上游改动（C 类）：`components/sidebar/sidebar-workspace-menu.tsx` 新增可选 `triggerStyle` / `triggerTestID`（`// THOR(ux-v2)` 注释），只为了让下屏行用 44dp 方形触发器；不传时侧边栏行为不变。

### S-03 项目页（`e028ef0a2`）

- `console/console-workspaces-tab.tsx` 重写：项目分组头 32dp（20dp `ProjectIconView` 身份色块 + 项目名 `sm` `medium` `foregroundMuted` + agent 数）；分组间距 16dp。
- 工作区只有一个 agent：不出工作区行，agent 行第二行写「分支名 · 相对时间」；多个（或零个）agent：先出 48dp 工作区行（分支名 `base` `medium`，可点，切上屏工作区），agent 行缩进到其下。
- agent 行 56dp：16dp 槽里的状态点（6dp，dot 色板）+ 标题 `lg` 一行 + 尾部 `StatusBadge` + ⋮（同一套 `ConsoleWorkspaceMenuButton`）；去掉原来的 `surface1` 卡片底和边框感；上屏正在显示的 agent 用 `accent` 标题色代替原来的整行灰底。子 agent 行保留。
- `console/workspaces-model.ts`：`ConsoleProjectItem` 新增 `agentCount`（项目分组头的数字）。
- `console-workspaces-tab.test.tsx`、`new-agent-picker.test.tsx` 跟模型/结构同步。

### S-08 对话页页头（`269f6381a`）

- `console/conversation/bottom-conversation.tsx`：页头高 `pageHeaderHeight`(48)、1px `border` 下边线；左 44dp 返回键（`ArrowLeft` 20dp `foregroundMuted`）；中间两行——agent 标题（`base` `medium` `foreground`，一行省略）/「项目 · 状态词」（`sm`，状态词用状态色，提问与审批分开，复用 S-01 的 `consoleStatusWord`）；右侧「↑ 上屏打开」文案不变，`fontSize.base`，`minHeight` 44。
- 项目名取 agent 所在工作区的 `projectNameForWorkspace`。正文区在页头之下、随列布局裁切到边线。

## 测试与检查

每张卡提交前都跑过（在 `packages/app` 下用 `npx vitest run <file>`）：

- `src/dual-screen/console/reminders-model.test.ts`（含新增的「提问 vs 审批」断言）
- `src/dual-screen/console/console-shell.test.tsx`（含新增的「还有 N 条 → 状态标签」断言）
- `src/dual-screen/shared/relative-time.test.ts`（新增，3 条）
- `src/dual-screen/console/tabs/status-tab.test.tsx`（按新结构重写，10 条）
- `src/dual-screen/console/console-workspaces-tab.test.tsx`（9 条，含新增的多 agent 工作区行/计数断言）
- `src/dual-screen/console/workspaces-model.test.ts`、`src/dual-screen/console/new-agent-picker.test.tsx`
- `src/dual-screen/console/conversation/bottom-conversation.test.tsx`（6 条，含新增的两条页头次行断言）
- `src/i18n/resources.test.ts`（40 条，文案键同步）

结果：以上全部通过（最后一次合并运行 55 passed / 5 files；i18n 40 passed）。每张卡另跑 `npx tsc -p packages/app/tsconfig.json --noEmit`、`npx oxlint <改过的文件>`、`npx oxfmt <改过的文件>`、`git diff --check`，均干净；提交走仓库 pre-commit 钩子（format + lint + 全量 typecheck 全绿）。

未跑：全量 app 测试、浏览器测试、e2e（没有设备，也不需要）。

## 要靠真机截图确认的验收项

S-01：

- 01 行无描边、28dp 状态圆（琥珀问号 vs 绿色对勾）一眼可分、提问行在最上、次行有「· N 分钟前」、「还有 2 条」替代「+2」。
- 新增 `01b-reminders-mixed-bottom.png`（至少一条提问 + 一条完成）。

S-02：

- 03 分组名后面有数字；没有空分组标题；行两行、项目 · 相对时间。

S-03：

- 02 每个 agent 标题只出现一次；一屏能看到 3 个项目分组头（需要 3 个项目的数据）。

S-08：

- 14 页头下有细线；标题下一行「harbor-web · 待查看」；正文最上一行不与页头重叠。

## 偏离卡片的地方（需要负责人裁决/知悉）

1. **S-02 不再复用侧边栏的行/分组组件**，改成 Thor 自己画（卡片允许「分组和行组件若来自上游侧边栏则为 C」，这里选了 B）。随之失掉的是侧边栏状态的这些行为：每分组最多 7 行 + 「显示更多」、把上屏选中的行提到最前、行尾的 PR/服务徽标、主机徽标、置顶拖拽重排、行右键菜单。置顶分组本身保留（标题 + 计数 + 同一套行）。理由：这些行为都要改上游 `sidebar-status-list.tsx`（1200 行）里的行渲染，改动面远大于本卡收益；如果必须保留，建议单开卡在侧边栏组件上加一个 `layout="thorStacked"` 参数。
2. **S-02 的 ⋮ 触发器**：用上游菜单自己画的 32dp 触发器 + `hitSlop=8`（命中区 48dp ≥ 44dp），只是通过新参数换成了在下屏行里居中的方形盒子；菜单内容、呈现方式（sheet）完全沿用上游（按会话 7 的说明，菜单在下屏的呈现问题由真机会话统一修）。
3. **S-03 项目身份色块不显示用户上传的项目图标**：用的是 `ProjectIconView` 的兜底（身份色 + 首字母）。原页面这条分组头只有纯文字、没有任何图标，所以不是回退；要显示自定义图标需要把 `useProjectIcons` 的查询接进来（当前项目页模型没有 projectId/iconWorkingDir）。
4. **S-03 的 ⋮ 打开的是所在工作区的操作菜单**（复制路径/分支、重命名、标记已读、归档、打开文件夹…），不是 agent 级操作——仓库里没有 agent 级菜单可复用，卡片只写了「⋮（44dp 命中区）」。副作用：同一个工作区的多个 agent 行上，这个菜单的内容相同。
5. **S-01 排序**：卡片写「提问和审批 > 失败 > 完成」，实现按 `STATUS_BUCKET_ORDER`（needs_input 内含提问与审批）→ failed → attention，同类按时间倒序，和卡片一致；提问与审批之间不额外排序。
6. **相对时间**：T-06 没有覆盖相对时间（`utils/time.ts` 仍是英文 `5m ago`），所以本会话在 `dual-screen/shared/relative-time.ts` 里加了一份 Thor 专用、走 i18n 的实现，没去改上游 `utils/time.ts`（那会牵动侧边栏、消息时间戳等一大片）。上屏的相对时间仍是英文，未在本次范围内。
7. **S-08 标题对齐**：从原来的居中改成左对齐（紧跟返回键 8dp），因为两行标题居中时第二行会随长度漂移；卡片写「标题左右与返回键、'上屏打开'各留 8dp」，按左对齐实现。
