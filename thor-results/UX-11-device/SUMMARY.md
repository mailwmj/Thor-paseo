# UX-11 真机：合并检查、截图、手柄走查、焦点滚动（`ux11-device`）

卡片 [`docs/thor/specs/UX-11-device.md`](../../../docs/thor/specs/UX-11-device.md)。基线 `origin/v040-rc`（`e82c259e6`），主工作区。没重启用户 daemon、没改 daemon 配置、没跑 CLI onboarding、没删 `.thor-tmp`；`screen_off_timeout` 验完写回 60000，`dual_screen_display_mode` 全程没动。

| #   | 项           | 结果 | 证据                                                                                        |
| --- | ------------ | ---- | ------------------------------------------------------------------------------------------- |
| 1   | 合并检查     | 通过 | 全仓 typecheck 无输出；"上屏打开"只在 `home-reminder-row.tsx:75`、`tabs/status-tab.tsx:247` |
| 2   | 焦点滚进视口 | 通过 | 新测试 3 个文件；真机：环总落在整行上，列表为它滚动                                         |
| 3   | 截图         | 部分 | `docs/thor/ux-v2/shots-ux11/`（9 张 + README 逐张）；上屏底部留白未取到 → 待用户实测        |
| 4   | 手柄走查     | 部分 | 十字键/菜单内十字键/A/B 全过；十字键"长按 A"注入不了（见下）                                |
| 5   | 冒烟         | 通过 | 冷启动停"输入"、下屏对话打开、常亮、crash 0 / ANR 0                                         |
| —   | 最终 APK     | 通过 | `artifacts/thor-v0.4.0.apk` = `d3c9d2c4…1855d93`，与设备 `base.apk`、编出的包一致           |

**1. 合并检查。** B 的 `useRowFocus`/`focusId`/`triggerStyle`/`triggerTestID` 与 C 的 `extraItems` 都在 `SidebarWorkspaceMenuProps` 里，`SidebarMenuTrigger` 同时吃到 `useRowFocus`。真机：下屏"项目"的项目 `⋮`、工作区 `⋮` 都弹上游工作区菜单且**没有**"上屏打开"；首页提醒行长按的菜单**有**（`06-…`）。

**2. 焦点滚进视口。** 列表：新增 `dual-screen/console/console-list-scroll.ts`（用本页自己的框量视口 + 上游 `revealOffset` 算偏移），上游只加可选 prop `scrollRegion`（contract 在 `components/sidebar/sidebar-row-focus.tsx`），`sidebar-workspace-list.tsx`/`sidebar-status-list.tsx` 把它挂到自己的 `ScrollView`（含按状态分组分支）。菜单：sheet 在 `@gorhom/portal` 另一侧，屏幕包不到它的滚动视图，新增 `components/ui/focus-scroll-region.tsx`（provider+发布+读取），`menu/menu-surface.tsx` 的 `MenuSheetScrollView` 量视口并发布 reveal，`console/menu-sheet-focus.tsx` 把行接上。走查第 4 步才发现菜单 sheet 没进 overlay registry、B 到不了它，`menu-surface.tsx` 补 `useOverlayRegistration`（Escape/B 关菜单），真机 B 已能关。测试：`console-list-scroll.test.tsx`（5）、`console-workspaces-tab.test.tsx`（+1）、`menu-sheet-focus.test.tsx`（+1）。

**3 截图。** 见 `docs/thor/ux-v2/shots-ux11/README.md`。数据是仓库内造的 `harbor-web` 项目（`paseo project create`，验完已 `project delete`）+ 之前会话的 fixture（`work`、`P2-18 …`），截完把筛选和分组恢复；图里没有主机名、真实项目名。

**4 走查**（下屏，`input -d 4 keyevent`）：`↓` 进内容区 → `↑`×5 到首个工作区行 → 继续 `↑` 到项目头行（列表把它滚进 16dp 边距）→ `A` 收起 → `A` 展开 → `→` 到 `+` → `→` 到 `⋮` → `A` 弹菜单（环在首项）→ `↓`×4 → `B` 关闭。首页：`↓` 到首条提醒行 → 触摸长按弹菜单（首项"上屏打开"）→ `↓` 第 2 项 → `↑` 回首项 → `A` 执行（上屏切到该工作区且标签栏滚到选中标签，`08-…`）→ `B` 关。**未过**：`input keyevent --longpress BUTTON_A` 被当短按（直接开了对话页），500ms 按住无法用 adb 注入，所以"十字键长按 A 弹菜单"只有代码与单测，"⋮+A"和触摸长按在真机验过。

**5 冒烟。** 冷启动 2.19s、`bottom tree engaged=true`、下屏停"输入"；下屏对话页打开（`09-…`）；`screen_off_timeout=15000` 放 25s 后 `mWakefulness=Awake`，写回 60000；Crash 0 行、ANR 0 条。最终包 `build-poc.ps1` 编一次，覆盖安装后三处 sha256 一致（编出的包 / 设备 `base.apk` / `artifacts/thor-v0.4.0.apk` = `d3c9d2c45b61e32c5c91cd3918e2acb36a8f7b778e577b161480eb8741855d93`），装的是最后这个包。

**待用户实测 / 待修**：① 上屏会话滚到底的底部留白——本次 fixture 会话内容一直加载不出来（只有 spinner），量不了；② 十字键长按 A 见上。提交：`ux11-device` `0b9641180`（代码、截图与本文；未合并 `v040-rc`，没打标签）。

## 合并前修复

**A 门控（`menu-surface.tsx`）。** overlay 注册从 `MenuSheetSurface`（所有 surface、所有平台）挪进 sheet 内容里的 `MenuSheetOverlayKey`：`active: gated && menu.open`，其中 `gated = useFocusScrollRegionRegistered()`（`menu-surface.tsx:482-503`）；内容外层 `View`、`onLayout`、`onScroll`、`ref` 都挂在 `revealActive`（`usePublishFocusScrollRegion` 的返回值，同一 provider）后面（`:566-575`）。没有 provider 时 `ref={undefined}`、不渲染外层 `View`、直接输出 `children`，即 `origin/v040-rc` 的树。门控值在 sheet 打开期间不变（provider 由下屏 bridge 恒定提供），children 不会重挂。

**B 测试。** `menu-sheet-content-bridge.test.tsx` 新增：无 provider 时 `hasActiveOverlay()===false`、`getTopOverlayKeys()` 不含 `Escape`、行到容器的层数比有 provider 时少 1；有 provider 时 `dispatchTopOverlayKeyDown(Escape)` 关菜单。修复前实跑失败：`expected true to be false`、`expected [ 'Escape' ] to not include 'Escape'`、`expected 4 to be 5`。

**C THOR 标记。** `sidebar-workspace-list.tsx`、`sidebar-status-list.tsx`、`menu-surface.tsx` 的 import 块各一处，`scrollRegion` 的 props 声明/透传/挂载块各一处（共 12 处）。

**D 焦点环。** `focus-store` 新增 `remeasure()`（转发已有的 `requestRemeasure`）；列表区新增 `SidebarScrollRegion.onContentSizeChange`（两个列表都挂 `onContentSizeChange`），`useConsoleListScroll` 收到后重量视口并 `thorFocus.remeasure()`，环按新位置画。测试：`focus-store.test.ts`（收起时环的宿主也能让全部停靠点重新量）、`console-list-scroll.test.tsx`（内容尺寸变化 → 立刻量 + 一次 remeasure）、`console-workspaces-tab.test.tsx`（列表拿到 `onContentSizeChange`）。真机新图：`02-projects-collapsed-bottom.png`（环在头行上），`01-…` 同步重拍。

**E 只读检查。** `git diff origin/v040-rc..HEAD` 的新增行里**未发现**写给 AI/agent 的指令性文字（无"创建文档/请/必须"之类）。

**真机（release 包）。** 下屏工作区菜单 `A` 弹、`B` 关（`v1/v2`、`v5/v6` 两组，2/2 通过）；项目筛选菜单用十字键走到底，跨过折线时 sheet 滚动、环整行可见（`z1`、`z2`，`logcat` 里 reveal `viewportH=350.8`、`offset 0→78.5`）；收起项目后环在头行上（`zc`）。这次还修出一处真 bug：菜单行的 slot 建在 region provider 外面，`scrollIntoView` 恒为 `null`（菜单滚不动），已挪进 provider 并补测试（回滚该文件后用例报 `expected undefined to deeply equal {…}`）。冒烟：冷启动 2.2s / `bottom tree engaged=true` / 双屏出画 / crash 0 / ANR 0。最终包 `build-poc.ps1` 编一次：sha256 `9e203e72eec76e0711fc7b80fc55bc6cabc0a8efb8e156d94ff613b981f13115`，设备 `base.apk` 与 `artifacts/thor-v0.4.0.apk` 三处一致。
