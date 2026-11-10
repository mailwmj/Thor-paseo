# P2-14b 上屏滚动面接上右摇杆（方案 A）—— 实现报告

> 分支 `p2-14b-scroll-sinks`（基线 `origin/thor` @ `9dac475ef`），worktree `.thor-tmp/p2-14b-scroll-sinks`，
> `node_modules` 是 junction（未入库）。卡：`docs/thor/specs/P2-14b-scroll-sinks.md`（`origin/main`）。
> 未编包、未碰设备、未重启 daemon、未改 daemon 配置、未跑 onboarding。

**结论先行**：卡里的上屏三处滚动面都接上了右摇杆——会话时间线、只读文件预览、终端回滚区。
终端那块原本以为要 Kotlin，查下来不用：原生渲染器里已经有现成的滚动路径（`TerminalScreenModel.scrollUp/scrollDown`，
手指在网格上拖动时走的就是它），本轮只是把它在 `TerminalEmulatorHandle` 上开出来再接上。
时间线的滚动语义与手指上滚一致（离开底部就停止跟随、松手后在底部才恢复跟随）。单测覆盖了驱动、
挂接/切标签、时间线与预览两面的上挂决策，以及终端面的 dp → 行换算；组件内的接线要真机看（见第 6 节）。
第 1 条要求的 `attachUpperScrollSink(scrollBy) => detach` 做成了 `useUpperScrollSink(sink, active)`
（一个 hook），理由见 2.3。

## 1. 每个滚动面的状态

| 上屏滚动面           | 状态   | 做法                                                                                                                                                          |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 会话时间线（native） | 已接上 | `StreamViewportHandle.scrollBy/stickScrollBegin/stickScrollEnd`，native 策略用原生 scroll ref 的 `scrollTo({y: 当前偏移 + delta, animated: false})`，不带动画 |
| 会话时间线（web）    | 不需要 | 卡里允许留空；`scrollBy` 是可选成员，web 策略没有实现，调用处 `?.()` 直接跳过                                                                                 |
| 文件预览（只读）     | 已接上 | 预览是虚拟化 `FlatList`（不是 `ScrollView`），`scrollToOffset({offset, animated: false})`，偏移取自它自己的 `onScroll`                                        |
| 终端回滚区           | 已接上 | 原生渲染器已有 `applyScroll("up"                                                                                                                              | "down", rows)`（手指拖动走的那条），本轮把它作为 `TerminalEmulatorHandle.scrollBy`开出来；dp → 行的换算带进位，见`terminal-stick-scroll.ts` |

## 2. 改动列表

### 2.1 Thor 侧（`src/dual-screen/`，新增/修改）

| 文件                                     | 改动                                                                                                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys/upper-scroll.ts`                   | `ThorUpperScrollSink` 增加可选 `begin()` / `end()`：一次滚动开始前叫一次 `begin`，结束（松手、读数静默、卡片到场、被滚动的面卸载）叫一次 `end`。驱动记录"这一手在滚谁"，目标换了先把旧的一手 `end` 掉再 `begin` 新的 |
| `keys/upper-scroll-sink.ts`（新，35 行） | `useUpperScrollSink(sink, active)`：只在"它是上屏当前可见标签"时挂 `upperScroll.attach`，切走或卸载时解除；下屏永不上挂（见 2.3 第 3 条）；回调按 render 更新，不因箭头函数换身份而反复挂/解                         |

开关关闭时（普通构建）这些代码不参与：上游只经 `dual-overlays.ts` 的条件 require 进来。

### 2.2 上游文件（薄接入，每处带 `// THOR(right-stick): …`）

| 文件                                                          | 行      | 改动                                                                                                                                         |
| ------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-overlays.ts`                                        | 82      | 新增 `useUpperScrollSink` 导出，双屏构建转到 `keys/upper-scroll-sink`，否则是空函数（与文件里其它导出的条件 require 同形）                   |
| `src/agent-stream/strategy.ts`                                | 60      | `StreamViewportHandle` 加可选 `scrollBy` / `stickScrollBegin` / `stickScrollEnd`                                                             |
| `src/agent-stream/strategy-native.tsx`                        | 398     | 实现三者（与 `scrollToBottom` 用同一个原生 scroll ref），并把它挂进 viewport handle                                                          |
| `src/agent-stream/view.tsx`                                   | 96,404  | 用 `useRetainedPanelActive()` 的 `isActive` 决定挂/解，sink 转给 `viewportRef.current` 的三个成员                                            |
| `src/file-panels/source/readonly/view.native.tsx`             | 14,48   | 同样的挂/解 + `onScroll`（`scrollEventThrottle={16}`）记录偏移 + `scrollToOffset` 不带动画                                                   |
| `src/components/terminal-emulator-native-grid.native.tsx`     | 414,440 | 把原本在文件后半段的 `applyScroll` 上移到 `useImperativeHandle` 之前（只是移动，未改内容）；新增 `scrollByStick` 并在 handle 上开 `scrollBy` |
| `src/components/terminal-emulator-contract.ts`                | 28      | `TerminalEmulatorHandle` 加可选 `scrollBy`                                                                                                   |
| `src/components/terminal-emulator.tsx`                        | 50      | web 侧的同一个 handle 接口只声明可选 `scrollBy`（web 没有第二块屏，实现留空）                                                                |
| `src/components/terminal-pane.tsx`                            | 7,381   | 用 `retainedPanelActive` 决定挂/解，sink 转给 `emulatorRef.current.scrollBy`                                                                 |
| `src/terminal/native-renderer/terminal-stick-scroll.ts`（新） | —       | 纯函数 `resolveTerminalStickScroll({deltaDp, rowHeight, owedRows})`：不足一行的部分留着下次用，反向先抵扣欠账                                |

没有新增上游对 `@/dual-screen` 的静态 import（`git diff` 里 `+.*@/dual-screen` 零命中），
上游只 import `@/dual-overlays`（与 `panels/agent-panel.tsx` 已有的做法一致）。

### 2.3 三处与卡不同的写法，理由

1. **`useUpperScrollSink` 而不是 `attachUpperScrollSink`**：卡要的第 5 条（只有上屏当前聚焦标签生效）和第 3 条
   的下屏排除，都要读"这棵子树属于哪个屏"，那是 React 上下文，纯函数读不到。做成 hook 之后，两个调用点各一行，
   且不可能漏掉守卫（`attachUpperScrollSink` 那种写法每个调用点都得自己记得加守卫）。
2. **`begin` / `end` 两个额外回调**：卡只提了 `scrollBy`。时间线跟随末尾，光有 `scrollBy` 会出现卡里点名的
   "错误回弹"——末尾钉子在内容挂载时把偏移拉回底部。`begin` 让第一格就按拖拽开始处理（`beginUserScroll`，
   停止跟随、撤掉钉子），`end` 按松手处理（`endUserScroll({isAtEnd})`，到底才恢复跟随）。
3. **那个"这是不是下屏"的判断复用上游已有的 `useFloatingPanelLowerSurface()`**（`src/components/ui/floating-panel-portal.tsx`，
   注释里写明它就是给上游判断"这棵树属于下表面"用的）。上下屏是两个 RN root，上下文不会串；
   下屏的会话页渲染的正是同一个时间线 view，所以 `active` 单独不够。

## 3. 时间线的滚动语义（对应卡第 2 条）

| 情形                      | 行为                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| 跟随末尾时上推摇杆        | 第一格就 `beginUserScroll()`：停止跟随、`disclosureHold.cancel()`、末尾钉子卸下，行在下方长出而不回弹 |
| 停在半途松手              | `endUserScroll({isAtEnd:false})`：保持 detached，滚到底按钮出现——与手指上滚一模一样                   |
| 一路推到底松手            | `endUserScroll({isAtEnd:true})`：恢复跟随                                                             |
| 按住期间卡片/弹层出现     | 驱动 `stop()` → `end()`：滚动当场停下（键位表的授权每帧重读）                                         |
| 切走标签 / 卸载           | 解除挂接前先把这一手 `end()` 掉，新标签挂上后重新 `begin`                                             |
| 内容还没测量/没有滚动空间 | `scrollBy` 直接返回，不产生跳动                                                                       |

## 4. 测试与检查

逐文件跑（`packages/app` 下 `npx vitest run <file> --bail=1`）：

| 文件                                                                | 用例 | 结果                                                     |
| ------------------------------------------------------------------- | ---- | -------------------------------------------------------- |
| `src/dual-screen/keys/upper-scroll.test.ts`                         | 16   | PASS（新增 6：begin/end 各路径、切标签、回切）           |
| `src/dual-screen/keys/upper-scroll-sink.test.tsx`                   | 6    | PASS（新增：挂/解、切标签目标正确、下屏不上挂、卸载）    |
| `src/dual-overlays-stick.test.tsx`                                  | 1    | PASS（新增：开关关闭时不滚任何东西）                     |
| `src/dual-screen/keys/thor-stick-host.test.tsx`                     | 5    | PASS（回归）                                             |
| `src/dual-screen/keys/key-table.test.ts`                            | 32   | PASS（回归）                                             |
| `src/agent-stream/render-strategy.test.ts`                          | 31   | PASS（回归）                                             |
| `src/dual-overlays.test.ts`                                         | 4    | PASS（回归；新增一条断言：新导出走同一个 require 桥）    |
| `src/dual-screen/console/conversation/bottom-conversation.test.tsx` | 6    | PASS（回归：下屏会话页）                                 |
| `src/terminal/native-renderer/terminal-stick-scroll.test.ts`        | 5    | PASS（新增：整行、两次半行、反向抵扣、负向整行、非法值） |
| `src/components/terminal-pane-focus-claim.test.ts`                  | 11   | PASS（回归）                                             |

其余检查：

- `npm run typecheck`：exit 0。
- `npx oxlint --config ../../.oxlintrc.json`（17 个改动文件）：2 error，均在
  `terminal-emulator-native-grid.native.tsx:748/764`（选中手柄的既有 JSX），与基线同位置同数；其余 0 error。
- `npx oxfmt --check`（同上 17 个文件）：全部通过。
- `npm run lint`（`expo lint`，同上 17 个文件）：54 problems（29 error / 25 warning）。**逐文件与基线
  （`origin/thor` 的同名文件）同数**：`strategy-native.tsx` 2 / `view.tsx` 2 / `view.native.tsx` 1 /
  `terminal-emulator.tsx` 8 / `terminal-emulator-native-grid.native.tsx` 10 / `terminal-pane.tsx` 6 /
  `terminal-emulator-contract.ts` 0，全是 `react-hooks` 编译器规则对本轮未动的既有代码的报告；
  warning 全是测试文件的 `import/first`（仓库既有写法）与 `dual-overlays.ts` 里本文件一贯的 `require()`。
  本轮新增的 5 个文件 `expo lint` 均 0 error。
- `git diff --check`：无空白错误。
- 全量测试**没有跑**（按仓库规则逐文件）；编包、真机、Kotlin 测试**没有跑**（纯 JS 卡，设备被另一个会话占用）。

## 5. 终端回滚区是怎么接上的（卡第 4 条）

查证结论：**有现成的滚动方法，而且不需要 Kotlin**。

| 事实                                                                                                | 位置                                                                                                         |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `TerminalScreenModel` 早就有 `scrollUp/scrollDown/returnToBottom` 和 `mode: following/scrolled`     | `src/terminal/native-renderer/terminal-screen-model.ts:26-30`                                                |
| 网格组件把它们包成 `applyScroll(direction, rows)`，手指在终端上拖动时经选中控制器的 `onScroll` 调它 | `src/components/terminal-emulator-native-grid.native.tsx`（selection controller 的 `onScroll: applyScroll`） |
| 但 `TerminalEmulatorHandle` 上没有任何滚动成员，所以外部（摇杆）拿不到                              | `src/components/terminal-emulator-contract.ts:19-33`                                                         |
| 原生视图 `PaseoTerminal` 只负责画给它的那一帧，滚动不改它                                           | `src/terminal/native-renderer/terminal-grid-view.native.tsx`、`docs/terminal-rendering.md`                   |

所以本轮做的事：`applyScroll` 上移到 `useImperativeHandle` 之前（纯移动），新增 `scrollByStick`
（dp → 行的进位在 `terminal-stick-scroll.ts`，单测覆盖），在 handle 上开可选 `scrollBy`，
`terminal-pane.tsx` 按"这个标签是上屏当前可见标签"挂接。滚到历史区之后的行为（停止跟随、出现回到底部按钮）
沿用既有的模型与按钮，本轮没有新造。

## 6. 没做的事 / 未验证

1. **时间线策略里的三段粘合没有单测**：`beginStickScroll`（`beginUserScroll`）、`scrollTo` 的偏移算术、
   `endStickScroll`（`endUserScroll`）都在 `NativeStreamViewport` 组件里，仓库没有任何能渲染 LegendList 的
   单测环境。已验证的是它的两端：驱动按预期发 `begin/scrollBy/end`（第 4 节），控制器的
   "上滚离底即脱离、到底才恢复"语义由 `bottom-anchor-controller.test.ts` 的既有用例覆盖。中间这三行**未验证**，
   要真机看：在流式输出中推摇杆上滚，行应在下方长出、列表不回弹、松手后停在原处并出现滚到底按钮。
2. **文件预览的偏移**只由它自己的 `onScroll` 维护；`terminal-pane.tsx` 与三个 native 组件
   （网格、契约、`terminal-stick-scroll` 的接线）也没有渲染级单测（仓库没有能渲染原生终端的测试环境），
   只有 dp→行的纯函数、以及契约/类型检查覆盖。真机上需要确认：推摇杆时预览跟手不抖、终端进历史区后
   出现回到底部按钮、推到底后跟随恢复。
3. **未编包、未上真机**：所以"右摇杆现在真的能在上屏滚"仍以 P2-14 §5 的原生轴事件为前提
   （`onGamepadStick` 事件、`dispatchGenericMotionEvent`、轴号与符号）；那一块不在本卡范围。
4. **`applyScroll` 是移动，不是重写**：原本在 `terminal-emulator-native-grid.native.tsx` 后半段，
   为了让 `useImperativeHandle` 能引用它而上移到该调用之前，函数体一字未改。
