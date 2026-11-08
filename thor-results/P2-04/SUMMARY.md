# P2-04：上屏工作区净化 结果报告

2026-11-08。分支 `p2-04-top-clean`。任务卡：`docs/thor/specs/P2-04-top-workspace-clean.md`。

代码提交：

- `768065759`：`feat(thor): P2-04 top workspace clean override helper and unit tests`
- `fd70ecf42`：`feat(thor): P2-04 integrate top clean overrides into layout and workspace screen`

## 1. 目标与实现要点

- **双屏上屏净化**：当 `isDualActive` 为 true 时，上屏只展示标签栏与当前活跃 tab 内容（agent 会话、终端、文件预览等）。左侧边栏强制为 `hidden` 并不挂载，Explorer 的 `isOpen` 强制为 false，顶部 `ScreenHeader` 隐藏，手势与快捷键呼出被拦截。
- **复用 focus mode 分支且不弹退出按钮**：复用聚焦布局呈现，但不改变 store 里的 `isFocusModeEnabled`（不调用 `toggleFocusMode`），给 `SplitContainer` 与 `WorkspaceDesktopTabsRow` 传 `focusModeEnabled: false`，使得 `WorkspaceExitFocusModeButton` 不会渲染且不占用任何标签栏宽度。
- **不持久化隐藏状态**：双屏状态由 `useIsThorDualActive` 纯函数计算驱动，当 `isDualActive` 变回 false 时，覆盖层立即撤除，恢复用户在单屏下的所有侧边栏与 Explorer 打开状态与偏好。
- **Tab 完整保留**：Tab store 与 `workspaceLayout` 未作任何裁剪，双屏进出前后 Tab 数量与结构完全一致。
- **设计规范与 Unistyles 合规**：严格遵守 `docs/design.md` 与 `docs/unistyles.md` 规则。**未新增任何视觉元素、样式常量、颜色或尺寸 token**，亦**完全未调用 `useUnistyles()`**。
- **代码边界保护**：未修改 `packages/app/src/dual-screen/` 与 `packages/app/modules/`。所有上游介入点均添加 `// THOR(top-clean): …` 注释，开关关闭时不求值 `src/dual-screen/`。

---

## 2. 上游改动与统计

相对 `origin/thor` 基线（`6338652c5`），修改统计如下（`git diff --numstat origin/thor -- packages/app`）：

| 文件（相对 packages/app）                    | 新增 / 删除 | 说明                                                                              |
| -------------------------------------------- | ----------- | --------------------------------------------------------------------------------- |
| `src/dual-top-clean.ts`                      | 122 / 0     | 纯函数覆盖值计算 helper，隔离 Thor 依赖与开关判断                                 |
| `src/dual-top-clean.test.ts`                 | 410 / 0     | 覆盖 5 大核心场景的自动化单元测试                                                 |
| `src/app/_layout.tsx`                        | 54 / 9      | 薄接入：侧边栏 presentation、挂载、chrome controls、手势与快捷键过滤              |
| `src/screens/workspace/workspace-screen.tsx` | 65 / 7      | 薄接入：Explorer isOpen/visible、ScreenHeader 隐藏、focusModeOverride、快捷键拦截 |

---

## 3. 开关关闭或单屏时行为不变的依据

所有覆盖逻辑均封装于 `packages/app/src/dual-top-clean.ts`，以 `isDualActive` 为唯一判断依据。当 `isDualActive === false` 或 `EXPO_PUBLIC_THOR_DUAL !== "1"` 时，各函数无条件透传原有入参，原调用处完全等价：

1. **侧边栏展示**：[`resolveThorCleanSidebarPresentation`](packages/app/src/dual-top-clean.ts:25-32)
   - `input.isDualActive ? "hidden" : input.standardPresentation`
   - 单屏透传 `standardPresentation`。
2. **侧边栏挂载**：[`resolveThorCleanSidebarMount`](packages/app/src/dual-top-clean.ts:40-45)
   - `input.isDualActive ? false : input.mounted`
   - 单屏透传原 `mounted` 状态。
3. **窗口侧边栏控制**：[`resolveThorCleanSidebarControlsEnabled`](packages/app/src/dual-top-clean.ts:53-58)
   - `input.isDualActive ? false : input.controlsEnabled`
   - 单屏透传原 `controlsEnabled`。
4. **边缘手势使能**：[`resolveThorCleanGestureEnabled`](packages/app/src/dual-top-clean.ts:66-71)
   - `input.isDualActive ? false : input.gestureEnabled`
   - 单屏透传原手势开启配置。
5. **顶部 Header 显示**：[`resolveThorCleanShowScreenHeader`](packages/app/src/dual-top-clean.ts:79-84)
   - `input.isDualActive ? false : input.standardShowHeader`
   - 单屏透传 `standardShowHeader`。
6. **Explorer 开启状态**：[`resolveThorCleanExplorerIsOpen`](packages/app/src/dual-top-clean.ts:92-97)
   - `input.isDualActive ? false : input.standardIsOpen`
   - 单屏透传 `standardIsOpen`。
7. **退出专注按钮抑制**：[`resolveThorCleanFocusModeEnabled`](packages/app/src/dual-top-clean.ts:105-110)
   - `input.isDualActive ? false : input.focusModeEnabled`
   - 单屏透传原 `focusModeEnabled`，保证正常 focus mode 下可正常退出。
8. **Explorer 可见性**：[`resolveThorCleanExplorerVisible`](packages/app/src/dual-top-clean.ts:118-123)
   - `input.isDualActive ? false : input.explorerShowing`
   - 单屏透传原 `explorerShowing`。
9. **侧边栏呼出拦截**：[`shouldPreventSidebarToggle`](packages/app/src/dual-top-clean.ts:130-132)
   - 返回 `isDualActive`；单屏时返回 `false`，不拦截任何快捷键或切换操作。
10. **Thor 模块隔离**：[`useIsThorDualActive`](packages/app/src/dual-top-clean.ts:12-18)
    - 仅在 `process.env.EXPO_PUBLIC_THOR_DUAL === "1"` 时动态 `require("@/dual-screen/dual-screen-store")`；关闭开关时直接返回常量 Hook `() => false`，不加载下屏与双屏模块。

---

## 4. 单元测试结果

测试文件：`packages/app/src/dual-top-clean.test.ts`
执行命令：`npm --prefix packages/app test -- src/dual-top-clean.test.ts`
结果：**5 个测试用例全部通过**。

```text
 RUN  v4.1.7 /home/mir/.paseo/worktrees/2jhxgt4u/p2-04-top-clean/packages/app

 Test Files  1 passed (1)
      Tests  5 passed (5)
   Duration  12.54s
```

覆盖场景说明：

1. `when isDualActive is false, preserves standard values unconditionally`：验证所有计算函数在 `isDualActive = false` 时 100% 保持原值。
2. `when isDualActive is true, overrides left sidebar, explorer, header, and exit-focus`：验证双屏开启时，左侧栏变为 hidden、Explorer 关闭、Header 关闭、退出专注按钮不显示、手势与快捷键拦截开启。
3. `dual screen -> single screen fallback restores user preferences`：验证从单屏开启状态进入双屏（被隐藏），再退出双屏时，用户原偏好设置无损恢复。
4. `user-opened dock and Explorer remain open across dual-screen roundtrip`：验证双屏期间用户打开的 Explorer dock 状态未被持久化覆盖，回退单屏后仍然处于打开状态。
5. `preserves all tabs in workspace layout store during and after dual-screen clean`：验证在双屏净化和回退全流程中，Tab Store 中的所有 tab（含普通 pane tab 和 side pane tab）数量与 tabId 丝毫不变。

---

## 5. 门禁检查状态

1. **类型检查 (`npm run typecheck`)**：
   - 全仓库所有 packages（app, protocol, client, server, relay, desktop, cli, builtin-plugins 等）**0 错误**。
2. **代码风格与规范 (`npm run lint`)**：
   - `oxlint packages/app/src/dual-top-clean.ts packages/app/src/dual-top-clean.test.ts packages/app/src/app/_layout.tsx packages/app/src/screens/workspace/workspace-screen.tsx`：
   - **0 warnings, 0 errors**。
3. **格式化检查 (`npm run format:check:files`)**：
   - `oxfmt --check` 所有 4 个文件全部通过。
4. **Git 预提交钩子 (lefthook pre-commit)**：
   - `format`, `lint`, `typecheck` 全部绿灯通过。

---

## 6. 真机验证清单（供家里真机核对）

- [ ] **双屏开启验证**：
  - 打开下屏，进入 Thor 双屏模式。
  - 上屏顶部 `ScreenHeader` 消失，仅保留工作区标签栏与当前活跃 tab 内容。
  - 上屏左侧栏消失；从屏幕左边缘内滑无法呼出左侧栏；快捷键无法触发左侧栏。
  - 上屏右侧 Explorer 消失；快捷键与菜单无法呼出 Explorer。
  - 标签栏没有出现"退出专注模式"按钮，右侧没有留白或异常占位。
- [ ] **Tab 完整性验证**：
  - 双屏开启前后，上屏打开的所有标签页（agent 对话、terminal、文件等）均完整保留，可在标签间正常点击切换。
- [ ] **双屏关闭回退验证**：
  - 关闭下屏（单屏模式）。
  - 上屏立即恢复单屏布局。
  - 之前单屏打开的左侧栏、Explorer 以及顶部 Header 恢复原样，无需手动重新配置。
