# P2-12：审批抢占下屏 结果报告

2026-11-09。分支 `p2-12-approval-takeover`（基于 `origin/thor` + `origin/main`）。任务卡：`docs/thor/specs/P2-12-approval-takeover.md`；做法依据：`docs/thor/design/P2-reuse-map.md` §4.5。

## 1. 结果概览

- 有待处理审批时，下屏内容区被审批卡覆盖：显示 `项目 · agent`、原版请求内容和 provider 返回的全部 action；上屏通过 `navigateToAgent` 切到对应会话。
- 双屏时上屏会话里的同一张卡只读，不注册 mutation；下屏的当前请求是唯一可提交实例。
- 多条请求按到达顺序排队，当前请求未处理完不会被后来的请求顶掉；当前请求被别处处理掉时会自动前进。
- 处理完最后一个请求后恢复抢占前的上屏标签和下屏标签；如果用户期间自己切过，则尊重用户选择，不强行恢复。
- QuestionFormCard 的本地答案按请求 key 保留，切换请求/容器后仍在；只在响应成功后清除。
- 响应失败时保留请求并显示错误，可直接重试；成功后卡片随请求状态消失（首页提醒条同源，也会消失）。

## 2. 唯一 owner 与上屏只读

- **唯一可提交 owner**：`packages/app/src/agent-stream/permission-request-controller.ts:49` 的 `usePermissionRequestController`。`useMutation`、`isResponding`、`respondingActionId`、错误状态都在这里；`:79` 的 `isSubmittingRef` 在同一 tick 内挡住第二次提交，`:89` 与 `:111` 检查该 ref 和 `isResponding`。响应成功后 `:99` 清掉问题表单草稿，失败时 `:102` 复位 ref 允许重试。
- **下屏创建 controller**：`packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:172`，每个当前请求只创建一个 controller，并传给 `ApprovalTakeoverCard`。
- **上屏只读**：`packages/app/src/agent-stream/view.tsx:1001` 读取 `useIsThorDualActive()`，`:1008` 把它作为 `readOnly` 传进待审批节点；`:144` 再传给 `PermissionRequestCard`。
- **卡片选择分支**：`packages/app/src/agent-stream/permission-request-card.tsx:104` 的 `PermissionRequestCard` 在 `readOnly` 且没有 controller 时渲染只读 body（`:107-113`），有 controller 时渲染受控 body（`:116`），单屏时才走 `OwnedPermissionRequestCard`（`:119`、`:122-131`）自行创建 controller。只读分支不安装 mutation。
- **下屏挂载点**：`packages/app/src/dual-screen/console/console-shell.tsx:71` 的 `ApprovalTakeoverHost`，位于 `contentArea` 内、标签栏之外；有请求时用 `absoluteFill` 覆盖当前标签内容，处理完自动消失。

## 3. 上游改动与“单屏行为不变”

| 文件                                                          | 改动                                                                                                   | 单屏/开关关闭时                                                                                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/src/agent-stream/view.tsx`                      | 从原文件抽出 `PermissionRequestCard` 及卡片样式；待审批节点接受 `readOnly`；接入 `useIsThorDualActive` | `useIsThorDualActive()` 在 `EXPO_PUBLIC_THOR_DUAL !== "1"` 或非双屏时返回 false，`readOnly` 为 false，卡片走原有 `OwnedPermissionRequestCard` 路径，调用方与行为不变 |
| `packages/app/src/components/question-form-card.tsx`          | 新增可选 `readOnly`；按请求 key 读写草稿；只读时禁用选项、导航、输入并隐藏提交/拒绝按钮                | 所有既有调用方不传 `readOnly`，默认 false；草稿 key 就是请求 key，单屏下等价于原来的本地 state                                                                       |
| `packages/app/src/dual-screen/console/console-shell.tsx`      | 在内容区末尾挂 `ApprovalTakeoverHost`                                                                  | 单屏不挂载下屏 root，宿主不存在；双屏无请求时返回 null                                                                                                               |
| `packages/app/src/dual-screen/console/console-shell.test.tsx` | 测试 mock 补 `initReactI18next`                                                                        | 仅测试装配，不影响产品行为                                                                                                                                           |

新增文件均在 Thor 范围：`agent-stream/permission-request-card.tsx`、`agent-stream/permission-request-controller.ts`、`components/question-form-card-draft-cache.ts`、`dual-screen/console/approval/*`。没有修改 `packages/app/modules/`、`dual-screen-store.ts`、`dual-screen/shared/`、`docs/thor/design/P2-reuse-map.md`。

### 半成品的取舍

保留：

- `PermissionRequestCard` / `QuestionFormCard` 的 `readOnly` 方向；
- 问题表单答案缓存的方向；
- 队列“当前请求不被顶掉”、baseline 记录与恢复、用户中途切换不恢复的测试意图。

改写：

- mutation 从卡片内抽到 `usePermissionRequestController`，卡片只保留展示；双屏时上屏不创建 mutation，下屏 controller 是唯一实例。
- 卡片从 `agent-stream/view.tsx` 抽到独立文件，便于测试和复用；按钮改用 `PressHighlight`，满足 `paseo/no-raw-pressable`。
- 模型改为纯 reducer：`syncApprovalTakeover`（`approval-takeover-model.ts:142`）返回新 state + effects；effect 由宿主执行（`approval-takeover-host.tsx:132`）。
- 草稿不再在点击提交时清除，改为响应成功后才清除，失败重试不会丢答案。
- 修正半成品的 `Alert variant="danger"` 为仓库支持的 `"error"`。

丢弃：

- 不存在的 `approval-takeover-view` / `approval-takeover-store` 引用及其测试写法；
- 测试中 `options: ["A","B"]` 这类无法被 `parseQuestionFormQuestions` 解析的形状；
- 对 `dual-screen/shared/visible-workspace.ts` 追加 `activeTarget`/`activeTabId` 的改动（发布方并未提供这些字段，已回退；上屏当前标签改为从 workspace layout store 只读派生）。

## 4. 测试

执行（只跑改过的测试文件，输出写入 `/tmp` 后读取）：

```bash
cd packages/app
npx vitest run src/dual-screen/console/approval --bail=1
```

结果：**3 个测试文件、20 个测试全部通过**。

- `approval-takeover-components.test.tsx`（6）
  - 上屏只读卡没有可提交 action；
  - 上下屏同时渲染同一请求时，全文档只有一份可提交 action；
  - 卡片的 action 原样交给唯一 controller；
  - 单屏时卡片自己拥有动作并提交；
  - 问题答案在容器切换/重挂载后保留；
  - 上屏只读卡不能改答案。
- `approval-takeover-controller.test.tsx`（5）
  - 同一 tick 连点两次只调用一次 `respondToPermissionAndWait`；
  - 失败后保留请求并可重试；
  - 提交 provider 的真实 action id，不硬编码 allow/deny；
  - 失败时给出问题表单的本地化错误；
  - client 不可用时进入错误态。
- `approval-takeover-model.test.ts`（9）
  - 只读 `pendingPermissions`，过滤已归档/后台 agent，保持到达顺序；
  - 后续请求不顶掉当前请求；
  - 处理后恢复上下屏原标签；
  - 用户切过下屏标签 / 上屏标签时不强行恢复；
  - 用户移动上屏后不再把下一请求拉过去；
  - 请求被别处处理时前进到下一条；
  - 跨工作区恢复。

另外回归了 `src/dual-screen/console/console-shell.test.tsx`，11 个测试通过（宿主在无请求时不影响控制台）。

## 5. 门禁

- `npm run typecheck`：通过（全仓库 0 错误）。
- `npm run lint -- <本卡改过的 13 个文件>`：通过（0 warning，0 error）。
- `npm run format:files -- <本卡改过的 13 个文件>`：通过。
- 未运行 Gradle/APK 编译、Metro、模拟器、dev daemon，也未运行整套测试。

## 6. 真机验证清单（本机未执行）

1. agent 请求权限时，下屏内容区被审批卡覆盖，上屏切到该 agent 会话。
2. 点“允许”后 agent 继续，下屏回到抢占前的标签，上屏回到抢占前的标签。
3. 点“拒绝”同样恢复。
4. 多 action（非 accept/reject）逐个显示并可提交；Plan 的允许/拒绝 footer 正常。
5. QuestionFormCard 可选项、填写 Other、翻页、提交/拒绝都可用；切到另一条请求再回来答案还在。
6. 同一按钮连点不会重复提交。
7. 响应失败时错误可见，重试可继续；成功后卡片与首页提醒条一起消失。
8. 两条以上请求按到达顺序出现，当前请求不会被后来的请求顶掉。
9. 审批期间用户自己切下屏标签或上屏标签，处理完后停在用户选择的位置。
