# P2-04：上屏工作区净化 结果报告

2026-11-08 / 2026-11-09。分支 `p2-04-top-clean`。任务卡：`docs/thor/specs/P2-04-top-workspace-clean.md`。

## 1. 目标与实现要点

- **双屏上屏净化**：当 `isDualActive` 为 true 时，上屏只展示标签栏与当前活跃 tab 内容（agent 会话、终端、文件预览等）。左侧边栏强制为 `hidden` 并不挂载，Explorer 的 `isOpen` 强制为 false，顶部 `ScreenHeader` 隐藏，手势与快捷键呼出被拦截。
- **宽屏标准分支与退出专注按钮抑制（非 focus mode 分支）**：
  - 任务卡原初设想为“复用 focus mode 的呈现分支，但不显示退出专注按钮”。
  - **实际实现如实采用标准宽屏分支（Standard Wide-screen Branch）**：传给 `SplitContainer`（[`workspace-screen.tsx:3607`](packages/app/src/screens/workspace/workspace-screen.tsx#L3607)）与 `WorkspaceDesktopTabsRow`（[`workspace-screen.tsx:3753`](packages/app/src/screens/workspace/workspace-screen.tsx#L3753)）的 `focusModeEnabled` 均为显式 `false`。
  - **采用此实现的理由**：
    1. 若向 `SplitContainer` 传 `focusModeEnabled: true`，[`split-container.tsx:211-235`](packages/app/src/components/split-container.tsx#L211-L235) 会按 focus mode 重置最大化 pane，[`:820-821`](packages/app/src/components/split-container.tsx#L820-L821) 会隐藏分割/最大化操作，[`:242`](packages/app/src/components/split-container.tsx#L242) 会改动顶右 chrome corner。
    2. 若向 `WorkspaceDesktopTabsRow` 传 `focusModeEnabled: true`，[`workspace-desktop-tabs-row.tsx:1425-1429`](packages/app/src/workspace-desktop-tabs-row.tsx#L1425-L1429) 会根据 `visible={focusModeEnabled}` 强行渲染 `WorkspaceExitFocusModeButton` 并占用标签栏宽度。上游组件不改动的前提下，传 `true` 无法隐藏该按钮。
    3. 因而上屏直接运行**标准宽屏分支**，完全保留标签行、inline add 按钮 `+` 与 pane 分割能力；而仅借用 focus mode 隐藏头部的同一效果：[`resolveThorCleanShowScreenHeader`](packages/app/src/dual-top-clean.ts#L106-L112) 在双屏时返回 `false`，使 [`workspace-screen.tsx:3403-3438`](packages/app/src/screens/workspace/workspace-screen.tsx#L3403-L3438) 的 `ScreenHeader`（左侧菜单按钮与工作区标题栏）不渲染。
- **多入口守卫（Entry Points Guard）**：
  - Changes 和 PR 在双屏时由下屏的 Git 标签负责（P2-11），上屏对 Explorer 的交互入口在双屏时直接不动作，未来由 P2-11 接到下屏。
  - **已守卫的入口**：
    1. `packages/app/src/workspace-tabs/explorer-sidebar.ts`：在收口处 [`openExplorerSidebarView`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L37)、[`showExplorerSidebar`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L53) 与 [`toggleExplorerSidebar`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L80) 加入 `shouldPreventSidebarToggle(getIsThorDualActive())` 守卫，拦截会话中点击目录文件（[`src/agent-stream/view.tsx:448-456`](packages/app/src/agent-stream/view.tsx#L448-L456)）、快捷键及窗口/手势呼出。
    2. `packages/app/src/workspace-tabs/open-supporting-view.ts`：
       - [`openWorkspacePullRequest`](packages/app/src/workspace-tabs/open-supporting-view.ts#L72)：双屏时不动作，直接 `return null`，不调用 `ensureExplorerSidebar` 或 `openTab`。
       - [`autoOpenWorkspacePullRequest`](packages/app/src/workspace-tabs/open-supporting-view.ts#L103)：双屏时跳过后台 PR 发现自动加 tab，直接 `return null`。
    3. `packages/app/src/plugins/navigation.ts`：
       - `placement`（[`plugins/navigation.ts:19`](packages/app/src/plugins/navigation.ts#L19)）：双屏时若目标为 `"explorer"` 则直接返回 `null`。
       - `openWorkspacePanel`（[`:40`](packages/app/src/plugins/navigation.ts#L40)）与 `openAgentPanel`（[`:52`](packages/app/src/plugins/navigation.ts#L52)）：检测到 `targetPlacement === null` 时直接返回，拦截插件尝试向 Explorer 打开 panel。
    4. 所有守卫点均带 `// THOR(top-clean): …` 规范注释，单屏下行为 100% 保持原有逻辑不变。
- **不持久化隐藏状态**：双屏状态由 `useIsThorDualActive` / `getIsThorDualActive` 纯函数计算驱动，当 `isDualActive` 变回 false 时，覆盖层立即撤除，恢复用户在单屏下的所有侧边栏与 Explorer 打开状态与偏好。
- **Tab 完整保留**：Tab store 与 `workspaceLayout` 未作任何裁剪，双屏进出前后 Tab 数量与结构完全一致。
- **文件位置与边界**：`src/dual-top-clean.ts` 作为薄接入辅助模块留在 `src/` 根目录（例外约定，与 `dual-build-flag.ts` 一致），避免 `_layout.tsx` 静态 import 污染 `src/dual-screen/`。未修改 `packages/app/src/dual-screen/` 与 `packages/app/modules/`。
- **设计规范与 Unistyles 合规**：严格遵守 `docs/design.md` 与 `docs/unistyles.md` 规则。**未新增任何视觉元素、样式常量、颜色或尺寸 token**，亦**完全未调用 `useUnistyles()`**。

---

## 2. 上游改动与统计

相对 `origin/thor` 基线，代码与文档修改统计如下（`git diff --numstat origin/thor`）：

| 文件                                                      | 新增 / 删除 | 说明                                                                              |
| --------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------- |
| `docs/thor/design/P2-reuse-map.md`                        | 1 / 1       | 更新复用图，记录上屏 Explorer 收口点与接入                                        |
| `packages/app/src/dual-top-clean.ts`                      | 155 / 0     | 覆盖值纯函数 helper，提供响应式 hook 与动作点命令式 getter                        |
| `packages/app/src/dual-top-clean.test.ts`                 | 676 / 0     | 覆盖 10 大场景的自动化单元测试（含 4 处守卫测试与双屏计算分支组合测试）           |
| `packages/app/src/app/_layout.tsx`                        | 59 / 9      | 薄接入：侧边栏 presentation、挂载、chrome controls、手势与快捷键过滤              |
| `packages/app/src/screens/workspace/workspace-screen.tsx` | 70 / 8      | 薄接入：Explorer isOpen/visible、ScreenHeader 隐藏、focusModeOverride、快捷键拦截 |
| `packages/app/src/workspace-tabs/explorer-sidebar.ts`     | 14 / 0      | 守卫：open/show/toggle 在双屏时禁写 layout store                                  |
| `packages/app/src/workspace-tabs/open-supporting-view.ts` | 10 / 0      | 守卫：双屏时禁止手动打开 PR 与后台 PR 自动加 tab                                  |
| `packages/app/src/plugins/navigation.ts`                  | 14 / 2      | 守卫：双屏时禁止插件导航向 Explorer 挂载 panel                                    |

---

## 3. 开关关闭或单屏时行为不变的依据

所有覆盖逻辑均封装于 `packages/app/src/dual-top-clean.ts`，以 `isDualActive` 为唯一判断依据。当 `isDualActive === false` 或 `EXPO_PUBLIC_THOR_DUAL !== "1"` 时，各函数无条件透传原有入参，原调用处完全等价：

1. **侧边栏展示**：[`resolveThorCleanSidebarPresentation`](packages/app/src/dual-top-clean.ts#L59-L67)
   - `input.isDualActive ? "hidden" : input.standardPresentation`
   - 单屏透传 `standardPresentation`。
2. **侧边栏挂载**：[`resolveThorCleanSidebarMount`](packages/app/src/dual-top-clean.ts#L73-L78)
   - `input.isDualActive ? false : input.mounted`
   - 单屏透传原 `mounted` 状态。
3. **窗口侧边栏控制**：[`resolveThorCleanSidebarControlsEnabled`](packages/app/src/dual-top-clean.ts#L84-L89)
   - `input.isDualActive ? false : input.controlsEnabled`
   - 单屏透传原 `controlsEnabled`。
4. **边缘手势使能**：[`resolveThorCleanGestureEnabled`](packages/app/src/dual-top-clean.ts#L95-L100)
   - `input.isDualActive ? false : input.gestureEnabled`
   - 单屏透传原手势开启配置。
5. **顶部 Header 显示**：[`resolveThorCleanShowScreenHeader`](packages/app/src/dual-top-clean.ts#L106-L112)
   - `input.isDualActive ? false : input.standardShowHeader`
   - 单屏透传 `standardShowHeader`。
6. **Explorer 开启状态**：[`resolveThorCleanExplorerIsOpen`](packages/app/src/dual-top-clean.ts#L118-L124)
   - `input.isDualActive ? false : input.standardIsOpen`
   - 单屏透传 `standardIsOpen`。
7. **退出专注按钮抑制**：[`resolveThorCleanFocusModeEnabled`](packages/app/src/dual-top-clean.ts#L131-L137)
   - `input.isDualActive ? false : input.focusModeEnabled`
   - 单屏透传原 `focusModeEnabled`，保证正常 focus mode 下可正常退出。
8. **Explorer 可见性**：[`resolveThorCleanExplorerVisible`](packages/app/src/dual-top-clean.ts#L142-L148)
   - `input.isDualActive ? false : input.explorerShowing`
   - 单屏透传原 `explorerShowing`。
9. **侧边栏呼出拦截**：[`shouldPreventSidebarToggle`](packages/app/src/dual-top-clean.ts#L153-L155)
   - 返回 `isDualActive`；单屏时返回 `false`，不拦截任何快捷键或切换操作。
10. **命令式读双屏状态**：[`getIsThorDualActive`](packages/app/src/dual-top-clean.ts#L41-L52)
    - 仅在 `THOR_DUAL_ENABLED` 时安全求值，否则恒返回 `false`。
11. **Thor 模块隔离**：[`useIsThorDualActive`](packages/app/src/dual-top-clean.ts#L25-L31)
    - 仅在 `process.env.EXPO_PUBLIC_THOR_DUAL === "1"` 时动态 `require("./dual-screen/dual-screen-store")`；关闭开关时直接返回常量 Hook `() => false`，不加载下屏与双屏模块。

---

## 4. 单元测试结果

测试文件：`packages/app/src/dual-top-clean.test.ts`
执行命令：`npm --prefix packages/app test -- src/dual-top-clean.test.ts`
结果：**10 个测试用例全部通过**。

```text
 RUN  v4.1.7 /home/mir/.paseo/worktrees/2jhxgt4u/p2-04-top-clean/packages/app

 Test Files  1 passed (1)
      Tests  10 passed (10)
   Start at  00:17:50
   Duration  11.32s
```

覆盖场景说明：

1. [`dual-top-clean.test.ts:81`](packages/app/src/dual-top-clean.test.ts#L81) `when isDualActive is false, preserves standard values unconditionally`：验证所有计算函数在 `isDualActive = false` 时 100% 保持原值。
2. [`dual-top-clean.test.ts:148`](packages/app/src/dual-top-clean.test.ts#L148) `when isDualActive is true, overrides left sidebar, explorer, header, and exit-focus`：验证双屏开启时，左侧栏变为 hidden、Explorer 关闭、Header 关闭、退出专注按钮不显示、手势与快捷键拦截开启。
3. [`dual-top-clean.test.ts:217`](packages/app/src/dual-top-clean.test.ts#L217) `transitions from single-screen to dual-screen and back to single-screen smoothly`：验证从单屏开启状态进入双屏（被隐藏），再退出双屏时，用户原偏好设置无损恢复。
4. [`dual-top-clean.test.ts:294`](packages/app/src/dual-top-clean.test.ts#L294) `does not mutate stores during dual screen, preserving user dock and explorer states`：验证双屏期间用户打开的 Explorer dock 状态未被持久化覆盖，回退单屏后仍然处于打开状态。
5. [`dual-top-clean.test.ts:357`](packages/app/src/dual-top-clean.test.ts#L357) `preserves all tabs in both main pane and explorer pane through dual-screen transitions`：验证在双屏净化和回退全流程中，Tab Store 中的所有 tab（含普通 pane tab 和 side pane tab）数量与 tabId 丝毫不变。
6. [`dual-top-clean.test.ts:436`](packages/app/src/dual-top-clean.test.ts#L436) `blocks open, show, and toggle from writing to workspace-layout store when dual active, and restores normal behavior in single screen`（**收口守卫测试**）：验证双屏时由会话内链接或快捷键触发的 `openExplorerSidebarView`、`showExplorerSidebar`、`toggleExplorerSidebar` 均被拦截且**零修改 `workspace-layout-store`**；单屏下则恢复正常创建与切换。
7. [`dual-top-clean.test.ts:509`](packages/app/src/dual-top-clean.test.ts#L509) `blocks openWorkspacePullRequest from writing to explorer store when dual active, and restores in single screen`（**手动打开 PR 守卫测试**）：验证双屏时调用 `openWorkspacePullRequest` 直接返回 `null` 且不创建 explorer tab 或 pane；单屏下恢复正常写入。
8. [`dual-top-clean.test.ts:537`](packages/app/src/dual-top-clean.test.ts#L537) `blocks autoOpenWorkspacePullRequest from writing to explorer store when dual active, and restores in single screen`（**后台 PR 自动加 tab 守卫测试**）：验证双屏时后台 PR 发现不自动向 layout store 写入 PR tab；单屏下恢复正常写入。
9. [`dual-top-clean.test.ts:561`](packages/app/src/dual-top-clean.test.ts#L561) `blocks createPluginNavigation from opening explorer sidebar when dual active, and restores in single screen`（**插件导航向 Explorer 打开 panel 守卫测试**）：验证双屏时插件导航无法向上屏 Explorer 挂载 panel；单屏下恢复正常打开。
10. [`dual-top-clean.test.ts:583`](packages/app/src/dual-top-clean.test.ts#L583) `when isDualActive is true, forces sidebar hidden, suppresses explorer, hides header, and retains all tabs in wide-screen branch`（**双屏计算分支组合测试**）：测试通过 `__setThorDualActiveForTest` override 进入双屏分支，直接调用纯 helper 函数验证上屏隐藏侧栏、隐藏 Explorer、隐藏 Header，并在标准宽屏分支下完好保留全部 Tab 的预期逻辑（注：测试未渲染真实上游 React 组件，亦未走真实双屏原生事件与 dual-screen store 切换链路）。

---

## 5. 门禁检查状态

1. **类型检查 (`npm run typecheck`)**：
   - 全仓库所有 packages（app, protocol, client, server, relay, desktop, cli, builtin-plugins 等）**0 错误**。
2. **代码风格与规范 (`npm run lint -- <files>`)**：
   - `oxlint` 针对修改的 7 个源码文件：
   - **0 warnings, 0 errors**。
3. **格式化检查 (`npm run format:check:files -- <files>`)**：
   - `oxfmt --check` 所有修改的源码与文档文件全部通过。
4. **Git 预提交钩子 (lefthook pre-commit)**：
   - `format`, `lint`, `typecheck` 全部绿灯通过。

---

## 6. 真机验证清单（供家里真机核对）

- [ ] **双屏开启验证**：
  - 打开下屏，进入 Thor 双屏模式。
  - 上屏顶部 `ScreenHeader` 消失，仅保留工作区标签栏与当前活跃 tab 内容。
  - 上屏左侧栏消失；从屏幕左边缘内滑无法呼出左侧栏；快捷键无法触发左侧栏。
  - 上屏右侧 Explorer 消失；快捷键与菜单无法呼出 Explorer。
  - 标签栏没有出现“退出专注模式”按钮，右侧没有留白或异常占位；inline add 按钮 `+` 仍在。
- [ ] **Tab 完整性验证**：
  - 双屏开启前后，上屏打开的所有标签页（agent 对话、terminal、文件等）均完整保留，可在标签间正常点击切换。
- [ ] **双屏期间各入口防漏验证**：
  - 双屏期间，在 agent 会话中点击任意目录链接（`agent-stream/view.tsx`），Explorer 不在后台打开。
  - 双屏期间，点击手动打开 PR（`open-supporting-view.ts`），直接不动作，不向 layout store 写入 Explorer 打开状态或 tab。
  - 双屏期间，后台 PR 自动发现探测（`autoOpenWorkspacePullRequest`），跳过自动加 tab，不写 store。
  - 双屏期间，插件尝试打开 panel 到 explorer（`plugins/navigation.ts`），直接拦截不动作。
  - 关闭下屏退出双屏后，Explorer 不会自动弹出来，保持单屏原有状态。
- [ ] **双屏关闭回退验证**：
  - 关闭下屏（单屏模式）。
  - 上屏立即恢复单屏布局。
  - 之前单屏打开的左侧栏、Explorer 以及顶部 Header 恢复原样，无需手动重新配置。
- [ ] **旋转与窗口形态验证**：
  - 上屏竖屏或窄屏形态下，验证 Explorer 同样不异常呈现。

---

## 7. 已知缺口（移交 P2-09）

通用文件导航路径：

- 当目标文件标签已存在于隐藏的 Explorer pane 时，助手文件导航（[`workspace-screen.tsx:1750-1768`](packages/app/src/screens/workspace/workspace-screen.tsx#L1750-L1768) 经 `openPreferredWorkspaceTarget`）在 [`workspace-tabs/open-beside.ts:102-132`](packages/app/src/workspace-tabs/open-beside.ts#L102-L132) 对已存在目标调用 `store.openTab`，通过 [`workspace-layout-actions.ts:1466-1498`](packages/app/src/workspace-layout-actions.ts#L1466-L1498) 复用已有标签并聚焦（`:1650`），最终在 `:875-886` 将该 pane 的 `hidden` 清除。此外，在 compact 且目标属于 Explorer 时，[`workspace-tabs/navigation.ts:5-18`](packages/app/src/workspace-tabs/navigation.ts#L5-L18) 会直接调用 `showMobileFileExplorer`。
- 上述通用文件导航与已有 pane 标签复用机制，可能导致退出双屏后原来关闭的 Explorer 再次打开。根据总设计师裁决，该项移交 P2-09（文件与编辑器分流）统一处理，P2-04 不做额外侵入。
