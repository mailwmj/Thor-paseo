# P2-12：审批抢占下屏 结果报告

分支 `p2-12-approval-takeover`（上一轮基线 `d40a4241b`，本轮收尾提交 `d6a068086`）。任务卡：`docs/thor/specs/P2-12-approval-takeover.md`；做法依据：`docs/thor/design/P2-reuse-map.md` §4.5；核对报告：`/tmp/thor-checks/P2-12-check.md`。

## 1. 结果概览

- 有待处理审批时，下屏内容区被审批卡覆盖：显示 `项目 · agent`、原版请求内容和 provider 返回的全部 action；上屏通过 `navigateToAgent` 切到对应会话。
- 提交归属按请求身份（`serverId + 请求 key`）跨屏共享：上下屏观察同一份 `isResponding` / 响应错误，切换屏幕只转移展示权，不重建并发锁。
- 只有下屏实际接管的那条请求在上屏只读；被过滤（后台/归档 agent）或排队的请求仍只有上屏一个可提交入口。
- 问答草稿按请求身份共享，同一时刻只有可编辑的那一屏写入；请求消失时清理。
- 多条请求按客户端首次观察到的到达顺序排队，当前请求不被顶掉；处理完恢复上下屏原先的 tab（按 `tabId` + `paneId`），用户中途自己切过则不恢复。
- 响应失败保留请求和答案，可重试；成功后卡片消失，首页提醒条同源消失。
- 下屏不 active 时抢占副作用（导航/恢复）停止。

## 2. 核对报告 1–9 的处置

| #   | 结论 | 提交                                            | 改动                                                                                                                                                                                                                                                                                                      | 测试                                                                                              |
| --- | ---- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | 完成 | `2db80f36b` `7b77f5e4a`                         | `permission-request-controller.ts:31` 按身份共享响应状态；`approval-takeover-host.tsx:92-109` 按 `active` 门控副作用；`console-shell.tsx:72` 传 `useDualActive()`                                                                                                                                         | `approval-takeover-controller.test.tsx:139`、`approval-takeover-integration.test.tsx:137`、`:328` |
| 2   | 完成 | `fe551cce1`                                     | `pending-permission-cards.tsx:26` 只对下屏当前请求只读；`approval-takeover-host.tsx:102-106` 只登记当前请求身份                                                                                                                                                                                           | `approval-takeover-components.test.tsx:146`、`:155`；`integration:196`、`:206`                    |
| 3   | 完成 | `2b5aa7350` `a5b1ec84a` `2db80f36b` `68352d2db` | `question-form-card.tsx:394-443` 共享草稿、`:408` 只读时拒写；`question-form-card-draft-cache.ts:8-33`；`permission-request-controller.ts:137-149` 请求消失时清理                                                                                                                                         | `components:317`、`:338`、`:382`；`integration:267`；`controller:174`                             |
| 4   | 完成 | `5c261b8f5`                                     | `approval-takeover-model.ts:222-232` 导航版本比对、`:272-281` 基线定位、`:170-175` 恢复带 `tabId`/`paneId`；`workspace-screen.tsx:1655`、`:1664` 记录用户导航；`approval-takeover-navigation.ts:6-18` 按 pane 内 tab 恢复，原 tab 已关闭时不强行切                                                        | `model:330`、`:414`、`:422`；`integration:306`、`:328`、`:395`                                    |
| 5   | 完成 | `a5b1ec84a` `68352d2db`                         | `permission-request-controller.ts:39` 身份含 `serverId`；`approval-takeover-model.ts:45`、`:72` 队列同身份；`approval-arrival-order.ts:12-22` 客户端首次观察序号（同快照按 `serverId` 再按 map 顺序）；`approval-takeover-selector.ts:54-57` 按序号排序                                                   | `model:207`、`:240`；`integration:206`                                                            |
| 6   | 完成 | `b2d058a03`                                     | `approval-takeover-selector.ts:11-29` 只取请求、agent 标题、`workspaceId`、项目名；宿主用 `useShallow` 订阅扁平字段（`approval-takeover-host.tsx:50-57`）                                                                                                                                                 | `model:263`（无关 agent 流更新后 selector 浅比较不变）                                            |
| 7   | 完成 | `cc64adf8b`                                     | `permission-request-card.tsx:102`、`:224`、`:271`、`:397-401` 通过 `layout="takeover"` 得到两列动作（`minHeight` 48dp、`flexBasis 40%`）；`question-form-card.tsx:54`、`:601`、`:620`、`:886-890` 同样处理；动作间距 `permission-request-card.tsx:379` 为 8dp；卡内容居中 `approval-takeover-card.tsx:65` | `components:185`、`:210`、`:229`                                                                  |
| 8   | 完成 | `7b77f5e4a`                                     | 新增 `approval-takeover-integration.test.tsx`：真实 `ConsoleShell` + `Upper`（`PendingPermissionCards`）+ 真实 `useSessionStore` / `useDualScreenStore` 开关，覆盖 1–6 回归、单屏经真实开关、成功后提醒条消失                                                                                             | 见第 5 节：integration 7 个测试                                                                   |
| 9   | 完成 | `749fb68be`                                     | 只读卡不再渲染 “Permission Required” 页脚（`permission-request-card.tsx:229-236` 只保留错误提示）；问答卡只读时隐藏动作区（`question-form-card.tsx:733`）；删除只读样式                                                                                                                                   | `components:146`、`:317`（断言正文不含该文案）                                                    |

## 3. 唯一归属与上屏只读

- **请求身份**：`permission-request-controller.ts:39` 的 `permissionIdentity(serverId, key)`，模块级 `owners` map（`:31`）按身份保存 `isResponding`、`respondingActionId`、错误；`useSyncExternalStore`（`:81`）让两屏读同一份状态。
- **并发锁**：`:84` 在 owner 已 `isResponding` 时直接返回，切换屏幕不会重建锁；失败在 `:100-107` 复位允许重试；成功后在请求从 `pendingPermissions` 消失时才释放（`:137-149`）。
- **下屏实例**：`approval-takeover-host.tsx:143-160` 为当前请求创建一个 controller，传给 `ApprovalTakeoverCard`。
- **上屏只读**：`pending-permission-cards.tsx:26` 仅当 `identity` 等于该请求身份时传 `readOnly`；`view.tsx:981` 渲染这层卡片。只读时 `PermissionRequestCard` 不渲染任何 action（`permission-request-card.tsx:229-236`），问答卡不渲染动作区（`question-form-card.tsx:733`），仍观察共享错误。
- **下屏不 active**：`approval-takeover-host.tsx:49` 接 `active`，`:92-95` 清空身份并跳过同步（不执行导航/恢复），`:124-129` 不渲染卡片；`console-shell.tsx:72` 传 `useDualActive()`。宿主保持挂载，队列与 baseline 留在同一生命周期里，重新 active 后继续。

## 4. 上游改动与“单屏行为不变”

| 文件                                       | 改动                                                                 | 单屏/开关关闭时                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `agent-stream/view.tsx`                    | 待审批节点改为 `PendingPermissionCards`（`view.tsx:981`）            | 卡片走 `OwnedPermissionRequestCard`，无 `readOnly`、无 controller，行为与改动前一致 |
| `agent-stream/permission-request-card.tsx` | 从 `view.tsx` 抽出；新增 `readOnly`、`layout`、共享 controller 入口  | 不传 `readOnly`/`layout`，默认值与旧路径相同                                        |
| `components/question-form-card.tsx`        | 草稿改按请求身份读写；新增可选 `readOnly`、`layout`                  | 调用方不传新属性；草稿 key 单屏内等价于原本地 state                                 |
| `dual-screen/console/console-shell.tsx`    | 内容区挂 `ApprovalTakeoverHost active={dualActive}`                  | `active=false`，宿主不渲染卡片、不执行 effects                                      |
| `dual-screen/console/reminders-model.ts`   | 提醒改读 `pendingPermissions`，请求消失后清掉 `permission` attention | 单屏同样使用该 hook，读的是同一份 pendingPermissions，行为只会更早反映状态          |
| `screens/workspace/workspace-screen.tsx`   | 用户切换 tab/pane 时记录导航版本                                     | 只多一次 zustand 写入，无 UI 变化                                                   |

新增文件都在 Thor 范围：`agent-stream/permission-request-card.tsx`、`agent-stream/permission-request-controller.ts`、`agent-stream/pending-permission-cards.tsx`、`agent-stream/approval-takeover-selection.ts`、`components/question-form-card-draft-cache.ts`、`dual-screen/console/approval/*`。没有修改 `packages/app/modules/`、`dual-screen-store.ts`、`dual-screen/shared/`。

## 5. 测试

逐个在 `packages/app` 下执行：`npx vitest run <文件> --bail=1`，日志 `/tmp/p2-12-wrap-<名>.log`。

| 文件                                     | 数量 | 覆盖要点                                                                                                                                                                                                                                                                       |
| ---------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `approval-takeover-components.test.tsx`  | 11   | 上屏只读无可提交动作；双屏同请求只有一份可提交卡；provider 全部动作；下屏两列布局与 8px 间距；单屏卡片自持动作并提交；草稿跨容器/双实例/跨 host 隔离；只读卡不能改答案                                                                                                         |
| `approval-takeover-controller.test.tsx`  | 6    | 同 tick 连点一次提交；跨屏重挂载共享进行中状态与失败；失败可重试；提交 provider 的 action id；本地化错误；无 client 时报错                                                                                                                                                     |
| `approval-takeover-model.test.ts`        | 15   | 队列过滤与到达顺序；跨 host 同 key 与交错到达；同快照按 serverId + map 顺序；无关 agent 流更新不改变 selector；当前请求不被顶掉；连续请求与用户切换后的恢复/不恢复；跨工作区                                                                                                   |
| `approval-takeover-integration.test.tsx` | 7    | 真实双屏开关下提交中挂起、跨屏点击被挡、失败提示、重试、成功后卡片与提醒条消失；后台 agent 只在上屏可操作；两 host 同 key 排队；真实切屏保留问答答案并在请求消失时清理；按捕获 tab/pane 恢复、原 tab 关闭回退；连续请求经真实 host/layout store 恢复；导航落地前用户选择不恢复 |
| `console-shell.test.tsx`（回归）         | 11   | 宿主无请求时不影响控制台                                                                                                                                                                                                                                                       |
| `reminders-model.test.ts`（回归）        | 11   | 提醒来自 per-agent 请求，请求消失后提醒消失                                                                                                                                                                                                                                    |

合计 **61 个测试通过**（6 个文件）。本轮补的测试：`model:240`（同快照 tie-break）、`components:210`、`:229`（`layout="takeover"` 的两列动作与 8px 间距），提交 `d6a068086`。

## 6. 门禁

- `npm run typecheck`：通过（全 workspace 0 错误；提交钩子也跑了一遍）。
- `npm run lint -- <本卡 21 个改动文件>`：0 warning / 0 error。
- `npm run format:files -- <本卡 21 个改动文件>`：通过，未改动文件。
- 未运行 Gradle/APK 编译、Metro、模拟器、dev daemon，也未运行整套测试。

## 7. 已知限制

- **到达顺序是客户端观察值**（第 5 项已裁决）：`approval-arrival-order.ts:12-22` 记录宿主首次看到该请求的序号，不是 provider 的实际产生时间；首次快照里已经存在的多条请求没有更早信息，按 `serverId` 再按 map 顺序排序。跨 host 的序号只能保证“本客户端看到的先后”。
- **后台/归档 agent 的请求不抢占下屏**，只在上屏可操作（核对项 2 的处理方式）；这是有意过滤，不是遗漏。
- **上屏只读卡仍显示请求内容**，处理期间通过共享状态显示错误；成功瞬间没有额外反馈，卡片随请求消失。
- **恢复的定位依赖布局 store**：捕获的 `tabId` 已关闭或已移出原 pane 时，退回该工作区当前选择，不再尝试重建 tab。
- **真机触摸未验证**：下屏卡片的 48dp 命中区与 8dp 间距在代码/主题里核对（`theme.ts` 的 `spacing[12] = 48`、`spacing[2] = 8`）。jsdom 的 Unistyles 测试桩 `spacing` 只有 0–8 数组下标，`minHeight: theme.spacing[12]` 在测试环境解析为空，所以布局测试只断言了两列与间距，没有断言最小高度。

## 8. 真机验证清单（本机未执行）

1. agent 请求权限时，下屏内容区被审批卡覆盖，上屏切到该 agent 会话。
2. 点“允许”后 agent 继续，下屏回到抢占前的标签，上屏回到抢占前的标签。
3. 点“拒绝”同样恢复。
4. 多 action（非 accept/reject）逐个显示并可提交；Plan 的允许/拒绝 footer 正常。
5. QuestionFormCard 可选项、填写 Other、翻页、提交/拒绝都可用；切到另一条请求再回来答案还在。
6. 同一按钮连点不会重复提交。
7. 响应失败时错误可见，重试可继续；成功后卡片与首页提醒条一起消失。
8. 两条以上请求按到达顺序出现，当前请求不会被后来的请求顶掉。
9. 审批期间用户自己切下屏标签或上屏标签，处理完后停在用户选择的位置。
10. **提交中关下屏**：点允许后立即停用双屏，上屏的同一张卡不能再次提交；重新启用后下屏显示同一请求的进行中/失败状态。
11. **后台 agent 请求**：后台或已归档 agent 请求权限时下屏不被抢占，上屏那张卡可正常提交，且全屏只有这一个入口。
12. **多 host**：两个 host 同时有待审批请求（含相同 request key）时，卡片标题区分 agent，按首次到达顺序逐条处理，各自提交到对应 host。
