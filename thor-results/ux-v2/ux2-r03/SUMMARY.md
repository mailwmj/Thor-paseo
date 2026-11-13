# UX-v2 R-03 关下屏时侧边栏保持收起

分支 `ux2-r03`，基线 `origin/ux-v2`（`0c64165c0`，与 `origin/ux-v2` 同一提交）。一个功能提交，另加本文件的提交。
没有编包、没有碰设备、没有动 daemon 或 daemon 配置、没有跑 onboarding。验收项 24 要在真机上重拍，**没有做过**。

## 0. 检查与证据

- `npm run typecheck`（仓库根，全部 workspace）：通过（exit 0）。worktree 里各 workspace 的 `node_modules`
  是指向主工作区的 junction，不入库；一开始缺 `packages/{cli,plugin,protocol,...}/node_modules` 时报的
  commander / `@agentclientprotocol` 类型错误与本次改动无关，补齐 junction 后全绿。
- `npm run lint -- <3 个改动文件>`（oxlint）：0 warnings、0 errors。
- `npx oxfmt --check`（3 个改动文件）：格式正确。
- `git diff --check`：干净。
- 跑过的测试（`--project=unit`，全部通过）：
  - `src/dual-top-clean-sidebar.test.ts`（新文件）：6 条。
  - `src/dual-top-clean.test.ts`（既有回归）：13 条，未改动。
- **没跑的**：全量测试、`*.browser.test.*`、e2e；真机截图。

## 1. 做了什么

问题：双屏模式下左侧栏是"解析成 `hidden`"而不是"关掉"。`resolveThorCleanSidebarPresentation` 只在渲染时
隐藏，用户的"侧栏开着"偏好没被改过，所以下屏一关、切到单屏布局，上游按 `isDesktopAgentListOpen` 立刻把侧栏
dock 回来，标签条被推右。

做法：在双屏会话**结束的那一刻**做一次折叠写入，之后完全交回上游的单屏逻辑。

- `dual-top-clean.ts`：
  - `resolveThorCleanSidebarCollapseOnDualExit({ isDualActive, wasDualActive })`：纯函数，只在
    `wasDualActive && !isDualActive` 这条边上返回 `true`。
  - `useThorCleanSidebarCollapseOnDualExit({ isDualActive, isCompact })`：`useRef` 记住上一次的值，在
    这条边上调用上游已有的 `usePanelStore.getState().closeAgentListForLayout({ isCompact })`
    （宽屏关 dock，紧凑屏把 `mobilePanel` 的 `agent-list` 目标退回 `agent`）。
- `app/_layout.tsx`（C 类，`// THOR(ux-v2): R-03`）：在 `AppContainer` 里已有 `isThorDualActive` 旁边加一行
  调用。上游改动只有这一行 + 一个 import。

为什么不是"把单屏的侧栏也解析成 `hidden`"：那样 `hidden` 是永久的，用户自己按侧栏开关也打不开
（`applyPanelLayout` 会把 overlay 目标丢掉）。折叠成上游的"收起"状态（宽屏 `overlay` + 抽屉关闭、紧凑屏
`agent`）才是"默认收起、用户还能自己打开"。

行为对照：

| 状态                              | 左侧栏                                                 |
| --------------------------------- | ------------------------------------------------------ |
| 双屏（下屏开着）                  | `hidden`，不挂载，和原来一致                           |
| 下屏关掉 → 单屏                   | 一次折叠；宽屏 `overlay`（抽屉关着），标签条从左边开始 |
| 单屏里用户自己打开                | 上游按开关 dock / overlay，之后的重渲染不会再折叠      |
| 再开下屏                          | 立刻回到 `hidden` 的净化双屏布局，单屏里开没开都不残留 |
| 非 Thor 构建 / 从没进过双屏的单屏 | 一次都不触发（`useIsThorDualActive()` 静态为 false）   |

副作用（需要合并方知道）：折叠写的是上游持久化的 `desktop.agentListOpen` / `mobilePanel`，所以"下屏关掉后
收起"这个结果也会跟着重启保留。这是卡片"默认收起"的直接要求，但和 P2-04 那条"双屏期间不写 store"不冲突：
写入发生在双屏会话结束后，双屏期间仍然一次都不写。

## 2. 测试覆盖（`packages/app/src/dual-top-clean-sidebar.test.ts`）

jsdom + `@testing-library/react` 的 `renderHook`，跑的是真的 hook 和真的 panel store；"上屏最终是什么布局"
用上游自己的 `resolveLeftSidebarPresentation` / `resolveDesktopSidebarVisibility` 算出来，不另写一份判断。

1. 关下屏 → 侧栏收起：双屏期间 `agentListOpen` 不变、解析为 `hidden`；关下屏后 `agentListOpen` 变 false，
   宽屏解析为 `overlay`（收起）。
2. 紧凑布局同样收起：`mobilePanel.target` 从 `agent-list` 回到 `agent`。
3. 用户手动打开后保持打开：折叠后 `openDesktopAgentList()`，之后的单屏重渲染（含 `isCompact` 来回变）都不再折叠，
   解析仍是 `dock`。
4. 再开下屏 → 净化：单屏里重新打开侧栏后再进双屏，解析 `hidden` + `sidebarMount` false；下次关下屏又折叠。
5. 开关关闭时与上游一致：从没进过双屏的单屏用户，重渲染不触发折叠，关/开完全听用户自己的开关。
6. 纯函数只在 dual→single 这条边返回 `true`，其余三种组合都是 `false`。

## 3. 要靠真机截图确认的验收项

- 卡片验收"重拍 24：关下屏后上屏没有左侧栏，标签条从左边开始"：需要真机上关下屏后看 `24-top.png`。
  代码侧的证据只能是"下屏关掉后 `agentListOpen` 被关掉、宽屏解析为收起"（见第 2 节），实际像素未验证。
- 顺带需要肉眼确认的一点：侧栏收起后上屏的侧栏开关按钮仍在（`resolveDesktopAppChromeLayout` 走
  `sidebarToggleOwner: "content"`），用户能自己打开。

## 4. 改了的文件

| 文件                                              | 改了什么                                                      |
| ------------------------------------------------- | ------------------------------------------------------------- |
| `packages/app/src/dual-top-clean.ts`              | R-03 的纯函数 + hook（双屏结束边折叠侧栏）                    |
| `packages/app/src/app/_layout.tsx`                | `AppContainer` 里调用该 hook（一行 + import，C 类 Thor 标注） |
| `packages/app/src/dual-top-clean-sidebar.test.ts` | 新测试文件，第 2 节的 6 条用例                                |
| `thor-results/ux-v2/ux2-r03/SUMMARY.md`           | 本文件                                                        |
