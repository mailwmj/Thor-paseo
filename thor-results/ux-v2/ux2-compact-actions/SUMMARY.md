# UX-v2 紧凑操作条 + 卡片在场时单行输入区

分支 `ux2-compact-actions`，基线 `origin/ux-v2`（`94c87378d`）。两个提交，另加本文件的提交：

| 内容                     | 提交        |
| ------------------------ | ----------- |
| 紧凑操作条（44/32/靠右） | `c3ac026a6` |
| 卡片在场时输入区单行     | `9346c1b9d` |

没有编包、没有碰设备、没有动 daemon 或 daemon 配置、没有跑 onboarding。所有"要看真机"的验收项
见第 3 节，**都没有在真机上跑过**。

## 0. 检查与证据

- `npm run typecheck`（仓库根，全部 workspace，即 pre-commit 跑的那条）：通过。
- `npx oxfmt --check` / `npx oxlint`（本次改动的 21 个文件）：正确格式、0 warnings、0 errors。
- `git diff --check`：干净。
- 跑过的测试（`--project=unit`，全部通过）：
  - `src/dual-screen` + `src/composer`：101 文件 / 843 条。
  - `src/panels` + `src/composer/recall.test.ts`：15 文件 / 69 条（`Composer` 加了新开关，重跑确认没回归）。
  - `src/components/question-form-card-core.test.ts`：7 条。
- 新增/更新的测试：
  - `dual-screen/shared/thor-ui.test.ts`：常量值 44/32，导出关系改为"按钮 + 上下各 6"。
  - `dual-screen/console/console-git-tab.test.tsx`：操作条 44dp、`justifyContent: flex-end`、按钮无
    `flexGrow`、`minWidth: 72px`。
  - `dual-screen/console/approval/approval-takeover-components.test.tsx`：审批卡和问答卡操作条的高度、
    内边距、右对齐、按钮尺寸与"不再等分一行"。
  - `dual-screen/console/approval/approval-question-focus.test.tsx`：按新布局改写两个按钮的 rect
    （右对齐、宽度不同），仍断言 ↓ 从最后一个选项落到 Ⓐ。
  - `dual-screen/focus/focus-geometry.test.ts`：同一行内 preferred 优先，包括"更靠右、代价更大"的情况；
    不同行的 preferred 仍然不抢近的那个。
  - `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`：三行提交确认的 sheet 高度 221 → 200。
  - `dual-screen/composer/bottom-composer.test.tsx`（新用例）：卡片在场时轨道栏不渲染、dock 拿到
    `singleLine`、命令仍写进同一个编辑器；卡片消失后恢复。
  - `composer/input/presentation.test.tsx`（新文件）：`singleLine` 时不画工具行和附件槽，Send 在框内。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright chromium；`question-form-card.browser.test.tsx` /
  `retained-chat-content.browser.test.tsx` 建议在能跑浏览器的机器上补跑）。

## 1. 紧凑操作条

**做了什么**

- `dual-screen/shared/thor-ui.ts`：`actionBarHeight` 64 → 44，`actionButtonHeight` 48 → 32。
- 四处操作条统一：按钮高 32、左右内边距 12、最小宽 72、间距 8、右对齐、上边 1px `border` 保留。
  - 问答卡（`components/question-form-card.tsx`，`takeover` 布局）
  - 审批卡（`agent-stream/permission-request-card.tsx`，`takeover` 布局；≥3 个选项的换行规则保留，
    一行 44dp，第二行再加 40dp）
  - 提交/推送确认（`dual-screen/overlays/bottom-confirm-dialog-host.tsx`，`ACTION_BAR_HEIGHT` 直接用
    `THOR_BOTTOM.actionBarHeight`，sheet 高度 221 → 200）
  - Git 页（`dual-screen/console/console-git-tab.tsx`）
- 左按钮（关闭/取消/拒绝）改用 `ghost`（`Button` 里视觉权重最低的变体），右按钮保持 `default`（accent）。
  Git 页最左的"拉取"不是关闭类按钮，仍按 S-06 用 `secondary`。
- 只有一个问题、没有分页行时，"1/2"仍在操作条最左：徽标加 `marginRight: "auto"`，按钮靠右。
- 焦点环仍按元素实测 rect 画（`ThorFocusRing` 一行没改），`shape="pill"` 保留；44dp 条里 32dp 按钮
  上下各 6dp，环的 2dp 间隙 + 2dp 线宽正好放得下。
- 按钮不再等分一行后，Ⓐ 比 Ⓑ 更靠右，旧的"等代价才看 preferred"规则会让 ↓ 落到 Ⓑ。`pickInDirection`
  改为：**同一轴向距离（同一行）内 preferred 优先**，不同行仍按代价比较。`focus-store.test.ts` 的
  R1-03 用例在新规则下行为不变。

**改了的文件**

- `packages/app/src/dual-screen/shared/thor-ui.ts`（+ `thor-ui.test.ts`）
- `packages/app/src/components/question-form-card.tsx`
- `packages/app/src/agent-stream/permission-request-card.tsx`
- `packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.tsx`（+ 测试）
- `packages/app/src/dual-screen/console/console-git-tab.tsx`（+ 测试）
- `packages/app/src/dual-screen/focus/focus-geometry.ts`（+ 测试）、`components/ui/focus-slot.ts`（注释）
- `packages/app/src/dual-screen/console/approval/approval-takeover-components.test.tsx`、
  `approval-question-focus.test.tsx`

**偏离说明**

1. 两个上游文件（`question-form-card.tsx`、`permission-request-card.tsx`）里的 44/32/72/6 是字面量，
   带 `// THOR(compact-actions): …` 注释——规范不允许上游对 `@/dual-screen` 新增静态 import，和
   F-02/F-03 已有的写法一致。Thor 自己的两个文件读 `THOR_BOTTOM`。
2. 没有给 `THOR_BOTTOM` 加新常量（`actionButtonMinWidth` 之类）：本次只要求改那两个常量，`72`
   在四处各写一次并有注释。
3. 焦点几何的改动见上（第 1 节末尾）。不改这一处，R1-03 的 27f 验收会回归。
4. 左按钮换 `ghost` 后没有底色，只剩焦点高亮；这是"最轻样式"的代价，需真机看是否够清楚。

## 2. 卡片在场时输入区收成单行

**做了什么**

- `dual-screen/console/approval/bottom-approval-store.ts`：加 `useRequestCardShowing()`（问答卡和
  审批卡都走这个 store）。
- `dual-screen/composer/bottom-composer.tsx`：卡片在场时轨道栏不渲染，`ActiveAgentComposer` 收到
  `singleLine`。
- `panels/agent-panel.tsx` → `composer/index.tsx` → `composer/input/input.tsx` →
  `composer/input/presentation.tsx`：一条 `singleLine` 开关。
  - 不画工具行（"+"、模型/思考胶囊、上下文、麦克风、发送圆所在的那一行）。
  - 输入框固定 52dp、一行，发送圆放在框内右侧（与 R1-12 终端单行输入框同一做法），框内左右内边距
    12/8、上下 0。
  - 同一个编辑器：草稿、`textSource`、提交流程都不变；键盘弹起照常。
- 卡片处理完、没有卡片时恢复原样（轨道栏 + 完整工具行）。

**改了的文件**

- `packages/app/src/dual-screen/composer/bottom-composer.tsx`（+ 测试）
- `packages/app/src/dual-screen/console/approval/bottom-approval-store.ts`
- `packages/app/src/panels/agent-panel.tsx`
- `packages/app/src/composer/index.tsx`、`composer/input/input.tsx`、`composer/input/presentation.tsx`
- `packages/app/src/composer/input/presentation.test.tsx`（新）

**偏离说明 / 待真机确认**

1. 输入框沿用聊天 composer 自己的圆角（同心于发送圆），没有改成终端输入框的 8dp 圆角；两者都是
   52dp + 框内发送圆，视觉上要不要完全对齐需要真机看。
2. 只对 agent 的 dock 生效。卡片出现时 takeover 会把下屏切到该 agent 的对话页，dock 目标必然是
   agent；draft/终端不会同时有卡片。
3. 提交/推送确认 sheet 不算"卡片"，不触发单行。按本次要求只写了问答卡、审批卡。
4. 工具行里的"停止/中断"按钮也一起收起了（它属于工具行）。卡片在场时停止 agent 仍可以从上屏做。

## 3. 要靠真机截图确认的

- 操作条：44dp、按钮 32dp、右对齐、间距 8、按钮宽度随文字、最小 72；三个卡片和 Git 页各一张。
- 问答卡/审批卡的 Ⓑ 用 `ghost` 后是否够清楚；Ⓐ 仍是 accent。
- 只有一个问题的问答卡："1/2"在操作条最左、按钮在最右。
- 审批卡 3 个以上选项时两行、每行右对齐、不截断文字。
- 焦点环（27b/27d/27f）：环仍紧贴按钮、是胶囊形、没有被操作条或页头裁到；↓ 从最后一个选项落到 Ⓐ。
- 卡片在场时：轨道栏和工具行消失、输入框一行且可输入、发送圆在框内、键盘弹起后卡片仍完整可见。
- 卡片消失后输入区恢复，草稿还在。

## 4. 环境备注

worktree 里除了根和 `packages/app` 的 `node_modules`，其余 workspace（`packages/cli`、`server` 等）
也需要指向主工作区的 junction，否则根 `npm run typecheck` 会因两套 `commander`/`chalk` 类型失败
（与本分支改动无关）。这些链接不入库。
