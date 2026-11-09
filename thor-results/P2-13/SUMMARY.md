# P2-13 手柄键位 —— 实现报告

> 分支 `p2-13-gamepad`（基于 `origin/thor` @ `696909eb1`），worktree `.thor-tmp/p2-13`。
> 依据：`docs/thor/specs/P2-13-gamepad.md`、`docs/thor/design/P2-UX.md` §3、§3b、§4。
> 本卡**没有改原生代码**，没有编包、没有碰设备（按卡的要求）。所以本报告里的所有结论都来自单元测试与静态检查，真机项在第 6 节单列。

## 1. 现状审计（动手前的事实）

**P1.6 已经把哪些键送到 JS**

- 原生 `GamepadKeyRouter` 同时包裹上屏 Activity 窗口和下屏 Presentation 窗口，`RoutedKeyGate` 决定归属：
  - 手柄按钮（`GamepadKeys.isGamepadKey`：`KeyEvent.isGamepadButton` 白名单 + DPAD 的"来源是手柄"规则）→ `sendEvent("onGamepadKey", {keyCode, keyName, action, repeatCount, window, deviceName, synthetic})` 并且**返回 `true` 把事件吞掉**，不再交给系统。
  - `KEYCODE_BACK` 不走这条路：下屏按 BACK 由 `BackPressPolicy` 转给上屏 Activity 的 `onBackPressedDispatcher`，上屏按 BACK 直接透传。所以 **JS 永远收不到 BACK，而手柄 B（`BUTTON_B`）永远到不了系统的返回/退出路径**。
  - `synthetic` 是 P1.6 的补键修复：没有 DOWN 的 UP（或没有 DOWN 的 repeat）会补发一个 `synthetic=true` 的 DOWN。
- JS 侧契约在 `src/dual-screen/native-contract.ts`（`GamepadKeyEvent`），`native.ts` / `native.android.ts` 都导出了 `subscribeGamepadKey`。
- 审计结论：**`subscribeGamepadKey` 在整个 `packages/app` 里没有任何调用者**。也就是说 P1.6 只做到了"把键送到 JS"，JS 侧**没有任何键有行为**；`KeyEvent.isGamepadButton` 白名单里的 `BUTTON_THUMBL/THUMBR/MODE` 等也会被送到 JS，同样无人理会。

**已有的、可以复用的动作**（这是本卡全部实现的落点）

| 需求                  | 复用的现有实现                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| L1/R1 切上屏标签      | `workspace.tab.navigate-relative`（`workspace-screen.tsx` 注册的键盘 handler，跨 root 共享 dispatcher） |
| L2/R2 切工作区        | `getRelativeSidebarShortcutTarget`（侧边栏键盘快捷键用的纯函数）+ `navigateToWorkspace`                 |
| Select 上一个上屏标签 | `revealWorkspaceTab`（打开/聚焦标签）+ `navigateToWorkspace`                                            |
| Start = 下屏 "+"      | `openNewAgentDraft` + `setActiveTab("input")`（`ConsoleTabBar` 的 `AddAgentButton` 就是这两步）         |
| B 关弹层              | `hasActiveOverlay()` + `dispatchTopOverlayKeyDown(Escape)`（浮层注册表本来就用 Escape 关闭）            |
| B/Y 回下屏            | `useConsoleTabStore` 的 `setActiveTab/closeConversation/setMoreSubpage`                                 |
| A/B 审批              | `usePermissionRequestController` 的 `respond`（审批卡自己的提交入口，含唯一提交 owner 判定）            |
| 上屏标签历史（新）    | 之前没有，本卡新增（`top-tab-history.ts`）                                                              |

**缺的东西**：键位表、优先级、上屏标签历史、把按下事件接到上面这些动作上的订阅者，以及"X 聚焦下屏输入框"的入口（下屏是另一个 React root，拿不到 composer 的 ref）。

## 2. 改动列表

新增（全部在 `packages/app/src/`）：

| 文件                                                    | 作用                                                                                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dual-screen/keys/key-table.ts`                         | **唯一的键位表**（`BUTTON_L1`…`BUTTON_A`）+ 纯函数 `resolveThorKeyIntent`：审批卡 > 弹层 > 自由屏的优先级、DOWN/重复键过滤、B 的逐级返回在这里定 |
| `dual-screen/keys/apply-intent.ts`                      | intent → 具体处理函数的一一映射（纯函数，无 import 副作用）                                                                                      |
| `dual-screen/keys/top-tab-history.ts`                   | Select 用的上屏标签历史（纯数组函数 + 一个模块级实例）                                                                                           |
| `dual-screen/keys/thor-key-host.tsx`                    | 唯一的 `subscribeGamepadKey` 订阅者；按下时**从 store 现读**上下文，再把 intent 交给上面两个模块                                                 |
| `dual-screen/console/approval/approval-key-response.ts` | 请求 → 允许/拒绝响应（与审批卡按钮同样的规则：优先 `request.actions`，没有就 fallback accept / reject）                                          |
| `dual-screen/console/approval/approval-key-actions.ts`  | 审批卡的注册点：卡片挂载时登记，卸载时注销，A/B 由卡片自己的 controller 提交                                                                     |
| `composer/bottom-surface-focus.ts`                      | 下屏 composer 的焦点入口（`register` / `focus`），给"另一个 root 拿不到 ref"用                                                                   |

修改（都是薄接入）：

| 文件                                                    | 改动                                                                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `dual-screen/top-host.tsx`                              | `ThorDualHost` 里挂上 `<ThorKeyHost />`（双屏构建才存在）                                                                |
| `composer/index.tsx`                                    | 一处 `useEffect`：`isBottomSurface && !readOnly` 的 composer 把自己注册到 `bottomSurfaceFocus`（`// THOR(bottom-keys)`） |
| `dual-screen/console/approval/bottom-approval-card.tsx` | 一处 `useEffect`：把卡片的 controller 注册到 `approvalKeyActions`（`// THOR(gamepad-keys)`）                             |

规范自检：上游文件只做薄接入且带 `// THOR(...)`；`composer/index.tsx` 只静态 import 了 `@/composer/bottom-surface-focus`（**不是** `@/dual-screen`）；没有新增平台后缀文件；没有读/展开 unistyles 的 `StyleSheet`；没有 UI 文字；全部动作都走现有组件/store。

### 优先级（第 2 条要求）写成了纯函数

`resolveThorKeyIntent(press)`（`key-table.ts`）：

1. 不是本卡的键（DPAD 等）→ `null`，放行；
2. UP 或 `repeatCount > 0` → `none`（一次按压只算一次，P1.6 补发的 synthetic DOWN 也因此不会重复触发）；
3. **审批卡在场**：A = 允许、B = 拒绝，其余键一律 `none`（不切上屏、也不关掉卡片所在的对话页）；
4. **弹层在场**：B 先收键盘再关弹层，其余键一律 `none`；
5. 自由屏：L1/R1 = 上屏标签 ±1，L2/R2 = 工作区 ±1（顺序 = "项目"标签的顺序，由 `useConsoleWorkspacesModel` 拍平得到），Select = 上一个看过的上屏标签，Start = "+"，X = 聚焦下屏输入框，Y = 回"输入"标签（顺带关掉对话页和"更多"子页），B = 键盘 → 弹层 → 对话页 → "更多"子页 → 什么都不做。

B 没有任何可以走到"退出应用"的分支：intent 联合类型里根本没有退出/返回系统这一类，测试遍历了 32 种上下文组合，断言 B 只会落在这几个"收一层"的 intent 上。

## 3. 测试（逐文件，`packages/app` 下 `npx vitest run --project unit <file>`）

| 测试文件                                                        | 用例数 | 结果 | 覆盖                                                                                                                                               |
| --------------------------------------------------------------- | ------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/keys/key-table.test.ts`                        | 18     | PASS | 键表完整性、每个键的 intent、UP/重复键、审批卡优先级、弹层优先级、B 逐级返回、B 的 32 种上下文都不退出                                             |
| `src/dual-screen/keys/apply-intent.test.ts`                     | 15     | PASS | 每个 intent 只命中它自己的处理函数；`none` 什么都不做                                                                                              |
| `src/dual-screen/keys/top-tab-history.test.ts`                  | 8      | PASS | 栈不重复、不装当前标签、有上限、Select 来回切换、跳过已关闭的标签                                                                                  |
| `src/dual-screen/keys/thor-key-host.test.tsx`                   | 13     | PASS | 订阅/退订、L1/R1 dispatch、L2/R2 按项目顺序、Start 与 "+" 一致、X 聚焦、Y 回输入、B 的三层、审批 A/B 独占、弹层在场时导航键全哑、UP/重复/DPAD 忽略 |
| `src/dual-screen/console/approval/approval-key-actions.test.ts` | 7      | PASS | 响应映射（请求自带 actions / fallback / question 表单没有 allow）、注册与注销、新卡片接管旧卡片                                                    |

回归（改了 `composer/index.tsx` 与审批卡，所以整目录跑）：

- `npx vitest run --project unit src/dual-screen` → **46 files / 348 tests PASS**
- `npx vitest run --project unit src/dual-screen src/composer src/agent-stream` → **107 files / 935 tests PASS**

## 4. typecheck / lint / format

| 检查          | 命令                                       | 结果                                     |
| ------------- | ------------------------------------------ | ---------------------------------------- |
| typecheck     | `npx tsgo --noEmit`（`packages/app`）      | exit 0，无输出                           |
| lint          | `npx oxlint <本次改动的 15 个文件>`        | 0 warnings / 0 errors                    |
| format        | `npx oxfmt --check <本次改动的 15 个文件>` | All matched files use the correct format |
| 空白/冲突标记 | `git diff --check`                         | 无输出                                   |

两次提交（`b3f9ee77f`、`a70a4cca8`）都跑了仓库的 pre-commit 钩子：format ✔️、lint ✔️、**整个 workspace 的 `npm run typecheck` ✔️**（15s）。注：worktree 里 `node_modules` 是 junction，第一次提交时只链了根目录和 `packages/app`，`packages/cli` 因此缺自己的依赖、`commander` 类型解析到了另一份拷贝而报错；把其余 `packages/*/node_modules` 也链上之后同样的钩子全绿，这与本次改动无关。

说明：`vitest --project unit` 之外的 browser project 需要本机 Playwright 浏览器，`npx vitest run src/composer`（不加 `--project`）里有 4 个 `*.browser.test.tsx` 因此启动失败；这些文件与本卡无关，unit project 全绿。

## 5. 与任务卡的差异 / 需要别人裁决的点

1. **Start 与 P2-08 的 "+"**：Start 调用的是 `openNewAgentDraft(selection)` + `setActiveTab("input")`，即当前 `ConsoleTabBar` 里 "+" 按钮的两步。P2-08 如果在并行分支里给 "+" 加了新流程（比如先选工作区/provider），Start 需要改成调用它的那个入口；我没有动 `console-tabbar.tsx` 以避免和 P2-08 冲突。
2. **审批卡上的 A（问句卡）**：`question` 类型的卡片没有 allow 动作（答案来自表单），所以 A 在问句卡上什么都不做；B 用卡片自己的 dismiss 语义回一条 `deny / "Dismissed by user"`。卡片自己点"跳过"时若 `shouldSubmitEmptyOnDismiss` 会改发一条带空答案的 allow，这一点手柄复现不了（需要表单状态），见第 6 节。
3. **B 关弹层用的是浮层注册表的 Escape**：菜单、`AdaptiveModalSheet`、底部确认框（它就是 AdaptiveModalSheet）都注册在里面；**直接由 `@gorhom/bottom-sheet` 呈现、不走 `AdaptiveModalSheet` 的 sheet 没有注册 Escape**，那一层 B 关不掉（会继续走到下一层）。目前下屏的 popover/sheet 都走 `AdaptiveModalSheet`，如果后面新增裸 sheet，需要补一条注册。
4. **键盘可见性只看下屏**（`ime.bottomPx > 0`）。双屏模式下的打字面在下屏，所以 B 的"先收键盘"针对下屏；上屏输入框自己弹出键盘时 B 不处理（双屏模式下上屏 composer 的 fullscreen 已被 `resolveTopComposerFullscreen` 关掉）。

## 6. 需要真机确认的点（本卡未验证）

1. 实体手柄的 `BUTTON_L1/R1/L2/R2/SELECT/START/X/Y/A/B` 是否真的都到 JS（P1.6 只用手柄注入验过；`GamepadKeys.isGamepadKey` 对实体手柄的 source/deviceId 组合未验）。
2. L1/R1 在上屏当前标签是终端/预览标签时切标签的表现，以及切到终端标签时下屏输入框的跟随（P2-10/P2-11 的范围）。
3. X 聚焦下屏输入框后键盘是否稳定弹出（沿用 P1.6 的 IME 恢复逻辑，未在新路径上验证）。
4. Select 的"上一个标签"在手感上是否符合预期（当前实现记录所有落过的上屏标签，最多 10 个；同一标签来回切换时栈会按访问顺序重排）。
5. 审批卡在场时按 Y/X 什么都不发生是否符合预期；问句卡上按 A 无反应、按 B 取消是否符合预期。
6. B 逐层返回的实际层次（尤其 gorhom 裸 sheet 那一层，见第 5 节第 3 条）。
7. 下屏输入框正在组词（拼音未上屏）时按 B 只收键盘、不打断组词（P1.6 遗留问题的延伸）。
