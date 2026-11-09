# P2-23：下屏标签重排（5 个标签 + "+"）

2026-11-09。分支 `p2-23-tab-layout`，基线 `origin/thor` @ `6c36d8013`。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md`（"通用"一节 + P2-23）。设计依据：`docs/thor/design/P2-UX.md` §3b（`origin/main` 版本）。

## 结论

- 标签：`input`（默认）、`projects`、`status`、`usage`、`more`；右端一个 "+" 图标按钮。
- "输入"标签只显示需要处理的提醒（等待审批、失败、刚完成未读），点提醒切到"状态"标签，不再直接切上屏；没有提醒时内容区为空。
- "项目"标签就是原工作区标签，只改了 id 和文案。
- `tabs/status-tab.tsx`、`tabs/usage-tab.tsx`、`tabs/more-tab.tsx` 三个占位文件建好并在 `renderTabContent()` 里接上，按约定导出 `ConsoleStatusTab` / `ConsoleUsageTab` / `ConsoleMoreTab`，不接受 props。
- 改动胶囊（`dual-overlays.ts` 的 `showBottomGitTab`）改成 `openMoreSubpage("git")`：切到 `more` 并记下 `moreSubpage: "git"`，P2-26 直接读。
- **中间状态（需要总设计师知道）**：本卡把 Git 和文件的内容从 shell 里摘掉了（P2-26 会把它们搬进"更多"）。P2-26 合并之前，这两个页面在下屏不可达；`console-git-tab.tsx` 原样保留，P2-26 直接用。

## 复用的组件和函数（都亲自打开看过）

| 复用点                                                   | 文件:行号                                                                    | 用法                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| `SegmentedControl`                                       | `packages/app/src/components/ui/segmented-control.tsx:49`                    | 5 个标签的横向控件，原样用，不重写                       |
| `ToolbarButton`                                          | `packages/app/src/components/ui/pane-content-toolbar.tsx:81`                 | "+" 按钮（原版图标按钮，带 chrome 和 tooltip）           |
| `useIconButtonChromeStyle` / `iconButtonChromeGlyphSize` | `packages/app/src/components/ui/icon-button-chrome.ts:51`、`:101`            | 图标按钮的命中区和图标尺寸，不手写尺寸                   |
| `StatusBadge`                                            | `packages/app/src/components/ui/status-badge.tsx:15`                         | 输入标签上的提醒数量、`+N`                               |
| `useConsoleReminders` / `selectConsoleReminders`         | `packages/app/src/dual-screen/console/reminders-model.ts:210`、`:173`        | 提醒数据（只产出 needs_input/failed/attention 三桶）     |
| `HomeReminderRow`（含 `onPress` 参数）                   | `packages/app/src/dual-screen/console/home-reminder-row.tsx:16`              | 提醒行，传 `onPress` 后不再自己 `navigateToAgent`        |
| `ConsoleWorkspacesTab`                                   | `packages/app/src/dual-screen/console/console-workspaces-tab.tsx:43`         | "项目"标签的全部内容                                     |
| `useVisibleWorkspace`                                    | `packages/app/src/dual-screen/shared/visible-workspace.ts:46`                | "+" 拿到上屏当前工作区（不读路由）                       |
| `navigateToWorkspace`（包装层）                          | `packages/app/src/stores/navigation-active-workspace-store/index.ts:68`      | 切上屏工作区并开标签，自带 defer / 路由 / 记住上次工作区 |
| `navigateToWorkspace`（纯函数，支持 `target`）           | `packages/app/src/stores/navigation-active-workspace-store/navigation.ts:83` | 传 `target` 时走 `prepareWorkspaceTab`                   |
| `prepareWorkspaceTab`                                    | `packages/app/src/utils/prepare-workspace-tab.ts:30`                         | `draftId: "new"` 由它换成新的 draft id（`:22-27`）       |

## 新写的代码

| 文件                                                           | 行数 | 为什么不能复用                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/src/dual-screen/console/open-new-agent-draft.ts` | 21   | 只是一层转接：读 `visible-workspace` 的选择交给 `navigateToWorkspace`。上屏原有的新建入口（`workspace.agent.new`）埋在 `screens/workspace/workspace-screen.tsx` 的 `openWorkspaceDraftTab` 里，靠组件内的 `persistenceKey`，下屏拿不到；这里走同一条 store/路由路径 |
| `packages/app/src/dual-screen/console/tabs/status-tab.tsx`     | 16   | 占位，P2-24 填                                                                                                                                                                                                                                                      |
| `packages/app/src/dual-screen/console/tabs/usage-tab.tsx`      | 17   | 占位，P2-25 填                                                                                                                                                                                                                                                      |
| `packages/app/src/dual-screen/console/tabs/more-tab.tsx`       | 17   | 占位，P2-26 填                                                                                                                                                                                                                                                      |

改动量（`git diff --numstat`，不含新增文件）：`console-tab-store.ts` +52/-5，`console-tabbar.tsx` +67/-15，`console-shell.tsx` +48/-41，`console-tab-store.test.ts` +56/-20，`console-shell.test.tsx` +148/-48，`index.ts` +11/-1，`dual-overlays.ts` +3/-2，9 个 i18n 资源各 +5/-2，`test-stubs/lucide-react-native.ts` +3，两个上游测试薄改（`agent-tracks.diff-pill.test.tsx`、`approval-takeover-model.test.ts`）和 `approval-assembly.test.tsx`（只换标签 id）。

## 自行决定的地方（有异议请裁决）

1. **"+" 没有 sheet**。任务卡说"调用现在'新建 agent'标签用的入口；如果没有现成入口，就把'新建 agent'原来的内容放到一个 sheet 里"。P2-20 的 `new_agent` 标签本来就渲染空 View（`console-shell.tsx` 旧版最后一行），没有任何内容可搬；再叠一个空 sheet 只会多一层空界面。所以走原版真正的"新建 agent"动作路径：`workspace.agent.new` → 开 draft 标签（`prepareWorkspaceTab` 的 `"new"` 占位）。行为上等价于上屏按 "+"，且 P2-06 的 composer 已经能认 draft 目标。
2. **标签 id 迁移的入口**。`console-tab-store` 只存在内存里（没有 AsyncStorage/persist），没有真正的"持久化值"可迁。所以把迁移放在唯一能从外部带进旧 id 的地方：`setActiveTab` 先过 `migrateConsoleTabId`，旧的 `home/workspaces/files/new_agent/git` 一律落到 `input`；旧 id 收窄成 `ConsoleLegacyTabId` 这五个字面量（`ConsoleTabIdInput = ConsoleTabId | ConsoleLegacyTabId`），不再接受任意字符串。有持久化之后再接同一个函数即可。
3. **`moreSubpage` 的类型**按设计稿 §3b 的七项写全（`files|git|hosts|history|search|schedules|settings`），这样 P2-26 不用再改类型，只写界面。`setActiveTab` **一律**清空 `moreSubpage`（包括选 `more` 本身：从 Git 子页点"更多"回到列表），子页状态只由 `openMoreSubpage` / `setMoreSubpage` 写入，store 是唯一来源。
4. **"+" 的可用性**：没有可见工作区时按钮 `disabled`（没有能新建的地方），打开后把下屏停在"输入"，因为新 draft 的第一条指令就是在那里打。

## 测试

逐个文件跑（`packages/app` 下 `npx vitest run <file>`）：

| 文件                                                                                                                                                                            | 结果                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/console/console-tab-store.test.ts`                                                                                                                             | 8 passed（默认 `input`；切换；订阅；reset；`openMoreSubpage` 直达 git；`setActiveTab` 一律清空子页（含选 `more` 本身）；5 个旧 id → `input`；5 个新 id 原样）                                                                                                                                                                         |
| `src/dual-screen/console/console-shell.test.tsx`                                                                                                                                | 15 passed（5 个标签渲染；输入标签的提醒数量徽标；点标签切换；"+" 用 `{kind:"draft",draftId:"new"}` 调 `navigateToWorkspace` 并回到 `input`；无可见工作区时 "+" 禁用；默认标签与最多 3 条 + `+N`；无提醒时为空；点提醒切到 `status` 且不调 `navigateToAgent`；项目标签；status/usage/more 占位无文案；跨卸载保持标签；底部预留输入区） |
| `src/dual-screen/console/open-new-agent-draft.test.ts`                                                                                                                          | 2 passed（用真实的 `prepareWorkspaceTab` + 假 `openTab`：workspaceKey、`intent: "reveal"`、目标为 draft；连按两次得到两个不同的草稿 id，且都不是 `"new"`）                                                                                                                                                                            |
| `src/dual-overlays.test.ts`                                                                                                                                                     | 3 passed（开关关闭时不加载 dual-screen 模块；`showBottomGitTab` 在开关打开时调 `openMoreSubpage("git")`，`activeTab` 变 `more`）                                                                                                                                                                                                      |
| `src/panels/agent-tracks.diff-pill.test.tsx`                                                                                                                                    | 2 passed（胶囊切到 `more` + `moreSubpage: "git"`；非下屏照旧开上屏 Changes）                                                                                                                                                                                                                                                          |
| `src/dual-screen/console/approval/approval-takeover-model.test.ts`                                                                                                              | 20 passed                                                                                                                                                                                                                                                                                                                             |
| `src/dual-screen/composer/approval-assembly.test.tsx`                                                                                                                           | 9 passed                                                                                                                                                                                                                                                                                                                              |
| `src/dual-screen/console/console-workspaces-tab.test.tsx`、`reminders-model.test.ts`、`console-git-tab.test.tsx`                                                                | 35 passed                                                                                                                                                                                                                                                                                                                             |
| `src/dual-screen/composer/assembly.test.tsx`、`bottom-composer.test.tsx`、`bottom-composer.surface-measure.test.tsx`、`console/approval/approval-takeover-integration.test.tsx` | 19 passed                                                                                                                                                                                                                                                                                                                             |
| `src/i18n/resources.test.ts`                                                                                                                                                    | 40 passed（9 种语言的 key 对齐）                                                                                                                                                                                                                                                                                                      |

其它检查：

- `npm run typecheck`（仓库根，全部 workspace）：通过，无 `error TS`。
- `npm run lint -- <改动文件>`：`Found 0 warnings and 0 errors`。
- `npm run format:files -- <改动文件>`：已格式化。
- `git diff --check`：无输出。

### 核对后的第二轮补充

1. 新增 `packages/app/src/dual-screen/console/open-new-agent-draft.test.ts`：把路由层的 `navigateToWorkspace` 换成直接调真实的 `prepareWorkspaceTab`，`openTab` 用假实现，断言两次调用得到两个不同的 draft id 且都不是 `"new"` —— 这条测试锁住"每次按 + 都是一个新草稿"。
2. `setActiveTab` 改成一律 `set({ activeTab: migrateConsoleTabId(tab), moreSubpage: null })`，从 Git 子页点"更多"就回到列表；子页状态只由 `openMoreSubpage` / `setMoreSubpage` 写，store 是唯一来源。
3. 旧 id 收窄成 `ConsoleLegacyTabId = "home" | "workspaces" | "files" | "new_agent" | "git"`，`ConsoleTabIdInput = ConsoleTabId | ConsoleLegacyTabId`，不再接受任意字符串（`index.ts` 一并导出）。
4. `test-stubs/lucide-react-native.ts` 里 `Ellipsis` 移到字母序位置（`Download` 与 `ExternalLink` 之间）；顺带把我上一轮插错位置的 `CircleGauge` 放到 `CircleDot` 与 `CircleSlash` 之间。

环境说明：worktree 里没有 `node_modules`，`npm ci` 第一次因 registry idle timeout 失败，加 `--fetch-retries=6 --fetch-timeout=600000` 重试成功（2740 packages）。测试前在 worktree 内构建了 `@getpaseo/{highlight,protocol,client,plugin}` 的 `dist`（vitest 解析这些 workspace 包需要），产物都是 gitignore 的，没有进提交；没有编译 App，也没有碰设备。

## 真机验证清单（本卡未执行，设备被关口 A 占用）

1. 下屏顶部五个标签依次是 输入 / 项目 / 状态 / 用量 / 更多，右端一个 "+"；默认停在"输入"。
2. 没有需要处理的提醒时，"输入"标签内容区为空（无任何说明文字）。
3. 造一条等待审批的提醒：徽标数字出现在"输入"标签上；点这条提醒，下屏切到"状态"标签，**上屏不动**。
4. "项目"标签和原来的"工作区"标签内容一致（项目 → 工作区 → agent，状态徽标正常）。
5. "状态 / 用量 / 更多"三个标签是空白（占位），没有"开发中"之类的文字。
6. 点 "+"：上屏切到当前工作区并开一个新建 agent 的草稿标签，下屏回到"输入"，底部输入框直接往这个新草稿发；连点两次得到两个不同的草稿。
7. 没有可见工作区时（例如上屏还没进工作区），"+" 不可点。
8. 输入区上方的改动统计胶囊（"+91 -115"）：点击后下屏切到"更多"（P2-26 合并后应直接进入 Git 子页；P2-26 未合并时是空白占位）。
9. 冷启动 / 反复开关双屏：选中的标签在下屏重建后保持。
10. 关掉双屏开关（单屏）：行为和上游一致，标签栏不存在。

## 接口交付给后续卡

- 标签 id：`input` / `projects` / `status` / `usage` / `more`；`ConsoleTabId`、`ConsoleTabIdInput`、`ConsoleMoreSubpage` 从 `console-tab-store.ts` 导出。
- store：`activeTab`、`moreSubpage`、`setActiveTab`、`openMoreSubpage`、`setMoreSubpage`、`reset`。
- 占位组件：`tabs/status-tab.tsx`（`ConsoleStatusTab`）、`tabs/usage-tab.tsx`（`ConsoleUsageTab`）、`tabs/more-tab.tsx`（`ConsoleMoreTab`），都无 props，`index.ts` 已统一导出。
