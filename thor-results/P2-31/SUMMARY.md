# P2-31 上屏页面适配（`p2-31-top-pages`）

基线 `origin/thor` = `ad7940c9f`。worktree `.thor-tmp/p2-31`（`npm ci`，未借主工作区 `node_modules`）。代码提交 `df3713752` + `10aa7bea5`（地址栏空白页不改标签名）；SUMMARY 随后提交在同一分支，未合并。
没碰设备、没跑 adb、没改注册表/daemon 配置；没碰 `key-table.ts`、按键、原生和 `sidebar-workspace-menu.tsx`。

| #   | 项                  | 结果               | 证据 / 依据                                                                                                                                                                            |
| --- | ------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 欢迎页 / 起始页布局 | 通过（静态+单测）  | `components/welcome-screen.tsx`、`screens/open-project-screen.tsx`、`dual-top-pages.ts`；`welcome-screen.test.tsx`(5)、`open-project-screen.test.tsx`(3)、`dual-top-pages.test.ts`(10) |
| 2   | 上屏新建不画输入框  | 通过（静态+单测）  | `screens/new-workspace-screen.tsx`、`screens/new-workspace/editor-area.tsx`；`editor-area.test.tsx`(2)                                                                                 |
| 3   | 上屏隐藏侧边栏按钮  | 通过（单测）       | `components/headers/sidebar-menu-toggle.tsx`；`sidebar-menu-toggle.test.tsx`(4)                                                                                                        |
| 4   | 设置放上屏          | 只读核对，未改代码 | `more-tab.tsx:82,124-129` 已是 `opens:"upper"` + `openSettingsRoot()`；见下                                                                                                            |
| 5   | 打开网址移到上屏    | 通过（单测）       | `address-edit.test.ts`(8)、`open-browser-target.test.ts`(4)、`browser-address-edit.test.ts`(3)，`more-tab`/`console-shell`/`files-services` 用例同步更新                               |
| 6   | 同一主机两行        | 只读查明，未改     | 见下                                                                                                                                                                                   |

**1. 用户看到的是"打开 project"起始页。** 三张卡片名为"添加 project / 导入会话 / 设置 providers"= `openProject.tiles.*`，该页
`MenuHeader`（`screens/open-project-screen.tsx:64`）就是左上角那个侧边栏按钮；`welcome-screen.tsx` 只在没有 host 时出现，两页按同一模型处理。
上游 3 张 220dp 卡片在 452dp 量里折两行，加 logo/内边距/community 行共 524dp > 468dp，第三张被下边缘切掉；welcome 竖排共 565dp。
双屏改一排 + 收紧节奏（`measureTop*` 在测试里断言 ≤468dp），单屏覆盖一律不生效。

**2. 新建 = 草稿标签。** 双屏上屏只画 setup 字段 + Create；chat 创建走空提交（`runCreateEmptyWorkspace`），navigate 带
`{kind:"draft",draftId:"new"}` 落到新工作区的草稿标签，第一条指令在下屏输入（P2-UX D5）；terminal 创建仍走
`handleSubmitTerminalLaunch()`。**未做整屏渲染测试**（该屏依赖过重），分支由 `NewWorkspaceEditorArea` 的渲染测试固定，整屏待真机。

**3. 门控。** 两个入口（`SidebarMenuToggle`/`WindowSidebarMenuToggle`）都用 `resolveThorCleanSidebarControlsEnabled` 判断后返回
`null`，与 `_layout.tsx` 的 window chrome 同一门控；单屏照旧渲染。

**4. 设置（只读）。** 832dp 是宽屏，设置渲染上游 desktop split view（sidebar + 可滚动 detail，`settings-screen.tsx:1379-1404`），
无固定高度，静态看不到溢出。返回走设置页自带按钮（`returnFromSettings({kind:"root"})` → `navigateToLastWorkspace()`）。
**发现**：B 的层只有 键盘 → 浏览器历史 → 下屏对话 → 下屏二级页（`key-table.ts:168-178`），没有"上屏路由"层，上屏停在 `/settings`
时 B 解析为 `{kind:"none"}`、什么都不做；`key-table.ts` 属 `p2-30-pad-hw` 范围，未改，交用户/后续卡决定。

**5. 打开网址（覆盖 P2-15"上屏只读"写法）。** 两个入口（下屏"更多"磁贴、命令面板 `tab:open-url`）都调
`openUpperBrowserAddressTarget()`：开 `about:blank` 标签（标题走 i18n）并请求它打开地址栏；上屏 pane 的地址行在双屏下成为可点控件
（点已有标签的地址也能改），编辑器占同一行的位置、复用同一套样式，回车加载、非法地址保留输入并显示
`console.browser.invalidAddress`。状态机抽到 `pane/address-edit.ts`（可测、无 WebView）。**下屏 `open-url-prompt` 与 `urlPrompt`
状态删除**：它的唯一产物就是开上屏标签和它自己的"最近地址"列表，列表没有别的消费方，留着是死路径和第二份地址校验 UI；
"更多 → 文件"的服务行仍用 `openUpperBrowserUrl(address)` 直接加载已知地址。`browser-address.ts` 只留 `normalizeBrowserAddress`，
`browser-recent-store.ts` 随列表删除。

**6. 同一主机两行（只读）。** `useHosts()` 原样返回注册表，不去重（`runtime/host-runtime.ts:3028-3035`）；注册表按 `serverId` 合并，
只有 `serverId` 相同、或"非 routed 连接相同"才合并（`types/host-connection.ts:316-328`），所以**同一台机器的两次注册 = 两行**。
来源有据：P2-18 收尾时为连本地 dev daemon 多注册了一个 `localhost:6768` 的 host（现已不可达），用户自己的 host 走 relay，
两条都没删（`thor-results/P2-18/SUMMARY.md:139-141`）。同机制的另一条路径是 `syncHostDiscovery` 把本机 daemon 报上来的
connected host 写成独立 routed profile（`host-runtime.ts:2516-2529`），`serverId` 不同时同样是两行。未删记录、未改去重逻辑。

**文件**（`git show --stat df3713752`）：新增 `dual-top-pages.ts`、`dual-screen/top/browser-address-edit.ts`、`browser/pane/address-edit.ts`、
`screens/new-workspace/editor-area.tsx` 及各测试；改 `welcome-screen.tsx`、`open-project-screen.tsx`、`new-workspace-screen.tsx`、
`sidebar-menu-toggle.tsx`、`browser/pane/index.tsx`、`dual-overlays.ts`、`console/*`、`composer/bottom-composer.tsx`；
删 `console/open-url-prompt.tsx`、`console/browser-recent-store.ts`。

**检查**：app `npx tsgo --noEmit` 无输出；改动文件 lint 0 error/0 warning、`format:files` 已跑；`git diff --check` 干净、无 CRLF；
`git diff origin/thor..HEAD -- packages/app/src` 中非 `dual-screen/`、非测试文件新增的 `from "@/dual-screen` 为 0（唯一新增在
`address-edit.test.ts`）；提交钩子的全仓 typecheck 通过。

**环境事实**：本 worktree `npm ci` 后必须先 `npm run build`（highlight/protocol/client 等 dist），否则单测连 `@getpaseo/highlight`
都解析不了；`src/dual-overlays.test.ts` 的 "opens the Git page…" 在 `origin/thor` 原样代码上也同样失败（`require` 相对 `.ts` 解析不到），
属既有环境问题，与本卡无关。

**待真机**：① 地址栏 `autoFocus` 的键盘是否弹在上屏、是否遮挡 pane；② 地址栏焦点/选中与 `about:blank` 首屏观感；③ 上屏设置页
832×468 的首屏与滚动、B 能否返回（见第 4 条）；④ 一排卡片在真实字号缩放下的高度；⑤ 两个入口开出的标签是否落在当前工作区。
