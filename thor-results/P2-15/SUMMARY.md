# P2-15 上屏浏览器标签 —— 实现报告

> 分支 `p2-15-browser`（基线 `origin/thor` @ `d8b88ae90`），worktree `.thor-tmp/p2-15-browser`，
> `node_modules` 与各 `packages/*/node_modules` 是 junction（未入库）。卡：`docs/thor/specs/P2-15-browser.md`。
> **未编包、未碰设备、未重启 daemon、未改 daemon 配置、未跑 CLI onboarding。**

**结论先行**：上屏有了原生浏览器标签（`react-native-webview`，复用上游的 `BrowserRecord`、面板注册和标签栏），
上屏标签栏"+"菜单、命令面板、下屏"更多"三处都能问网址并在上屏开标签；打开时按 D2 绑定 agent（复用上游已有的
`bindPreviewToFocusedAgent` / `latestTopLevelAgentId`，即关口 D 修复第 3 项的规则），右摇杆经 `useUpperScrollSink`
调 `injectJavaScript` 滚页面，B 在浏览器标签里优先后退网页，加载失败显示一行错误和"重试"。
7 条要求的代码都在，单测覆盖第 7 条列的五项（另加历史句柄和两条下屏接线）；**标签页本身（WebView 渲染、
键盘、手柄、真机手势）没有验证**——见第 6 节。

## 1. 改动文件

### 1.1 Thor 侧（`src/dual-screen/`、`src/dual-overlays.ts`）

| 文件                                              | 改动                                                                                                                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `console/browser-address.ts`（新）                | 纯函数：`normalizeBrowserAddress`（补 `http://`、拒绝空/带空格/非 http(s)/无法解析）、`rememberRecentAddress`（去重、上限 5）、`RECENT_ADDRESS_LIMIT` |
| `console/browser-recent-store.ts`（新）           | 最近地址的持久化 store（`thor-browser-recent-addresses`，zod 校验 + AsyncStorage），只留 5 条                                                         |
| `console/browser-history.ts`（新）                | B 用的句柄注册表：可见浏览器页挂上、切走解除；`browserHistoryCanGoBack` / `browserHistoryGoBack`                                                      |
| `console/open-browser-target.ts`（改写）          | 占位换成真入口：规范化 → `createWorkspaceBrowser` → 记一条最近地址 → `openTab({intent:"reveal"})`；绑定由布局 store 的既有规则完成                    |
| `console/open-url-prompt.tsx`（新）               | 下屏"打开网址"页：单行输入（`EditingTextInput`，回车提交）+ 最近地址候选行；不是 `Modal`（下屏的 Modal 会落到上屏）                                   |
| `console/console-tab-store.ts`                    | 新增 `urlPrompt` / `openUrlPrompt` / `closeUrlPrompt`，与 conversation、picker 一样互斥                                                               |
| `console/console-shell.tsx`                       | `urlPrompt` 时用 `OpenUrlPrompt` 顶替标签内容                                                                                                         |
| `console/tabs/more-tab.tsx`                       | "更多"列表加第八块"打开网址"（`opens: "ask"`），点一下在下屏弹同一个单行输入，不离屏、不带角标                                                        |
| `keys/key-table.ts`                               | 上下文加 `browserCanGoBack`，意图加 `browser-back`；`backIntent` 里排在键盘之后、会话页/子页之前                                                      |
| `keys/press-context.ts`                           | 读取 `browserHistoryCanGoBack()`                                                                                                                      |
| `keys/apply-intent.ts` / `keys/thor-key-host.tsx` | `browser-back` → `browserHistoryGoBack()`                                                                                                             |
| `dual-overlays.ts`                                | 新增 `attachThorBrowserHistory`（开关关闭时是空挂接）和 `requestOpenBrowserUrl()`（开关关闭时是 no-op）                                               |

### 1.2 上游文件（薄接入，每处带注释）

| 文件                                              | 改动                                                                                                                                                                               |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspace-tabs/launcher/internal/catalog.ts`     | 新增 `insertLaunchItemAfter`：把"打开网址"这一行插在"浏览器标签"之后（没有它时落到末尾）                                                                                           |
| `workspace-tabs/launcher/index.tsx`               | `NewTabLauncher` 加可选 `openBrowserUrl`；仅在菜单形态、且该主机支持 browser 面板时生成 `browser-url` 行                                                                           |
| `screens/workspace/workspace-screen.tsx`          | 双屏时把 `requestOpenBrowserUrl` 交给标签栏"+"菜单（`isThorDualActive`）                                                                                                           |
| `desktop/browser/pane/index.tsx`（原生占位→实现） | 原生 WebView 浏览器页：地址行（只读地址 + 后退 + 刷新）、错误行 + 重试、导航/标题/可后退写回同一份 `BrowserRecord`、外链本标签内打开、非 http(s) 交系统、右摇杆 sink、B 的历史句柄 |
| `desktop/browser/store/state.ts`                  | 新增 `browserTabLabel`（页面标题，没有就用主机名）                                                                                                                                 |
| `desktop/browser/panel.tsx`                       | 改用 `browserTabLabel`（原私有 `getBrowserLabel` 删除，行为不变）                                                                                                                  |
| `command-center/workspace-contributions.ts`       | 能力加 `canOpenBrowserUrl`；查询项加 `打开网址`（`rank 3.5`），`run` 调 `requestOpenBrowserUrl()`                                                                                  |
| `command-center/workspace-registration.tsx`       | `canOpenBrowserUrl: isThorDualActive`（`@/dual-top-clean`，不是 `@/dual-screen`）                                                                                                  |
| `i18n/resources/*.ts`（9 个语言）                 | `console.browser.openUrl/addressPlaceholder/invalidAddress`（三处入口共用同一个标签）                                                                                              |

`git diff` 里上游对 `@/dual-screen` 的新增静态 import：零命中（仍是 `@/dual-overlays` / `@/dual-top-clean` 的
条件 require 桥）。

## 2. 复用了上游哪些浏览器标签代码

- **标签类型与布局**：`WorkspaceTabTarget{kind:"browser"}`、`panel-manifest` 的 `browser` 面板、
  上屏标签栏与 `page: "browser"` 的面板描述（图标、副标题、`isLoading` 状态桶）。
- **记录模型**：`BrowserRecord`（url/title/isLoading/canGoBack/canGoForward/faviconUrl/lastError/viewport）、
  `createWorkspaceBrowser`、`updateBrowser`、`normalizeBrowserUrl`。原生页没有第二套浏览器状态。
- **打开路径**：`useWorkspaceLayoutStore.openTab`，D2 绑定由 `bindPreviewToFocusedAgent` +
  `latestTopLevelAgentId` 在 store 里完成；下屏收件人由 `resolveBottomComposerTarget` 从
  `state.__thorBottomComposer` 读出，占位文字仍是既有的"回复 <agent>"。
- **错误文案与组件**：`workspace.browser.errors.failedToLoad`、`common.actions.retry`、`Button`、`PressHighlight`。
- **右摇杆**：`useUpperScrollSink`（P2-14b）与 `useRetainedPanelActive`，与时间线/预览同一个挂接方式。
- **关口 D 第 4 项**：`console/tabs/files-services.tsx` 的"网页服务"行本来就是"只列设备可达地址、拿不到整块不渲染"，
  本轮不动它；它的 `openBrowserTarget` 现在打开真标签而不是系统浏览器。

## 3. 裁决与落地（第一版 §3 的两处偏离）

1. **下屏"+"（第一版改成两级菜单）——已撤回**。裁决：卡里"下屏'+'菜单"是笔误，下屏"+"按用户定的恢复成一步开草稿，
   `console-tabbar.tsx` 回到基线，4 条既有用例改回原样（点 `console-tab-new-agent`）。"打开网址"改放三处：
   - **上屏标签栏的"+"菜单**：新增 `browser-url` 行，和"新建 agent""新建 Terminal"同级同组，排在"浏览器标签"之后
     （`insertLaunchItemAfter`）；只在双屏生效（`NewTabLauncher.openBrowserUrl` 仅在 `isThorDualActive` 时提供），
     点了走同一个下屏单行输入。紧凑"新建面板"保持只有标签目标，不加这一行。
   - **命令面板**：`tab:open-url`（第一版已有，未改）。
   - **下屏"更多"列表**：第八块"打开网址"（`opens: "ask"`），与"主机""历史"同级，点开同一个单行输入，不离屏、不带角标。
2. **B 的优先级——接受**：键盘最先，其次网页后退，再次会话页/更多子页；审批卡与弹层仍各自拥有 B。

## 4. 测试结果

逐文件跑（`packages/app` 下 `npx vitest run --project unit <path>`）：

| 文件                                                    | 用例 | 结果                                                                                     |
| ------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------- |
| `dual-screen/console/browser-address.test.ts`（新）     | 6    | PASS：补 scheme、拒绝空/带空格/`http://`/`mailto:`/`file:`/`javascript:`、最近去重与上限 |
| `dual-screen/console/open-browser-target.test.ts`（新） | 4    | PASS：绑定聚焦 agent、退回工作区最近顶层 agent、非法地址不开、无工作区不开               |
| `dual-screen/console/browser-history.test.ts`（新）     | 1    | PASS：可见标签作答、退下的旧标签清理不夺走新挂接                                         |
| `dual-screen/keys/key-table.test.ts`                    | 33   | PASS（新增 1 条 B 优先级；穷举"B 永不退出应用"扩到 256 种状态并含 `browser-back`）       |
| `dual-screen/keys/apply-intent.test.ts`                 | 20   | PASS（新增 `browser-back` 一行）                                                         |
| `dual-screen/console/console-shell.test.tsx`            | 27   | PASS（新增 1 条：URL 页顶替标签内容；4 条"+"用例已改回基线写法）                         |
| `dual-screen/console/tabs/more-tab.test.tsx`            | 15   | PASS（新增 1 条："打开网址"只开页面不开标签；列表/64dp/角标三条用例加进第八块）          |
| `workspace-tabs/launcher/internal/catalog.test.ts`      | 5    | PASS（新增 3 条：插在 anchor 之后、没有 anchor 落末尾、无 extra 不动）                   |
| `desktop/browser/store/state.test.ts`                   | 19   | PASS（新增 3 条标题回落：有标题、无标题用主机名、无法解析保留原串）                      |
| `i18n/resources.test.ts`                                | —    | PASS（9 个语言的键集合仍一致）                                                           |

回归：`--project unit` 跑了 `src/dual-screen`、`src/desktop/browser`、`src/command-center`、`src/i18n`、
`src/workspace-tabs`、`src/stores/workspace-layout-store.test.ts`、`src/screens/workspace`、`src/dual-overlays.test.ts`
——**127 个文件 / 1266 用例全通过**（含 `assembly.test.tsx` 的"开关关闭时不求值 `src/dual-screen/`"守护）。
`dual-overlays.test.ts` 需要给新桥补一个同形的桩（开关打开时该文件会同时要求所有双屏模块），第二个提交补上。

检查：

- `npm run typecheck`（全仓，含 `packages/app`）：exit 0。
  （首次跑失败过：worktree 里 `packages/*/node_modules` 的 junction 起初没建好，`commander` 解析出两份类型；
  补齐 junction 后通过，与代码无关。）
- `npx oxlint`（36 个改动/新增文件）：0 warning / 0 error。
- `npx oxfmt --check`（同上）：全部通过。
- `git diff --check`：干净。

## 5. 真机验收步骤清单（下一轮统一做）

1. 编包后在设备上开双屏；三个入口任选一个（上屏标签栏"+"菜单的"打开网址"、命令面板搜"网址"、下屏"更多"列表的"打开网址"），
   输入 `devbox.example.ts.net:3000` 回车。
   期望：上屏新开浏览器标签，标题是页面标题（无标题时是主机名），地址行只显示地址。
2. 在下屏输入框打字：占位应是"回复 <当时上屏那个 agent>"，发送后该 agent 收到消息（D2）。
   同一个流程改从上屏聚焦终端再开一次：占位应是该工作区最近活动的顶层 agent。
3. 页面里点一个外链：仍在本标签内；点一个 `mailto:` 链接：交给系统，标签不跳走。
4. 右摇杆上下推：页面向下/向上滚，松手即停；下屏有审批卡时推摇杆不动上屏。
5. 手柄 L1/R1：能从浏览器标签切走再切回；切回后摇杆和 B 仍作用于它。
6. 在页面里点进两层链接后按 B：回到上一页；再按 B：回上一层网页；没有历史后再按 B：按原有规则
   （有键盘先收键盘、再关会话页/更多子页），不会关掉标签、不会退出应用。
7. 断网（关 Wi-Fi 或用不存在的主机）加载：出现一行"Failed to load page"+重试；恢复后点重试能加载。
8. 重启应用：最近地址仍在，下拉/列表里是最近 5 条且新的在前。
9. 更多 → 文件：有可达地址的服务行时点它，应打开浏览器标签（需 daemon 侧能提供非 `.localhost`、
   非 `127.0.0.1` 的地址；关口 D 的待补测项）。
10. 下屏"+"仍是一步开草稿（不该出现菜单）；上屏标签栏"+"菜单里能看到"打开网址"。

## 6. 没做的事 / 未验证

1. **浏览器页本身没有渲染级测试**：仓库的 node 单测环境没有 `react-native-webview`，所以 WebView 的
   标题回写、错误行、`injectJavaScript` 滚动、外链分流**只有类型和静态检查覆盖**，行为要在真机看（第 5 节）。
2. **未编包、未上真机**（卡的要求）。所以"上屏真的能开网页"、"下屏'更多'第八块在 538dp 宽下排版正确"、
   "URL 页里 `EditingTextInput` 自动弹键盘"都**未验证**。
3. **`browser` 面板的 favicon 在 Android 上没有**（`BrowserRecord.faviconUrl` 没被原生页写），标签图标是
   `Globe`；卡没要求，未补。
4. **只读地址行**按卡执行：不能在标签里直接改地址再回车（改地址的入口只有下屏"打开网址"和刷新/后退）。
5. **"网页服务"入口的可达地址**依赖 daemon 配置（`docs/service-proxy.md`），本轮无设备，未补关口 D 的待补测。
6. 浏览器的 `viewport`（设备尺寸预设）仍是桌面版特性，原生页按当前窗口铺满，没有接预设。
