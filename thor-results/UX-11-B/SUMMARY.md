# UX-11 B：下屏“项目”标签复用上游侧边栏（`ux11-b`）

基线 `origin/v040-rc`（`86327e2bd`）。分支 `ux11-b`，worktree `.thor-tmp/ux11-b`，依赖就地 `npm install`。没编包、没碰设备、没重启 daemon、没跑 CLI onboarding。

## 复用了哪些上游组件

- `components/sidebar-workspace-list.tsx`：整页内容就是它。已置顶分组、项目头行（字母头像、`+` 新建工作区、`⋮` 项目菜单）、工作区行（状态点、标题、`⋮` 工作区菜单）、按状态分组时的分组标题，全部原样。
- `components/sidebar/sidebar-status-list.tsx`：用户把分组方式切到状态/标签时，工作区行由它画（`SidebarGroupedModeList` 分支），同样是上游行。
- `components/sidebar/sidebar-model.tsx`（`SidebarModelProvider` + `useSidebarModel`）：数据层与上屏侧边栏同一份；收起状态直接是 `stores/sidebar-collapsed-sections-store`，两屏同步。
- `components/sidebar/display-preferences/menu.tsx`：筛选/分组按钮，放在列表头（`listHeaderComponent`）。
- ⋮ 菜单与 `+` 的动作全是上游原有的，没有另做菜单、没有另写新建流程。

## 薄接入在哪（都带 `// THOR(ux-11)`，默认不传即上游行为）

1. `sidebar-workspace-list.tsx`：新增可选 `workspacePressOverride` 与 `useRowFocus`，由一个 context 分发给行/`+`/`⋮`；`WorkspaceRowItem` 有 override 时不再 `navigateToWorkspace`。项目行的 A = 上游的收起/展开；`+` 的 A = 上游的新建工作区（语义不变，仍在上屏打开）。
2. `sidebar-status-list.tsx`：新增可选 `useRowFocus`（行与 ⋮）。
3. `sidebar-workspace-menu.tsx`：`⋮` 触发按钮可接收焦点注册。
4. 新增 `components/sidebar/sidebar-row-focus.tsx`：`SidebarRowFocusHook` 契约、空操作默认值、行 id、`SidebarMenuTrigger`（A 走菜单自己的 `setOpen`）。**不 import `@/dual-screen`**，钩子由下屏以 prop 传入。

## 下屏这一页（`dual-screen/console/console-workspaces-tab.tsx`，重写）

`SidebarModelProvider` + `SidebarWorkspaceList`，两处行为：工作区行按下 → `latestTopLevelAgentId` 有 agent 就 `openBottomConversation`（下屏开对话），没有就只切上屏；十字键焦点由 `useConsoleRowFocus` 注入，id 前缀 `console-projects:`。原来的自绘行代码与其测试（`console-workspaces-tab.test.tsx` 旧版）已删除。

## 验证

- `npx tsgo --noEmit`（packages/app）：通过。
- `npx vitest run src/dual-screen src/components/sidebar src/components/sidebar-workspace-list.test.tsx src/components/sidebar-callout-slot.test.tsx src/components/workspace-shortcut-targets-subscriber.test.tsx`：102 文件 / 861 测试通过。唯一失败的文件是 `empty-states.browser.test.tsx`（Playwright 的 Chromium 未安装，environment 限制，与本次改动无关）。
- 新增测试：`console-workspaces-tab.test.tsx`（5 条：模型透传、行按下开下屏对话、无 agent 只切上屏、焦点落在前缀化 id 且 A 生效、空列表）、`sidebar-row-focus.test.tsx`（4 条：无钩子不注册、传参、id 不重复、`⋮` 按 A 打开）。
- `oxlint`（改动文件）0 warning 0 error；`oxfmt --check` 通过；`git diff --check` 通过。

## 未做 / 需要裁决

1. **焦点不会自动滚动到视口**：列表自己的 ScrollView 在出参里没有 ref，`useThorFocusable` 拿不到 `scrollIntoView`。往下走出屏幕后焦点环会停在屏幕外，需要再给上游列表加一个可选的 `scrollRef` 才能修。
2. **列表头只有一个筛选/分组按钮，没有“Workspaces”标题**：标题在上游是硬编码英文，下屏是中文界面，没有对应的 i18n key，先不写标题。
3. 只做了单测与静态检查；排版、行高、触摸和十字键的真机观感都未验证（本会话不碰设备）。
4. `npm install` 会改写根 `package-lock.json`，已还原，未提交。
5. 上屏侧边栏行为未变，但没有为此单独写回归测试；现有 861 条含侧边栏既有用例全通过。
