# P2-05 核对

结论：合并前必须修改。优先级：①按任务卡复用侧边栏内容层及状态分组，修正项目名称优先级；②复用子 agent selector/行；③消除页面列表描边并核对触控间距。真机表现尚未验证。

基线：HEAD c3258da30；`git merge-base --is-ancestor origin/thor HEAD` 成功。审查范围为 `git diff origin/thor...HEAD -- packages`。

1. **复用：不符合。** 卡 `docs/thor/specs/P2-05-bottom-workspaces.md:13-14` 原文“复用侧边栏的内容层”“状态不重写”。`workspaces-model.ts:77-89` 自写状态排序，`:123-150` 自写聚合，`:153-236` 自写 agent 映射和排序，`:239-267` 自写项目/工作区排序，`:312-378` 自写过滤、索引和分组；`:365-368` 使用 `workspace.projectDisplayName || projectNameForWorkspace(workspace)`，覆盖了现有 `sidebar-workspaces-view-model.ts:128-132` 的 `projectCustomName ?? projectDisplayName` 优先级，设置自定义项目名称时会显示错误名称。`:18` 确实复用项目名称函数；`:172` 复用状态桶推导，但没有调用 `sidebar-status-view-model.ts:27-51` 的 `buildStatusGroups`。`console-workspaces-tab.tsx:73-246` 重画工作区、agent、两类子 agent 行，只有 `:60` 复用标题等基础组件。建议抽出侧边栏现有行供下屏传选中态和回调，使用 `createSidebarWorkspaceEntry`（sidebar-workspaces-view-model.ts:144-158）及 `buildStatusGroups`；三级树需要组合，不能假定现成列表直接提供完整树。新增 443+403 行并非全部重复：跨屏选择、层级组合、导航桥有实际需求，不能仅凭行数断言可删除数量。

2. **注入：不确定。** `sidebar-workspace-list.tsx:1973-1979` 先调用 `usePathname()` 和 `useActiveWorkspaceSelection()`，未提供 prop 时选择原 hook 值；`sidebar-status-list.tsx:157-161` 同理。下屏当前没有使用这两个列表，新增下屏模块没有路由 hook；若直接复用列表，即使注入 props 仍无条件调用路由 hook，需抽出无路由内容层。注入测试只覆盖部分选择逻辑，不足以证明所有原调用行为完全不变。

3. **点击和高亮：符合（静态核对）。** `console-workspaces-tab.tsx:77-81` 的 `navigateToWorkspace({serverId, workspaceId: workspace.id})`；`:132-137` 的 `navigateToAgent({serverId, agentId: agent.id, workspaceId})`。`workspaces-model.ts:393-395` 使用 `useVisibleWorkspace()`，`:417-427` 从 layout 的 focused pane/tab 派生 agent；`:334-335` 比较工作区。未发现新增 activeAgentId store。子 agent 行未使用 isActive，选中子 agent 的高亮仍需修正/验证。

4. **子 agent：不符合。** 卡 :17 原文“沿用 subagents/track.tsx 的行和 selector”；`workspaces-model.ts:97-120,180-201` 自行遍历和映射；`console-workspaces-tab.tsx:176-244` 自绘行。既有 `subagents/select.ts:76` 有 `selectSubagentsForParent`，`subagents/track.tsx:115-123,199-219` 使用行并区分 Paseo 与 provider。应抽出可复用行并使用 selector。provider 行 `console-workspaces-tab.tsx:226-230` 为 View，未作为可发送消息普通 agent 导航；但现有 track 的 provider 打开行为也因此缺失。

5. **设计：不符合。** `docs/design.md:3` 要求尺寸等使用 token，`console-workspaces-tab.tsx:274,299,317,331` 使用 `minHeight: 40`，`:362` 使用 `height: 16`；40dp 是卡规定的最低命中区，图标尺寸应取现有 token。`docs/design.md:93` 原文“uses spacing and surface, not borders”，该页面列表行 `console-workspaces-tab.tsx:282,308,326,340` 均有 `borderWidth: 1`。`:271,292,296` 间距为 theme.spacing[1]，需按 P2-UX.md:67 的“按钮之间至少留 8dp”确认交互行间实测距离。颜色取 theme，图标 GitBranch 与 provider 图标，未发现 useUnistyles；文案使用 t（`:75,85,239`），无说明段落，三种可点击行 minHeight 40；无设备截图，视觉和实际命中区不确定。

6. **性能：不确定。** `workspaces-model.ts:397-415` 用 `useShallow` 选择各 session 的 agents/workspaces map，`:432-441` memo 依赖这些 map；引用不变时流分片不会触发该计算。尚未验证实际流分片是否更换 agents map，不能据此断言所有分片均不重算；provider descriptors 任一变化也触发重算（`:430,441`）。

7. **检查。** `npm run typecheck` 通过；指定 9 个改动文件的 `npm run lint -- ...` 0 errors/0 warnings。`npm run format:check` 报 24 个文件格式问题（详见 `/tmp/p2-05-format.log`），全仓未通过，不能断言由本次代码引入。各测试日志位于 `/tmp/p2-05-*.test.*.log`。四个改动测试文件分别通过：注入 2、console shell 11、工作区视图 6、模型 5，共 24 例。测试涵盖点击参数、排序及 provider 不可导航等业务行为，但 mocked 模型/导航不能证明实际跨屏生效、原侧栏完整不变或流分片性能。

8. **SUMMARY 引用抽查（8 项）。** 下列均以实际 HEAD 为准：

- `ConsoleWorkspacesTab` 标为 :42-63：不准确，声明在 console-workspaces-tab.tsx:37，:42-63 是渲染部分。
- `STATUS_BUCKET_ORDER` utils/sidebar-agent-state.ts:36：存在，实际顺序需以源文件为准。
- `useVisibleWorkspace` 标为 workspaces-model.ts:407：错误，实际 :394。
- layout store :417-428：正确。
- `useShallow` 标为 :400-415：部分正确，首次调用 :398，第二次 :408。
- `SidebarSectionHeader` 引用 :60-63：正确。
- `StatusBadge` 引用 :116、:161、:214、:242：:116 错（实际工作区徽章 :106），其余正确。
- GitBranch 引用 :93：错误，实际 :97。
- `SidebarWorkspaceList` 注入入口标为 :1969-1980：范围涵盖选择回退，但声明实际 :1948。
- SUMMARY 称“所有新写样式未私自创建新样式常量”：不准确，样式中有硬编码尺寸与描边，详见第 5 项。

未启动 daemon、Metro、模拟器，未运行 Gradle/APK 或全套测试；未修改仓库文件。
