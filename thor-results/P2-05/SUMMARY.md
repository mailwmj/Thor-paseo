# P2-05：下屏工作区标签 结果报告

2026-11-08 / 2026-11-09。分支 `p2-05-bottom-workspaces`。任务卡：[`docs/thor/specs/P2-05-bottom-workspaces.md`](docs/thor/specs/P2-05-bottom-workspaces.md)。

---

## 1. 目标与实现要点

1. **下屏工作区标签与层级展示**：
   - 在控制台（ConsoleShell）中的“工作区”标签页中渲染 [`ConsoleWorkspacesTab`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L42-L63)。
   - 按 `项目 (Project)` → `工作区 (Workspace)` → `智能体 (Agent)` → `子智能体 (Subagent)` 层级组织展示所有活跃项目与工作区。
   - 排序严格依循规范与侧边栏状态桶优先级 [`STATUS_BUCKET_ORDER`](packages/app/src/utils/sidebar-agent-state.ts#L36)：`needs_input` (等待输入/审批) → `failed` (失败) → `attention` (已完成待查阅) → `running` (运行中) → `done` (已完成/空闲)。工作区与其项目状态由内部最高优先级状态动态聚合提拉。
2. **上屏导航切选**：
   - 点击工作区卡片：调用模块级导航函数 [`navigateToWorkspace({ serverId, workspaceId })`](packages/app/src/stores/navigation-active-workspace-store/index.ts#L28)。
   - 点击普通 agent 或 Paseo 子 agent：调用模块级导航函数 [`navigateToAgent({ serverId, agentId, workspaceId })`](packages/app/src/utils/navigate-to-agent/index.ts#L8)。
   - Provider 子 agent：标记为非发送消息子智能体（展示 Subagent 标签），禁止作为普通 agent 导航/发送消息，避免状态错乱。
3. **高亮同步**：
   - 上屏可见工作区高亮：通过 P2-03 提供的 [`useVisibleWorkspace()`](packages/app/src/dual-screen/console/workspaces-model.ts#L407) 派生 `workspaceItem.isSelected`，选中项施加 `theme.colors.surfaceSidebarSelected` 背景色与 `theme.colors.accent` 高亮边框。
   - 上屏活跃 agent 高亮：通过 [`useWorkspaceLayoutStore`](packages/app/src/dual-screen/console/workspaces-model.ts#L417-L428) 解出当前可见工作区内焦点 Pane 对应的活跃 agent，派生 `agentItem.isActive`，选中项施加高亮背景与高亮文本色。不新增任何重复的全局 activeAgentId store。
4. **上游组件薄接入**：
   - 对 [`packages/app/src/components/sidebar-workspace-list.tsx`](packages/app/src/components/sidebar-workspace-list.tsx) 和 [`packages/app/src/components/sidebar/sidebar-status-list.tsx`](packages/app/src/components/sidebar/sidebar-status-list.tsx) 进行薄接入，注入可选 props `activeWorkspaceSelection?: ActiveWorkspaceSelection | null` 与 `pathname?: string`。
   - 上游所有原调用点在省略注入 props 时，无条件回退至原有的 `useActiveWorkspaceSelection()` 与 `usePathname()`，100% 保持单屏下原有行为。
5. **Session Store 订阅与性能**：
   - 借鉴 P2-20 的成熟实践，在 [`workspaces-model.ts`](packages/app/src/dual-screen/console/workspaces-model.ts#L400-L415) 中使用 Zustand 的 `useShallow` 只挑选 `session.agents` 与 `session.workspaces` 映射，避免会话在接收流式分片文本时因全量 session 引用替换引发不必要的频繁重渲染。
6. **外观与设计系统**：
   - 严格遵循 `docs/thor/design/P2-UX.md`、`docs/design.md` 和 `docs/unistyles.md` 规范。
   - **完全禁止并严格杜绝 `useUnistyles()` 调用**，所有样式均使用 `StyleSheet.create((theme) => ...)`。
   - 所有触控条目（工作区行、agent 行、子 agent 行）的高度与触控区域均保证 $\ge 40\text{dp}$（满足 D6 规范），行间设有间距防止误触。
   - 界面无任何说明文字，文案全部经由 `react-i18next` 国际化提供。

---

## 2. 上游改动统计与行号核对

经在最终提交上亲自核对（`git diff origin/thor`），修改的上游文件与行数如下：

| 文件路径                                                                                                                     | 改动行数 (diff)  | 改动范围与说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| :--------------------------------------------------------------------------------------------------------------------------- | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`packages/app/src/components/sidebar-workspace-list.tsx`](packages/app/src/components/sidebar-workspace-list.tsx)           | +26 / -8 (34行)  | 在 [`SidebarWorkspaceListProps`](packages/app/src/components/sidebar-workspace-list.tsx#L243-L245) 注入 `activeWorkspaceSelection` 与 `pathname`；在 [`SidebarWorkspaceList`](packages/app/src/components/sidebar-workspace-list.tsx#L1969-L1980)、[`SidebarGroupedModeList`](packages/app/src/components/sidebar-workspace-list.tsx#L2106-L2151) 和 [`ProjectModeList`](packages/app/src/components/sidebar-workspace-list.tsx#L2174-L2230) 中穿透注入值，未传时回退到原 hook。                                                                              |
| [`packages/app/src/components/sidebar/sidebar-status-list.tsx`](packages/app/src/components/sidebar/sidebar-status-list.tsx) | +37 / -7 (44行)  | 在 [`StatusWorkspaceListProps`](packages/app/src/components/sidebar/sidebar-status-list.tsx#L134-L135)、[`SidebarStatusWorkspaceList`](packages/app/src/components/sidebar/sidebar-status-list.tsx#L153-L162)、[`StatusGroupList`](packages/app/src/components/sidebar/sidebar-status-list.tsx#L326-L353)、[`StatusGroupRows`](packages/app/src/components/sidebar/sidebar-status-list.tsx#L375-L421) 和 [`StatusWorkspaceRow`](packages/app/src/components/sidebar/sidebar-status-list.tsx#L575-L606) 注入 `activeWorkspaceSelection`，未传时回退到原 hook。 |
| [`packages/app/src/dual-screen/console/console-shell.tsx`](packages/app/src/dual-screen/console/console-shell.tsx)           | +36 / -32 (68行) | 挂接工作区标签页：在 [`console-shell.tsx:12`](packages/app/src/dual-screen/console/console-shell.tsx#L12) 引入 `ConsoleWorkspacesTab`，在 [`renderTabContent:69-71`](packages/app/src/dual-screen/console/console-shell.tsx#L69-L71) 当 `activeTab === "workspaces"` 时渲染该组件。                                                                                                                                                                                                                                                                           |

---

## 3. 上游调用点行为不变的依据

在上游两处核心组件中，所有新注入的属性均声明为可选（Optional），并附带 `// THOR(bottom-workspaces): ...` 明确注释：

1. **`SidebarWorkspaceList`**：
   - `const activeWorkspaceSelection = propActiveWorkspaceSelection !== undefined ? propActiveWorkspaceSelection : hookActiveWorkspaceSelection;`
   - `const pathname = propPathname !== undefined ? propPathname : routerPathname;`
   - 上游原有调用点（抽屉和全量侧栏）不传这两个属性，`prop...` 均为 `undefined`，代码路径与注入前 100% 保持完全相同。
   - **验证测试**：运行既有测试套件 [`packages/app/src/components/sidebar-workspace-list.test.tsx`](packages/app/src/components/sidebar-workspace-list.test.tsx)，**15 个原有测试全部通过**。
2. **`SidebarStatusWorkspaceList`**：
   - `StatusWorkspaceRow` 与 `StatusGroupRows` 中 `activeWorkspaceSelection` 同样在省略时严格退回至 `useActiveWorkspaceSelection()`。
   - **验证测试**：在专用对比测试 [`packages/app/src/components/sidebar-workspace-injection.test.tsx`](packages/app/src/components/sidebar-workspace-injection.test.tsx) 中：
     - 测试 `uses hook selection when activeWorkspaceSelection prop is omitted (upstream caller behavior unchanged)` 确实验证了不传 prop 时选用 hook selection。
     - 测试 `uses injected selection when activeWorkspaceSelection prop is provided` 验证了显式注入时覆盖 hook selection。

---

## 4. 新增模块与组件

| 文件路径                                                                                                                                       | 行数 | 角色与功能                                                                                                                                                                   |
| :--------------------------------------------------------------------------------------------------------------------------------------------- | :--- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/app/src/dual-screen/console/workspaces-model.ts`](packages/app/src/dual-screen/console/workspaces-model.ts)                         | 443  | 负责双屏下工作区派生数据模型。使用 `useShallow` 订阅 session store；聚合项目、工作区、agent、子智能体与 provider 子智能体；基于 `STATUS_BUCKET_ORDER` 排序并提取上屏选中态。 |
| [`packages/app/src/dual-screen/console/workspaces-model.test.ts`](packages/app/src/dual-screen/console/workspaces-model.test.ts)               | 301  | 模型单元测试（5个场景用例）。                                                                                                                                                |
| [`packages/app/src/dual-screen/console/console-workspaces-tab.tsx`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx)           | 403  | 下屏工作区 Tab 视图组件。组织项目卡片、工作区卡片、agent 行、子 agent 行与 provider 子 agent。                                                                               |
| [`packages/app/src/dual-screen/console/console-workspaces-tab.test.tsx`](packages/app/src/dual-screen/console/console-workspaces-tab.test.tsx) | 481  | 视图交互单元测试（6个场景用例）。                                                                                                                                            |
| [`packages/app/src/components/sidebar-workspace-injection.test.tsx`](packages/app/src/components/sidebar-workspace-injection.test.tsx)         | 171  | 上游组件注入隔离性单元测试（2个场景用例）。                                                                                                                                  |

---

## 5. 元素复用与 Token 核对清单

下屏界面元素全部复用现有组件与设计规范 Token，未私自创建新样式常量：

### 5.1 组件复用

1. **项目分组标题**：
   - 复用组件：[`SidebarSectionHeader`](packages/app/src/components/sidebar/sidebar-section-header.tsx#L12)（引用处：[`console-workspaces-tab.tsx:60-63`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L60-L63)）。
2. **状态指示胶囊**：
   - 复用组件：[`StatusBadge`](packages/app/src/components/ui/status-badge.tsx#L18)（引用处：[`console-workspaces-tab.tsx:116`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L116)、[`:161`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L161)、[`:214`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L214)、[`:242`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L242)）。
   - 状态文案复用：[`getStatusBucketLabel`](packages/app/src/hooks/sidebar-status-view-model.ts#L17) 提供标准国际化状态名称。
3. **触控高亮包裹**：
   - 复用组件：[`PressHighlight`](packages/app/src/components/ui/press-highlight.tsx#L6)（引用处：[`console-workspaces-tab.tsx:84-91`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L84-L91)、[`:145-151`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L145-L151)、[`:198-204`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L198-L204)）。
4. **Provider 动态图标**：
   - 复用 Hook：[`useProviderIcon`](packages/app/src/components/provider-icons.ts#L25) 渲染各 Agent / 子 Agent 的 Provider 品牌图标（引用处：[`console-workspaces-tab.tsx:136`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L136)、[`:200`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L200)、[`:222`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L222)）。
5. **Git 分支图标**：
   - 复用 Lucide 图标：`GitBranch`（引用处：[`console-workspaces-tab.tsx:93`](packages/app/src/dual-screen/console/console-workspaces-tab.tsx#L93)）。

### 5.2 样式 Token 复用（定义于 `packages/app/src/styles/theme.ts`）

- 表面色（Surface）：
  - `theme.colors.surface0`（根容器底色、次级嵌套子 agent 卡片背景）
  - `theme.colors.surface1`（工作区与 agent 卡片常态背景）
  - `theme.colors.surface3`（触控高亮按压背景 `rowHighlight`）
  - `theme.colors.surfaceSidebarSelected`（选中的工作区及活跃 Agent 高亮背景）
- 强调色与边框（Borders & Accents）：
  - `theme.colors.border`（常态卡片微细外框）
  - `theme.colors.accent`（选中卡片强调边框）
- 前景色（Text & Icons）：
  - `theme.colors.foreground`（主标题与工作区名称）
  - `theme.colors.foregroundMuted`（次级文字、子 agent 标题与图标）
- 间距（Spacing）与圆角（Radius）：
  - `theme.spacing[1]`、`theme.spacing[1.5]`、`theme.spacing[2]`、`theme.spacing[3]`、`theme.spacing[4]`、`theme.spacing[6]`、`theme.spacing[8]`
  - `theme.borderRadius.md`
- 触控高度（D6 规范）：
  - `minHeight: 40`，保证触控目标 $\ge 40\text{dp}$。

---

## 6. 测试套件与验证结果

### 6.1 单元测试执行

针对所有直接相关及修改的测试套件，执行命令：

```bash
npm --prefix packages/app test -- \
  src/dual-screen/console/workspaces-model.test.ts \
  src/components/sidebar-workspace-injection.test.tsx \
  src/dual-screen/console/console-workspaces-tab.test.tsx \
  src/dual-screen/console/console-shell.test.tsx \
  src/dual-top-clean.test.ts \
  --bail=1
```

**结果**：5 个测试文件全部通过，共 **34 个测试用例全部绿灯**。

详细测试清单：

- `src/dual-screen/console/workspaces-model.test.ts` (5 tests):
  - `groups all projects -> workspaces -> agents`
  - `sorts agents by STATUS_BUCKET_ORDER: needs_input -> failed -> attention -> running -> done`
  - `excludes archived and background agents from workspace agent list`
  - `derives upper screen visible workspace and active agent highlighting`
  - `identifies subagents and attaches them to parent agent`
- `src/components/sidebar-workspace-injection.test.tsx` (2 tests):
  - `uses hook selection when activeWorkspaceSelection prop is omitted (upstream caller behavior unchanged)`
  - `uses injected selection when activeWorkspaceSelection prop is provided`
- `src/dual-screen/console/console-workspaces-tab.test.tsx` (6 tests):
  - `renders empty state when no projects/workspaces exist`
  - `renders projects, workspaces, agents, and subagents with status badges`
  - `clicking workspace calls navigateToWorkspace with serverId and workspaceId`
  - `clicking agent calls navigateToAgent with serverId, agentId, and workspaceId`
  - `clicking Paseo subagent calls navigateToAgent`
  - `provider subagent cannot navigate and does not send messages`
- `src/dual-screen/console/console-shell.test.tsx` (11 tests):
  - Tab 切换、工作区 Tab 挂载、空提示抑制、未读红点显示等全部 11 个测试通过。
- `src/dual-top-clean.test.ts` (10 tests):
  - 与 P2-04 合并后的上屏净化逻辑全部 10 个测试通过。

### 6.2 质量检查通过记录

- **Typecheck**：全仓库 `npm run typecheck` 执行 `tsgo` 检查无错误，已通过（输出记录于 pre-commit 钩子日志）。
- **Lint**：`npm run lint` 检查 `oxlint` 0 warnings, 0 errors（输出见 [`thor-results/P2-05/checks/lint-output.txt`](thor-results/P2-05/checks/lint-output.txt)）。
- **Format**：`npm run format:check:files` 验证格式完全符合规范（输出见 [`thor-results/P2-05/checks/format-output.txt`](thor-results/P2-05/checks/format-output.txt)）。

---

## 7. 真机验证清单（交付下一批设备回归）

- [ ] **下屏工作区列表展示**：
  - 打开下屏控制台并切换到“工作区”标签。
  - 正确列出所有项目（带项目名称标题）及各项目下的工作区卡片。
  - 工作区卡片下缩进列出该工作区的所有普通 Agent 与子 Agent。
- [ ] **状态排序验证**：
  - 在同一项目或工作区下，处于 `needs_input`（等待确认/审批）的智能体排在最上方；依次往下为 `failed`、`attention`、`running`、`done`。
  - 项目和工作区右侧的胶囊状态由包含的最紧急智能体状态决定。
- [ ] **点击工作区导航**：
  - 点击某个工作区卡片，上屏立即切换到该工作区。
- [ ] **点击 Agent 导航**：
  - 点击某个智能体行（或 Paseo 子智能体），上屏立即切换并聚焦至该 Agent 会话 Tab。
- [ ] **高亮同步**：
  - 上屏当前展示的工作区在下屏工作区卡片上有明显高亮底色和边框。
  - 上屏当前活跃的 Agent Tab 在下屏 Agent 列表中高亮显示。
- [ ] **Provider 子智能体限制**：
  - Provider 子智能体（如文件搜索、内置工具等）带有 “Subagent” 标牌，点击时不进行误导性的普通会话发送。
- [ ] **单屏与侧边栏回归**：
  - 在关闭双屏（单屏常规手机或桌面）模式下，抽屉侧边栏和完整侧边栏行为、折叠、选中态与上游原本表现完全一致。
