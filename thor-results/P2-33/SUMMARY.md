# P2-33 · 手柄键位 v2：左手上屏、右手下屏

需求见 `docs/thor/specs/P2-33-pad-layout.md`（在 `origin/main` 上）。

- **P2-33a**（分支 `p2-33a`，基于 `origin/p2-30-pad-hw` `e59e8fdcd`）：原生两根摇杆分开发布、
  按键重映射、左摇杆管上屏、DPAD 去重、连发在暂停/失焦时取消。
- **P2-33b**（分支 `p2-33b`，基于 `origin/p2-33a` `d45592ce5`）：右摇杆管下屏（下屏滚动接收端、
  拨动切下屏标签、滚动时隐藏焦点环），并入 P2-33a 审查的 6 条（见下面的专节）。

## 键位表（本卡之后）

| 控件       | 下屏空闲（无卡片/sheet/菜单、非终端直通）                                                     | 其他情形                           |
| ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------- |
| 左摇杆 ↑↓  | 上屏滚动，推得越多越快                                                                        | 卡片/sheet/菜单时停                |
| 左摇杆 ←→  | 拨一下切一个上屏标签（一次推只算一次，回死区才能再拨）                                        | 同上                               |
| 右摇杆 ↑↓  | 下屏滚动：当前页，有菜单/sheet 时滚它们（P2-33b）                                             | 审批卡时不滚                       |
| 右摇杆 ←→  | 拨一下切一个下屏标签（两端循环；对话页、卡片、sheet、菜单、审批卡不动作）（P2-33b）           | 同上                               |
| 十字键     | 只移动下屏焦点环（撤回 P2-30 的 ←→ 切标签）；摇杆刚滚过时落到视口内第一个停靠点（P2-33b）     | 卡片内移动；终端直通发方向键       |
| A / 长按 A | 确认 / 打开该行 ⋮ 菜单                                                                        | 审批卡允许                         |
| B          | 逐层返回                                                                                      | 审批卡拒绝；终端直通发 Esc         |
| X          | 送到上屏：焦点行有"上屏打开"就执行它；否则下屏对话页把这 agent 送上屏；都没有无动作           | 终端直通发 Tab                     |
| Y          | 聚焦下屏输入框；按住 = 按住说话（原 X 的 `x-long-press.ts` 整体搬过来）                       | 终端直通发 Ctrl+C                  |
| L1 / R1    | 工作区 上/下一个（原 L2/R2）                                                                  | 同                                 |
| L2 / R2    | 上/下一个需要处理的 agent（`reminders-model` 的列表，下屏对话页打开，两端循环；空列表无动作） | 同；**审批卡上照样生效**（P2-33b） |
| Select     | 回到上一个看过的上屏标签                                                                      | 同                                 |
| Start      | 新 agent 草稿                                                                                 | 同                                 |
| L3         | 终端直通开关                                                                                  | —                                  |
| R3         | 下屏回到"输入"页                                                                              | —（终端也不抢这个键）              |

`X` 的"送到上屏"和行菜单里的同一项都走 `navigateToAgent`；对话页的那一步（先关页面再导航）
和页面右上角"↑ open on top"按钮共用 `console/conversation/open-on-top.ts`。

## 原生

- `GamepadStick`：左右两根杆各自取轴（左 `AXIS_X/AXIS_Y`，右 `AXIS_Z/AXIS_RZ`），
  `GamepadStickAxes` 按 `deviceId` 缓存轴集合，全窗口释放时清空（重连可能复用手柄 id）。
  `AXIS_Z` 只在 `AXIS_RZ` 不在时当"右杆纵向"，所以一个方向不会读两次同一根轴。
- `GamepadStickRepeat` 一个实例一根杆，事件带 `stick: "left" | "right"` + `axisX` + `axisY`；
  `PaseoDualModule` 建两个实例，`publishStick` 只在读数变化时打一行日志。
- `GamepadHatPresses` 记住"报过 HAT 轴的 deviceId"，`RoutedKeyGate` 对这类设备的 `DPAD_*`
  键事件返回新的 `SWALLOW`（不发、不过给系统），HAT 已经发过一次了。
- 摇杆连发在 **Activity 暂停**（`sticks.onReleased()`）和 **窗口失焦**（`HoldReleasePolicy`，
  原 `HatHoldPolicy` 推广：HAT + 两根杆一起释放）时取消，和 P2-30 的 HAT 做法一致。
- `native-contract.ts` 只新增可选字段（`stick?`、`axisX?`），`axisY` 不变；缺 `stick` 时按右杆处理。

## 左摇杆

- 死区 / 拨动阈值 / 横向倍数集中在 `keys/stick-deflection.ts`：
  `THOR_STICK_DEADZONE = 0.35`（≥ L3 抖动的 0.30 + 0.05）、`THOR_STICK_FLICK_THRESHOLD = 0.7`、
  `THOR_STICK_FLICK_RATIO = 2`。`thor-results/P2-30/pad-raw.md` 还没有，这三个是卡的初值。
- 判定是纯函数：`isStickAtRest`、`stickFlickDirection`（阈值、倍数、纵向超死区即"正在滚动"）、
  `readStickFlick`（回死区才能再拨的锁）。`thor-stick-host` 每个读数喂一次，只在真拨动时才读
  按键上下文（卡片/overlay 时不上屏切标签，和 L1/R1 一致）。
- 纵向滚动沿用 `upper-scroll` 的接收端；原来 `right-stick.ts` 的死区改从 `stick-deflection.ts` 取
  （P2-33b 把它改名为 `stick-scroll.ts`）。

## 测试

新增/改名的用例（每条键位都在 `key-table.test.ts` 或 `apply-intent.test.ts` 里）：

- `key-table.test.ts`：`steps through the agents that need a person with L2 / R2`、
  `does nothing with L2 / R2 when no agent needs a person`、`focuses the lower input with Y`、
  `sends the focused row to the upper screen with X, the action its menu carries`、
  `sends the agent the conversation page shows to the upper screen with X`、
  `sends nothing to the upper screen with X when the lower screen holds nothing to send`、
  `switches the workspace with L1 / R1 (P2-33: the bumpers, not the triggers)`、
  `moves the focus cursor with the cross's left and right too (P2-33 withdrew the tab bar)`、
  `goes back to the input page with R3, from whichever tab is showing`。
- `apply-intent.test.ts`：`{kind:"send-to-top"}`（两个 source）与 `{kind:"reminder"}` 各只到自己的 handler。
- `stick-deflection.test.ts`（新）：`starts past the threshold, not at it`（0.69/0.70/0.71）、
  `ignores a push that leans`（斜推、2 倍边界）、`ignores a reading the scroll is already using`、
  `fires once for a push that stays out there`、`arms again only once the stick is back inside the deadzone`。
- `thor-stick-host.test.tsx`：拨动切标签、一次推只切一次、回中后才能再拨、卡片/overlay 不切、
  纵向仍滚、右杆仍滚且不切标签。
- `reminders-model.test.ts`：`starts at the near end…`、`steps one reminder at a time, wrapping at both ends`、
  `starts from the near end for an agent the list no longer holds`、`countConsoleReminders` 与
  `selectConsoleReminders().totalCount` 一致。
- `thor-key-host.test.tsx`：L1/R1 工作区、L2/R2 提醒翻页（含空列表）、Y 聚焦输入、Y 按住说话、
  X 送到上屏（行 / 对话页 / 都没有）、十字键只移焦点、R3 回输入页、终端直通 X=Tab、Y=Ctrl+C。
- Kotlin：`GamepadStickTest`（轴表、按 deviceId 缓存、两杆连发与释放）、`GamepadHatTest`
  （`reportsHat`）、`RoutedKeyGateTest`（HAT 设备的 DPAD 键被吞）。

## 变异验证（实际输出）

1. X 退回 `focus-input`：
   `AssertionError: expected { kind: 'focus-input' } to deeply equal { kind: 'none' }`
   （`sends nothing to the upper screen with X …` 失败）
2. R2 不判空列表：
   `AssertionError: expected { kind: 'reminder', delta: 1 } to deeply equal { kind: 'none' }`
   （`does nothing with L2 / R2 when no agent needs a person` 失败）
3. 拨动阈值 `>` 改 `>=`（0.70 也算拨动）：
   `AssertionError: expected 1 to be null`（`starts past the threshold, not at it` 失败）
4. 去掉回中锁：
   `AssertionError: expected { direction: 1, armed: false } to deeply equal { direction: null, armed: false }`
   （`fires once for a push that stays out there` 失败）

## 待真机

- 左摇杆：↑↓ 滚上屏、推到底不误触滚；←→ 每个方向一次只切一个标签，斜推不切；L3 按下不滚。
- 右杆：P2-33a 时仍滚上屏；P2-33b 已交给下屏，本节的右杆条目作废，见下面的 P2-33b 待真机。
- 死区 0.35 / 阈值 0.7 / 2 倍是初值，需要 `pad-raw.md` 或真机日志再调；尤其要确认推右到
  ~0.7 时手感到不到位。
- L2/R2 提醒列表在真机上"两端循环 + 空列表无动作"；确认没有提醒时按下去确实无声。
- R3 回输入页后焦点环落在哪里（P2-33b 才管焦点环）。
- X 在对话页把 agent 送上屏后，下屏确实回到进入前的 tab。
- 原生新增：一次 motion event 里两根杆都发布、`stick=` 日志行、Activity 暂停时 `stick … 0` 收尾。

## P2-33a 修复

分支 `p2-33a-fix`，基于 `p2-33a`（`d45592ce5`）。只动 Kotlin 模块和 `keys/y-long-press.ts`，
`thor-key-host`、key-table、scroll 留给并行改的 P2-33b。

### 发现 2：手柄断开时两根摇杆的连发不释放

- `PaseoDualDisplayModule`：`enable()` 注册 `InputManager.InputDeviceListener`、`disable()` 注销；
  `onInputDeviceRemoved(id)` 调 `hatPresses.onDeviceRemoved(id)` 和 `sticks.onDeviceRemoved(id)`，
  并打一行 `input device removed id=…`。
- `GamepadSticks.onDeviceRemoved`：两根杆各自 `onReleased()`（发一次回中的读数、停掉定时器），
  再 `GamepadStickAxes.onDeviceRemoved(id)` 只清这个 id 的轴缓存（和 `axes.clear()` 分开，
  另一个设备的缓存留着）。
- `GamepadHatPresses.onDeviceRemoved`：`hatDevices.remove(id)` 并 `release()`，方向键的按住在这里结束。
- `disable()` 补 `sticks.onReleased()`：窗口已经没了，没有读数能结束一个连发。
- 断开时两根杆和方向键都按"全释放"处理，不判断断开的是不是正在喂读数的那台：这一台设备是唯一能
  结束按住的来源，判断它需要给每个连发记住 `deviceId`，而 `GamepadSticks.onMotion` 吃的是
  `MotionEvent`，单测里造不出来。

测试：`the pad going away releases both sticks' repeats`、`a pad that goes away is asked for its
axes again`、`removing a device leaves another device's axes alone`、`a device that goes away lets
go of the direction its hat was holding`、`a device that goes away is judged again when it comes
back`。平台那一层（注册/注销/listener 回调）没有单测，和同文件里其它 lifecycle 回调一样只能靠日志。

### 发现 3：`hatDevices` 不清空，判据过宽

- 判据收窄成"这台设备的 HAT **报过方向**"：`onReading` 里只有 `keyFor` 判出方向才记设备，静止读数不记。
  理由：在名单里等于吞掉这台设备的十字键 key 事件，而描述符里带 HAT 轴、十字键实际走 key 事件的手柄
  在 HAT 轴上永远读 0，按旧判据它的十字键会被永久吞掉。
- `hatDevices` 的生命周期跟 `axes` 一样：Activity 暂停的全量 `onReleased()` 清空，设备断开按 id 清空。
- `GamepadStickAxes` 的注释改成实现的样子（原来写"每个窗口都释放时清空"，其实全量释放才清）。
- `GamepadHatTest` 里 `a hat at rest still marks its device` 与新判据冲突，改成
  `a centred reading does not mark its device, whose cross may arrive as keys`：那条测试锁住的正是
  会让 key 事件十字键失灵的行为，改的是判据本身，不是让测试迁就实现。

测试：`a device that reports a hat direction is remembered, so its dpad keys can be dropped`、
`a centred reading does not mark its device, whose cross may arrive as keys`、`a pause forgets
which devices report a hat`。

### 发现 4：终端直通时按住 Y 拿不到 Ctrl+C

- `y-long-press.ts` 的 `blocksSpeechHold` 加上 `context.terminal !== null && context.terminalPassThrough`
  （和 `a-long-press.ts` 同一条判据：开关只在有终端接管时才成立）。终端直通时按下即 `pass`，
  走 key table 的 `terminal-key`（Ctrl+C），不排定时器、不启动识别。

测试：`sends the terminal's Ctrl+C on the press itself while a terminal takes the face buttons`、
`still talks when the pass-through switch is on but no terminal is typed into`。

### 变异验证（实际输出）

1. `GamepadSticks.onDeviceRemoved` 空实现：
   `GamepadStickTest > the pad going away releases both sticks' repeats FAILED`，
   `java.lang.AssertionError: expected:<[left:1.0:0.0, left:0.0:0.0]> but was:<[left:1.0:0.0]>`
2. `GamepadStickAxes.onDeviceRemoved` 空实现：
   `GamepadStickTest > a pad that goes away is asked for its axes again FAILED`，
   `java.lang.AssertionError: expected:<8> but was:<4>`
3. `onDeviceRemoved` 里去掉 `hatDevices.remove`：
   `GamepadHatTest > a device that goes away is judged again when it comes back FAILED`（`assertFalse`）
4. 判据退回"任何读数都记设备"：
   `GamepadHatTest > a centred reading does not mark its device, whose cross may arrive as keys FAILED`
   （`assertFalse`）
5. `onReleased()` 里去掉 `hatDevices.clear()`：
   `GamepadHatTest > a pause forgets which devices report a hat FAILED`（`assertFalse`）
6. `blocksSpeechHold` 退回旧的三项：
   `AssertionError: expected 'consume' to be 'pass'`（`sends the terminal's Ctrl+C …` 失败）

### 已知限制

- **发现 9（首次竞态）没有覆盖。** 收窄后的判据要等这台设备报过一次方向才生效，所以以下三种情况下
  的第一下十字键仍可能走两格：手柄刚连上、App 刚从后台回来、手柄断开后重连。用一个临时探针实测过
  （`RoutedKeyGate` 先判 `EMIT_GAMEPAD`，随后同一按的 HAT 读数又发一次 DOWN）：
  `FirstPressRaceProbeTest > … FAILED`，`java.lang.AssertionError: expected:<1> but was:<2>`。
  要覆盖得让 HAT 一侧认出"这一按已经作为 key 事件发过了"，两边都要维护按住的归属，改动比这张卡大。
  真机要确认：每次进 App 后第一下十字键是不是走两格；如果是，下一张卡按"key 事件先到就记一次 claim"处理。
- 断开时按"全释放"处理，代价是拔掉任何输入设备（比如键盘）都会让正在推的摇杆归零一次。
- 平台层（InputManager 注册/注销、`disable()` 释放摇杆）没有单测，只有日志证据。
- 这张卡引用的 `docs/thor/specs/P2-33-pad-layout.md` 和审查记录都不在仓库里，修法按卡片描述实现。

## P2-33b · 右摇杆管下屏

### 接收端（下屏）

- `keys/lower-scroll.ts`：下屏的驱动实例，和上屏共用 `keys/stick-scroll-driver.ts` 的帧算术
  （一步一帧、静默即松手、最后挂载的 sink 是目标）；权限是 `canScrollLowerScreen`
  （审批卡问话时下屏不动）。
- `keys/lower-scroll-sink.tsx`：`useLowerScrollSink(sink, active)` 只在低屏 root 挂载
  （`useFloatingPanelLowerSurface()`；上屏渲染同一批组件），另有共享的 `LowerScrollView` 给不做
  自己测量的页面。每走一步先 `thorFocus.stickScrolled(viewport)`，松手时
  `thorFocus.remeasure()`。
- 注册的容器：输入页、projects（`console-list-scroll` 新增 `scrollBy` + `viewportBox`）、状态页
  （`useFocusScroll` 新增同两项）、用量、更多、更多→主机、新建 agent 选择器、打开 URL、下屏对话页
  （`agent-stream` 的 timeline），以及菜单 sheet（`focus-scroll-region` 的发布对象扩成
  `{reveal, scrollBy, viewport}`，上游 `menu-surface` 交出一步滚动和窗口方框，sheet 最后挂载所以
  优先）。**没注册**：更多→文件/历史/计划（滚动器在上游组件内部，够不到）；审批卡内的题目正文
  （`approvalVisible` 时整屏不滚）。

### 焦点环

`focus-store` 新增 `stickScrolled(viewport)`：只隐藏、不清 `focusedId`（触摸的 `hide()` 作废这条
记录）。下一次 `move()` 先取视口内的停靠点：判定复用 UX-11 的 `revealOffset(...) === null`
（整行带 16dp 边距可见），顺序按 y 再 x；有卡片时只在卡片内找，没卡片时只看 content 带（不落到
tab bar）。视口内没有停靠点则退回原行为（回到用户离开的那一行）。

下屏对话页（`agent-stream` 的 timeline）的接收端**不提供视口**（`useLowerScrollSink` 只拿到
`scrollBy`），所以在这一页上"落到可见区第一项"不生效；页头目前只有两个停靠点，还没有因此出过问题
（修复 2 之后，这种"没有视口"明确退回原来的行为，而不是把整页都当成可见）。

### P2-33a 审查并入本卡

1. 摇杆分路由：`thor-stick-host` 按 `event.stick` 分流，left → 上屏、right → 下屏，缺 `stick`
   按右杆；两根杆各自一个拨动锁存，一根的居中读数不会停掉另一根的滚动。
2. `reminderCount` → `ThorKeyContext.readReminderCount()`：只有 L2/R2 分支读，摇杆每帧重建上下文
   不再走 `countConsoleReminders`。
3. 左摇杆拨动改走 key table 的 `{kind:"top-tab"}`（`stickFlickIntent`），`top-tab-step.ts` 注释
   同步。
4. 两处过时注释：`thor-key-host.tsx` 的 "earlier X" → Y；`top-host.tsx` 的 "right stick 的滚动"
   → 两根杆。
5. 改名：`right-stick.ts` → `stick-scroll.ts`（一根杆的 dp 算术）、驱动工厂 →
   `stick-scroll-driver.ts`、`upper-scroll.ts` 只剩上屏实例，与 `lower-scroll.ts` 成对、
   sink 类型 → `ThorStickScrollSink`。
6. 裁定：审批卡显示时 L2/R2 照样翻待办（`approvalIntent` 开例外），A/B 与其余键优先级不变。

## 测试（P2-33b）

- `focus-store.test.ts` → `the ring the stick scrolled away`：
  `hides the ring where it is instead of forgetting which row it was on`、
  `puts the next press on the first stop the viewport shows`、
  `keeps the page's tab bar out of the stick's reach`、
  `lands inside the card that has the screen while one is up`、
  `falls back to its own rule when the viewport shows no stop at all`、
  `leaves a touch's position alone, even after the stick scrolled`。
- `key-table.test.ts` → `the right stick on the lower screen`、
  `the right stick's flick steps the lower tab bar`（`steps on a free screen…`、
  `leaves the bar alone while a page, a card or a sheet has the lower screen`）、
  `the left stick's flick names the upper screen's tab step`、
  `counts the reminders only for a trigger that asks`、
  `still walks the agents that need a person with L2 / R2`。
- `lower-scroll.test.ts`：`moves the surface attached to the lower screen, not the upper screen's`、
  `stops the page while an approval card is asking its question`。
- `lower-scroll-sink.test.tsx`：`scrolls the surface attached to the lower screen`、
  `never attaches the same surface on the upper screen`、
  `scrolls the sheet that opened over the page, and the page again after it closes`、
  `hides the ring where it is, without forgetting the row it was on`、
  `measures every stop again when the stick is let go`、
  `keeps scrolling a surface that cannot say which box it shows`。
- `thor-stick-host.test.tsx`：`leaves the right stick to the lower screen, not the upper one`、
  `does not let one stick's reading stop the other stick's scroll`、
  `steps one lower tab per flick, wrapping at both ends`、
  `fires once for a right-stick push that stays out there`、
  `does not flick the lower tabs at rest, below the threshold, or on a diagonal`、
  `leaves the lower tabs alone from a conversation page, a card, a sheet or an approval`、
  `keeps the two sticks' flicks apart`；P2-30 的滚动用例改喂左杆（上屏现在只认左杆）。
- `menu-sheet-focus.test.tsx`：`takes the right stick from the page under it, and gives it back`。
- `stick-scroll-driver.test.ts` / `stick-scroll.test.ts`：改名的两个文件，用例不变。
- `dual-overlays.test.ts`：加了 `dual-screen/top/tab-rail-reveal` 的 mock（`mock-tab-rail-reveal`）和
  `keys/lower-scroll-sink` 的 mock。前一个修的是 **P2-33a 上本来就红**的那个用例：`tab-rail-reveal`
  那时已经在 barrel 里，这个测试却没 mock 它，开关打开的那半边加载就失败
  （`FAIL … > opens the Git page of the lower 'more' tab via require when the switch is on
Error: Cannot find module './dual-screen/top/tab-rail-reveal'`，用 `origin/p2-33a` 的那两个文件复现过）。

## 变异验证（P2-33b，实际输出）

1. 右摇杆纵向改回喂上屏（`lowerScroll.publish` → `upperScroll.publish`）：
   `FAIL … > leaves the right stick to the lower screen, not the upper one
AssertionError: expected 0 to be greater than 0`（`lowerSteps.length`）。
2. 对话页里拨动仍然切标签（`canStepLowerTab` 去掉 `conversationOpen` 判断）：
   `FAIL … > leaves the bar alone while a page, a card or a sheet has the lower screen
AssertionError: expected true to be false`（`conversationOpen: true` 那一行）。
3. 十字键不从视口内开始（`move()` 不再消费 `stickScrollTarget()`）：
   `FAIL … > puts the next press on the first stop the viewport shows
AssertionError: expected { focusedId: 'row-1', …(2) } to match object { focusedId: 'row-2', visible: true }`。
4. 两根杆都喂下屏驱动（审查第 1 条；左杆的居中读数会停掉下屏滚动）：
   `FAIL … > does not let one stick's reading stop the other stick's scroll
AssertionError: expected [] to have a length of 1 but got +0`。

## 待真机（P2-33b）

- 右摇杆 ↑↓：滚输入页提醒、projects 列表、状态页、用量、更多；推到底不抖、松手即停。
- 右摇杆 ←→：每个方向一次只切一个标签，两端循环（more → input、input → more）；斜推不切；
  对话页/菜单/卡片/审批卡里不切。
- 菜单（行菜单 sheet）：右摇杆滚的是菜单本身，页面在下面不动；菜单关掉后又是页面。
- 焦点环：摇杆滚动后环消失；下一次按十字键落在视口内第一个可停的行（视口内没有停靠点时回到
  离开的那一行）；滚动期间按十字键时环落点是否跟得上（`remeasure` 在 rAF 里跑）。
- 下屏对话页（timeline）滚动的跟手程度；关掉跟随时光标位置是否还在页头。
- 审批卡上 L2/R2 翻待办；A/B 仍是允许/拒绝。
- 更多→文件/历史/计划：这三页的滚动器不在本卡范围内，右摇杆在它们上面无动作（见上文）。
- 左摇杆：上屏仍只认左杆；两个读数（native 一次 motion 连发 left+right）不会互相打断。

## 整合（分支 `p2-33`）

`p2-33b`（`813013148`）合入 `p2-33a-fix`（`b7d4a7f28`），共同基点是 `p2-33a`（`d45592ce5`），
merge commit `af0e4d764`。`thor-results/P2-33/SUMMARY.md` 的冲突两边都保留，按
"P2-33a / P2-33a 修复 / P2-33b" 排。

合并后、改动前的基线（没有修任何东西）：改过的 17 个 vitest 文件 278 个用例全过；根目录
`npm run typecheck` 通过；`:paseo-dual-display:testReleaseUnitTest` 13 个测试类 108 个用例全过。
合并本身没有引入问题。

审查的 6 条，每条一个提交：

1. **滚到边界后 offset 无限累积**（中，`dc54a8120`）。三处 `scrollBy` 共用
   `clampScrollOffset(offset, contentHeight, viewportHeight)`（`components/ui/focus-scroll.ts`），
   夹在 `[0, contentHeight - viewportHeight]`；未测到内容高度时只夹下界。`useFocusScroll` 和
   `menu-surface` 的 sheet 补上 `onContentSizeChange`（前者进 `scrollProps`，
   `question-form-card` 把它和 `useScrollOverflow` 的串起来；后者进 region，
   `sidebar-row-focus` 的 `onContentSizeChange` 类型带上高度），`console-list-scroll` 用它已有的事件。
   测试：`focus-scroll.test.ts > a stick step at the end of the content …`（5 个）、
   `focus-scroll-step.test.tsx > stops counting at the content's end, so the first step back moves`、
   `console-list-scroll.test.tsx > 同名`、`menu-sheet-stick.test.tsx > 同名`（sheet 用 mock 掉的
   `@gorhom/bottom-sheet` + `measureInWindow` 桩）。变异（`clampScrollOffset` 去掉上界）：
   `AssertionError: expected 800 to be 600`（hook 与 sheet、列表）、`expected 1600 to be 600`
   （纯函数），4 个文件 6 个用例失败。
2. **`firstStopInViewport` 把空盒子当成整页可见**（中低，`0569f660f`）。`viewport.height <= 0`
   直接返回 `null`，退回原来的行为——`revealOffset` 对 `height <= 0` 返回 `null`，旧写法会让每一项
   都"可见"，十字键跳到页面最上面那一项。测试：
   `focus-store.test.ts > falls back to its own rule when the box cannot say how tall it is`。
   变异（去掉那行 `return null`）：`AssertionError: expected { focusedId: 'row-1', …(2) } to match
object { focusedId: 'row-2', visible: true }`。
3. **上游文件的 `THOR(p2-33b)` 标记**（低，`0ae89e665`）。`focus-scroll.ts` 的 `viewport` 接口、
   `scrollBy` 实现、返回的 `scrollBy`/`viewport`；`focus-scroll-region.tsx` 的 region ref 与发布
   effect；`menu-surface.tsx` 的 `top`/`contentHeight` 和 layout 里的测量。只有注释。
4. **两根摇杆的拨动真正走 `applyThorKeyIntent`**（低，`1f2cf2367`）。按键 host 的处理表搬到
   `keys/thor-key-handlers.ts`（`createThorKeyHandlers`），摇杆 host 用同一张表：左摇杆发
   `{kind:"top-tab",delta}`、右摇杆发 `{kind:"bottom-tab",tab}`，整个 intent 交给分发器。
   测试：`thor-stick-host.test.tsx > names the upper screen's tab step as the key table's intent`、
   `… names the lower tab bar's next tab as the key table's intent`。变异（退回直接调命令）：
   `AssertionError: expected undefined to deeply equal { kind: 'top-tab', delta: 1 }` 与
   `… { kind: 'bottom-tab', tab: 'projects' }`。
5. **"上屏是右摇杆"的陈旧注释**（低，`1d4f37eb1`）。`dual-overlays.ts`、`agent-stream/view.tsx`
   （两处）、`agent-stream/strategy.ts`、`terminal-pane.tsx`（两处）、
   `file-panels/source/readonly/view.native.tsx`、`desktop/browser/pane/index.tsx`。只改注释；
   `THOR(right-stick)` 标记保留（P2-14b 的锚点），旁边注明 P2-33 换成了左摇杆。
6. **SUMMARY**（低，本提交）。上面两段：`tab-rail-reveal` 的 mock 修的是 `p2-33a` 上本来就红的用例；
   下屏对话页不提供视口，"落到可见区第一项"在这一页不生效。文末是整合后的待真机清单。

没做（按卡片范围）：改阈值、改键位含义。扫描时还看到同样把上屏说成右摇杆的注释（
`agent-stream/strategy-native.tsx`、`components/terminal-emulator-contract.ts`、
`components/terminal-emulator-native-grid.native.tsx`、`components/terminal-emulator.tsx`、
`terminal/native-renderer/terminal-stick-scroll.ts`），不在第 5 条的清单里，没有动。

## 待真机清单（整合后）

上面三节各自列过的条目，合并去重后按真机手顺排。P2-33a 的"右杆"条目已按 P2-33b 的结论删掉
（右杆归下屏）。

**左摇杆（上屏）**

- ↑↓ 滚上屏：timeline、终端回滚、只读预览、浏览器页；推得越多越快，推到底不误触滚动。
- 滚到底后继续推几十帧，再反向：第一帧就要动（修复 1 的验收点；四个滚动面逐个试）。
- ←→ 每个方向一次只切一个上屏标签；斜推不切；卡片 / sheet 打开时不切。
- L3 按下不滚；两根杆的读数（native 一次 motion 连发 left+right）不互相打断。

**右摇杆（下屏）**

- ↑↓ 滚：输入页提醒、projects 列表、状态页、用量、更多、更多→主机、新建 agent 选择器、打开 URL；
  松手即停。
- 滚到底后继续推几十帧，再反向：第一帧就要动（修复 1 的验收点）；行菜单 sheet 单独试一次。
- ←→ 每个方向一次只切一个标签，两端循环（more → input、input → more）；斜推不切；
  对话页 / 菜单 / 卡片 / 审批卡里不切。
- 行菜单 sheet 打开时滚的是菜单本身，页面在下面不动；关掉后滚的又是页面。
- 下屏对话页（timeline）滚动的跟手程度；关掉跟随时光标位置是否还在页头。
- 更多→文件/历史/计划：滚动器不在本卡范围内，右摇杆在这三页上无动作。

**十字键与焦点环**

- 只移动下屏焦点环，不再切标签；卡片和菜单里一样。
- 摇杆滚过后环消失（`focusedId` 不清）；下一次按十字键落在视口内第一个可停的行，视口内没有停靠点
  时回到离开的那一行；滚动期间按十字键时落点跟不跟得上（`remeasure` 在 rAF 里跑）。
- 下屏对话页页头只有两个停靠点，"视口内第一项"在这一页不生效（见上文），确认落点和 P2-33b 之前一样。
- 首次竞态：每次进 App、手柄刚连上、断开后重连，第一下十字键会不会走两格（发现 9 没覆盖）。

**按键**

- X：焦点行有"上屏打开"就执行；下屏对话页把 agent 送上屏，之后下屏回到进入前的 tab；都没有时无动作。
- Y：聚焦下屏输入框；按住 = 按住说话；终端直通时按下即发 Ctrl+C。
- L1/R1 切工作区；L2/R2 在提醒列表里两端循环，空列表按下无声。
- R3 回输入页后的焦点环位置；Select 回到上一个看过的上屏标签。
- 审批卡：L2/R2 照样翻待办，A/B 仍是允许/拒绝。

**原生与生命周期**

- 一次 motion event 里两根杆都发布，`stick=` 日志行成对出现。
- Activity 暂停、窗口失焦时两根杆和 HAT 都发一次回中读数（`stick … 0`），连发停止。
- 手柄断开时连发立刻停，方向键的按住也结束；断开重连后摇杆轴重新读取。
- 代价：拔掉任意输入设备（比如键盘）时正在推的摇杆会归零一次，确认手感可以接受。

**阈值（初值，待调）**

- 死区 0.35 / 拨动阈值 0.7 / 横向 2 倍集中在 `keys/stick-deflection.ts`：确认推右到 ~0.7 的手感，
  以及 L3 按下时的抖动不吃掉死区。`thor-results/P2-30/pad-raw.md` 还没有，实测后改这三个常量。
