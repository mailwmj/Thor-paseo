# P2-24：下屏“状态”标签 结果报告

2026-11-10。分支 `p2-24-status-tab`，基于 `origin/thor`（`6c36d8013`）。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md` 的“通用”一节与 P2-24。本版是按 `docs/thor/reviews` 外的那份核对意见改过的第二版（复用抽共享 hook、高亮和“恒按状态分组”加守护测试）。

本机未跑 Gradle/APK、Metro、模拟器，**未碰设备**，未编译。

## 0. 一句话

“状态”标签 = 侧边栏自己的按状态分组 + 侧边栏自己的行 + 侧边栏自己的行级接线。为了让侧边栏和下屏共用同一份逻辑，行级接线抽成了 `useSidebarRowInputs`，置顶行拍平放进了 `buildSidebarProjection` 的输出；下屏自己的代码只剩“取 model、注入选中态、注入窗口前缀”这三件事。

## 1. 改了哪些文件（相对上一版提交）

| 文件                                                                       | 增/删     | 原因                                                                                                      |
| -------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------- |
| `packages/app/src/components/sidebar/use-sidebar-row-inputs.ts`（新）      | +84       | 抽出的共享 hook：主机徽章、主机能力、置顶开关、置顶重排、项目图标。侧边栏与下屏共用。                     |
| `packages/app/src/components/sidebar/use-sidebar-row-inputs.test.ts`（新） | +167      | 4 例：单/多主机徽章开关、行项目设置关闭、特性/图标透传、置顶重排只在真正变化时写。                        |
| `packages/app/src/dual-screen/console/status-model.ts`                     | +50 / −53 | 只剩“取侧边栏 model + 调共享 hook + 算两个空态标志”，不再抄接线。                                         |
| `packages/app/src/dual-screen/console/status-model.test.ts`（新）          | +105      | 4 例：分组/置顶原样透传、请求参数、行级输入透传、空态/过滤空态判定。                                      |
| `packages/app/src/components/sidebar/sidebar-projection.ts`                | +9        | 输出新增 `pinnedWorkspaceEntries`（置顶行拍平），下屏不再自己拍。                                         |
| `packages/app/src/components/sidebar/sidebar-projection.test.ts`           | +14       | 1 例：拍平结果正确，且 placements 领先于 entries 时不炸、直接跳过。                                       |
| `packages/app/src/components/sidebar/sidebar-model.tsx`                    | +9 / −2   | `groupModeOverride`（上一版）+ 把 `pinnedWorkspaceEntries` 暴露到 model。                                 |
| `packages/app/src/components/sidebar/sidebar-status-list.tsx`              | +71 / −8  | 抽出不读路由的内容层（上一版）+ 行级 handler 的窗口作用域（`handlerScope`，默认不传＝原 handlerId）。     |
| `packages/app/src/components/sidebar-workspace-list.tsx`                   | +19 / −69 | 改为调用 `useSidebarRowInputs`，grouped-mode 列表改用投影拍平好的置顶条目。                               |
| `packages/app/src/components/left-sidebar.tsx`                             | +7        | 把投影新增的 `pinnedWorkspaceEntries` 透传给 `SidebarWorkspaceList`。                                     |
| `packages/app/src/dual-screen/console/tabs/status-tab.tsx`                 | +54       | `ConsoleStatusTab`：挂侧边栏 model（`groupModeOverride="status"`），接列表并传 `handlerScope="console"`。 |
| `packages/app/src/dual-screen/console/tabs/status-tab.test.tsx`            | +472      | 8 例，见第 6 节。                                                                                         |

下屏自己写的代码：`status-model.ts` 50 行 + `status-tab.tsx` 54 行 = 104 行（上一版 156 行）。本版相对上一版，除本报告外的 12 个代码/测试文件共 +560 / −174 行；删掉的主要是从 `sidebar-workspace-list.tsx` 和 `status-model.ts` 里搬走的复制代码。

## 2. 先找到了什么：侧边栏的“按状态分组”是哪个函数

- 切换分组方式的选项：`stores/sidebar-view-store.ts:9` 的 `SidebarGroupMode = "project" | "status"`，侧边栏读 `useSidebarViewStore().groupMode`。
- 分组投影：`components/sidebar/sidebar-projection.ts:52` 的 `buildSidebarProjection`，`buildWorkspaceGroups` 里 `case "status"`（`:110`）调 `statusWorkspaceGroups(buildStatusGroups(...))`。
- 真正的按状态分组 view-model：`hooks/sidebar-status-view-model.ts:27` 的 `buildStatusGroups`（分组 + `STATUS_BUCKET_ORDER` 排序 + 组标题）。
- 状态行：`components/sidebar/sidebar-status-list.tsx:579` 的 `StatusWorkspaceRow`（本文件内使用），组头 `StatusGroupHeader`（`:490`），列表本体 `SidebarStatusWorkspaceList`（`:142`）/ 注入版 `SidebarStatusWorkspaceListContent`（`:155`）。

复用路径：`SidebarModelProvider(groupModeOverride="status")` → `useSidebarModel()` → `useSidebarRowInputs()` + `SidebarStatusWorkspaceListContent`。没有一行重新推导状态桶、分组顺序、置顶顺序或置顶排序。

## 3. 三处上游薄接入（都带 `// THOR(status-tab): …`）

1. **`groupModeOverride`**（`sidebar-model.tsx:62`）：下屏“状态”标签恒按状态投影，侧边栏不传时读用户设置，行为不变。
2. **不读路由的状态列表**（`sidebar-status-list.tsx:152`）：`StatusWorkspaceRow` 原本直调 `useActiveWorkspaceSelection()`（内部是 `useLocalSearchParams` + `usePathname`，Expo Router），下屏是第二个 RN root、没有 Router context。按 P2-11 的 `ControlledChangesSurface` 做法：`SidebarStatusWorkspaceListContent` 要求注入 `activeWorkspaceSelection`，往下穿到行的 `selected`；原 `SidebarStatusWorkspaceList`（`:146`）保留为调 hook 的 wrapper，侧边栏调用点没动。
3. **行级 handler 的窗口前缀**（`sidebar-status-list.tsx:139`、`:746`）：按键 dispatcher 两个 root 共享，同一个工作区的“归档”快捷键两边注册会互相覆盖。`StatusRowHandlerScopeContext` 默认 `null`（侧边栏保持原 `workspace-archive-<key>`），下屏传 `handlerScope="console"` → `console-workspace-archive-<key>`。

## 4. 复用的函数和组件（行号为本分支实际打开确认的）

| 复用的东西                                                | 位置                                                                                   | 用途                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------ |
| `useSidebarRowInputs`                                     | `components/sidebar/use-sidebar-row-inputs.ts:35`                                      | 行级接线（本卡新抽，侧边栏与下屏共用）     |
| `SidebarProjection.pinnedWorkspaceEntries`                | `components/sidebar/sidebar-projection.ts:28`、`:92`                                   | 置顶行拍平（本卡新加，共用）               |
| `buildStatusGroups`                                       | `hooks/sidebar-status-view-model.ts:27`                                                | 按状态分组、组内排序、组标题               |
| `statusWorkspaceGroups`                                   | `components/sidebar/sidebar-labels.ts:13`                                              | 转成 `SidebarWorkspaceGroup[]`             |
| `buildSidebarProjection`                                  | `components/sidebar/sidebar-projection.ts:52`                                          | 状态分组投影 + 置顶拆分 + 置顶拍平         |
| `usePinnedSidebarKeys` / `splitPinnedSidebarGroups`       | `hooks/use-sidebar-pins.ts:72`、`:114`                                                 | “置顶”一节的数据                           |
| `SidebarModelProvider` / `useSidebarModel`                | `components/sidebar/sidebar-model.tsx:53`、`:221`                                      | 侧边栏数据层（过滤、置顶、投影、图标目标） |
| `SidebarStatusWorkspaceListContent`                       | `components/sidebar/sidebar-status-list.tsx:155`                                       | 置顶节 + 状态组 + 行的整块列表             |
| `StatusWorkspaceRow` / `StatusGroupHeader`                | 同上 `:579`、`:490`                                                                    | 行、组头（含折叠、kebab、长按拖拽）        |
| `useLimitedSidebarGroup` / `selectSidebarGroupVisibility` | `components/sidebar/use-limited-sidebar-group.ts:18`、`sidebar-group-visibility.ts:54` | 组内超过 7 行时折叠，选中项提到最前        |
| `SidebarFilterEmptyState`                                 | `components/sidebar/empty-states.tsx:39`                                               | 侧边栏过滤筛空时的空态                     |
| `navigateToWorkspace`                                     | `components/sidebar/sidebar-status-list.tsx:618`                                       | 点行 → 上屏切到该工作区（行自带，没重写）  |
| `useSidebarWorkspacePinController` / `useProjectIcons`    | `hooks/use-sidebar-workspace-pin.ts:22`、`projects/icons.ts:75`                        | 置顶开关、项目图标（都在共享 hook 里）     |
| `useHostBadges` / `shouldShowSidebarHostLabels`           | `hosts/use-host-badges.ts:12`、`hooks/sidebar-workspaces-view-model.ts:464`            | 多主机时的主机徽章（单主机自动不显示）     |
| `useSidebarRowItems`                                      | `components/sidebar/display-preferences/model.ts:172`                                  | 行项目显示设置（决定要不要主机徽章）       |
| `hasVisibleOrderChanged` / `mergeWithRemainder`           | `utils/sidebar-reorder.ts:10`、`:1`                                                    | 置顶重排的顺序合并（在共享 hook 里）       |
| `useVisibleWorkspace`                                     | `dual-screen/shared/visible-workspace.ts:46`                                           | 上屏当前工作区 → 行的选中态                |

## 5. 交互与判定

- 置顶在最上（侧边栏同款 `sidebar-pinned-section`），下面依次 `需要输入`/`失败`/`待查看`/`运行中`/`已完成`，空组不渲染（`STATUS_BUCKET_ORDER`，`utils/sidebar-agent-state.ts:36`）。
- 点工作区行：行走自己的 `navigateToWorkspace` → 上屏切到该工作区。
- 当前上屏的工作区高亮：`selected` 由 `useVisibleWorkspace()` 注入；`ready=false` 时一律不高亮。
- 组内超过 7 行折叠，选中项被提到组内最前（`selectSidebarGroupVisibility` 原逻辑）。
- 下屏不显示快捷键数字徽章（`showShortcutBadges={false}`）。
- 没有项目时渲染空 View（`testID="console-tab-content-status"`），不加说明文字。

## 6. 测试

`packages/app` 下逐文件跑 `npx vitest run <file>`：

| 文件                                                                    | 例数 | 结果 | 覆盖                                                                                                                                                                                      |
| ----------------------------------------------------------------------- | ---- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/console/tabs/status-tab.test.tsx`                      | 8    | 通过 | 空态；置顶 + 三组状态与行；点行 `navigateToWorkspace`；截断组里选中项提到最前；`ready=false` 时不提行；**选中标记只落在当前行**；**provider 收到 `groupModeOverride="status"`**；过滤空态 |
| `src/dual-screen/console/status-model.test.ts`                          | 4    | 通过 | 分组/置顶原样透传；共享 hook 的入参是侧边栏的 projects + 图标目标；行级输入逐项透传；`isEmpty`/`filterEmpty` 真值表                                                                       |
| `src/components/sidebar/use-sidebar-row-inputs.test.ts`                 | 4    | 通过 | 单主机不显示徽章、多主机显示、行项目关闭时不显示；特性/图标透传；置顶重排只在可见顺序真变了才写入（`["b","a"]` → `["b","a","c"]`）                                                        |
| `src/components/sidebar/sidebar-projection.test.ts`（回归 + 1 例）      | 6    | 通过 | 两种分组方式的图标覆盖、置顶投影、快捷键顺序、**置顶拍平**（含缺 entry 时跳过）                                                                                                           |
| `src/components/sidebar-workspace-list.test.tsx`（回归）                | 15   | 通过 | 侧边栏列表行为未变                                                                                                                                                                        |
| `src/components/workspace-shortcut-targets-subscriber.test.tsx`（回归） | 5    | 通过 | `SidebarModelProvider` 的另一个调用方                                                                                                                                                     |
| `src/dual-screen/console/workspaces-model.test.ts`（回归）              | 9    | 通过 | 同用 `buildStatusGroups`                                                                                                                                                                  |

**两条守护测试确实会失败（实跑过）**：

- 去掉 `status-tab.tsx` 的 `groupModeOverride="status"` → `projects in status mode…` 失败（1 failed | 7 skipped，只跑了这一例）。
- 把 `isStatusRowSelected` 改成恒 `false`（临时加 `false && …` 再还原）→ `marks exactly the row whose workspace…` 失败（1 failed | 7 passed）。

“选中”为什么用 stub 断言：侧边栏的行把选中画在 unistyles 上，jsdom 里 `theme.colors.*` 解析为空（`styles.sidebarRowSelected` 实测 `{}`），`aria-selected` 也不在这批行上（行是 `role="button"` 的 Pressable，这版 RNW 不映射 `accessibilityState`）。所以测试把 `SidebarWorkspaceContextMenu` 换成同名 stub，保留它的 `onPress`，并把 `accessibilityState.selected` 暴露成 `data-selected`——被断言的仍是行组件自己算出来的选中态。

## 7. 检查命令与结果（照实记录）

- `npm run typecheck`（`packages/app`，`tsgo --noEmit`）：通过，无输出。提交时 lefthook 的 pre-commit 又跑了全仓 `npm run typecheck`，通过。
- **oxlint**（任务卡指定的 `npm run lint -- <12 个改动文件>`）：0 warnings / 0 errors；仓库根 `npm run lint`（全仓 5431 文件）同样 0 / 0。
- **`packages/app` 的 eslint**（`npx eslint <改动文件>`，即 `expo lint` 用的那套规则）：报 8 errors / 4 warnings。逐条核对后，**8 个 error 全部落在本次没改的上游代码**，`origin/thor` 上同一语句就有：
  - `components/left-sidebar.tsx:190`（effect 内 setState）、`:762/:763/:768`（ref 赋值）——本卡在该文件只加了 7 行 `pinnedWorkspaceEntries` 透传；
  - `components/sidebar-workspace-list.tsx:903`、`:1092`（`didLongPressRef.current = false`）、`:2215`（effect 内 setState）；
  - `components/sidebar/sidebar-status-list.tsx:899`（`didLongPressRef.current = false`）。
    （核对方式：`git show origin/thor:<file> | grep -n` 能在对应语句上找到同一行。）我新增的行没有 error；4 个 warning 是测试文件的 `import/first` 与 dist `.d.ts` 的 `import/no-duplicates`，同一个文件里上游既有写法一致。
- `npm run format:files -- <改动文件>`：已格式化；`git diff --check` 干净。
- **环境偏差**：worktree 里 `npm ci` 装不上（`npm error network`），按任务卡兜底条款用主工作区的依赖跑测试与检查：在 worktree 内建 `node_modules` 与各 `packages/*/node_modules` 的 junction 指向主工作区同名目录，未修改主工作区任何文件；这些目录已被 gitignore，不在提交里，worktree 用完即删。

## 8. 真机验证清单（留给家里）

- [ ] 下屏“状态”标签：置顶在最上，然后按状态分组；组标题右侧没有多余文字。
- [ ] 点一个工作区行：上屏切到那个工作区；当前项高亮。
- [ ] 上屏切换工作区后，下屏高亮跟着变（不用重进标签）。
- [ ] 组内行多时出现“展开更多”，展开不丢行；选中项被提到最前。
- [ ] 置顶行可以长按拖动换序，退出再进顺序保留。
- [ ] 一个项目都没有时，内容区为空、没有提示文字。
- [ ] 侧边栏（上屏/单屏）分组方式、选中、拖拽、菜单、归档快捷键行为不变。
- [ ] 同时打开上屏侧边栏和下屏“状态”标签，按归档快捷键只作用于当前窗口的那一行（`handlerScope` 生效）。
- [ ] 侧边栏设了标签过滤后，下屏“状态”标签只剩过滤后的项目（复用侧边栏 model 的直接结果）。
- [ ] 行可点高度与行间距沿用 `density.rowHeight`，不误触。

## 9. 没做 / 已知风险

- 手柄十字键在列表里移动（P2-14 的范围）没做。
- 未真机验证：下屏第二个 RN root 里挂 `SidebarModelProvider`（目录需求、`useWorkspaceStructure` 订阅、标签投影）在真实 daemon 下的表现；状态行的 kebab 菜单、重命名/归档浮层在下屏窗口里的呈现（沿用 P2-01 的 portal 方案，但本卡无设备可验）。
- 下屏没有排序/过滤入口：列表跟随侧边栏的 `showBackground`、标签过滤、项目过滤。若希望“状态”标签无视这些过滤，需要另开卡在 model 层关掉过滤。
- `console-shell.tsx` 的 `renderTabContent()` 里还没有 `status` 分支（P2-23 负责接线），本分支的标签内容不会被下屏渲染；合并后由 P2-23 的版本接上。
