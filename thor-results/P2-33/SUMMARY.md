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
