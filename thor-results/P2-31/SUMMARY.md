# P2-31 上屏页面适配（`p2-31-top-pages`）

基线 `origin/thor` = `ad7940c9f`。两次都在 worktree `.thor-tmp/p2-31`（`npm ci`，未借主工作区 `node_modules`）。第一轮 `df3713752` +
`10aa7bea5`，第二轮见"审计修复"；SUMMARY 随后提交在同一分支，未合并。没碰设备、没跑 adb、没改注册表/daemon 配置、没碰 `key-table.ts`/
按键/原生和 `sidebar-workspace-menu.tsx`。

| #   | 项                  | 结果               | 证据 / 依据                                                                                                                                                                            |
| --- | ------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 欢迎页 / 起始页布局 | 通过（静态+单测）  | `components/welcome-screen.tsx`、`screens/open-project-screen.tsx`、`dual-top-pages.ts`；`welcome-screen.test.tsx`(7)、`open-project-screen.test.tsx`(5)、`dual-top-pages.test.ts`(10) |
| 2   | 上屏新建不画输入框  | 通过（静态+单测）  | `screens/new-workspace-screen.tsx`、`screens/new-workspace/editor-area.tsx`；`editor-area.test.tsx`(2)                                                                                 |
| 3   | 上屏隐藏侧边栏按钮  | 通过（单测）       | `components/headers/sidebar-menu-toggle.tsx`；`sidebar-menu-toggle.test.tsx`(4)                                                                                                        |
| 4   | 设置放上屏          | 只读核对，未改代码 | `more-tab.tsx:82,124-129` 已是 `opens:"upper"` + `openSettingsRoot()`；见下                                                                                                            |
| 5   | 打开网址移到上屏    | 通过（单测）       | `address-edit.test.ts`(11)、`open-browser-target.test.ts`(4)、`browser-address-edit.test.ts`(3)，`more-tab`/`console-shell`/`files-services` 用例同步更新                              |
| 6   | 同一主机两行        | 只读查明，未改     | 见下                                                                                                                                                                                   |

**1. 用户看到的是"打开 project"起始页。** 三张卡片名为"添加 project / 导入会话 / 设置 providers"= `openProject.tiles.*`，该页
`MenuHeader`（`screens/open-project-screen.tsx:64`）就是左上角那个侧边栏按钮；`welcome-screen.tsx` 只在没有 host 时出现，两页按同一模型处理。
上游 3 张 220dp 卡片在 452dp 量里折两行，加 logo/内边距/community 行共 524dp > 468dp，第三张被下边缘切掉；welcome 竖排共 565dp。
双屏改一排 + 收紧节奏（`measureTop*` 在测试里断言 ≤468dp）。单屏只在 `dual`/`topLayout.dual` 为真时才加覆盖——第二轮审计补齐了
tile 高度与 label 收缩这两处原来漏了门控的地方（见"审计修复"）。

**2. 新建 = 草稿标签。** 双屏上屏只画 setup 字段 + Create；chat 创建走空提交（`runCreateEmptyWorkspace`），navigate 带
`{kind:"draft",draftId:"new"}` 落到新工作区的草稿标签，第一条指令在下屏输入（P2-UX D5）；terminal 创建仍走
`handleSubmitTerminalLaunch()`。**未做整屏渲染测试**（该屏依赖过重），分支由 `NewWorkspaceEditorArea` 的渲染测试固定，整屏待真机。

**3. 门控。** 两个入口（`SidebarMenuToggle`/`WindowSidebarMenuToggle`）都用 `resolveThorCleanSidebarControlsEnabled` 判断后返回
`null`，与 `_layout.tsx` 的 window chrome 同一门控；单屏照旧渲染。

**4. 设置（只读）。** 832dp 是宽屏，设置渲染上游 desktop split view（sidebar + 可滚动 detail，`settings-screen.tsx:1379-1404`），
无固定高度，静态看不到溢出。返回走设置页自带按钮（`returnFromSettings({kind:"root"})` → `navigateToLastWorkspace()`）。
**已知、这次不改**：上屏停在 `/settings` 时 B 键没有返回动作——B 的层只有 键盘 → 浏览器历史 → 下屏对话 → 下屏二级页
（`key-table.ts:168-178`），没有"上屏路由"层；`key-table.ts` 属 `p2-30-pad-hw`，由总设计师另行安排。

**5. 打开网址（覆盖 P2-15"上屏只读"写法）。** 两个入口（下屏"更多"磁贴、命令面板 `tab:open-url`）都调 `openUpperBrowserAddressTarget()`：
开 `about:blank` 标签（标题走 i18n）并请求它打开地址栏；上屏 pane 的地址行在双屏下成为可点控件（点已有标签的地址也能改），编辑器占同一行
的位置、复用同一套样式，回车加载、非法地址保留输入并显示 `console.browser.invalidAddress`。状态机抽到 `pane/address-edit.ts`（可测、无 WebView）。
**下屏 `open-url-prompt` 与 `urlPrompt` 状态删除**：它的唯一产物就是开上屏标签和它自己的"最近地址"列表，列表没有别的消费方，留着是死路径和
第二份地址校验 UI；"更多 → 文件"的服务行仍用 `openUpperBrowserUrl(address)` 直接加载已知地址。

**6. 同一主机两行（只读）。** `useHosts()` 原样返回注册表、不去重（`runtime/host-runtime.ts:3028-3035`）；注册表按 `serverId` 合并，
只有 `serverId` 相同、或"非 routed 连接相同"才合并（`types/host-connection.ts:316-328`），所以**同一台机器的两次注册 = 两行**。来源有据：
P2-18 收尾时为连本地 dev daemon 多注册了一个 `localhost:6768` 的 host（现已不可达），用户自己的 host 走 relay，两条都没删
（`thor-results/P2-18/SUMMARY.md:139-141`）。同机制的另一条路径是 `syncHostDiscovery` 把本机 daemon 报上来的 connected host 写成
独立 routed profile（`host-runtime.ts:2516-2529`），`serverId` 不同时同样是两行。未删记录、未改去重逻辑。

**审计修复（第二轮）。** ① `open-project-screen.tsx` 的 `{minHeight: metrics.minHeight}` 改为只在 `metrics.dual` 时生效（基线 `styles.tile`
是 `minHeight: {xs:0, md:132}`，`xs` 断点是 0，原来普通手机的卡片被抬到 132dp）；② `welcome-screen.tsx` 的 `flexShrink` 从 `actionText`
挪到 `actionTextInRow`，只在双屏行内生效；③ `browser/pane/index.tsx` 的 `about:blank` 跳过改为 `tracksBrowserNavigation()`
（`address-edit.ts`），单屏仍按上游更新 url/标题/返回态；④ 删掉无调用方的 `openThorUpperBrowserAddress`，`workspace-screen.tsx:3412`
的注释改成现在的行为。①②③ 各补一条"单屏与基线相同"的用例，**修复前实跑失败**：`open-project-screen.test.tsx` →
`AssertionError: expected '132px' to be '0px'`；`welcome-screen.test.tsx` → `expected '1' to be ''`；`address-edit.test.ts` →
`expected false to be true`。修复后 13 个改动测试文件 107 例全过。

**检查**：app `npx tsgo --noEmit` 无输出；改动文件 lint 0 error/0 warning、`format:files` 已跑；`git diff --check` 干净、无 CRLF；
`git diff origin/thor..HEAD -- packages/app/src` 中非 `dual-screen/`、非测试文件新增的 `from "@/dual-screen` 为 0；提交钩子全仓 typecheck 通过。

**环境事实**：`npm ci` 后必须先 build `highlight/plugin/protocol/client`，否则单测连 `@getpaseo/highlight` 都解析不了；`dual-overlays.test.ts` 有一条在
`origin/thor` 原样代码上同样失败（`require` 相对 `.ts` 解析不到），与卡无关。
**待真机**：① 地址栏 `autoFocus` 的键盘是否弹在上屏、是否遮挡 pane；② 焦点/选中与 `about:blank` 首屏观感；③ 上屏设置页 832×468 的首屏与滚动；
④ 一排卡片在真实字号缩放下的高度；⑤ 两个入口开出的标签是否落在当前工作区。
