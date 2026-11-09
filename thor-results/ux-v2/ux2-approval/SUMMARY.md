# ux2-approval（会话 5）：F-02、F-03

分支 `ux2-approval`，基线 `origin/ux-v2`（`3ad424440`）。两个提交，每张卡一个：

| 提交        | 卡   |
| ----------- | ---- |
| `4269785b2` | F-02 |
| `7b57a6f90` | F-03 |

工作都在 `.thor-tmp/ux2-approval` 里做，`node_modules`（根和各 workspace）用 junction 指向主工作区，不入库。

## F-02 问答卡：问题和选项完整显示

类别 B + C。改动文件：

- `packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx`：只剩"框架"——外框
  `flex: 1`、底色 `surface0`、不加描边；进场从下方上滑 12dp + 淡入 180ms（`Animated`，设备上走
  native driver，web 走 JS driver）。同时构造 T-05 的 Ⓐ/Ⓑ 两个徽标交给下面的上游按钮（见"偏离"1）。
  删掉 `APPROVAL_CARD_MAX_HEIGHT_RATIO`、`QUESTION_CARD_CHROME_HEIGHT`、
  `resolveApprovalCardMaxHeight`、`resolveQuestionBodyMaxHeight` 和 `pageHeight` 参数。
- `packages/app/src/dual-screen/console/approval/bottom-approval-card.tsx`：不再传高度预算；导出
  `useApprovalCardFor(serverId, agentId)`，页面也用它判断卡片在场。
- `packages/app/src/dual-screen/console/conversation/bottom-conversation.tsx`：卡片在场时**不渲染**
  消息列表（卡片就是页头以下、输入区以上的整块）；队列清空后消息列表回来并 `scrollToBottom`。
  页面高度改用 ref 记录（只为"键盘把页面压小时滚到最新一条"这条旧行为），不再进 state。
- `packages/app/src/components/question-form-card.tsx`（上游，C）：拆成共享的
  `useQuestionFormView`（草稿答案、当前题、提交/关闭动作，逻辑原样搬走）+ 两个布局组件：
  - `InlineQuestionCard`：时间线用的原样布局（容器、圆角、内边距、`Pressable` 按钮都没有变）。
  - `TakeoverQuestionCard`：下屏三段式——可选的分页行（问题胶囊横向滚动 + `1/2` 队列徽标，48dp、
    左右 `gutter`）、`flex: 1` 的可滚动正文（问题正文非 compact 字号、选项行最小 48dp、单选圈
    20dp、行距 4dp、"其他…"输入行）、`actionBarHeight` 64dp 的操作条（上边 1px、左右 `gutter`、
    两个 48dp 按钮各占一半、`Button` 的 secondary/default 变体、按钮文字前 Ⓑ/Ⓐ）。
    只有一个问题、没有分页行时 `1/2` 落在操作条左按钮左侧。
- 删掉卡片里与页头重复的标题行（`approval-takeover-header` / `title`）；队列徽标 testID 保持
  `approval-takeover-queue-badge`，位置按上条规则走。
- 测试：`approval-takeover-components.test.tsx`、`approval-takeover-integration.test.tsx`。
  删掉依赖 60% 上限/121dp 的断言，改为断言"卡片 `flexGrow: 1`"、正文无 `maxHeight`、
  操作条 64dp/按钮 48dp/各占一半/两端有 Ⓑ Ⓐ、分页行 48dp、`1/2` 的落点、卡片在场时
  `stream-view` 不渲染而队列清空后恢复。

## F-03 审批卡套用同一框架

类别 B + C。改动文件：`packages/app/src/agent-stream/permission-request-card.tsx`（新增的
`TakeoverPermissionCard`）、同一份测试。

- 正文：工具名（`lg` + `medium`）+ provider 的说明 + 参数预览。预览用 `ScrollableCodeSurface`
  （`tone="surface2"`、无描边、圆角在 token 内、内边距 12、`maxHeight = 8 × 18 + 24 = 168`，
  超出在框内滚动；内容是该工具 `input` 的格式化 JSON，空对象不显示）。下屏不再同时打印上游的
  结构化详情视图。
- 操作条：按钮由 provider 的选项生成，顺序见 `orderTakeoverActions`——拒绝类最左（Ⓑ、secondary），
  第一个允许类最右（Ⓐ、default/accent 填充），其余保持 provider 顺序夹在中间且无徽标。
  ≤2 个一行（64dp）；≥3 个改成每行最多 2 个的行堆叠（一行 64dp，两行 120dp），标签不截断。
- 计划类请求（`kind === "plan"`）在下屏也走这个框架：正文是上游 `PlanCard`，操作条同上；
  不再把 `input.plan` 当参数预览再打一遍 JSON。
- 删掉旧的两列 takeover 按钮样式 `takeoverOption` 和 `PermissionActionButton` 的 `takeoverLayout`
  参数（按钮只在内联布局里渲染了）。
- 测试：新增"两个动作一行、Ⓑ 在左 Ⓐ 在右且右侧是 accent 填充"、"第三个动作换行"、
  "参数预览在可滚动正文里、操作条在它下面、上限 168"、"计划请求走同一框架且不打 JSON"。

## 验证（都在 `.thor-tmp/ux2-approval` 内执行）

- `npx tsc --noEmit`（`packages/app`）：每张卡改完各跑一次，最后一次无输出。
- `npm run typecheck`（仓库根，全 workspace，等同 lefthook 的 pre-commit）：通过；两个提交都过了
  lefthook 的 format / lint / typecheck。
- `npx oxlint <改动文件>`：0 warning / 0 error。`npx oxfmt <改动文件>`：已格式化。
- `git diff --check`：无问题。
- vitest（在 `packages/app` 下跑）：
  - `src/dual-screen/console/approval/`：6 个文件 62 passed（含 `approval-takeover-components.test.tsx`
    20 条、`approval-takeover-integration.test.tsx` 8 条、controller / boundary / model / selector / key-actions）。
  - `src/dual-screen/composer/approval-assembly.test.tsx`：8 passed。
  - `src/dual-screen/console/conversation/bottom-conversation.test.tsx`：通过。
  - 回归抽查：`src/agent-stream`（29 个单测文件、322 条）+ 上面这些，最后一次带
    `src/agent-stream` 的整轮是 36 个文件 387 条全通过。
  - **没跑**：`src/components/question-form-card.browser.test.tsx` 等 5 个 `.browser.` 用例——本机没有
    Playwright 的 chromium（`Executable doesn't exist … chrome-headless-shell`），属于环境缺失，
    与改动无关；该浏览器用例里没有 takeover 相关断言。全量测试按规范没跑。

## 需要真机截图确认的验收项

这一波不编包、不碰设备，下面全部**未验证**：

- 16 / 16b：问题正文完整可读、下面至少露出前两个选项行；卡片上方没有重复 agent 标题；操作条贴在
  输入区上方、按钮文字前有 Ⓑ / Ⓐ；选中一个选项后"下一步"变成不透明的绿色；16b 滚到底能看到"其他…"。
- 26：命令预览可读；Ⓑ 拒绝在左、Ⓐ 允许在右且为绿色。
- 回归：01 / 03 / 14 的输入区与页头位置没有被这次改动影响；卡片进场动画的观感（12dp / 180ms）。
- 需要真机造一个"每次询问"的权限请求；当前无法离屏截图，故 26 也没有用组件测试截图代替
  （本机没有 Playwright 浏览器）。

## 偏离卡片的地方和理由

1. **Ⓐ/Ⓑ 徽标是"传下去的元素"，不是上游直接 import**：规范禁止新增上游对 `@/dual-screen` 的静态
   import，而徽标组件（T-05 的 `KeyHint`）在 `dual-screen/shared/`。所以 `PermissionRequestCard` /
   `QuestionFormCard` 新增一个 `takeoverBadges?: { deny, primary }` 的 `ReactElement` 参数：上游只把它
   交给 `Button` 的 `leftIcon`，元素由 `approval-takeover-card.tsx`（Thor 文件）构造。
2. **选项名/问题正文的字号差 1dp**：卡片要求选项名 `fontSize.lg`(16)、问题正文 `fontSize.content`(15)。
   这两处文字走上游 `MarkdownRenderer`，它没有字号参数（compact 是 14，非 compact 是 15）。takeover 下
   改成非 compact：问题正文 15（符合），选项名 15（比要求少 1dp）。要给 markdown 加字号参数得改上游
   `components/markdown/styles.ts`，超出这张卡的范围，没做。
3. **审批卡的"1/2"位置**：卡片只规定了问答卡的分页行/操作条左侧两种落点。审批卡没有分页行，把
   `1/2` 放在工具名那一行的右端（`approval-takeover-queue-badge` 的 testID 不变，`approval-assembly`
   等既有测试继续通过）。
4. **下屏的"你想如何继续？"提示行去掉了**：F-02/F-03 的正文/操作条结构里没有这句，按钮本身已经说清楚。
   上屏（内联布局）原样保留。
5. **计划类请求在下屏也走同一框架**：卡片没写，但它是"非问答的权限请求"，保持"一套框架"更一致；
   风险是计划卡的展开/收起被放进可滚动正文里（内容仍可滚动）。
6. **审批卡正文保留了 provider 的 `description`**（工具名下面一行 `foregroundMuted`）：卡片只写了
   "工具名 + 参数预览"，但这条说明是 provider 给的操作含义，去掉会丢信息；如要严格照卡片，删一行即可。
7. **消息列表是"不渲染"而不是"高度 0"**（卡片二选一）。
8. **F-03 的提交里多了一行**：`question-form-card.tsx` 里给 F-02 介绍的分页行横向 ScrollView 补了
   `accessibilityRole="tablist"`（原来的 `View` 有），因为跨卡的文件没法按行拆分提交，放在后一个提交里。

## 环境备注（不是代码改动，不入库）

本 worktree 的 `npm run typecheck`（全 workspace）需要每个 workspace 自己的 `node_modules`：已用 junction
指向主工作区的 `packages/*/node_modules`；`packages/cli/node_modules` 只能拷贝（junction 会让 tsc 认成
两份 `commander`，报重复类型）。lefthook 的 pre-commit 会在仓库根跑全 workspace 的 typecheck，缺这些
链接时会因为环境而不是本次改动失败。
