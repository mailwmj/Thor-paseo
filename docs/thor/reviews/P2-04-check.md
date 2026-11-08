# P2-04 只读核对（Thor-paseo 核对员）

对象：分支 `p2-04-top-clean`（HEAD `29529a991`，含 `origin/thor` 全部，merge-base = `origin/thor`=`6338652c5`）。
被审代码：`git diff origin/thor...HEAD -- packages` = 4 个文件、651 增 16 删，未触碰 `src/dual-screen/`、`modules/`、route 结构。
依据：`docs/thor/specs/P2-04-top-workspace-clean.md`、`docs/thor/design/P2-reuse-map.md:206-236`、`docs/thor/design/P2-UX.md`、`docs/explorer-sidebar.md`、`docs/expo-router.md`、`docs/design.md`。
本轮未启动 Metro/模拟器/daemon，未做 Gradle 或 APK 编译，未改仓库文件。设备行为未实测。

## 结论

**单屏与"开关关闭"路径：符合，可以合并。** 开关隔离沿用 P2-03 的写法（`src/dual-build-flag.ts:7` + 条件 `require`），新增代码里没有任何对 `src/dual-screen/` 的静态 import；双屏覆盖全部是渲染期派生值，生产代码零 store 写入，`toggleFocusMode` 未被调用。

**但合并前必须补一处（重要）：双屏时仍有三条上屏路径能打开 Explorer 并写进 workspace-layout store**，退出双屏后 Explorer 会自己弹出来，直接违反任务卡验收的"关下屏后原来的侧边栏和 Explorer 状态恢复"。位置见"必须改"第 1 条。

其余是轻量项（命名/注释一致性、文件位置、测试行为意义、结果报告措辞）。建议：补 1 条守卫 + 1 条真实路径测试后合并；或明确把第 1 条记为已知缺口并写进 SUMMARY 的真机清单。

## 逐项证据

### 1. 条件只来自 P2-02 的双屏状态 —— 符合

- `packages/app/src/dual-top-clean.ts:10-18`：`useIsThorDualActive()` 唯一实现就是 `THOR_DUAL_ENABLED ? require("./dual-screen/dual-screen-store").useDualActive : () => false`。
- `packages/app/src/dual-screen/dual-screen-store.ts:104-107`：`/** True only in dual-screen mode. Read this instead of assembling a condition. */` + `useDualActive()` 读 `computeDualActive(state.dual)`；`:18-19` 该函数由 `surfaceVisible && displayOn && foreground` 三个原生事实组成。
- 全仓库被审 diff 里没有自己拼条件的痕迹：`git diff origin/thor...HEAD -- packages | grep -E "surfaceVisible|displayOn|foreground|displayId"` 无新增行。
- 调用点只有两处：`src/app/_layout.tsx:438`、`src/screens/workspace/workspace-screen.tsx:1063`。

### 2. 开关关闭时上游路径不变、无静态 import —— 符合（附文件位置说明）

- 开关：`packages/app/src/dual-build-flag.ts:7` `export const THOR_DUAL_ENABLED = process.env.EXPO_PUBLIC_THOR_DUAL === "1";`（P2-03 已有，本卡未改）。
- 关闭时不求值：`src/dual-top-clean.ts:10-18` 的三元只在 `THOR_DUAL_ENABLED` 为真时执行 `require("./dual-screen/dual-screen-store")`，否则 `() => false`。该模块其余 import 只有 `./dual-build-flag` 和 `import type { LeftSidebarPresentation } from "@/stores/panel-store"`（类型，编译期擦除），所以 `_layout.tsx:52-59` 与 `workspace-screen.tsx:84-92` 的静态 import 不会带出 `src/dual-screen/`。
- 上游文件里现存的 `@/dual-screen/*` 都是条件 `require`，本卡未新增静态 import：`_layout.tsx:174`、`workspace-screen.tsx:1358`（均为 P2-03 已有）；`grep -n "dual-screen" src/app/_layout.tsx src/screens/workspace/workspace-screen.tsx` 无其它。
- 关闭时 hook 不订阅：`() => false` 常量，不建 store 订阅，不触发额外 re-render。
- 所有 helper 在 `isDualActive === false` 时逐字透传入参：`dual-top-clean.ts:25-32, 40-45, 53-58, 66-71, 79-84, 92-97, 105-110, 118-123, 130-132`。
- **`src/dual-top-clean.ts` 放在 `src/` 根目录：判断为可接受，不该移入 `src/dual-screen/`。** `docs/thor/PLAN.md:30` 写"Thor 代码隔离在 `src/dual-screen/`（TS）"，但 `src/dual-build-flag.ts`、`src/dual-build-mount.tsx` 已在 `src/` 根（P2-03 提交 `e32afb4b2`），P2-02 复审也按现状接受（`docs/thor/reviews/P2-02-review.md` 重要项 2 引用 `dual-build-flag.ts:7`）。更重要的是反过来：这个文件被 `_layout.tsx` **静态 import**，若放进 `src/dual-screen/` 就等于给上游加了 `src/dual-screen/` 静态 import，与"开关关闭不求值"的约束冲突。正确做法是给 `PLAN.md:30` 补一句例外（薄接入辅助文件留在 `src/` 根），而不是移动文件。

### 3. 单屏 / 双屏退回单屏：不调 toggleFocusMode、不持久化、偏好恢复、tab 不变 —— 符合

- 生产代码没有任何 store 写入：`git diff origin/thor...HEAD -- packages | grep -E "^\+" | grep -E "toggleFocusMode\(|setState|closeDesktopAgentList|hideExplorerSidebar"` 只命中 `dual-top-clean.test.ts`。新增的只有 `onExitFocusMode={toggleFocusMode}`（`workspace-screen.tsx:3607,3757`，均为上游原有传参）。
- 覆盖值全部是渲染期派生：`_layout.tsx:490-497, 511-520, 524-545, 565-571`；`workspace-screen.tsx:1414-1423, 1484-1488, 3338-3346, 3603-3606, 3748-3756, 3803-3813`。`isDualActive` 变 false 时全部回到上游表达式，无需"恢复"逻辑。
- 唯一会写 store 的连带效应是 presentation 变化触发的 `applyPanelLayout`（`_layout.tsx:522-525`）。核对了 `stores/panel-store/state.ts:96-106`：`reconcileMobilePanel` 对 `leftSidebar === "hidden"` 与 `"dock"` 的结果相同（非 `"overlay"` 都 `dropOverlayAgentList`；`!isCompact && target==="file-explorer"` 都改成 `"agent"`），所以双屏覆盖不会带来单屏下不存在的 mobilePanel 变更。上屏 832dp 走 `isCompact=false`（`constants/layout.ts:43-45,51-53`）。
- 用户偏好未被改写：`desktop.agentListOpen`、`desktop.focusModeEnabled`、`explorerSidebarPaneIdByWorkspace` 在双屏期间只读不写（生产 diff 零 store 写入）。
- tab 不变：`ExplorerFrame isOpen` 只影响可见性（`explorer-sidebar/frame.tsx:24-42` `dockVisible={isOpen}`），不发 `closeWorkspacePane`/`closeTab`；`showExplorerSidebarDocs` 的既有语义（隐藏 dock 保留 pane 与内容）由此沿用。

### 4. 双屏时：标签栏还在（含 `+`）、侧栏与 Explorer 不显示、无退出专注按钮

- **标签栏在，`+` 在 —— 符合。** 桌面 tab 行渲染在 `components/split-container.tsx:790-826`（`renderMainHeader?.()` 之后、`<WindowChromeSafeArea>` 内），非分割 fallback 在 `workspace-screen.tsx:3722-3757`；本卡只隐藏 `showScreenHeader`（`workspace-screen.tsx:3338-3346` + `renderWorkspaceScreenHeader` 的 `showScreenHeader ? <ScreenHeader/> : null`，:3399-3436），没有隐藏 tab 行。`+` 是 tab 行内的 inline add 按钮，用 `DEFAULT_INLINE_ADD_BUTTON_RESERVED_WIDTH` 预留（`workspace-desktop-tabs-row.tsx:1134-1140`），不受本卡影响。
- **没有"退出专注"按钮 —— 符合。** `workspace-desktop-tabs-row.tsx:1425-1429` `visible={focusModeEnabled}`，`WorkspaceExitFocusModeButton` 在 `!visible` 时 `return null`（:405-407）；本卡两处传 `focusModeEnabled: false`（`workspace-screen.tsx:3603-3606, 3748-3756`）。
- **"隐藏的头部"到底是什么 —— 核实无误，但措辞要改。** 隐藏的是 `ScreenHeader`（左侧 `SidebarMenuToggle` + 工作区标题栏，右侧 `headerRight`），即上游 focus mode 的同一分支：`shouldShowWorkspaceScreenHeader` 原文就是 `!isFocusModeEnabled || isMobile`（`workspace-screen.tsx:901-906`）。**但实现并没有"复用 focus mode 的呈现分支"**：传给 `SplitContainer` 的 `focusModeEnabled` 被显式置 false，所以 `split-container.tsx:211-235`（`resolveSplitContainerRoot`、最大化 pane 重置）、`:820-821`（`showPaneSplitActions`/`showPaneMaximizeAction`）、`:242`（顶右 chrome corner）走的都是标准宽屏分支，tab 行仍带 split/maximize 按钮。就"上屏保留宽屏工作区"（P2-UX）而言这个选择更对；但 SUMMARY"复用聚焦布局呈现"的说法与代码不符，且 `WorkspaceExitFocusModeButton` 是本卡唯一真正无法同时满足"复用 focus 呈现 + 不显示退出按钮"的地方（该组件只认 `focusModeEnabled`）。
- **左 sidebar 不显示、打不开 —— 符合。** `_layout.tsx:511-520` presentation→`"hidden"`；`:493-497, 539-543` 不挂载（compact 与 desktop 两条）；`:524-533` chrome 控件关；`:565-571` 边缘手势关；`:440-448` `toggleAgentList` 被吞（`sidebar.toggle.left`→`toggle-agent-list`，`keyboard/route-shortcut.ts:72`）；`:449-463` `toggleDesktopSidebars` 被吞（`sidebar.toggle.both`→`toggle-both-sidebars`，`:73`）。
- **Explorer 不显示、快捷键/命令被拦 —— 部分符合。** 已拦：`workspace-screen.tsx:1414-1423`（header 按钮/`explorer.toggle`）、`:2499-2502`（command center supporting 视图）、`:2675-2691`（`workspace.tab.target.changes/files`）、`:2716-2718`（`sidebar.toggle.right/both` 消费但不动作，与 `command-center/workspace-contributions.ts:663-675` 的 `workspace:toggle-explorer-sidebar`→`sidebar.toggle.right` 一致）。**未拦的见"必须改"第 1 条。**

### 5. 无新视觉元素/颜色/尺寸、无 useUnistyles、THOR 注释 —— 符合

- `git diff --numstat` 显示两个上游文件没有 `StyleSheet`/颜色/尺寸常量改动；diff 里没有新增字符串或 i18n key；`dual-top-clean.ts` 只有类型与布尔计算。
- `useUnistyles` 只出现在 `_layout.tsx:36,727`，为 `origin/thor` 既有（`git show origin/thor:packages/app/src/app/_layout.tsx | grep -n useUnistyles` → 36/682 同两处），本卡未新增。
- THOR 注释：`_layout.tsx` 9 处、`workspace-screen.tsx` 11 处，覆盖全部新增逻辑块。两处偏弱：`_layout.tsx:492` 用内联 `&& !isThorDualActive`（有注释但没走已导出的 `resolveThorCleanExplorerVisible`），`:545` `keyboardShortcutsEnabled && !isThorDualActive` 没有自己那一行的标记（所在 JSX 的注释只提 mounted）。rebase 时容易漏。

### 6. 检查结果 —— 全绿；测试覆盖面"形式够、行为意义不足"

- `npm run typecheck`：EXIT=0（`/tmp/p2-04-typecheck.txt`，app/server/relay/website/desktop/cli 全部 `tsgo --noEmit` 通过）。
- `npm run lint -- <4 个文件>`：`Found 0 warnings and 0 errors.`（`/tmp/p2-04-lint.txt`）。
- `cd packages/app && npx vitest run src/dual-top-clean.test.ts --bail=1`：`Test Files 1 passed / Tests 5 passed`，10.35s（`/tmp/p2-04-test.txt`）。与 SUMMARY 声称的 5/5 一致。
- 测试是否覆盖第 3 条"恢复原偏好"：**形式上覆盖，行为意义很弱。**
  - `dual-top-clean.test.ts:181-263`（"dual screen -> single screen fallback restores user preferences"）只是把 `isDualActive` 这个局部变量手动 true→false，然后重复第 1、2 组的断言；`f(false, x) === x` 的 `f` 身体就是 `isDualActive ? y : x`，断言恒真。
  - `:265-330`（dock/Explorer 跨往返）：`explorerPaneId` 是测试自己建的，双屏期间没有任何生产代码在跑，`if (!toggleBlocked) closeDesktopAgentList()` 是死分支，所以"状态没被改写"不可能失败。
  - `:332-410`（tab 不变）：同样没有人执行双屏代码路径，等于把快照和自己比较。
  - 也就是说：**两个上游文件与 `dual-top-clean.ts` 的接线、以及"侧栏入口都被拦住"这件事，零测试覆盖**。仓库里已有组件级测试先例（`screens/workspace/workspace-pane-content.test.tsx`），至少应加一条："双屏时经真实入口（`handleToggleExplorerSidebar`/`showExplorerSidebar` 收口）调用后 `explorerSidebarPaneIdByWorkspace`/可见性不变"。

## 必须改（按严重程度）

1. **重要 —— 双屏时仍有三条上屏路径会打开 Explorer 并写进 store，退出双屏后 Explorer 自己弹出来。**
   - `src/agent-stream/view.tsx:448-456` `openInlineDirectory` → `openExplorerSidebarView({view:"files"})`：会话里点目录链接。
   - `src/workspace-tabs/open-supporting-view.ts:37-48, 60-66, 69-79`：`supportingViewsBelongInExplorer` 在原生恒为真（`isCompact || !supportsDesktopPaneSplits()`，而 `constants/layout.ts:59-61` `supportsDesktopPaneSplits()=isWeb`），所以 composer 改动胶囊（`panels/agent-tracks.tsx:25`）、`panels/agent-panel.tsx:95`、`composer/draft/workspace-tab.tsx:46`、`git/diff-pane.tsx:103` 的 Changes/PR 都会走 `openExplorerSidebarView`/`ensureExplorerSidebar`。
   - `src/panels/pull-request/discovery.ts:10` 的后台 PR 自动开（用户不可见，优先级最低）。
   - 违反：任务卡范围"关掉上屏打开侧栏的入口和手势"、验收"关下屏后原来的侧边栏和 Explorer 状态恢复"；`explorer-sidebar.ts:34-46` 无任何守卫。
   - 建议修法：**不要在 4-5 个调用点各加一份**，在收口处 `workspace-tabs/explorer-sidebar.ts:34 showExplorerSidebar` 与 `:57 openExplorerSidebarView` 各加一条 `// THOR(top-clean):` 守卫（1 处 helper + 双屏值），并把 `docs/thor/design/P2-reuse-map.md:236` 的"最少上游入口"补上这一处。注意：`showExplorerSidebar` 在 Explorer 自身恢复/`ensureExplorerSidebar` 路径也会被调，守卫要只拦"新开"，不影响 layout 里已存在的 pane（`docs/explorer-sidebar.md` 的规则）。

2. **轻 —— 两处内联覆盖绕过 helper，且其中一处的 THOR 标记缺失。** `_layout.tsx:492`（应改用 `resolveThorCleanExplorerVisible`，与 `workspace-screen.tsx:1484-1488` 一致）、`:545`（`keyboardShortcutsEnabled && !isThorDualActive` 补自己的 `// THOR(top-clean):`）。理由：helper 是本卡唯一的覆盖契约面，内联版本 rebase 时最容易被当成上游代码放过。

3. **轻 —— 测试没有行为意义（见第 6 项）**，至少补一条经真实入口的回归用例，否则第 3 条验收在本仓库里只有手工保证。

4. **轻 —— 文档/报告措辞。** `thor-results/P2-04/SUMMARY.md` 的"复用聚焦布局呈现"、"给 SplitContainer 与 WorkspaceDesktopTabsRow 传 `focusModeEnabled: false`"两句与设计意图（`docs/thor/design/P2-reuse-map.md:230-232`、P2-UX"上屏保留宽屏工作区"）不一致也不自洽：实际是"隐藏头部（focus 分支的一部分）+ 保持标准宽屏分支 + 只关退出按钮"。建议改写成实际做法与理由，避免下一位复核者按"复用 focus 分支"去对照代码。

5. **文档 —— `docs/thor/PLAN.md:30` 需要一句例外**：薄接入辅助文件（`src/dual-build-flag.ts`、`src/dual-top-clean.ts`）留在 `src/` 根，因为把它们放进 `src/dual-screen/` 会破坏"开关关闭不求值"。不需要移动本卡的文件。

## 不确定（需真机或后续卡）

- **compact/overlay 路径没有被 `isOpen` 覆盖。** `ExplorerFrame` 的可见性在 overlay 分支由 panel store 决定：`explorer-sidebar/frame.tsx:26-27` `active = isWorkspaceActive && (overlay ? settledOpen : isOpen)`，`presentation={isMobile ? "overlay" : "dock"}`（`workspace-screen.tsx:3805`）。上屏 832dp 是宽屏（`isCompactBreakpoint` 只认 `xs`/`sm`），所以当前场景走 dock、覆盖有效；若上屏窗口变窄/旋转到 compact，`isOpen=false` 就管不住 overlay 里的 Explorer，与第 1 条叠加会真的显示出来。设计假设是"上屏宽屏"，故判低。
- **顶右 chrome corner 归属。** 传 `focusModeEnabled:false` 后 `split-container.tsx:240-243` 在 explorerPane 存在（`hidden` 未改）时移除顶右 corner，而 Explorer 实际已关。Android 没有桌面窗口控件，静态看不出视觉后果，需要上屏截图核对标签行右上是否与状态栏/圆角冲突。
- **P2-02 的 active 判据仍是依赖前提。** `docs/thor/reviews/P2-02-review.md` 新问题 4 指出"窗口隐藏但仍判 active"的窗口期；若该窗口期实测存在，上屏会在下屏未显示时被净化。属 P2-02 责任，本卡不背。
- 真机项（SUMMARY 第 6 节清单方向正确，但缺两条）：除了"没有侧栏/Explorer、关下屏恢复、tab 都在"，还应验"双屏期间点会话里的目录链接、点 composer 改动胶囊后关下屏，Explorer 不该自己打开"（第 1 条），以及"上屏旋到竖屏/窄窗时 Explorer 仍不出现"（上一条不确定项）。
