# P2-33a · 手柄键位 v2：原生两杆分开发布、按键重映射、左摇杆管上屏

分支 `p2-33a`，基于 `origin/p2-30-pad-hw`（`e59e8fdcd`）。需求见 `docs/thor/specs/P2-33-pad-layout.md`。
P2-33b（右摇杆管下屏、下屏滚动、滚动时隐藏焦点环）不在本卡内。

## 键位表（本卡之后）

| 控件       | 下屏空闲（无卡片/sheet/菜单、非终端直通）                                                     | 其他情形                     |
| ---------- | --------------------------------------------------------------------------------------------- | ---------------------------- |
| 左摇杆 ↑↓  | 上屏滚动，推得越多越快                                                                        | 卡片/sheet/菜单时停          |
| 左摇杆 ←→  | 拨一下切一个上屏标签（一次推只算一次，回死区才能再拨）                                        | 同上                         |
| 右摇杆 ↑↓  | **仍滚上屏**（P2-30 现状，P2-33b 交给下屏）                                                   | 同上                         |
| 十字键     | 只移动下屏焦点环（撤回 P2-30 的 ←→ 切标签）                                                   | 卡片内移动；终端直通发方向键 |
| A / 长按 A | 确认 / 打开该行 ⋮ 菜单                                                                        | 审批卡允许                   |
| B          | 逐层返回                                                                                      | 审批卡拒绝；终端直通发 Esc   |
| X          | 送到上屏：焦点行有"上屏打开"就执行它；否则下屏对话页把这 agent 送上屏；都没有无动作           | 终端直通发 Tab               |
| Y          | 聚焦下屏输入框；按住 = 按住说话（原 X 的 `x-long-press.ts` 整体搬过来）                       | 终端直通发 Ctrl+C            |
| L1 / R1    | 工作区 上/下一个（原 L2/R2）                                                                  | 同                           |
| L2 / R2    | 上/下一个需要处理的 agent（`reminders-model` 的列表，下屏对话页打开，两端循环；空列表无动作） | 同                           |
| Select     | 回到上一个看过的上屏标签                                                                      | 同                           |
| Start      | 新 agent 草稿                                                                                 | 同                           |
| L3         | 终端直通开关                                                                                  | —                            |
| R3         | 下屏回到"输入"页                                                                              | —（终端也不抢这个键）        |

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
- 纵向滚动沿用 `upper-scroll` 的接收端；`right-stick.ts` 的死区改从 `stick-deflection.ts` 取。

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
- 右杆现状：仍滚上屏（P2-33b 改）。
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
