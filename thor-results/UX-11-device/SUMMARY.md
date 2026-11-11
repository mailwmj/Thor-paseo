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

**待用户实测 / 待修**：① 收起项目后焦点环画在头行上方约 50px（`02-…`），收起重排后没重新量；② 上屏会话滚到底的底部留白——本次 fixture 会话内容一直加载不出来（只有 spinner），量不了；③ 十字键长按 A 见上。提交：`ux11-device` `0b9641180`（代码、截图与本文；未合并 `v040-rc`，没打标签）。
