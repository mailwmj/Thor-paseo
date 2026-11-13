# P2-28：审批不切上屏，在下屏对话里处理

2026-11-09。分支 `p2-28-approval-bottom`，基线 `origin/p2-27-bottom-conversation`（`3511ec126`）。任务卡 `docs/thor/specs/P2-28-approval-in-bottom-conversation.md`。

纯 JS 改动。工作区在 `.thor-tmp/p2-28`；未编包、未跑 Gradle/Metro、**未碰设备**、未动主工作区和 `gate-b-fix`。

## 1. 现在的行为

请求到达 → 先关掉下屏的弹层（沿用 `approval-preemption`）→ 下屏打开请求方 agent 的对话页（P2-27 的页面状态）→ 审批卡显示在该页消息列表末尾、输入区上方。上屏一个标签都不动，滚动位置也不动。多个请求按到达顺序排队，卡片标题右侧显示「1/2」这样的序号；提交或拒绝后自动切到下一位请求方的对话页，全部处理完回到进入前那一个下屏页面（原来的标签，或者原来打开着的对话页）。上屏若开着同一个 agent，那张原版卡保持只读，提交只在下屏。

## 2. 删了什么（以及为什么不再需要）

| 删除                                                                                                                                                                                                                                                                                                                                                                                      | 原因                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `console/approval/approval-takeover-navigation.ts`（整个文件，`restoreApprovalTab`）                                                                                                                                                                                                                                                                                                      | 只用于把上屏的标签恢复回基线；上屏现在不导航，没有要恢复的东西                                |
| `approval-takeover-model.ts` 里的上屏导航与恢复：`ApprovalTakeoverBaseline` 的 `topSelection/topTarget/topTabId/topPaneId/navigationStart*/expected*/sawExpectedTop/userMovedTop`、`ApprovalTakeoverSyncInput` 的 `top*` 字段、`restoreTimedOut`、`ApprovalTakeoverEffects.navigateToAgent/restoreTop`、`isOnExpectedTop`、`targetMatchesAgent`、`navigateTargetFor`、`observeNavigation` | 这些字段和函数只为「上屏切到请求方 → 处理完切回来」服务。新逻辑不读上屏，也不写上屏           |
| `approval-takeover-host.tsx` 里的 `selectTopFocusedTab`/`useTopFocusedTab`、`RESTORE_READY_TIMEOUT_MS` + 10s 定时器、「等上屏 ready」「用户导航 revision」的读取与重读                                                                                                                                                                                                                    | 同上：不再有上屏导航，也就没有等待 ready 和超时放弃                                           |
| `ApprovalTakeoverEffects.restoreBottomTab` + 宿主里的 `setBottomTab`                                                                                                                                                                                                                                                                                                                      | 打开对话页不改下屏标签（P2-27 的约定），恢复只需关掉/换回对话页；标签由用户自己决定           |
| `agent-stream/approval-takeover-selection.ts` 的 `userNavigationRevision` / `recordUserNavigation`                                                                                                                                                                                                                                                                                        | 只为「用户动过就不要恢复上屏」存在                                                            |
| `dual-overlays.ts` 的 `recordBottomUserNavigation`，以及它的调用点：`panels/agent-tracks.tsx` 三处、`screens/workspace/workspace-screen.tsx` 两处、`subagents/parent/pill.tsx` 的 `onNavigate` 可选项                                                                                                                                                                                     | 该函数唯一作用就是上面的 revision；`ParentAgentPill` 的 `onNavigate` 本来没有调用方，一并去掉 |
| 只为上述逻辑存在的测试：`approval-takeover-model.test.ts` 的导航/恢复/ready 超时/revision 用例；`approval-assembly.test.tsx` 的「ready gap 恢复」「用户新建/关闭标签后不恢复」「等待 ready 超时」「连续请求保持原工作区」；`approval-takeover-integration.test.tsx` 的 `restoreApprovalTab` 用例                                                                                          | 被测代码已删除                                                                                |

保留并通过的：唯一提交 owner（`permission-request-controller`）、只读身份（`use-bottom-owns-request.ts` / `approval-card-boundary.tsx` / `pending-permission-cards.tsx`）、弹层抢占（`overlays/approval-preemption.tsx`）、到达顺序（`approval-arrival-order.ts`）。

## 3. 改了哪些文件

| 文件                                                                                                                 | 原因                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `console/approval/approval-takeover-model.ts`                                                                        | 重写队列状态机：基线只记「进入前的下屏对话页」，效果只有 `openConversation` / `restore`。当前请求的页面不在屏幕上就再次要求打开（卡片住在页面里）              |
| `console/approval/bottom-approval-store.ts`（新）                                                                    | 队列游走（host）和卡片渲染（对话页）是两棵子树，卡片经这个小 store 传递：`{ item, position, total }`，发布相同值时不通知                                       |
| `console/approval/approval-takeover-host.tsx`                                                                        | 只做控制：订阅 `pendingPermissions` → 同步队列 → 推送当前卡 → 新请求先 `preempt()` → 应用打开/恢复对话页的效果。渲染返回 `null`                                |
| `console/approval/bottom-approval-card.tsx`（新）                                                                    | 页面内卡片：只有当 store 里的当前请求就是这个页面所属的 agent 时才渲染；`usePermissionRequestController(surface:"bottom")` + `useBottomOwnsRequest` + 错误边界 |
| `console/approval/approval-takeover-card.tsx`                                                                        | 从覆盖全屏改为在流式布局里排在消息列表之后（`flexShrink` + 上边框），题卡仍是题面自带滚动、按钮钉在下沿                                                        |
| `console/approval/approval-takeover-selector.ts`                                                                     | `ApprovalQueueItem.workspaceId` 改为必填；没有 workspace 的请求不进队列（没有可承载卡片的对话页，它继续在上屏可答）                                            |
| `console/conversation/bottom-conversation.tsx`                                                                       | 页面末尾渲染 `BottomApprovalCard`（P2-27 的页面本身只改这一处）                                                                                                |
| `console/console-shell.tsx`                                                                                          | 只改了那行注释（host 不再覆盖内容）                                                                                                                            |
| `agent-stream/approval-takeover-selection.ts`                                                                        | 去掉 revision，只留只读身份                                                                                                                                    |
| `dual-overlays.ts`、`panels/agent-tracks.tsx`、`screens/workspace/workspace-screen.tsx`、`subagents/parent/pill.tsx` | 删掉只服务于 revision 的薄接入（见第 2 节）                                                                                                                    |

上游文件只做删除式薄接入，没有新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件未动；未展开或读取 unistyles 的 `StyleSheet` 常量；开关关闭时 `ConsoleShell`/host 都不挂载，行为和上游一致。

## 4. 测试（逐文件 `npx vitest run <file>`，全部通过）

| 测试文件                                                                         | 项数 | 覆盖的业务意图                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approval-takeover-model.test.ts`                                                | 14   | 到达顺序跨主机保持（沿用）；选择器忽略无关 agent 更新、跳过没有 workspace 的请求；请求到达只开请求方对话页、基线记进入前的页面；同时到达的第二条不抢当前卡；处理后切到下一请求方；最后一条处理完恢复基线（标签与对话页两种）；下屏离开页面会被拉回；效果应用分别调用打开/关闭 |
| `approval-takeover-integration.test.tsx`（重写）                                 | 6    | 到达后上屏工作区与焦点标签不变、下屏打开请求方对话页且卡在页面内；「1/2」序号、处理完自动切下一位、全部处理完回到原标签；回到进入前打开着的对话页；上屏同一 agent 的卡只读、只有下屏能提交（真实提交一次）；background agent 只在上屏可答；双屏关闭时上屏可答且不开对话页     |
| `approval-assembly.test.tsx`（重写）                                             | 4    | 真实下屏组装（provider + composer）：连续两个请求各自的页面与序号、全部处理完回到原标签、composer 跟随对话页；题卡挂在对话页内且可选项可选；到达时先取消下屏确认弹窗再开页面；到达时关掉已打开的 model sheet                                                                  |
| `approval-takeover-components.test.tsx`                                          | 14   | 卡片本身（沿用）：单个可提交卡、题卡布局与草稿共享；把「覆盖内容区」的用例改成「排在消息列表之后、可收缩」                                                                                                                                                                    |
| `approval-takeover-controller.test.tsx`                                          | 9    | 唯一提交 owner（未改，重跑确认）：in-flight 共享、失败重试、身份转移后拒绝旧回调                                                                                                                                                                                              |
| `approval-card-boundary.test.tsx`                                                | 2    | 下屏卡渲染失败时上屏仍可答（未改，重跑确认）                                                                                                                                                                                                                                  |
| `console-shell.test.tsx` + `console-tab-store.test.ts`                           | 25   | 下屏 shell 与标签状态未受本卡影响（重跑确认）                                                                                                                                                                                                                                 |
| `console/conversation/*`（4 个）                                                 | 19   | P2-27 对话页回归（页面、打开动作、模型、闪烁）                                                                                                                                                                                                                                |
| `composer/*`（bottom-composer、assembly、surface-measure、target）               | 23   | 双屏组装回归（重跑确认）                                                                                                                                                                                                                                                      |
| `panels/agent-tracks.diff-pill.test.tsx`、`agent-tracks.layout-compact.test.tsx` | 5    | 删掉 revision 断言后仍覆盖「下屏 pill 切到 Git 页、上屏打开 Changes」                                                                                                                                                                                                         |
| `dual-overlays.test.ts`                                                          | 3    | 开关关闭时不加载任何 `src/dual-screen/` 模块（`recordBottomUserNavigation` 断言改成身份仍为空）                                                                                                                                                                               |

`npx tsgo --noEmit`（`packages/app`）：通过。改动文件跑 `npx oxlint`：0 warning 0 error。`npx oxfmt` 已跑。`git diff --check`：干净。

## 5. 没做 / 有疑问的地方

1. **卡片的实际排版没有上真机**。从「绝对定位覆盖整屏」改成「对话页里的流式块（`flexShrink: 1` + 上边框）」，题卡的内部滚动靠父容器有界高度；jsdom 里只验证了「不是绝对定位、可以收缩」。真机上要看：工具类卡很高时会不会把消息列表挤没、题卡能否滚动且 Submit 不越界。建议和 P2-27 一起上真机时一并看。
2. **审批期间对话页的「‹ 返回」与「↑ 上屏打开」**：返回会立刻被同步逻辑拉回请求方的对话页（卡片住在页面里，不能让页面被关掉）；「上屏打开」是用户主动导航，上屏会跟着走，然后页面重开。这两条是有意的取舍，没做成完全自由。
3. **审批期间用户切下屏标签**：标签会被 `setActiveTab` 清掉对话页，下一次同步会把请求方的对话页重新打开（同上，卡片必须可达）。处理完全部请求时只会恢复对话页的状态，不会把标签改回进入前的那个（标签本来就是用户自己选的）。
4. **没有 workspace 的请求不进下屏接管**（`workspaceId` 缺失，比如 agent 还没进 store）。这类请求继续在上屏可答，但下屏看不到它——和 P2-27「没有 workspace 就不开对话页」一致。
5. **渲染顺序**：host 在 effect 里推送当前卡，卡片随下一帧渲染；只读身份也是卡片挂载后的 effect 发布，两者同一阶段完成，用户看不到「上屏还能点」的窗口（测试里到达后立即断言上屏无按钮）。
6. **`.thor-tmp/p2-28` 里的 `node_modules` 与 `packages/app/node_modules` 需要指向主工作区同名目录才能跑 vitest**（P2-27 worktree 也是这么做的）。本卡用 junction 补上，未入库。
