# 关口 A 第二批修复结果报告：B1 审批（下屏审批卡展示与上屏只读不变式）

## 1. 根因分析

- **文件与行号**：
  1. `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:137-147` 与 `:156-163`（修复前基线）：Host 的 `useEffect` 在监听到 pending 请求后即同步调用 `useApprovalTakeoverSelection.getState().setIdentity(...)`。该调用发生于下屏卡片实际渲染/挂载（commit）之前。
  2. `packages/app/src/agent-stream/pending-permission-cards.tsx:26`：上屏会话通过 `readOnly={active && identity === permissionIdentity(serverId, permission.key)}` 响应 `identity`。当 Host 提前发布 `identity` 时，上屏立即被置为只读。
  3. `packages/app/src/agent-stream/permission-request-controller.ts:103-111`：`submit` 提交门禁判定 `surface === "bottom" ? bottomOwns : !bottomOwns`，`identity` 发布后直接禁用了上屏的提交能力。
  4. `packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx:58-69` 与 `packages/app/src/components/question-form-card.tsx:675-730`（修复前基线）：审批卡缺乏错误隔离边界（Error Boundary），且问答表单被放入整屏外层 `ScrollView` 中；在下屏 538×468dp 的紧凑视口下，Submit 提交按钮被挤出可视区下方；若子树发生渲染异常或挂载迟滞，整个卡片无法展示，而上屏已成只读，导致两屏无人可处理。
- **证据文件**：
  - `thor-results/GATE-A/evidence/run3/A8-question-bottom.png`：下屏停留在工作区/文件列表标签，审批卡未正常展示。
  - `thor-results/GATE-A/evidence/run3/A8-question-top.png` 与 `A8-question-radio-tap-no-effect-top.png`：上屏切换到对应 agent 会话，问答表单选项点击无响应（只读），Submit 按钮在视口外。
  - `thor-results/GATE-A/evidence/run3/logcat-dual-timeline.txt`：双屏生命周期在问答到达前后正常保持，但下屏无卡片抢占提交。
  - `thor-results/GATE-A/evidence/A4-ime-data-r3.txt`：下屏 surface 尺寸 537.7×468.3dp，证明布局必须适配有限纵向空间。
  - `thor-results/GATE-A/SUMMARY.md`：记录 A8 问答表单在真机第三轮出现的阻断现象。

## 2. 修改方案

1. **确立所有权不变式（只有下屏挂载后上屏才只读）**：
   - 新建 `packages/app/src/dual-screen/console/approval/use-bottom-owns-request.ts:15-26`：提供 `useBottomOwnsRequest(serverId, key)` Hook，仅在 `<CurrentApproval>` 组件实际渲染并 commit 后的 `useEffect` 中发布 `identity`；组件卸载时将属于本卡片的 `identity` 恢复为 `null`。
   - 修改 `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:143-152` 与 `:171-173`：移除 Host 在 `syncApprovalTakeover` 时的过早 `setIdentity`，以及基于 `selectedIdentity` 的同步渲染门禁；将所有权发布完全交由下屏卡片生命周期决定。
2. **下屏卡片错误隔离边界**：
   - 新建 `packages/app/src/dual-screen/console/approval/approval-card-boundary.tsx:9-24`：提供 `ApprovalCardBoundary` 类错误边界组件。包裹于 `approval-takeover-host.tsx:149-151` 的 `<CurrentApproval>` 外部。
   - 当下屏卡片由于数据异常或组件错误崩溃时，边界捕获错误并安全降级为 `null`；由于子树未成功 commit，`useBottomOwnsRequest` 不会执行，`identity` 保持 `null`，上屏卡片保持 `readOnly=false`，用户仍能在上屏正常交互并提交。
3. **问答表单视口与滚动布局固定**：
   - 修改 `packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx:47-56`：对 `request.kind === "question"` 采用固定高度卡片容器（`styles.pinned` 与 `styles.pinnedCard`），脱离外层滚动。
   - 修改 `packages/app/src/components/question-form-card.tsx:331-343` 与 `:706-763`：在 `layout === "takeover"` 时引入 `QuestionContentScroll`（`testID="question-form-scroll"`，`flex: 1, minHeight: 0`），仅问题与选项区域可纵向滚动；Submit 与 Dismiss 按钮固定在下方（`styles.actionsContainerDesktop` 双列，各占 40% 并排），无论问题或选项多少，提交按钮永远处于下屏 468dp 视口内。
   - 普通允许/拒绝类请求继续保留 `ApprovalTakeoverCard` 的整屏 `ScrollView`（`:58-69`），内容超高时整体滚动，按钮双列显示。

## 3. 测试验证

所有测试均在 `packages/app` 目录下按单文件逐一执行（`cd packages/app && npx vitest run <file> --bail=1`）：

1. `src/dual-screen/console/approval/approval-card-boundary.test.tsx`（2/2 通过）：
   - 验证下屏卡片渲染抛出异常时，错误边界隔离下屏崩溃，`identity` 不被发布；
   - 验证核心不变式：卡片未挂载或挂载失败时，上屏 `PendingPermissionCards` 保持可作答（Submit 按钮存在，选项可点击选择）；卡片成功挂载后，上屏即刻变为只读（Submit 按钮隐藏）；下屏卡片卸载后，上屏立即恢复可作答。
2. `src/dual-screen/console/approval/approval-takeover-components.test.tsx`（13/13 通过）：
   - 验证问答请求在下屏的单选、输入自定义 "Other" 内容及提交完整流程（调用 `controller.respond`）；
   - 验证问答操作按钮固定于可滚动问题主体下方（`question-form-scroll` 内不包含 Submit 按钮，Submit 在下屏视口底栏）；
   - 验证普通权限请求的 Allow 和 Deny 按钮均正确分发至单一 controller。
3. `src/dual-screen/composer/approval-assembly.test.tsx`（10/10 通过）：
   - 真实 `BottomComposerScreen` 完整组装测试，复现并验证问答类请求（`pi ask_user_question`）在下屏正常渲染 `question-form-card`、选项可点选、Submit 按钮处于 DOM 中；
   - 现有审批接管测试全量保持通过：恢复时比对目标、等待 ready 空档、新请求中断恢复、超时放弃、抢占并清理下屏弹层（模型 Sheet / 确认弹窗）、连续审批切换。
4. 其它关联测试验证：
   - `src/dual-screen/console/approval/approval-takeover-controller.test.tsx`（9/9 通过）
   - `src/dual-screen/console/approval/approval-takeover-integration.test.tsx`（7/7 通过）
   - `src/dual-screen/console/approval/approval-takeover-model.test.ts`（20/20 通过）
   - `src/components/question-form-card-core.test.ts`（7/7 通过）
   - `src/dual-overlays.test.ts`（3/3 通过）

## 4. 规范与合规检查

- 仓库根目录 `npm run typecheck`：通过（全部 workspace 退出码 0，包含 generated validator 编译与 app typecheck）。
- 改动文件 `npm run lint -- <files>`：通过（0 warnings, 0 errors）。
- 改动文件 `npm run format:files -- <files>`：格式化完成并通过。
- `git diff --check`：通过，无多余空白字符或 CRLF。
- 上游文件检查：唯一修改的上游业务文件 `packages/app/src/components/question-form-card.tsx:704` 包含 `// THOR(approval-takeover):` 标注，零新增任何 `@/dual-screen` 的静态 import。

## 5. 真机验证清单

家里真机（Android 双屏环境）直接按以下步骤验证：

1. **问答表单下屏抢占与可操作性验证（A8 对应项）**：
   - 在上屏处于任一工作区或会话、下屏处于"文件"或"工作区"标签时，触发一个 pi agent 的问答请求（`ask_user_question`，如含 2 个以上选项并允许 Other 输入）。
   - **预期**：
     - 上屏自动切到该 agent 的聊天会话；上屏会话内的问答卡片呈现只读状态（选项变灰/不可点击，底部无 Submit/Dismiss 按钮）。
     - 下屏立即弹出审批卡覆盖层，卡片顶部显示项目与 agent 标题。
     - 下屏表单中各选项能够正常触摸选中（单选框圆点点亮）；点击 Other 输入框可弹出键盘输入自定义答案。
     - Submit 按钮与 Dismiss 按钮完整展示在下屏下部可视区内（不会被推到屏幕下方看不见）。
     - 若问题文本较长或选项较多，手指拖动问题区域可正常纵向滚动，底部的 Submit/Dismiss 按钮始终固定在可视区内。
     - 点击 Submit 提交后，下屏审批卡消失，下屏恢复至抢占前的标签，上屏只读状态解除并展示提交结果。
2. **普通工具权限请求验证（Allow/Deny 类）**：
   - 触发一个命令执行或工具审批请求（含 Allow / Deny 操作）。
   - **预期**：
     - 下屏弹出审批卡，显示操作工具详情及 Allow / Deny 按钮。
     - 点击 Allow，agent 继续执行，卡片平滑关闭；点击 Deny，请求被拒绝。
     - 内容超长时卡片整体可平滑上下滑动，按钮在滑动中可点击。
3. **不变式容灾验证（下屏未挂载/异常时上屏保持可用）**：
   - 在双屏已开启时，关闭下屏开关或息屏使得下屏暂停；
   - 触发审批请求，此时上屏切到该会话，上屏卡片**不得**成为只读，依然可以直接在上屏点击选项并提交；
   - 打开下屏，下屏卡片挂载后接管，上屏才转为只读。
4. **弹层清理与恢复验证**：
   - 下屏打开模型选择器、思考档位或确认弹窗时，到达审批请求；
   - **预期**：下屏已打开的 sheet 自动收起，审批卡优先展示；审批处理完成后，不会误重新打开旧弹窗。
