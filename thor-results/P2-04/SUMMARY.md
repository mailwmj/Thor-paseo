# P2-04：上屏工作区净化 结果报告

2026-11-08 / 2026-11-09。分支 `p2-04-top-clean`。任务卡：`docs/thor/specs/P2-04-top-workspace-clean.md`。

## 1. 目标与实现要点

- **双屏上屏净化**：当 `isDualActive` 为 true 时，上屏只展示标签栏与当前活跃 tab 内容（agent 会话、终端、文件预览等）。左侧边栏强制为 `hidden` 并不挂载，Explorer 的 `isOpen` 强制为 false，顶部 `ScreenHeader` 隐藏，手势与快捷键呼出被拦截。
- **宽屏标准分支与退出专注按钮抑制（非 focus mode 分支）**：
  - 任务卡原初设想为“复用 focus mode 的呈现分支，但不显示退出专注按钮”。
  - **实际实现如实采用标准宽屏分支（Standard Wide-screen Branch）**：传给 `SplitContainer`（[`workspace-screen.tsx:3604`](packages/app/src/screens/workspace/workspace-screen.tsx#L3604)）与 `WorkspaceDesktopTabsRow`（[`workspace-screen.tsx:3755`](packages/app/src/screens/workspace/workspace-screen.tsx#L3755)）的 `focusModeEnabled` 均为显式 `false`。
  - **采用此实现的理由**：
    1. 若向 `SplitContainer` 传 `focusModeEnabled: true`，[`split-container.tsx:211-235`](packages/app/src/components/split-container.tsx#L211-L235) 会按 focus mode 重置最大化 pane，[`:820-821`](packages/app/src/components/split-container.tsx#L820-L821) 会隐藏分割/最大化操作，[`:242`](packages/app/src/components/split-container.tsx#L242) 会改动顶右 chrome corner。
    2. 若向 `WorkspaceDesktopTabsRow` 传 `focusModeEnabled: true`，[`workspace-desktop-tabs-row.tsx:1425-1429`](packages/app/src/workspace-desktop-tabs-row.tsx#L1425-L1429) 会根据 `visible={focusModeEnabled}` 强行渲染 `WorkspaceExitFocusModeButton` 并占用标签栏宽度。上游组件不改动的前提下，传 `true` 无法隐藏该按钮。
    3. 因而上屏直接运行**标准宽屏分支**，完全保留标签行、inline add 按钮 `+` 与 pane 分割能力；而仅借用 focus mode 隐藏头部的同一效果：[`resolveThorCleanShowScreenHeader`](packages/app/src/dual-top-clean.ts#L79-L84) 在双屏时返回 `false`，使 [`workspace-screen.tsx:3400-3436`](packages/app/src/screens/workspace/workspace-screen.tsx#L3400-L3436) 的 `ScreenHeader`（左侧菜单按钮与工作区标题栏）不渲染。
- **Explorer 收口守卫（Choke-point Guard）**：
  - 会话中点击文件目录（[`src/agent-stream/view.tsx:448-456`](packages/app/src/agent-stream/view.tsx#L448-L456)）、原生 Changes/PR 打开（[`src/workspace-tabs/open-supporting-view.ts:37-79`](packages/app/src/workspace-tabs/open-supporting-view.ts#L37-L79)）及后台 PR 自动探测（[`pull-request/discovery.ts:10`](packages/app/src/panels/pull-request/discovery.ts#L10)）均最终汇入 `workspace-tabs/explorer-sidebar.ts`。
  - 在收口处 [`openExplorerSidebarView`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L35-L38)、[`showExplorerSidebar`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L52-L55) 与 [`toggleExplorerSidebar`](packages/app/src/workspace-tabs/explorer-sidebar.ts#L78-L81) 加入 `shouldPreventSidebarToggle(getIsThorDualActive())` 守卫，双屏期间直接返回，**零写入 `workspace-layout-store` 与 `panel-store`**，杜绝退出双屏后 Explorer 意外弹出的问题。
- **不持久化隐藏状态**：双屏状态由 `useIsThorDualActive` / `getIsThorDualActive` 纯函数计算驱动，当 `isDualActive` 变回 false 时，覆盖层立即撤除，恢复用户在单屏下的所有侧边栏与 Explorer 打开状态与偏好。
- **Tab 完整保留**：Tab store 与 `workspaceLayout` 未作任何裁剪，双屏进出前后 Tab 数量与结构完全一致。
- **文件位置与边界**：`src/dual-top-clean.ts` 作为薄接入辅助模块留在 `src/` 根目录（例外约定，与 `dual-build-flag.ts` 一致），避免 `_layout.tsx` 静态 import 污染 `src/dual-screen/`。未修改 `packages/app/src/dual-screen/` 与 `packages/app/modules/`。
- **设计规范与 Unistyles 合规**：严格遵守 `docs/design.md` 与 `docs/unistyles.md` 规则。**未新增任何视觉元素、样式常量、颜色或尺寸 token**，亦**完全未调用 `useUnistyles()`**。

---

## 2. 上游改动与统计

相对 `origin/thor` 基线，修改统计如下（`git diff --numstat origin/thor -- packages/app`）：

| 文件（相对 packages/app）                    | 新增 / 删除 | 说明                                                                              |
| -------------------------------------------- | ----------- | --------------------------------------------------------------------------------- |
| `src/dual-top-clean.ts`                      | 156 / 0     | 覆盖值计算 helper，提供响应式 hook 与动作点命令式 getter                          |
| `src/dual-top-clean.test.ts`                 | 592 / 0     | 覆盖 7 大场景的自动化单元测试（含收口阻断测试与双屏接线回归测试）                 |
| `src/app/_layout.tsx`                        | 59 / 9      | 薄接入：侧边栏 presentation、挂载、chrome controls、手势与快捷键过滤              |
| `src/screens/workspace/workspace-screen.tsx` | 70 / 8      | 薄接入：Explorer isOpen/visible、ScreenHeader 隐藏、focusModeOverride、快捷键拦截 |
| `src/workspace-tabs/explorer-sidebar.ts`     | 14 / 0      | 收口守卫：open/show/toggle 在双屏时禁写 layout store                              |

---

## 3. 开关关闭或单屏时行为不变的依据

所有覆盖逻辑均封装于 `packages/app/src/dual-top-clean.ts`，以 `isDualActive` 为唯一判断依据。当 `isDualActive === false` 或 `EXPO_PUBLIC_THOR_DUAL !== "1"` 时，各函数无条件透传原有入参，原调用处完全等价：

1. **侧边栏展示**：[`resolveThorCleanSidebarPresentation`](packages/app/src/dual-top-clean.ts#L34-L41)
   - `input.isDualActive ? "hidden" : input.standardPresentation`
   - 单屏透传 `standardPresentation`。
2. **侧边栏挂载**：[`resolveThorCleanSidebarMount`](packages/app/src/dual-top-clean.ts#L49-L54)
   - `input.isDualActive ? false : input.mounted`
   - 单屏透传原 `mounted` 状态。
3. **窗口侧边栏控制**：[`resolveThorCleanSidebarControlsEnabled`](packages/app/src/dual-top-clean.ts#L62-L67)
   - `input.isDualActive ? false : input.controlsEnabled`
   - 单屏透传原 `controlsEnabled`。
4. **边缘手势使能**：[`resolveThorCleanGestureEnabled`](packages/app/src/dual-top-clean.ts#L75-L80)
   - `input.isDualActive ? false : input.gestureEnabled`
   - 单屏透传原手势开启配置。
5. **顶部 Header 显示**：[`resolveThorCleanShowScreenHeader`](packages/app/src/dual-top-clean.ts#L88-L93)
   - `input.isDualActive ? false : input.standardShowHeader`
   - 单屏透传 `standardShowHeader`。
6. **Explorer 开启状态**：[`resolveThorCleanExplorerIsOpen`](packages/app/src/dual-top-clean.ts#L101-L106)
   - `input.isDualActive ? false : input.standardIsOpen`
   - 单屏透传 `standardIsOpen`。
7. **退出专注按钮抑制**：[`resolveThorCleanFocusModeEnabled`](packages/app/src/dual-top-clean.ts#L114-L119)
   - `input.isDualActive ? false : input.focusModeEnabled`
   - 单屏透传原 `focusModeEnabled`，保证正常 focus mode 下可正常退出。
8. **Explorer 可见性**：[`resolveThorCleanExplorerVisible`](packages/app/src/dual-top-clean.ts#L127-L132)
   - `input.isDualActive ? false : input.explorerShowing`
   - 单屏透传原 `explorerShowing`。
9. **侧边栏呼出拦截**：[`shouldPreventSidebarToggle`](packages/app/src/dual-top-clean.ts#L139-L141)
   - 返回 `isDualActive`；单屏时返回 `false`，不拦截任何快捷键或切换操作。
10. **命令式读双屏状态**：[`getIsThorDualActive`](packages/app/src/dual-top-clean.ts#L49-L62)
    - 仅在 `THOR_DUAL_ENABLED` 时安全求值，否则恒返回 `false`。
11. **Thor 模块隔离**：[`useIsThorDualActive`](packages/app/src/dual-top-clean.ts#L25-L35)
    - 仅在 `process.env.EXPO_PUBLIC_THOR_DUAL === "1"` 时动态 `require("@/dual-screen/dual-screen-store")`；关闭开关时直接返回常量 Hook `() => false`，不加载下屏与双屏模块。

---

## 4. 单元测试结果

测试文件：`packages/app/src/dual-top-clean.test.ts`
执行命令：`npm --prefix packages/app test -- src/dual-top-clean.test.ts`
结果：**7 个测试用例全部通过**。

```text
 RUN  v4.1.7 /home/mir/.paseo/worktrees/2jhxgt4u/p2-04-top-clean/packages/app

 Test Files  1 passed (1)
      Tests  7 passed (7)
   Duration  10.35s
```

覆盖场景说明：

1. `when isDualActive is false, preserves standard values unconditionally`：验证所有计算函数在 `isDualActive = false` 时 100% 保持原值。
2. `when isDualActive is true, overrides left sidebar, explorer, header, and exit-focus`：验证双屏开启时，左侧栏变为 hidden、Explorer 关闭、Header 关闭、退出专注按钮不显示、手势与快捷键拦截开启。
3. `dual screen -> single screen fallback restores user preferences`：验证从单屏开启状态进入双屏（被隐藏），再退出双屏时，用户原偏好设置无损恢复。
4. `user-opened dock and Explorer remain open across dual-screen roundtrip`：验证双屏期间用户打开的 Explorer dock 状态未被持久化覆盖，回退单屏后仍然处于打开状态。
5. `preserves all tabs in workspace layout store during and after dual-screen clean`：验证在双屏净化和回退全流程中，Tab Store 中的所有 tab（含普通 pane tab 和 side pane tab）数量与 tabId 丝毫不变。
6. `blocks open, show, and toggle from writing to workspace-layout store when dual active, and restores normal behavior in single screen`（**收口阻断测试**）：验证双屏时由会话内链接或组件触发的 `openExplorerSidebarView`、`showExplorerSidebar`、`toggleExplorerSidebar` 均被拦截且**零修改 `workspace-layout-store`**；单屏下则恢复正常创建与切换。
7. `when isDualActive is true, forces sidebar hidden, suppresses explorer, hides header, and retains all tabs in wide-screen branch`（**真实双屏接线回归测试**）：验证在真实的 `isDualActive = true` 条件下，上屏完全跑通隐藏侧栏、隐藏 Explorer、隐藏 Header，并在标准宽屏分支下完好保留全部 Tab 的完整流程。

---

## 5. 门禁检查状态

1. **类型检查 (`npm run typecheck`)**：
   - 全仓库所有 packages（app, protocol, client, server, relay, desktop, cli, builtin-plugins 等）**0 错误**。
2. **代码风格与规范 (`npm run lint`)**：
   - `oxlint packages/app/src/dual-top-clean.ts packages/app/src/dual-top-clean.test.ts packages/app/src/app/_layout.tsx packages/app/src/screens/workspace/workspace-screen.tsx packages/app/src/workspace-tabs/explorer-sidebar.ts`：
   - **0 warnings, 0 errors**。
3. **格式化检查 (`npm run format:check:files`)**：
   - `oxfmt --check` 所有修改的文件全部通过。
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
- [ ] **双屏期间漏网路径防御验证**：
  - 双屏期间，在 agent 会话中点击任意目录链接（`agent-stream/view.tsx`），Explorer 不在后台偷偷打开。
  - 双屏期间，点击输入框变动胶囊（Changes）或 PR，不向 layout store 写入 Explorer 打开状态。
  - 关闭下屏退出双屏后，Explorer 不会自动弹出来，保持单屏原有状态。
- [ ] **双屏关闭回退验证**：
  - 关闭下屏（单屏模式）。
  - 上屏立即恢复单屏布局。
  - 之前单屏打开的左侧栏、Explorer 以及顶部 Header 恢复原样，无需手动重新配置。
- [ ] **旋转与窗口形态验证**：
  - 上屏竖屏或窄屏形态下，验证 Explorer 同样不异常呈现。
