# P2-05：下屏工作区标签 结果报告

2026-11-09。分支 `p2-05-bottom-workspaces`，代码提交 `fb3e5021e`（本报告单独提交在其后）。任务卡：`docs/thor/specs/P2-05-bottom-workspaces.md`；重做依据：`/tmp/p2-05-check.md` 与交接的 6 条要求。

基线 `eb00dfec3`（已合并 `origin/main`、`origin/thor`）。本公司电脑未跑 Gradle/APK、Metro、模拟器或整套测试。

## 1. 相对核对报告和 6 条要求改了什么

1. **无路由内容层（要求 1）。** `SidebarWorkspaceList` / `SidebarStatusWorkspaceList` 拆成内容组件 + 路由 wrapper：
   - `SidebarWorkspaceListContent`（`packages/app/src/components/sidebar-workspace-list.tsx:1949`）通过 props 拿 `activeWorkspaceSelection` 和 `pathname`，不读路由。
   - wrapper `SidebarWorkspaceList`（同文件 `:2078`）只负责 `usePathname()` / `useActiveWorkspaceSelection()`，上游调用点不变。
   - `SidebarStatusWorkspaceListContent`（`packages/app/src/components/sidebar/sidebar-status-list.tsx:139`）+ wrapper（`:355`）。
   - 状态分组模式改为组合 `SidebarStatusWorkspaceListContent`（`sidebar-workspace-list.tsx:2147`），不再在内容层套回 wrapper。
   - 行组件 `SidebarWorkspaceRow` 增加可选 `testID`（`packages/app/src/components/sidebar/sidebar-workspace-row.tsx:60`、`:327`），默认值仍是原来的 `sidebar-workspace-row-<key>`。
2. **数据用现成推导（要求 2）。** `workspaces-model.ts` 只保留三级树组合和跨屏选中态：
   - 工作区条目：`createSidebarWorkspaceEntry`（`workspaces-model.ts:183`）。
   - 工作区状态分组与组内排序：`buildStatusGroups`（`:223`）。
   - 项目聚合状态：`aggregateSidebarStateBuckets`（`:255`）。
   - 删掉了上一版的 `deriveWorkspaceBucket`、`deriveProjectBucket`、`deriveProviderSubagentBucket`、`collectProviderSubagents`、自写项目/工作区分组排序；`rawWorkspace` 和 `totalSubagentCount` 也删了。
   - 仍需自写的两处：按项目组合条目（`collectEntriesByProject`，`:169`，树的第一层）和把 agent/子 agent 挂到工作区（`deriveWorkspaceAgents`，`:98`）。侧边栏的 model 不提供这两层，属于卡片允许的“三级树组合”。
3. **项目名（要求 3）。** 项目名来自 `createSidebarWorkspaceEntry`，它调用 `projectNameForWorkspace`（`projectCustomName ?? projectDisplayName ?? …`）。测试 `respects custom project name priority over default display name` 覆盖。
4. **子 agent（要求 4）。** 用 `selectSubagentsForParent` / `selectProviderSubagentsForParent`（`workspaces-model.ts:98`），行用从 track 抽出的 `SubagentRowContent` / `SubagentListItem`（`packages/app/src/subagents/subagent-list-item.tsx:50`、`:115`）。`track.tsx` 改为渲染同一个内容组件（`packages/app/src/subagents/track.tsx:222`），原用法不变。下屏不再自绘子 agent 行；选中子 agent 通过 `aria-selected` 高亮（`subagent-list-item.tsx:143`）。
5. **设计规范（要求 5）。**
   - 列表行无 `borderWidth`（`docs/design.md:93`）。
   - 可点行高度用 `density.rowHeight`（`console-workspaces-tab.tsx:251`；touch 下等于 `TOUCH_TARGET = 44`，`control-sizing.ts:68`）。
   - 图标用 `DensityIcon`（`console-workspaces-tab.tsx:189`），不再把 `theme.iconSize.md` 写进样式再当 prop 用；`styles.icon` 已删。
   - 交互行间距：工作区→第一个 agent、agent→子 agent、agent 之间都改 `theme.spacing[2]`（8dp，`console-workspaces-tab.tsx:237`、`:241`、`:246`），满足 `P2-UX.md:67`。
   - 无 `useUnistyles()`。
   - 文案走 i18n；agent 标题回退 `t("agentList.fallbackTitle")`（`console-workspaces-tab.tsx:176`）。
6. **测试（要求 6）。** 上游 wrapper 不传 props 时仍用 hook 值；内容层用注入选中态且不调用路由 hook；下屏用注入选中态高亮。详见第 5 节。

另修掉上一版留下的类型错误（`ConsoleWorkspaceItem.workspaceId`、`selectProviderSubagentsForParent` 的 store 形状、`buildStatusGroups` 的 `t`、`openPreferredWorkspaceTarget` 的 `preferences`）。

## 2. 保留了半成品的哪些部分

- 三级树的整体形状：project → workspace → agent → subagent（`ConsoleProjectItem` / `ConsoleWorkspaceItem` / `ConsoleWorkspaceAgent`，`workspaces-model.ts:34`、`:43`、`:53`）。
- 用 `useShallow` 只取 `session.agents` / `session.workspaces` 的订阅方式（`workspaces-model.ts:274` 起），以及 provider subagent store 的浅选（`:317`）。
- 跨屏选中态：`useVisibleWorkspace()`（`:276`）+ layout store 的 focused pane/tab（`:301`–`:307`），没有新增 activeAgentId store。
- 导航桥：`navigateToWorkspace`、`navigateToAgent`、`openPreferredWorkspaceTarget`（`console-workspaces-tab.tsx:101`、`:150`、`:166`）。
- 状态徽章 variant 映射（`console-workspaces-tab.tsx:27`）和空态（`:45`）。
- `ConsoleShell` 里“工作区”标签的挂接（已在之前提交里，本卡未改）。
- 侧边栏内容层的拆分、`SidebarWorkspaceRow` 的 `testID` 注入、`subagent-list-item.tsx` 的抽取：保留结构，补上了测试和类型。

丢弃的是：上一版自绘的工作区行、agent 行、子 agent 行，以及重写的状态排序/聚合/映射函数。

## 3. 上游改动（相对 `origin/thor`，代码提交 `fb3e5021e`）

| 文件                                           | 增/删      | 改动                                                                                                        |
| ---------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| `components/sidebar-workspace-list.tsx`        | +41 / −6   | 拆内容层/wrapper；分组模式改用 status 内容层；`ProjectModeList` 的选中态改为必传非 undefined（`:2234`）     |
| `components/sidebar/sidebar-status-list.tsx`   | +37 / −6   | 拆内容层/wrapper；行和分组从 props 拿选中态                                                                 |
| `components/sidebar/sidebar-workspace-row.tsx` | +7 / −1    | 可选 `testID`                                                                                               |
| `subagents/select.ts`                          | +16 / −5   | 选择器参数改成结构性切片 `SubagentSessionsState`（`:51`）、`ProviderSubagentSelectState`（`:55`）；行为不变 |
| `subagents/subagent-list-item.tsx`             | +296 / −0  | 从 track 抽出 `SubagentRowContent` / `SubagentListItem`                                                     |
| `subagents/track.tsx`                          | +21 / −190 | 改用抽出的内容组件，并 re-export（`:28`）                                                                   |

**上游调用点行为不变的依据：**

- `SidebarStatusWorkspaceList uses hook selection when activeWorkspaceSelection prop is omitted (upstream caller behavior unchanged)`：不传 props 时 `selection` 仍是 hook 值，且 `useActiveWorkspaceSelection` 被调用。
- `SidebarWorkspaceList wrapper forwards hook selection and pathname to content by default`：wrapper 默认把 hook 值传给内容层。
- `SidebarWorkspaceListContent accepts injected activeWorkspaceSelection without calling route hooks` 和 `SidebarWorkspaceListContent status grouping composes the status content layer, not the route wrapper`：内容层不调用路由 hook。
- 原有 `components/sidebar-workspace-list.test.tsx` 15 例照常通过。

## 4. 复用的组件和 token（按最终提交核对）

| 界面元素                                    | 复用                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 项目标题                                    | `SidebarSectionHeader`（`console-workspaces-tab.tsx:74`）                                 |
| 工作区行（点击、选中、菜单、拖拽能力）      | `SidebarWorkspaceRow`（`console-workspaces-tab.tsx:106`）                                 |
| workspace 条目与状态                        | `createSidebarWorkspaceEntry`（`workspaces-model.ts:183`）、`buildStatusGroups`（`:223`） |
| agent 状态徽章                              | `StatusBadge` + `getStatusBucketLabel`（`console-workspaces-tab.tsx:193`–`:196`）         |
| provider 图标                               | `useProviderIcon` + `DensityIcon`（`:189`）                                               |
| 子 agent 行、provider 子 agent 处理、选中态 | `SubagentListItem`（`:201`），内部 `SubagentRowContent`                                   |
| 可点行背景/按压                             | `PressHighlight` + `theme.colors.surface1` / `surfaceSidebarSelected`（`:256`、`:261`）   |
| 行高                                        | `density.rowHeight`（`:251`）                                                             |
| 间距                                        | `theme.spacing[2]`（8dp）、`theme.spacing[4]`（16dp）                                     |
| 导航                                        | `navigateToWorkspace`、`navigateToAgent`、`openPreferredWorkspaceTarget`                  |

**新写的样式只有 agent 行本身**（`agentRow`、`agentRowActive`、`agentTitle`、`textActive`，`console-workspaces-tab.tsx:250`–`:278`）：侧边栏没有“工作区内 agent 行”这个组件，`AgentList` 是 sessions 的日期分组列表，不能直接搬。尺寸、颜色、圆角、间距全部取现有 token，没有新增常量。子 agent 行的缩进用 `subagentIndent`（`:263`）。

## 5. 测试与自查

改过的测试文件（`packages/app` 下，`npx vitest run <file> --bail=1`）：

- `src/dual-screen/console/workspaces-model.test.ts`：6 例。项目/工作区/agent 分层、项目名优先级、agent 按 `STATUS_BUCKET_ORDER`、排除归档与后台 agent、上屏工作区/agent 高亮、`selectSubagentsForParent` 挂子 agent。
- `src/components/sidebar-workspace-injection.test.tsx`：5 例。wrapper 用 hook、内容层用注入值、内容层不调路由 hook、状态分组不套 wrapper。
- `src/dual-screen/console/console-workspaces-tab.test.tsx`：7 例。空态、项目/工作区/agent/两类子 agent、点击工作区、点击 agent、Paseo 子 agent、provider 子 agent 只走上屏打开、注入选中态的 agent/子 agent 高亮。
- `src/dual-screen/console/console-shell.test.tsx`：11 例（含标签切换和工作区标签挂接）。

合计 29 例通过。另跑了 `src/components/sidebar-workspace-list.test.tsx`（15 例）和 `src/subagents/select.test.ts`（20 例），均通过。

- `npm run typecheck`：通过。
- `npm run lint -- <12 个改过的文件>`：0 errors / 0 warnings。
- `npm run format:files -- <改过的文件>`：通过；全仓 `npm run format:check`：通过（5897 个文件）。
- `console-shell.test.tsx` 需要 mock `react-native-draggable-flatlist`，否则该包在测试环境会解析到未编译的 `src/index.tsx`，报 `Unexpected token 'typeof'`。这是测试环境问题，已在测试里按其他控制台测试的写法处理。

## 6. 真机验证清单（留给家里）

- [ ] 下屏“工作区”标签列出所有项目和 agent，等待输入/失败/待查看排在最前。
- [ ] 点 agent：上屏切到它的会话标签。
- [ ] 点另一个工作区：上屏切到那个工作区。
- [ ] 当前上屏的工作区和 agent 高亮；选中子 agent 时子 agent 行高亮。
- [ ] 点 provider 子 agent：只在上屏打开，不当作可发消息的 agent。
- [ ] 单屏（没有下屏）时侧边栏和原来一样：选中、菜单、拖拽都不变。
- [ ] 触控：三行列表可点高度看起来够 40dp，行与行不误触。

## 7. 没做 / 已知风险

- 手柄十字键在列表里移动（P2-14）没做。
- 没有真机截图，视觉和实际命中区未验证；上面的清单需要在真机上过一遍。
- `ConsoleWorkspacesTab` 的 agent 行仍是新写的（见第 4 节理由），没有复用 `AgentList`。
- 跨工作区子 agent 仍按父 agent 的 workspace 导航；现有子 agent 与父同工作区，未单独处理。
