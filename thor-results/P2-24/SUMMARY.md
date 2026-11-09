# P2-24：下屏“状态”标签 结果报告

2026-11-10。分支 `p2-24-status-tab`，基于 `origin/thor`（`6c36d8013`）。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md` 的“通用”一节与 P2-24。

本机未跑 Gradle/APK、Metro、模拟器，**未碰设备**，未编译。

## 0. 一句话

“状态”标签 = 侧边栏自己的按状态分组 + 侧边栏自己的行，只在两处对上游做了薄接入：给侧边栏 model 加一个分组方式覆盖参数，把状态列表抽出一个不读路由、由调用方注入选中态的版本（P2-11 同款 wrapper 做法）。

## 1. 改了哪些文件

| 文件                                                                  | 增/删    | 原因                                                                                                          |
| --------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| `packages/app/src/dual-screen/console/tabs/status-tab.tsx`（新）      | +53      | `ConsoleStatusTab`：挂侧边栏 model（强制 `status` 分组），把 model 接到侧边栏状态列表。                       |
| `packages/app/src/dual-screen/console/status-model.ts`（新）          | +103     | `useConsoleStatusModel`：从侧边栏 model 取分组/置顶，并按侧边栏 grouped-mode 列表的同一组输入接线。           |
| `packages/app/src/dual-screen/console/tabs/status-tab.test.tsx`（新） | +386     | 6 例：空态、置顶 + 三组状态、点行上屏切过去、选中项在截断组里被提到最前、就绪前的选中、过滤空态。             |
| `packages/app/src/components/sidebar/sidebar-model.tsx`               | +9 / −2  | `// THOR(status-tab)`：新增可选 `groupModeOverride`，不传时读用户设置，侧边栏行为不变。                       |
| `packages/app/src/components/sidebar/sidebar-status-list.tsx`         | +51 / −8 | `// THOR(status-tab)`：抽出 `SidebarStatusWorkspaceListContent`（选中态注入），原入口保留为读路由的 wrapper。 |

新写代码 103 + 53 = 156 行（不含测试 386 行）；上游改动 +60 / −10。

## 2. 先找到了什么：侧边栏的“按状态分组”到底是哪个函数

- 切换分组方式的选项：`stores/sidebar-view-store.ts:9` 的 `SidebarGroupMode = "project" | "status"`（另有 label 模式在持久化 schema 里），侧边栏 UI 读 `useSidebarViewStore().groupMode`。
- 分组投影：`components/sidebar/sidebar-projection.ts:52` 的 `buildSidebarProjection`，`switch (input.groupMode)` 在 `:103`（`case "project"` 不分组）；按状态分支调用 `statusWorkspaceGroups(buildStatusGroups(...))`。
- 真正的按状态分组 view-model：`hooks/sidebar-status-view-model.ts:27` 的 `buildStatusGroups`（分组 + `STATUS_BUCKET_ORDER` 排序 + 组标题 `getStatusBucketLabel`）。
- 状态行：`components/sidebar/sidebar-status-list.tsx:570` 的 `StatusWorkspaceRow`（只在本文件内使用），组头 `StatusGroupHeader`（`:481`），列表本体 `SidebarStatusWorkspaceList`。

所以复用路径是：`SidebarModelProvider(groupModeOverride="status")` → `useSidebarModel()` → `SidebarStatusWorkspaceListContent`。没有一行重新推导状态桶、分组顺序或置顶顺序。

## 3. 行组件为什么不改一行就能用：一处路由依赖

`StatusWorkspaceRow` 里原来直接调 `useActiveWorkspaceSelection()`（`stores/navigation-active-workspace-store/index.ts:79`），它内部是 `useLocalSearchParams()` + `usePathname()`——**Expo Router 的 hook**。下屏是第二个 RN root，没有 Router context，直接用会抛。

按任务卡指的 P2-11 做法（`git/diff-pane.tsx` 的 `ControlledChangesSurface`）：

- 新导出 `SidebarStatusWorkspaceListContent`（`sidebar-status-list.tsx:149`）：`activeWorkspaceSelection` 变为必填 prop，往下穿到 `StatusGroupList` → `StatusGroupRows` → `StatusWorkspaceRow`（`selected` prop，`:570`）。整棵树不再有任何路由 hook。
- 原 `SidebarStatusWorkspaceList`（`:134`）保留为 wrapper：调一次 `useActiveWorkspaceSelection()` 后原样透传。侧边栏调用点一行没动。

这带来一个副作用，也正好是“选中”的落点：下屏用 `useVisibleWorkspace()`（`dual-screen/shared/visible-workspace.ts:46`，上屏发布、下屏读取）注入选中态，不再依赖路由。

## 4. 复用的函数和组件（行号均为本分支实际打开确认的）

| 复用的东西                                                | 位置                                                                                   | 用途                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `buildStatusGroups`                                       | `hooks/sidebar-status-view-model.ts:27`                                                | 按状态分组、组内排序、组标题                   |
| `statusWorkspaceGroups`                                   | `components/sidebar/sidebar-labels.ts:13`                                              | 转成 `SidebarWorkspaceGroup[]`                 |
| `buildSidebarProjection`（`case "status"`）               | `components/sidebar/sidebar-projection.ts:52`、`:103`                                  | 状态分组投影 + 置顶拆分                        |
| `usePinnedSidebarKeys` / `splitPinnedSidebarGroups`       | `hooks/use-sidebar-pins.ts:72`、`:114`                                                 | “置顶”一节的数据                               |
| `SidebarModelProvider` / `useSidebarModel`                | `components/sidebar/sidebar-model.tsx:51`、`:220`                                      | 侧边栏数据层（过滤、置顶、投影、图标目标）     |
| `SidebarStatusWorkspaceListContent`                       | `components/sidebar/sidebar-status-list.tsx:149`                                       | 置顶节 + 状态组 + 行的整块列表                 |
| `StatusWorkspaceRow` / `StatusGroupHeader`                | 同上 `:570`、`:481`                                                                    | 行、组头（含折叠、kebab、长按拖拽）            |
| `useLimitedSidebarGroup` / `selectSidebarGroupVisibility` | `components/sidebar/use-limited-sidebar-group.ts:18`、`sidebar-group-visibility.ts:54` | 组内超过 7 行时折叠，选中项提到最前            |
| `SidebarFilterEmptyState`                                 | `components/sidebar/empty-states.tsx:39`                                               | 侧边栏过滤筛空时的空态                         |
| `navigateToWorkspace`                                     | `components/sidebar/sidebar-status-list.tsx:609`                                       | 点行 → 上屏切到该工作区（行自带，没重写）      |
| `useSidebarWorkspacePinController`                        | `hooks/use-sidebar-workspace-pin.ts:22`                                                | 行/菜单里的置顶开关                            |
| `useProjectIcons`                                         | `projects/icons.ts:75`                                                                 | 状态行上的项目图标                             |
| `useHostBadges` / `shouldShowSidebarHostLabels`           | `hosts/use-host-badges.ts:12`、`hooks/sidebar-workspaces-view-model.ts:464`            | 多主机时的主机徽章（单主机自动不显示）         |
| `useSidebarRowItems`                                      | `components/sidebar/display-preferences/model.ts:172`                                  | 行项目显示设置（决定要不要主机徽章）           |
| `hasVisibleOrderChanged` / `mergeWithRemainder`           | `utils/sidebar-reorder.ts:10`、`:1`                                                    | 置顶行拖拽后的顺序持久化（与侧边栏同一份逻辑） |
| `useVisibleWorkspace`                                     | `dual-screen/shared/visible-workspace.ts:46`                                           | 上屏当前工作区 → 行的选中态                    |

接线方式照抄侧边栏的 `SidebarGroupedModeList`（`components/sidebar-workspace-list.tsx:2076`）与其父 `SidebarWorkspaceList` 的输入（`:1969`–`:2010` 的 host badges / pin / reorder）。没有照抄的是：`usePathname`、快捷键徽章、`listHeaderComponent`、手势 ref。

## 5. 为什么必须新写 156 行

- 下屏没有 Router context：`SidebarWorkspaceList`（侧边栏的完整入口）第一行就是 `usePathname()`，不能用；能直接复用的是它下面那一层 `SidebarStatusWorkspaceList`，但它的输入（host badges、pin 支持、置顶重排、项目图标）由父组件现算，属于必须接线的东西。
- 分组方式：`SidebarModelProvider` 的投影跟随用户设置；下屏“状态”标签必须恒为状态分组，所以加了 `groupModeOverride`（9 行）。
- 选中态来源不同：上屏/下屏共享的是 `visible-workspace`，不是路由，所以抽出注入版列表（51 行，其中 30 行是把 `activeWorkspaceSelection` 往下穿）。

## 6. 交互与判定

- 置顶在最上（侧边栏同款 `sidebar-pinned-section`），下面依次 `需要输入`/`失败`/`待查看`/`运行中`/`已完成`，空组不渲染（`STATUS_BUCKET_ORDER` 的顺序，`utils/sidebar-agent-state.ts:36`）。
- 点工作区行：`navigateToWorkspace` → 上屏切到该工作区（行为与 P2-05 的 `ConsoleWorkspacesTab` 一致）。
- 当前上屏的工作区高亮：行的 `selected` 由 `useVisibleWorkspace()` 注入；上屏还没发布选择时（`ready=false`）一律不高亮。
- 组内超过 7 行时折叠，选中项被提到组内最前（`selectSidebarGroupVisibility` 的原逻辑，下屏直接受益）。
- 快捷键数字徽章在下屏关闭（`showShortcutBadges={false}`）：下屏没有侧边栏的键盘快捷键。
- 没有项目时渲染空 View（`testID="console-tab-content-status"`），不加任何说明文字。

## 7. 测试

`packages/app` 下逐文件跑（`npx vitest run <file>`）：

| 文件                                                                    | 例数 | 结果 | 覆盖                                                                                                                                                                       |
| ----------------------------------------------------------------------- | ---- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/console/tabs/status-tab.test.tsx`                      | 6    | 通过 | 空态；置顶 + 三组状态与行（真实行组件、真实组头）；点行 `navigateToWorkspace({serverId, workspaceId})`；选中项在截断组里提到最前；`ready=false` 时不高亮也不提行；过滤空态 |
| `src/components/sidebar-workspace-list.test.tsx`（回归）                | 15   | 通过 | 上游列表行为未变（含分组投影/行）                                                                                                                                          |
| `src/components/sidebar/sidebar-projection.test.ts`（回归）             | 5    | 通过 | `buildSidebarProjection` 两种分组方式                                                                                                                                      |
| `src/components/workspace-shortcut-targets-subscriber.test.tsx`（回归） | 5    | 通过 | `SidebarModelProvider` 的另一个调用方                                                                                                                                      |
| `src/dual-screen/console/workspaces-model.test.ts`（回归）              | 9    | 通过 | 同用 `buildStatusGroups`                                                                                                                                                   |

关于“高亮”这条：jsdom 里读不到选中样式——侧边栏的行用 unistyles 上色，而测试环境里 `theme.colors.*` 解析为空（`styles.sidebarRowSelected` 实测量为 `{}`），`aria-selected` 也不在这批行上（行是 `role="button"` 的 Pressable，旧版 RNW 不把 `accessibilityState.selected` 映射成 aria 属性）。所以测试改为断言注入选中态的**可观测后果**：同一份 selection 决定“截断组里被提到最前的是哪一行”，并另有一例证明 `ready=false` 时该提升不发生。选中到底画成什么颜色，属于上游行组件，本卡没改。

- `npm run typecheck`（`packages/app`，`tsgo --noEmit`）：通过，无输出。提交时 lefthook 的 pre-commit 又跑了全仓 `npm run typecheck`（所有 workspace），同样通过。
- `npm run lint -- <5 个改动文件>`：0 warnings / 0 errors。
- `npm run format:files -- <同上>`：已格式化；`git diff --check` 干净。

**环境偏差（如实记录）**：worktree 里 `npm ci` 装不上（网络失败，`npm error network`），因此按任务卡的兜底条款，测试与检查用主工作区的依赖跑：在 worktree 内建了 `node_modules`、`packages/app/node_modules` 两个 junction 指向主工作区同名目录（只在 worktree 内，未改主工作区任何文件）。`node_modules` 已被 gitignore，不在提交里。

## 8. 真机验证清单（留给家里）

- [ ] 下屏“状态”标签：置顶在最上，然后按状态分组，组标题右侧无多余文字。
- [ ] 点一个工作区行：上屏切到那个工作区；当前项高亮。
- [ ] 组内行多时出现“展开更多”，展开后不丢行；选中项被提到最前。
- [ ] 上屏切换工作区后，下屏高亮跟着变（不需要重新进标签）。
- [ ] 置顶行可以长按拖动换序，退出再进顺序保留。
- [ ] 一个项目都没有时，标签内容区是空的（没有提示文字）。
- [ ] 侧边栏本身（上屏/单屏）分组方式、选中、拖拽、菜单行为不变。
- [ ] 侧边栏设了标签过滤后，下屏“状态”标签跟着只剩过滤后的项目（这是复用侧边栏 model 的直接结果）。
- [ ] 下屏打开“状态”标签时，行可点高度和行间距不误触（沿用 `density.rowHeight`）。

## 9. 没做 / 已知风险

- 手柄十字键在列表里移动（P2-14 的范围）没做。
- 未真机验证：下屏第二个 RN root 里挂 `SidebarModelProvider`（`useSidebarWorkspacesList` 的目录需求、`useWorkspaceStructure` 订阅、标签投影）在真实 daemon 下的表现；以及状态行的 kebab 菜单、重命名弹窗、重命名/归档这类浮层在下屏窗口里是否正常呈现（沿用 P2-01 的 portal 方案，但本卡没有设备可验）。
- 下屏没有排序/过滤入口：列表跟随侧边栏的 `showBackground`、标签过滤、项目过滤设置。若希望“状态”标签无视这些过滤，需要另开卡，在 model 层把过滤关掉。
- `console-shell.tsx` 的 `renderTabContent()` 里还没有 `status` 分支（P2-23 负责接线），本分支的标签内容不会被下屏渲染；合并后由 P2-23 的版本接上。
