# P2-26：下屏"更多"标签

2026-11-09。分支 `p2-26-more-tab`。第一版基于 `origin/thor`（`6c36d8013`）；本轮已合入 `origin/thor`（P2-23 下屏标签重排，`4baf3b20b`）和 `origin/p2-25-usage-tab`，并按核对意见改完。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md`。

## 1. 做了什么

`src/dual-screen/console/tabs/more-tab.tsx` 导出 `ConsoleMoreTab`（不接收 props），被 `console-shell.tsx` 的 `renderTabContent()` 作为"更多"标签的内容挂载（P2-23 接线）。

- 入口列表按任务卡顺序：文件、Git、主机、历史、搜索、定时任务、设置。
- 每个入口点进去是二级页面，页头是一个返回按钮 + 该入口的标题。
- **当前打开哪一页由 store 决定**：`console-tab-store` 的 `moreSubpage`。进入子页和返回都走 `setMoreSubpage`；`setActiveTab` 会清空它，所以从标签栏进"更多"永远落在入口列表；胶囊等外部入口用 `openMoreSubpage("git")` 直接进 Git 页。
- 页面内容全部复用原版组件，没有重写任何上游界面。

| 入口     | 子页内容                                           | 复用方式                                                                       |
| -------- | -------------------------------------------------- | ------------------------------------------------------------------------------ |
| 文件     | 当前可见工作区的文件树，点文件在上屏主区域打开标签 | 直接挂 `FileExplorerPane`；打开用 `openWorkspaceTargetAtLocation(..., "main")` |
| Git      | 现有下屏 Git 标签                                  | 直接挂 `ConsoleGitTab`                                                         |
| 主机     | 已登记主机 + 连接状态点，点主机打开它的主机页      | `useHosts` + `HostStatusDot` + `openHostOverview`                              |
| 历史     | 侧边栏"历史"那张表（含主机筛选、搜索、导入会话）   | 复用 `SessionsScreenContent`（本卡把主体导出）                                 |
| 搜索     | **在上屏打开**原版命令中心                         | 见第 4 节                                                                      |
| 定时任务 | 原版定时任务列表（含新建/编辑 sheet）              | 复用 `SchedulesScreenContent`（本卡把主体导出）                                |
| 设置     | **在上屏打开**原版设置页                           | 见第 4 节                                                                      |

文案全部复用已有的 i18n key，没有新增字符串、没有改 9 个语言文件：
`console.tabs.files`、`console.tabs.git`、`sidebar.actions.hosts`、`sidebar.sections.sessions`、`sidebar.sections.search`、`sidebar.sections.schedules`、`sidebar.actions.settings`、`common.actions.back`（逐个在 `ar/es/fr/ja/ko/pt-BR/ru/zh-CN/en` 中确认存在）。

## 2. 复用的函数和组件（亲自打开核对）

| 元素                                       | 路径:行号                                        | 用途                                                                           |
| ------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `ConsoleGitTab`                            | `src/dual-screen/console/console-git-tab.tsx:34` | Git 子页整体                                                                   |
| `FileExplorerPane`                         | `src/components/file-explorer-pane.tsx:414`      | 文件子页；props 就是 `serverId/workspaceId/workspaceRoot/onOpenFile`，不读路由 |
| `openWorkspaceTargetAtLocation`            | `src/workspace-tabs/open-beside.ts:102`          | 文件子页点文件 → 上屏主区域标签（`location: "main"`）                          |
| `buildWorkspaceTabPersistenceKey`          | `src/workspace-tabs/model.ts:58`                 | `serverId:workspaceId` 作为标签键                                              |
| `useVisibleWorkspace`                      | `src/dual-screen/shared/visible-workspace.ts:46` | 读上屏当前工作区（P2-03）                                                      |
| `useWorkspaceDirectory`                    | `src/stores/session-store-hooks/index.ts:92`     | 工作区目录，作为文件树根                                                       |
| `useHosts`                                 | `src/runtime/host-runtime.ts:2989`               | 主机列表                                                                       |
| `HostStatusDot`                            | `src/components/host-status-dot.tsx:8`           | 主机连接状态点                                                                 |
| `openHostOverview`                         | `src/navigation/settings-navigation.ts:20`       | 主机 → 主机页（与侧边栏同一个入口）                                            |
| `openSettingsRoot`                         | `src/navigation/settings-navigation.ts:26`       | 设置 → 上屏 `/settings`（本卡新增，见第 4 节）                                 |
| `SessionsScreenContent`                    | `src/screens/sessions-screen.tsx:82`             | 历史子页（本卡导出）                                                           |
| `SchedulesScreenContent`                   | `src/screens/schedules-screen.tsx:73`            | 定时任务子页（本卡导出）                                                       |
| `setCommandCenterOpen`                     | `src/stores/keyboard-shortcuts-store.ts:62`      | 搜索 → 原版命令中心                                                            |
| `PressHighlight`                           | `src/components/ui/press-highlight.tsx:6`        | 入口行、返回按钮（P2-20 规定不许裸 `Pressable`）                               |
| `DensityIcon`                              | `src/components/ui/density-icon.tsx:29`          | 行图标、返回图标                                                               |
| `density.rowHeight` / `density.iconButton` | `src/styles/density.ts:24`、`:28`                | 行高与返回按钮尺寸（D6：可点区域 ≥ 40dp）                                      |
| `useConsoleTabStore`                       | `src/dual-screen/console/console-tab-store.ts`   | `moreSubpage` + `setMoreSubpage`（P2-23 的版本，本卡不改这个文件）             |

## 3. 新写的行数，以及为什么不能全部复用

- `tabs/more-tab.tsx`：约 340 行（含样式）。测试：`more-tab.test.tsx`（11 项）、`more-tab-page-headers.test.tsx`（4 项）。
- 上游薄接入（均标 `// THOR(more-tab)`）：
  - `sessions-screen.tsx` / `schedules-screen.tsx`：主体函数导出；`MenuHeader` 从主体里移到路由外壳（它读抽屉/路由上下文，下屏没有）。
  - `navigation/settings-navigation.ts`：新增 `openSettingsRoot()`。
  - `test-stubs/lucide-react-native.ts`：补 `CalendarClock`（测试替身里缺这个图标）。
  - 两个挂载 `ConsoleShell` 的测试：mock 掉 `tabs/status-tab`、`tabs/usage-tab`、`tabs/more-tab`（见第 6 节）。
- `console-tab-store.ts` / `console-tab-store.test.ts` 保持 P2-23 的版本，本卡一个字没改：`ConsoleMoreSubpage` 的 7 个 id 也保持原样，改用"消费时过滤"的办法消除空页（见第 4 节）。
- 为什么这 340 行不能省：任务卡要求的"一列入口 + 二级页 + 返回"这个壳本来不存在（P2-23 只建了占位 View）。壳里剩下的都是复用：每个子页只是把原版内容组件挂上去，没有重写列表、表单、文件树、Git。

## 4. 走"在上屏打开"的两处，以及空页怎么消除

1. **搜索**：原版搜索就是命令中心（`src/command-center/command-center.tsx`，1176 行），依赖键盘焦点作用域、`KeyboardShortcutsStore`、上屏的滚动/命中层，抽出无路由主体远超 150 行。改为从下屏 `setCommandCenterOpen(true)`，命令中心在上屏原样打开——和侧边栏 `SidebarSearchRow` 走的是同一条路（`src/components/sidebar/sidebar-nav-rows.tsx:148-153`）。
2. **设置**：`src/screens/settings-screen.tsx` 1575 行，正文依赖 `useRouter`、`useFocusEffect`、`useSafeAreaInsets`、桌面标题栏、`Alert` 确认框，还要在 9 个分区之间二次导航；抽出成本远超 150 行，且会与上屏设置页维护两份。改为 `openSettingsRoot()` → `router.push("/settings")`，上屏原版设置页打开（侧边栏 `handleSettings` 同款，`src/components/left-sidebar.tsx:201-204`）。
   - **下屏代码不再静态 import `expo-router`**：改成调用 `navigation/settings-navigation.ts` 里新增的 `openSettingsRoot()`，路由知识留在上游导航层。
3. **搜索和设置不进 `ConsoleMoreSubpage`？** 核对意见给了两个选项，这里选"消费时过滤"，理由：`console-tab-store.ts` 这一轮要求保持 P2-23 的版本，`ConsoleMoreSubpage` 就在那个文件里；而"哪几页由下屏自己画"本来就是本标签的职责。实现：
   - `more-tab.tsx` 里的 `LOWER_PAGES`（files/git/hosts/history/schedules）+ `isLowerPage()` 守卫，`renderPageBody()` 只接受这 5 个 id，**没有 `return null` 分支**（穷举 switch）。
   - 入口表用判别联合：`opens: "subpage"` 的只能是那 5 个 id，`opens: "upper"` 的只能是 search/settings，类型上就到不了空页。
   - 万一外部把 `moreSubpage` 设成 search/settings（今天没有调用方），标签渲染入口列表而不是空白页；有测试覆盖这一条。
4. **文件**：任务卡写的是"文件子页用现在下屏的'文件'标签内容"，但 P2-23 之后下屏已经没有"文件"标签，也没有可复用的下屏文件内容（P2-09 未做）。所以这里直接挂 P2-09 计划复用的同一个内容组件 `FileExplorerPane`，并把点文件改成"上屏主区域打开标签"。**P2-09 落地后应把这里换成它的 `tabs/files-tab.tsx`**，本卡这一处是过渡实现。

## 5. 与 P2-23 / P2-25 的关系

- 合并 `origin/thor`（P2-23）时：`console-tab-store.ts` 与 `console-tab-store.test.ts` 取 thor 的版本，`tabs/more-tab.tsx` 取本卡的版本。外壳的 `renderTabContent()` 已经是 P2-23 写法（`more` 是兜底分支），本卡不需要再碰 `console-shell.tsx`。
- 合并 `origin/p2-25-usage-tab` 时：`tabs/usage-tab.tsx` 取 P2-25 的版本（add/add 冲突），`usage/hosts.ts` 自动合并。本卡没有改 usage 相关文件。
- 没有碰 `console-tabbar.tsx`、`console/index.ts`、`reminders-model.ts`、`workspaces-model.ts`；没有改 9 个语言资源；没有新增任何对 `@/dual-screen` 的上游静态 import。
- 未展开 unistyles 常量：样式里用的是真实的 `density.*` token 与 `theme.*`，没有用 `absoluteFillObject` 之类；没有 `useUnistyles()`，没有说明文字副标题。

## 6. 测试

### 6.1 本卡的测试

```
npm test -- src/dual-screen/console/tabs/more-tab.test.tsx               → 11 passed
npm test -- src/dual-screen/console/tabs/more-tab-page-headers.test.tsx  → 4 passed
```

`more-tab.test.tsx`（11 项）：

1. 入口按 文件、Git、主机、历史、搜索、定时任务、设置 的顺序渲染；
2. 搜索 → 命令中心打开（`commandCenterOpen === true`），`moreSubpage` 仍为 `null`，停在入口列表；
3. 设置 → 调用 `openSettingsRoot()`，`moreSubpage` 仍为 `null`，停在入口列表；
4. 文件 → 拿到可见工作区的 `serverId/workspaceId/workspaceRoot`，点文件用 `{workspaceKey:"host:ws", target:{kind:"file"}, location:"main"}` 打开；按下后 `moreSubpage === "files"`；返回清空并回到列表；
5. Git → 挂 `ConsoleGitTab`，返回回到列表；
6. 主机 → 列出两台主机，点第二台调用 `openHostOverview("host-b")`；
7. 历史 → 挂 `SessionsScreenContent`，返回后卸载；
8. 定时任务 → 挂 `SchedulesScreenContent`，返回后卸载；
9. `setMoreSubpage("git")` → 直接进 Git 页；返回清空请求并回到列表；
10. 先进 Git 页、再 `setActiveTab("more")` → 落在入口列表（store 清空请求的行为）；
11. `moreSubpage` 为 `search`/`settings` → 渲染入口列表，不出现 `console-more-page-*` 空页。

`more-tab-page-headers.test.tsx`（4 项，替代第一版那条空断言）：**挂真实的历史/定时任务主体**，只把 `MenuHeader` 换成 `data-testid="upstream-menu-header"` 的标记：

1. 从"更多"进历史页 → 页内没有该标记；
2. 进定时任务页 → 页内没有该标记；
3. 上屏的路由外壳 `SessionsScreen`、`SchedulesScreen` → 该标记**存在**（页头没有丢）；
4. 直接渲染两个导出主体 → 没有该标记。

已实测这条守卫会失败：把 `<MenuHeader title="probe" />` 临时塞回 `SessionsScreenContent` 里，第 1、3、4 项变红（3 failed / 1 passed），恢复后全绿。

### 6.2 回归与外壳测试

```
npm test -- src/dual-screen/console/console-shell.test.tsx                            → 15 passed
npm test -- src/dual-screen/console/console-tab-store.test.ts                         → 8 passed
npm test -- src/dual-screen/console/approval/approval-takeover-integration.test.tsx   → 7 passed
npm test -- src/dual-screen/console/approval/approval-takeover-model.test.ts          → 20 passed
npm test -- src/dual-screen/composer/approval-assembly.test.tsx                       → 10 passed
npm test -- src/dual-screen/console/tabs/usage-tab.test.tsx                           → 5 passed
npm test -- src/dual-overlays.test.ts                                                 → 3 passed
npm test -- src/panels/agent-tracks.diff-pill.test.tsx                                → 2 passed
```

**测试替身**（`grep -rl ConsoleShell src` 找到真正挂载外壳的两个文件：`console-shell.test.tsx`、`approval/approval-takeover-integration.test.tsx`；composer 的三个测试本来就 mock 了 `@/dual-screen/console`）：两个文件都加了

```ts
vi.mock("@/dual-screen/console/tabs/status-tab", () => ({ ConsoleStatusTab: () => "status-tab" }));
vi.mock("@/dual-screen/console/tabs/usage-tab", () => ({ ConsoleUsageTab: () => "usage-tab" }));
vi.mock("@/dual-screen/console/tabs/more-tab", () => ({ ConsoleMoreTab: () => "more-tab" }));
```

原因：真实 more-tab / usage-tab 把上游界面拉进外壳的模块图，`@floating-ui/react-native` 在单元环境里解析不了（`SyntaxError: Unexpected token 'typeof'`）。`console-shell.test.tsx` 里原来断言占位 testID（`console-more-tab`、`console-usage-tab`）的两条用例改成断言内容区里是哪个标记组件，保留原意（挂载了对应标签、没有"开发中"文案）；`approval-takeover-integration.test.tsx` 的 mock 返回 `null`。

### 6.3 其他检查

- `npm run typecheck`（仓库根，覆盖全部 workspace）：通过，无 error 输出。
- `npm run lint -- <本轮改动的文件>`：`Found 0 warnings and 0 errors`。
- `npm run format:files -- <本轮改动的文件>`：已格式化。
- `git diff --check`：干净。

依赖说明：这个 worktree 里 `npm ci` 装不上（第一轮跑到 28 分钟时网络中断 `ECONNRESET`），所以测试与 typecheck 都用主工作区的 `node_modules`（在 worktree 内建目录联接，只读引用，主工作区未改动；收尾时解除联接）。

## 7. 真机验证清单（家里做，未验证）

- [ ] 下屏顶栏 5 个标签，点"更多"看到 7 个入口，顺序与设计一致；行高足够拇指点按，相邻行不误触。
- [ ] 文件：展开/收起目录能用；点一个 `.md`，上屏新开（或切到）该文件的预览标签，且标签在主区域，没有被隐藏的 Explorer 吃掉；返回能回到入口列表。
- [ ] Git：改动文件列表与 Git 标签一致；提交/推送仍在确认框里，确认框弹在下屏。
- [ ] 主机：状态点颜色与实际连接一致（在线/连接中/离线）；点主机在上屏打开该主机的主机页；返回下屏还在主机页。
- [ ] 历史：列表有数据，主机筛选、搜索框可用，点条目上屏切到那个会话；页面上没有多出来的空白页头条。
- [ ] 搜索：点入口后命令中心在上屏打开，能打字、能选中结果；下屏输入框不受影响。
- [ ] 定时任务：列表有数据；"新建"打开的 sheet 弹在下屏；保存后列表刷新；取消不留残留。
- [ ] 设置：点入口后上屏打开设置页；返回后下屏仍停在"更多"的入口列表。
- [ ] 胶囊：点输入框上方的改动胶囊，直接进"更多 → Git"；从 Git 返回，停在入口列表，不会再次自动进 Git。
- [ ] 标签切走再切回"更多"：停在入口列表，不残留上次的子页。
- [ ] 开关关闭（单屏）时行为与上游一致：下屏不出现，`moreSubpage` 恒为 `null`。
