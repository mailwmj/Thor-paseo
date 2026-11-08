# P2-05：下屏工作区标签 结果报告

2026-11-09。分支 `p2-05-bottom-workspaces`。任务卡：`docs/thor/specs/P2-05-bottom-workspaces.md`；复核：`/tmp/thor-checks/P2-05-recheck.md`；总设计师裁决（撤销侧边栏内容层拆分、下屏直接用行组件和 view-model 函数）。

本机未跑 Gradle/APK、Metro、模拟器或整套测试。

## 1. 本轮改了什么

### 1.1 撤销上游侧边栏的内容层拆分（复核第 1、2 条，按裁决）

- `packages/app/src/components/sidebar-workspace-list.tsx`、`packages/app/src/components/sidebar/sidebar-status-list.tsx`、`packages/app/src/components/sidebar/sidebar-workspace-row.tsx` 恢复到与 `origin/thor` 逐字节一致：
  `git diff origin/thor...HEAD -- <这三个文件>` 输出为空。
- 删除 `packages/app/src/components/sidebar-workspace-injection.test.tsx`（只为注入拆分存在）。
- 下屏工作区行不再传自定义 `testID`，改用行组件原有的 `sidebar-workspace-row-<workspaceKey>`（`components/sidebar/sidebar-workspace-row.tsx:321`）；控制台测试的查询串同步改成这个前缀。
- 撤销后 `ProjectModeList` 的 `selectionEnabled` 回到 `isWorkspaceRoute`，复核第 2 条的语义变化消失。

### 1.2 子 agent 按完整身份高亮（复核第 3 条）

- `workspaces-model.ts:113` `deriveConsoleFocusedTarget`：把上屏 focused tab 的 target 和 `useVisibleWorkspace()` 的选中合并成完整身份——
  `{kind:"agent", serverId, workspaceId, agentId}` 或 `{kind:"provider_subagent", serverId, workspaceId, parentAgentId, subagentId}`。来源和普通 agent 高亮相同（layout store 的 focused pane/tab，`:371`），没有新建 store。
- `workspaces-model.ts:144` `isSubagentRowFocused`：provider 子 agent 比较 server + 工作区 + 父 agent + id；Paseo 子 agent 比较地址（server + agent id，agent id 在 server 内唯一）。`console-workspaces-tab.tsx:206` 用它决定 `isActive`，不再用 `activeAgentId === subagent.id`。
- 普通 agent 高亮同样按 server + 工作区 + id 匹配（`workspaces-model.ts:217`）。
- 测试：
  - `workspaces-model.test.ts:381`：两个不同父 agent 下 id 相同的 provider 子 agent，只有 `parent-2` 的那行匹配。
  - `workspaces-model.test.ts:409`：Paseo 子 agent 同 id、不同 server 不匹配。
  - `workspaces-model.test.ts:352`：`deriveConsoleFocusedTarget` 的 agent / provider / 空 target 三种输入。
  - `console-workspaces-tab.test.tsx:652`：真实渲染里 `console-agent-block-ag-1` 与 `-ag-2` 各有一个 `prov-dup`，只有 `ag-2` 那行 `aria-selected="true"`。

### 1.3 自写逻辑的复用核查（复核第 1 条列出的六处）

| 处（当前 HEAD 行号）                                                  | 结论                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspaces-model.ts:96-106` agent 状态 + 时间排序                    | 保留。查过 `utils/sidebar-agent-state.ts`（只有 `STATUS_BUCKET_ORDER`、`aggregateSidebarStateBuckets`，无比较器）、`hooks/sidebar-status-view-model.ts:27`（`buildStatusGroups` 只排 workspace）、`dual-screen/console/reminders-model.ts:109`（console 内另一份提醒排序，未导出）、`utils/agent-grouping.ts:331`（`byLastActivityDescending` 私有且只看时间）。没有可复用的 agent 排序函数。               |
| `workspaces-model.ts:173-230` 工作区 agent 层（筛选、bucket、挂子项） | 部分改用。状态桶用 `deriveSidebarStateBucket`（`utils/sidebar-agent-state.ts:10`），子项合并/排序改用 `mergeSubagentRows`（`subagents/select.ts:191`，本轮新增，`useSubagentsForParent` 同用，`select.ts:233`），不再自己 `[...paseo, ...provider].sort`。剩下的 archived/background/子 agent 过滤在仓库里只有内联版本（`hooks/use-aggregated-agents.ts:79`、`subagents/select.ts:95`），没有可调用的谓词。 |
| `workspaces-model.ts:242-269` 项目分组                                | 保留。项目层在侧边栏来自 `SidebarProjectEntry`（host project structure），由 `useSidebarWorkspacesList`（`hooks/use-sidebar-workspaces-list.ts:99`）产出；`splitPinnedSidebarGroups` 的输入是 `SidebarProjectEntry[]`，不是 `SidebarWorkspaceEntry[]`，仓库里没有“把条目按 projectViewKey 归组”的函数。条目本身已用 `createSidebarWorkspaceEntry`（`:256`）。                                               |
| `workspaces-model.ts:332-335` 项目排序（聚合状态优先）                | 保留。项目状态用 `aggregateSidebarStateBuckets`（`utils/sidebar-agent-state.ts:48`）。侧边栏项目顺序是持久化的手动顺序（`hooks/sidebar-workspaces-view-model.ts:474` `applyStoredOrdering`），状态优先的项目排序是下屏要求，没有现成函数。                                                                                                                                                                  |
| `console-workspaces-tab.tsx:29-41` 状态 → `StatusBadgeVariant` 映射   | 保留。查过 `components/ui/status-badge.tsx`（只有 variant 样式）、`utils/project-status-badge-content.ts:19`（项目徽章画 alert/点和颜色，不是文本徽章）、`components/agent-status-dot.tsx:12`（只画点）、`screens/settings/plugins-page.tsx:137`（插件状态自己的局部映射）。没有 bucket → 徽章 variant 的共用映射；标签本身仍用 `getStatusBucketLabel`（`hooks/sidebar-status-view-model.ts:17`）。         |
| `console-workspaces-tab.tsx:181-199` agent 行                         | 保留。`components/agent-list.tsx:165` 的 `SessionRow` 是私有、`AggregatedAgent` + 日期分组 + 搜索高亮专用；`SubagentListItem` 是子 agent 行；`SidebarWorkspaceRow` 是工作区行。没有单个 agent 的行组件。                                                                                                                                                                                                    |

## 2. 上游改动（相对 `origin/thor`，当前 HEAD）

| 文件                               | 增/删      | 改动                                                                                      |
| ---------------------------------- | ---------- | ----------------------------------------------------------------------------------------- |
| `subagents/select.ts`              | +34 / −9   | selector 参数改成结构性切片；新增 `mergeSubagentRows`（`:191`），hook 与下屏 model 共用。 |
| `subagents/subagent-list-item.tsx` | +296 / −0  | 从 track 抽出 `SubagentRowContent` / `SubagentListItem`。                                 |
| `subagents/track.tsx`              | +21 / −190 | 改用抽出的内容组件并 re-export（`:28`）。                                                 |
| 侧边栏三个文件                     | 0          | 与 `origin/thor` 一致。                                                                   |

**上游调用点行为不变**：本分支不再改侧边栏；`components/sidebar-workspace-list.test.tsx` 15 例在撤销后仍通过（日志 `/tmp/p2-05-fix-sidebar-list.log`）。`subagents/select.test.ts` 18 例通过（日志 `/tmp/p2-05-fix-select.log`），覆盖 selector 切片的现有行为。

## 3. 复用的组件和 token

| 界面元素             | 复用                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| 项目标题             | `SidebarSectionHeader`（`console-workspaces-tab.tsx:76`）                                                       |
| 工作区行             | `SidebarWorkspaceRow`（`:108`），默认 testID `sidebar-workspace-row-<workspaceKey>`                             |
| workspace 条目与状态 | `createSidebarWorkspaceEntry`（`workspaces-model.ts:256`）、`buildStatusGroups`（`:296`）                       |
| agent 状态徽章       | `StatusBadge` + `getStatusBucketLabel`（`console-workspaces-tab.tsx:194`–`:197`）                               |
| provider 图标        | `useProviderIcon`（`:148`）+ `DensityIcon`（`:191`）                                                            |
| 子 agent 行          | `SubagentListItem`（`:202`）                                                                                    |
| 可点行背景           | `PressHighlight` + `theme.colors.surfaceSidebarSelected`（`:182`、`:266`）                                      |
| 行高                 | `density.rowHeight`（`:257`；touch 44dp，`styles/density.ts:24`）                                               |
| 导航                 | `navigateToWorkspace`（`:103`）、`navigateToAgent`（`:151` / `:156`）、`openPreferredWorkspaceTarget`（`:163`） |

新写的样式是 agent 行和树的分层布局（`console-workspaces-tab.tsx:225`–`:271`）：侧边栏没有“工作区内 agent 行”，也没有“项目 → 工作区 → agent”的树容器；尺寸、间距、颜色、圆角全部取现有 token，无新常量。

## 4. 测试与自查

在 `packages/app` 下逐个文件跑（`npx vitest run <file> --bail=1`）：

| 文件                                                      | 例数 | 日志                              |
| --------------------------------------------------------- | ---- | --------------------------------- |
| `src/dual-screen/console/workspaces-model.test.ts`        | 9    | `/tmp/p2-05-fix-model.log`        |
| `src/dual-screen/console/console-workspaces-tab.test.tsx` | 8    | `/tmp/p2-05-fix-tab.log`          |
| `src/dual-screen/console/console-shell.test.tsx`          | 11   | `/tmp/p2-05-fix-shell.log`        |
| `src/subagents/select.test.ts`                            | 18   | `/tmp/p2-05-fix-select.log`       |
| `src/components/sidebar-workspace-list.test.tsx`          | 15   | `/tmp/p2-05-fix-sidebar-list.log` |

后两个文件合并复跑一次：`/tmp/p2-05-fix-model-and-tab.log`（17 例，含格式化后的代码）。

- `npm run typecheck`：通过（`/tmp/p2-05-fix-typecheck.log`）。
- `npm run lint -- <5 个改过的代码文件>`：0 warnings / 0 errors（`/tmp/p2-05-fix-lint.log`）。
- `npm run format:files -- <同上>`：通过（`/tmp/p2-05-fix-format.log`）。

## 5. 真机验证清单（留给家里）

- [ ] 下屏“工作区”标签列出所有项目和 agent，等待输入/失败/待查看排在最前。
- [ ] 点 agent：上屏切到它的会话标签。
- [ ] 点另一个工作区：上屏切到那个工作区。
- [ ] 当前上屏的工作区和 agent 高亮；选中子 agent 时只有对应那一行高亮（同 id 不同父不一起亮）。
- [ ] 点 provider 子 agent：只在上屏打开，不当作可发消息的 agent。
- [ ] 单屏（没有下屏）时侧边栏和原来一样：选中、菜单、拖拽都不变。
- [ ] 触控：三行列表可点高度看起来够 40dp，行与行不误触。

## 6. 没做 / 已知风险

- 手柄十字键在列表里移动（P2-14）没做。
- 没有真机截图，视觉和实际命中区未验证。
- 跨工作区子 agent：Paseo 子 agent 用地址匹配（地址里没有工作区），provider 子 agent 用当前工作区匹配；P2-06 的 track 容器改动与本卡抽出的行合并后未做运行时验证。
- `workspaces-model.ts:173` 的 agent 过滤每工作区遍历本 host 的 agent，规模大时有重复扫描；未用真实数据量测。
