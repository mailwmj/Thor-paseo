# P2-26：下屏"更多"标签

2026-11-09。分支 `p2-26-more-tab`（基线 `origin/thor` = `6c36d8013`）。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md`（P2-26 一节 + 通用一节）。

## 1. 做了什么

`src/dual-screen/console/tabs/more-tab.tsx` 导出 `ConsoleMoreTab`（不接收 props）：

- 入口列表按任务卡顺序：文件、Git、主机、历史、搜索、定时任务、设置。
- 每个入口点进去是二级页面，页头是一个返回按钮 + 该入口的标题。
- 读 `console-tab-store` 的 `moreSubpage`（P2-23 约定的字段，本卡先在自己的分支里加上）；值为 `git` 时直接进入 Git 子页，读一次后清空，返回列表后不会再自动进入。
- 页面内容全部复用原版组件，没有重写任何上游界面。

各入口的实现与归属：

| 入口     | 子页内容                                                   | 复用方式                                                                       |
| -------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 文件     | 当前可见工作区的文件树，点文件在上屏主区域打开标签         | 直接挂 `FileExplorerPane`；打开用 `openWorkspaceTargetAtLocation(..., "main")` |
| Git      | 现有下屏 Git 标签                                          | 直接挂 `ConsoleGitTab`                                                         |
| 主机     | 已登记主机 + 连接状态点，点主机打开它的主机页              | `useHosts` + `HostStatusDot` + `openHostOverview`                              |
| 历史     | 侧边栏"历史"那张表（含主机筛选、搜索、导入会话）           | 复用 `SessionsScreenContent`（本卡把主体导出）                                 |
| 搜索     | **在上屏打开**原版命令中心（`setCommandCenterOpen(true)`） | 见第 4 节                                                                      |
| 定时任务 | 原版定时任务列表（含新建/编辑 sheet）                      | 复用 `SchedulesScreenContent`（本卡把主体导出）                                |
| 设置     | **在上屏打开**原版设置页（`router.push("/settings")`）     | 见第 4 节                                                                      |

文案全部复用已有的 i18n key，没有新增字符串、没有改 9 个语言文件：
`console.tabs.files`、`console.tabs.git`（P2-20 已加）、`sidebar.actions.hosts`、`sidebar.sections.sessions`、`sidebar.sections.search`、`sidebar.sections.schedules`、`sidebar.actions.settings`、`common.actions.back`（逐个在 `ar/es/fr/ja/ko/pt-BR/ru/zh-CN/en` 中确认存在）。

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
| `SessionsScreenContent`                    | `src/screens/sessions-screen.tsx:82`             | 历史子页（本卡导出）                                                           |
| `SchedulesScreenContent`                   | `src/screens/schedules-screen.tsx:73`            | 定时任务子页（本卡导出）                                                       |
| `setCommandCenterOpen`                     | `src/stores/keyboard-shortcuts-store.ts:62`      | 搜索 → 原版命令中心                                                            |
| `buildSettingsRoute`                       | `src/utils/host-routes.ts:548`                   | 设置 → 上屏 `/settings`                                                        |
| `PressHighlight`                           | `src/components/ui/press-highlight.tsx:6`        | 入口行、返回按钮（P2-20 规定不许裸 `Pressable`）                               |
| `DensityIcon`                              | `src/components/ui/density-icon.tsx:29`          | 行图标、返回图标                                                               |
| `density.rowHeight` / `density.iconButton` | `src/styles/density.ts:24`、`:28`                | 行高与返回按钮尺寸（D6：可点区域 ≥ 40dp）                                      |
| `useConsoleTabStore`                       | `src/dual-screen/console/console-tab-store.ts`   | `more` 标签 id、`moreSubpage` + `setMoreSubpage`（本卡加）                     |

## 3. 新写的行数，以及为什么不能全部复用

- 新文件 `more-tab.tsx`：333 行（含样式）。`more-tab.test.tsx`：262 行。
- 上游薄接入（合计 +58/−6，均为 `// THOR(more-tab)` 标注）：
  - `console-tab-store.ts`：加 `more` 标签 id、`ConsoleMoreSubpage`、`moreSubpage`/`setMoreSubpage`，`reset()` 一并清空。
  - `sessions-screen.tsx` / `schedules-screen.tsx`：主体函数导出；`MenuHeader` 从主体里移到路由外壳（读抽屉/路由上下文，下屏没有）。
  - `test-stubs/lucide-react-native.ts`：补 `CalendarClock`（测试替身里缺这个图标）。
- **没有改 `console-shell.tsx`**（见第 5 节）：一旦 shell 静态 import `tabs/more-tab`，`renderTabContent` 就把 `SessionsScreenContent`/`SchedulesScreenContent` 的依赖链接进整棵 shell 的模块图，而 `src/components/ui/combobox.tsx:43` 依赖的 `@floating-ui/react-native` 在 vitest 单元环境里解析不了（`SyntaxError: Unexpected token 'typeof'`，在干净的 `origin/thor` 上直接 import 该包同样报错），会连带打挂 `approval-takeover-integration.test.tsx` 这类挂载 shell 的用例。接线交给 P2-23。
- 为什么这 333 行不能省：任务卡要求的"一列入口 + 二级页 + 返回"这个壳本来不存在（P2-23 只建占位 View）。壳里剩下的都是复用：每个子页只是把原版内容组件挂上去，没有重写列表、表单、文件树、Git。
  - 反面例子：如果把"主机"也写成新列表以外的样子，就得自己实现主机管理；这里只做了"主机 → 主机页"的入口行，编辑仍然走上屏原版。

## 4. 走"在上屏打开"的三处（按任务卡允许的退路）

1. **搜索**：原版搜索就是命令中心（`src/command-center/command-center.tsx`，1176 行），它依赖键盘焦点作用域、`KeyboardShortcutsStore`、上屏的滚动/命中层，抽出无路由主体远超 150 行。改为从下屏 `setCommandCenterOpen(true)`，命令中心在上屏原样打开——和侧边栏 `SidebarSearchRow` 走的是同一条路（`src/components/sidebar/sidebar-nav-rows.tsx:148-153`）。
2. **设置**：`src/screens/settings-screen.tsx` 1575 行，正文依赖 `useRouter`、`useFocusEffect`、`useSafeAreaInsets`、桌面标题栏（`TitlebarDragRegion`/`WindowChromeRegion`）、`Alert` 确认框，还要在 9 个分区之间二次导航。抽出成本远超 150 行，且抽出来会与上屏设置页维护两份。改为 `router.push("/settings")`，上屏原版设置页打开（侧边栏 `handleSettings` 同款，`src/components/left-sidebar.tsx:201-204`）。
3. **文件**：任务卡写的是"文件子页用现在下屏的'文件'标签内容"，但 `origin/thor` 上下屏"文件"标签只有空 View（P2-09 未做，`console-shell.tsx` 的 `renderTabContent()` 没有 `files` 分支）。所以这里直接挂 P2-09 计划复用的同一个内容组件 `FileExplorerPane`，并把点文件改成"上屏主区域打开标签"。**P2-09 落地后应把这里换成它的 `tabs/files-tab.tsx`**，本卡这一处是过渡实现。

## 5. 与 P2-23 的交接

- 本卡按任务卡在自己的分支上加了 `console-tab-store.ts` 的 `more` 标签 id、`moreSubpage`、`setMoreSubpage`。合并时**以 P2-23 的版本为准**，只需要 P2-23 保证两点：`activeTab === "more"` 时渲染 `ConsoleMoreTab`；胶囊触发时设 `moreSubpage: "git"` 并切到 `more`。
- **`console-shell.tsx` 没动**，`renderTabContent()` 的 `more` 分支由 P2-23 加（P2-23 条目 5 本来就负责接好）。注意：接好后所有挂载 shell 的测试都要像 mock `@/git/diff-pane` 那样 mock `./tabs/more-tab`（`console-shell.test.tsx`、`dual-screen/console/approval/approval-takeover-integration.test.tsx` 等），否则 `@floating-ui/react-native` 的解析错误会打挂启动。
- 没有碰 `console-tabbar.tsx`：标签栏由 P2-23 重排，本卡的 `more` 标签在接线完成前只能从 store 进入。
- 没有碰 `console/index.ts`、`reminders-model.ts`、`workspaces-model.ts`；没有改 9 个语言资源；没有新增任何对 `@/dual-screen` 的上游静态 import。
- 未展开 unistyles 常量：样式里用的是真实的 `density.*` token 与 `theme.*`，没有用 `absoluteFillObject` 之类；没有 `useUnistyles()`，没有说明文字副标题。

## 6. 测试

命令（逐个文件跑，`packages/app` 下）：

```
npm test -- src/dual-screen/console/console-tab-store.test.ts   → 7 passed
npm test -- src/dual-screen/console/tabs/more-tab.test.tsx      → 10 passed
```

回归（没改它们，确认没被带坏）：

```
npm test -- src/dual-screen/console/console-shell.test.tsx                            → 12 passed
npm test -- src/dual-screen/console/approval/approval-takeover-integration.test.tsx   → 7 passed
npm test -- src/dual-screen/console/approval/approval-takeover-model.test.ts          → 20 passed
npm test -- src/dual-screen/composer/approval-assembly.test.tsx                       → 9 passed
npm test -- src/dual-overlays.test.ts                                                 → 3 passed
npm test -- src/panels/agent-tracks.diff-pill.test.tsx                                → 2 passed
```

`more-tab.test.tsx`（10 项）：

1. 入口按 文件、Git、主机、历史、搜索、定时任务、设置 的顺序渲染；
2. 搜索 → 命令中心打开（`commandCenterOpen === true`），仍停在入口列表；
3. 设置 → `router.push("/settings")`，仍停在入口列表；
4. 文件 → 拿到可见工作区的 `serverId/workspaceId/workspaceRoot`，点文件用 `{workspaceKey:"host:ws", target:{kind:"file"}, location:"main"}` 打开，返回回到列表；
5. Git → 挂 `ConsoleGitTab`，返回回到列表；
6. 主机 → 列出两台主机，点第二台调用 `openHostOverview("host-b")`；
7. 历史 → 挂 `SessionsScreenContent`，且不传路由页头，返回后卸载；
8. 定时任务 → 挂 `SchedulesScreenContent`，同上；
9. `moreSubpage = "git"` → 直接进 Git 页，并把 store 里的值清成 `null`；返回后不会被再次打开；
10. `moreSubpage = null` → 停在入口列表，不渲染 Git 页。

`console-tab-store.test.ts` 新增 3 项：`moreSubpage` 默认 `null`、可以设置与清空、`reset()` 会丢弃请求；`more` 标签 id 可用。

`more-tab.test.tsx` 用 mock 替代了重内容：`@/screens/sessions-screen`、`@/screens/schedules-screen`、`@/components/file-explorer-pane`、`../console-git-tab`（原因同第 3 节的 `@floating-ui/react-native`）；`@/runtime/host-runtime`、`@/stores/session-store-hooks`、`@/workspace-tabs/open-beside`、`@/navigation/settings-navigation`、`expo-router` 用 spy 代替，断言的是真实传入的参数。

其他检查：

- `npm run typecheck`（仓库根，覆盖全部 workspace）：通过，无输出。
- `npm run lint -- <5 个改动文件 + 2 个新文件>`：`Found 0 warnings and 0 errors`。
- `npm run format:files -- <5 个改动文件 + 2 个新文件>`：已格式化。
- `git diff --check`：干净。

依赖说明：worktree 内 `npm ci` 跑到 28 分钟时因网络中断失败（`ECONNRESET`），随后删掉半成品依赖，改用主工作区的 `node_modules`（在 worktree 内建目录联接，只读引用，主工作区未改动）跑上述命令。

## 7. 真机验证清单（家里做，未验证）

- [ ] 下屏出现"更多"标签（需 P2-23 接入），点进去看到 7 个入口，顺序与设计一致；行高足够拇指点按，相邻行不误触。
- [ ] 文件：展开/收起目录能用；点一个 `.md`，上屏新开（或切到）该文件的预览标签，且标签在主区域，没有被隐藏的 Explorer 吃掉；返回能回到入口列表。
- [ ] Git：改动文件列表与 Git 标签一致；提交/推送仍在确认框里，确认框弹在下屏。
- [ ] 主机：状态点颜色与实际连接一致（在线/连接中/离线）；点主机在上屏打开该主机的主机页；返回下屏还在主机子页。
- [ ] 历史：列表有数据，主机筛选、搜索框可用，点条目上屏切到那个会话；没有出现空白的"二次页头"或缺 `MenuHeader` 造成的留白。
- [ ] 搜索：点入口后命令中心在上屏打开，能打字、能选中结果；下屏输入框不受影响。
- [ ] 定时任务：列表有数据；"新建"打开的 sheet 弹在下屏；保存后列表刷新；取消不留残留。
- [ ] 设置：点入口后上屏打开设置页；返回后下屏仍在"更多"的入口列表。
- [ ] 胶囊（P2-23 接入后）：点输入框上方的改动胶囊，直接进"更多 → Git"；从 Git 返回，停在"更多"的入口列表，不会再次自动进 Git。
- [ ] 下屏标签切走再切回"更多"：停在入口列表，不残留上次的子页。
- [ ] 开关关闭（单屏）时行为与上游一致：`more` 标签不可达，`console-tab-store` 的 `moreSubpage` 恒为 `null`。
