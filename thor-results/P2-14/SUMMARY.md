# P2-14 右摇杆滚动上屏，十字键焦点收尾 —— 实现报告

> 分支 `p2-14-right-stick`（基线 `origin/thor` @ `0252790cd`），worktree `.thor-tmp/p2-14-right-stick`。
> 依据：`docs/thor/specs/P2-14-right-stick.md`（`origin/main`）、`docs/thor/design/P2-UX.md` §4、
> `docs/thor/design/ux-v2/cards.md` 的 S-12 与 `review-round1.md` §1。
> 未编包、未碰设备、未重启 daemon、未改 daemon 配置、未跑 onboarding；`node_modules` 是 junction（未入库）。

**结论先行**：原生层没有把右摇杆送到 JS（第 1 节），按卡只做 JS 侧。JS 侧的映射、死区、上限、
优先级和驱动都已完成并有单测（第 3 节）；但**右摇杆在真机上现在仍然不动**，缺的两块都不在本卡能改的范围：
原生轴事件（第 5 节）和上屏三处滚动面的公开滚动句柄（第 3.2 节）。第 4 条（下屏列表十字键滚动）
按卡的规则判定为"必须改上游组件内部结构"，**不做**，理由和证据在第 4 节。

## 1. 第 1 条：P1.6 的原生层没有右摇杆

| 证据                                                                                                                                                              | 位置                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 手柄路由只包了按键：`RoutedWindowCallback` 用 `Window.Callback by previous`，只 `override fun dispatchKeyEvent`；motion 事件原样交给上一个 callback，没人读轴数据 | `modules/paseo-dual-display/.../GamepadKeyRouter.kt:127-140` |
| `SOURCE_JOYSTICK` 只用来判定"这个按键事件来自手柄"，不读坐标轴                                                                                                    | `.../GamepadKeys.kt:22-23`                                   |
| 模块 `Events(...)` 只声明 `onDisplaysChanged` / `onGamepadKey` / `onDualSnapshot` / `onKeepAliveTick`，没有摇杆事件                                               | `.../PaseoDualDisplayModule.kt:103-110`                      |
| JS 契约 `GamepadKeyEvent` 只有 `keyCode/keyName/action/repeatCount/window/deviceName/synthetic`；`subscribeGamepadKey` 之外没有第二条订阅路径                     | `src/dual-screen/native-contract.ts`、`native.android.ts`    |
| 全仓 grep `onGenericMotionEvent` / `dispatchGenericMotionEvent` / `AXIS_`（`--include=*.kt --include=*.java packages/`）：**0 命中**                              | —                                                            |

所以本卡不做任何 Kotlin 改动（也无法在纯 JS 会话里验证）。原生侧需要补什么，见第 5 节。

## 2. 改动列表

新增（`packages/app/src/dual-screen/keys/`）：

| 文件                       | 作用                                                                                                                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `right-stick.ts`           | 纯函数：`isStickScrollable`、`stickScrollStep(axisY, elapsedMs)`。死区 `0.2`，偏移量线性映射到 0–900 dp/s 的上限，方向随轴符号，非法值/负帧长返回 0                                                                                                                        |
| `right-stick.test.ts`      | 6 个用例：死区（含边界）、方向、线性与上限、超范围夹紧、按帧长缩放、NaN/Infinity                                                                                                                                                                                           |
| `upper-scroll.ts`          | 上屏滚动的驱动：`attach(sink)` 挂接"上屏当前标签"的滚动句柄（后挂的生效，卸载回落到前一个），`publish(axisY)` 收一次读数，每 16ms 出一帧、每帧重新读一次键位表的授权；读数流静默超过 `THOR_STICK_STALE_MS`(250ms) 视为松手；`createUpperScrollDriver` 供测试注入时钟和授权 |
| `upper-scroll.test.ts`     | 9 个用例：每帧一步、松手即停、死区不滚、读数中断即停、原生重复读数期间持续滚、后挂的 sink 生效并在卸载后回落、无 sink 不报错、卡片在场不滚、滚动中途卡片出现即停                                                                                                           |
| `thor-stick-host.tsx`      | 唯一的 `subscribeGamepadStick` 订阅者（与 `ThorKeyHost` 并列挂在上屏根），把读数交给 `upperScroll.publish`                                                                                                                                                                 |
| `thor-stick-host.test.tsx` | 5 个用例：订阅/退订、读数驱动上屏滚动（含反向）、审批卡在场不滚、弹层在场不滚、滚动中途卡片出现即停                                                                                                                                                                        |
| `press-context.ts`         | 从 `thor-key-host.tsx` 原样搬出的 `readThorKeyContext()` 和 `readTerminalTarget()`：按键表和右摇杆现在读同一份"下屏此刻是什么样"                                                                                                                                           |

修改：

| 文件                     | 改动                                                                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `keys/thor-key-host.tsx` | 改用 `press-context.ts` 的 `readThorKeyContext()` / `readTerminalTarget()`，删掉本文件里的两份实现和随之无用的 import。行为未变（19 个用例全绿）                                                                                                             |
| `keys/key-table.ts`      | 新增 `canScrollUpperScreen(context)`：审批卡 / 弹层 / `focusTrapActive`（问答卡、提交确认这类占着十字键的卡与面板）在场时不滚上屏，其余情况（含终端标签）都滚                                                                                                |
| `keys/key-table.test.ts` | 新增 2 个用例：自由屏/对话页/子页/键盘弹起/终端下都允许滚；审批卡、弹层、trap 不许滚                                                                                                                                                                         |
| `native-contract.ts`     | 新增 `GamepadStickEvent`：只有一个 `axisY`，并写清符号约定（+1 = 摇杆朝用户方向推下）                                                                                                                                                                        |
| `native.android.ts`      | 新增 `subscribeGamepadStick`。**先探测 `module.onGamepadStick` 是否存在再订阅**：expo 的代理对未声明的 event 调用 `turboModule[eventName](listener)`，事件不存在时那是 `undefined`，订阅会当场抛错，所以旧原生模块上这里必须返回"没有摇杆"，不能让应用起不来 |
| `native.ts`              | 非 Android 的 `subscribeGamepadStick` 空实现（与其余订阅对称）                                                                                                                                                                                               |
| `top-host.tsx`           | 挂上 `<ThorStickHost />`（与 `<ThorKeyHost />` 并列），上屏根才有的双屏构建                                                                                                                                                                                  |

**规范自检**

- 本轮**没有改任何上游文件**：改动全部在 `src/dual-screen/` 下，因此没有 `// THOR(...)` 标记要加，也没有新增上游对 `@/dual-screen` 的静态 import。
- 带平台后缀的文件没有按基名导入同族文件（`native.android.ts` / `native.ts` 都只从 `./native-contract` 取类型）。
- 没有 `as` 断言、没有 `any`、没有 `@ts-ignore`；`module.onGamepadStick?.()` 用的是接口上的可选成员，一个类型就能表达"旧原生模块没有它"。
- 没有新增界面元素、文案、颜色和尺寸，所以 `THOR_BOTTOM` 与字号规则不适用。

## 3. 第 2 条：右摇杆滚动上屏（做完了什么，还差什么）

### 3.1 已完成（JS 侧全部决策逻辑）

1. 映射：`stickScrollStep` 把轴值 + 帧长换成 dp，死区 0.2、线性、上限 900 dp/s、方向随符号。
2. 节流：`upper-scroll.ts` 每 16ms 一帧，每帧用实际经过时间算步长；读数静默 250ms 视为松手（原生按 50ms 重复读数，见第 5 节）。
3. 优先级：`canScrollUpperScreen` 复用键位表的上下文和先后关系（`focusTrapActive` → 审批卡 → 弹层），审批卡和弹层在场时不滚上屏，滚动中途出现卡片立即停。
4. 接线：上屏根的 `ThorStickHost` 订阅原生读数；`upperScroll.attach(sink)` 是上屏当前标签挂接滚动句柄的唯一入口。

### 3.2 未完成：上屏三处滚动面还没有句柄，所以现在没有东西可滚

`upperScroll.attach()` **目前没有调用者**，因此第 3.1 节的链路在"交给谁滚"这一步断开。三处目标都只有组件内部的滚动句柄，没有公开接口：

| 上屏标签   | 现状                                                                                                                       | 证据                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 会话时间线 | `StreamViewportHandle` 只有 `scrollToBottom` / `prepareForViewportChange` / `holdRow` / `scrollToMessage`，没有 `scrollBy` | `src/agent-stream/strategy.ts:52-64`                 |
| 文件预览   | 只读预览的 `ScrollView` 是组件内部 ref                                                                                     | `src/file-panels/source/readonly/view.native.tsx`    |
| 终端回滚区 | `TerminalEmulatorHandle` 只有 `writeOutput/replay/paste/copySelection/clear/claimSize/showKeyboard/blur/find`              | `src/components/terminal-emulator-contract.ts:19-28` |

而 `dual-screen/keys/` 的代码不能反向拿到这些句柄：上屏标签内容由上游 pane 渲染（`agent-panel.tsx` 渲染 `AgentStreamView`、`terminal-pane.tsx` 持有 `emulatorRef`），Thor 侧没有任何"当前聚焦 pane 的句柄"可读，而**规范禁止新增上游对 `@/dual-screen` 的静态 import**，所以也不能在上游 view 里直接调 `upperScroll.attach`。

要补齐，需要一个明确的设计决定（建议交给总设计师裁决），两条路：

- **A（推荐，最小改动）**：上游按 `dual-overlays.ts` 已有的薄接入惯例加一个条件 require 的空实现导出（开关关闭时是 no-op），比如 `attachUpperScrollSink(scrollBy)`；`agent-stream/view.tsx` 在挂载时把 `scrollBy(deltaY)` 交给它，`StreamViewportHandle` 增加一个可选 `scrollBy`（native 策略用 `scrollToOffset(current + delta)`，web 策略用 `scrollContainer.scrollBy`）。文件预览和终端同样各加一个 `scrollBy`；终端那一条还要原生渲染器提供滚动方法（与第 5 节的原生工作一并做）。
- **B**：Thor 侧自己渲染上屏标签内容，从而自己持有 ref —— 改动面比 A 大得多，不建议在这一期做。

我这一轮选了"不猜设计"：按卡的规则，能薄接入就走，需要动上游组件内部结构就先报告（第 4 节的判定用的是同一把尺子）。A 需要新增上游导出（`dual-overlays.ts`）和改三个滚动组件，属于要裁决的范围。

## 4. 第 3 条：下屏列表的十字键滚动 —— 不做（理由与证据）

卡里的规则是"能用公开的滚动接口就接上，必须改上游组件内部结构的就不做"。三个列表都只有**内部**滚动句柄，没有公开接口，接入必须改上游组件内部：

| 列表         | 内部滚动句柄                                                                                                                                                                                                                                                                                                           | 有无公开接口 |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 文件树       | `file-explorer-pane.tsx:540` `const treeListRef = useRef<FlatList<ExplorerListRow>>(null)`，`:1407` 才是 `ref={treeListRef}`，中间隔着内部组件（`:1224` 的 `treeListRef` 形参）；`FileExplorerPaneProps`（`:405-422`）里没有任何滚动/ref 参数                                                                          | 无           |
| Git 文件列表 | `ChangedFilesTree`（`git/changed-files-tree.tsx:27`）自己渲染 FlatList，props 只有 `files/mode/onSelectFile/collapsedFolderPaths/onCollapsedFolderPathsChange`；`ControlledChangesSurface`（`git/diff-pane.tsx:1567-1587`）的 props 里 `focusPath/focusRequestId` 是**上屏** diff 文档定位用的，不是下屏列表的滚动句柄 | 无           |
| 历史         | `SessionsScreenContent({ listLayout }: { listLayout: AgentListLayout })`（`screens/sessions-screen.tsx:89`），只有一个布局参数                                                                                                                                                                                         | 无           |

另外 `review-round1.md` §1"偏离但接受"已经把这件事定为"这一期接受"：这三页主要靠点，页头能拿到焦点，按 B 能回去，不会把人困住。要做到 S-12 写的"页头按 ↓ 进列表区、↑↓ 每次滚 48dp、← 回页头"，需要：

1. 三个上游组件各开一个 `scrollBy(deltaY)` / `scrollToOffset` 的薄句柄；
2. 列表区作为一个"焦点区"接进 `focus/focus-store`（现在 store 的 `move` 只在已注册的元素之间移动，列表区要作为一个不占行的停靠点或一个特殊的 `focus-move` 目标）；
3. 行高 48dp 的下限只能由列表自己保证（文件树是可变行高 + 展开目录）。

三件都在上游组件内部，按卡的规则不做。已在上面留出结论，方便下一张卡直接开工。

## 5. 原生需要补什么（交给真机会话）

按顺序做，缺一条右摇杆都不动：

1. **声明事件**：`PaseoDualDisplayModule.kt` 的 `Events(...)` 加 `"onGamepadStick"`。**必须先加这一条**——JS 侧 `subscribeGamepadStick` 会探测 `module.onGamepadStick`，没有就静默返回空订阅，所以顺序反了不会崩，但也不会有摇杆。
2. **包 motion 事件**：`GamepadKeyRouter.RoutedWindowCallback`（`GamepadKeyRouter.kt:127`）加 `override fun dispatchGenericMotionEvent(event: MotionEvent)`：`event.source` 含 `SOURCE_JOYSTICK`/`SOURCE_GAMEPAD` 时读轴，其余交回 `previous`。与按键一样，`release()` 的 `invalidate()` 也必须让 motion 停止发射（`RoutedKeyGate` 的 `live` 标志同样适用），否则旧 activity 的窗口会继续往 JS 发读数。
3. **轴与符号**：Thor 的右摇杆在 Android 上是 `AXIS_Z`（右手竖直），部分厂商映射到 `AXIS_RZ` 或 `AXIS_Y`。按卡的隐私要求，这一步要用 `Gamepad Test` / `dispatchGenericMotionEvent` 日志在真机上确认实际轴号，再 `event.getAxisValue(axis)`。**符号必须是"+1 = 朝用户方向推下"**（`GamepadStickEvent.axisY` 的约定）；厂商反向就在原生侧取负，不要改 JS 的映射函数。
4. **节流与"按住不发事件"**：手柄只在轴变化时上报。按住不动时没有事件，JS 无法区分"按住"和"松手"。原生需要在轴非零期间以固定节奏（50ms 左右，远小于 `THOR_STICK_STALE_MS` = 250ms）重复发当前读数，并在回中时立刻发一次 `0`。
5. **窗口归属**：与按键一样从两个窗口都发（`screen` 上屏/下屏都可以，JS 目前只用 `axisY`，两个窗口的读数含义相同）。
6. **验证**：`adb logcat` 看一条 `stick axisY=…` 日志；真机上推右摇杆应看到 `upperScroll.publish` 收到读数——但在 3.2 节的滚动句柄接上之前，上屏仍然不会动，这是预期结果。

## 6. 测试与检查（逐文件，`packages/app` 下 `npx vitest run <file> --bail=1`）

| 文件                                            | 用例 | 结果                                            |
| ----------------------------------------------- | ---- | ----------------------------------------------- |
| `src/dual-screen/keys/right-stick.test.ts`      | 6    | PASS                                            |
| `src/dual-screen/keys/upper-scroll.test.ts`     | 9    | PASS                                            |
| `src/dual-screen/keys/thor-stick-host.test.tsx` | 5    | PASS                                            |
| `src/dual-screen/keys/key-table.test.ts`        | 32   | PASS（新增 2 个）                               |
| `src/dual-screen/keys/thor-key-host.test.tsx`   | 19   | PASS（回归：`press-context.ts` 搬出后行为未变） |
| `src/dual-screen/native-contract.test.ts`       | 4    | PASS                                            |

其余检查：

- `npm run typecheck`（`packages/app`，`tsgo --noEmit`）：**exit 0**。
- `npm run lint -- <14 个改动文件>`（oxlint）：**0 warnings / 0 errors**。
- `npx oxfmt --check <改动文件>`：全部通过；其中 `thor-stick-host.tsx`、`upper-scroll.test.ts` 先被 oxfmt 重排过再复查通过。
- `git diff --check`：无空白错误。
- 全量测试**没有跑**（按仓库规则逐文件跑）；真机、编包、Kotlin 单测**没有跑**（纯 JS 卡，设备被另一个会话占用）。

## 7. 没解决的问题（需要别人决定）

1. **3.2 节的方案 A / B**：上屏三处滚动面怎么拿到公开 `scrollBy`。这是右摇杆真正生效的前置条件，需要总设计师裁决（我按"不猜设计"停在报告里）。
2. **`upperScroll.attach()` 目前无调用者**：第 3.1 节的驱动、映射和优先级都是可用且有单测的代码，但生产上没有 sink，等于"读进来了、无处可滚"。这是刻意留的接缝，不是遗漏（见 3.2）。
3. **原生轴号与符号**只能在真机上确认（第 5 节第 3、4 条），我没有设备，也没有编包。
