# P1 双屏 PoC —— T1 独立验收报告

> 验收人：独立验收 agent（未参与开发，只按规格测试，未改动任何代码）。
> 依据：`docs/thor/specs/P1-dual-display-poc.md`（Q1–Q5 与"真机验收（T1）"一节）、`docs/thor/PLAN.md`、`thor-results/T0/SUMMARY.md`。
> 未打开 `thor-results/T1/` 下的任何文件。

## 0. 被测对象

| 项                     | 值                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| 分支 / 提交            | `p1-poc` @ `6748d0047`（`git pull --ff-only` 后与 `origin/p1-poc` 一致）                         |
| APK 来源               | GitHub prerelease `p1-poc-5bad449b5`，`gh release download ... --dir thor-results/T1-verify/apk` |
| APK sha256（独立计算） | `d843e22fe3ef27ac78f4d8c5c8399e1e9aeac41fc0e4ac0751d3f457af9665bf`                               |
| 安装方式               | `adb install -r`（未卸载 `sh.paseo`）                                                            |

- sha256 记在 `apk-sha256.txt`，与 release 说明里写的值一致（本报告的值由 `sha256sum` 实测得到，不是抄的）。
- 按任务卡要求**没有使用** `artifacts/` 下的本地 APK；仓库里那份与人下载的字节相同（仅作对照，未安装）。
- APK 本体（约 159 MB）没有提交进仓库，可用上面那条 `gh release download` 命令重新取回。

## 1. 结论汇总

| #   | 结论                       | 一句话                                                                                                                                                                                                                                                                    | 主要证据                                                                                                                                         |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | **PASS**（限定：常规状态） | 下屏显示诊断页、上屏原版欢迎页正常；连续 5 分钟同一进程无崩溃、无 ANR、无重挂载。**但一旦点下屏输入框就进入 Q3 的故障态**（ANR/进程被杀），所以"整体稳定"不成立                                                                                                           | `Q1-5min-start-*.png`、`Q1-5min-end-*.png`、`logcat.txt`（08:12:17→08:18 只有 `surface mounted id=1 live=1` 一条）                               |
| Q2  | **PASS**                   | 下屏点 3 次、上屏浮标点 2 次，两块屏计数都是 5，双向共享同一个 store                                                                                                                                                                                                      | `Q2-bottom-after3bot*.png`（3→5）、`Q2-top-after3bot2top.png`（PoC 5）                                                                           |
| Q3  | **FAIL**                   | 点下屏输入框后：键盘**从未出现**（任何一块屏都没有）、注入的文字进不了下屏输入框、上屏窗口被加上 `NOT_FOCUSABLE` 且退出输入态后不恢复；随后任何按键都会在 5 秒后把应用 ANR 掉                                                                                             | `Q3-R1.txt`/`Q3-R2.txt`/`Q3-R3.txt`、`Q3-window-flags.txt`、`Q3-window-flags-after-top-tap.txt`、`Q3-surface-churn.txt`、`Q3-anr-events-all.txt` |
| Q4  | **PARTIAL**                | 未进入输入态时表现符合规格：触摸下屏后 `mTopFocusedDisplayId=0`，14 个手柄键全部路由到上屏并带 `window=top`，B 不关下屏、不退桌面；但 ① 输入态下按键完全收不到（`window=bottom` 一次都没有）② BACK 没被吞掉，一次 BACK 就退回桌面 ③ 每个进程里第一个 `ACTION_DOWN` 丢日志 | `Q4-14keys-window-top.txt`、`Q4-step3-notes.txt`、`Q4-bottom-after-B.png`、`Q4-back-key.txt`                                                     |
| Q5  | **PARTIAL**                | 深色模式来回切、HOME→重新进入 ×5、force-stop 后冷启动，三项都正常：下屏自动恢复、计数器保留、`live` 始终 ≤1、无崩溃、无重复挂载。**未测**：物理关屏/开屏、合盖 10 秒再开（任务卡未列，设备侧未操作）                                                                      | `Q5-night-yes-*`、`Q5-night-no-*`、`Q5-home-*.png`、`Q5-home-cycle.txt`、`Q5-coldstart*`                                                         |

关于 ANR 的可信度：一共观察到 10 次 `am_anr ... Input dispatching timed out (Application does not have a focused window)`。其中 **5 次发生在屏幕常亮固定之后（08:05:08 / 08:07:08 / 08:08:35 各轮 R1–R3 + 早期两次 07:53:59 / 07:55:19）**，其余 5 次（07:57:37–08:03:03）发生在屏幕自动熄屏的干扰窗口里，不作为结论依据（见第 2 节）。全量清单见 `Q3-anr-events-all.txt`。

## 2. 环境与前提（影响结论解读，务必先读）

- 上屏：逻辑 displayId `0`，物理 id `4630946441858561667`；下屏：逻辑 displayId `4`，物理 id `4630946482288158084`。截图一律用**物理 id**。
- **屏幕 60 秒自动熄屏会伪造成 ANR**：熄屏时两块屏的 `mCurrentFocus` 都是 `null`，此时注入按键就会得到 "Application does not have a focused window"。前 4 轮测量被这个坑污染（`Q3-invalid-r3-screen-asleep.txt`、`Q3-invalid-r4-screen-asleep.txt` 保留但不作结论）。修法：`svc power stayon true`，之后重跑 R1–R3（`Q3-R1.txt`/`Q3-R2.txt`/`Q3-R3.txt` 是权威记录）。
- 下屏（display 4）上常驻另一个第三方模拟器 Activity（`com.antutu.ABenchMark`），它在 display 4 上持有 `mCurrentFocus`，与本 PoC 的 Presentation 抢焦点。本轮所有结论都不依赖 display 4 的 `mCurrentFocus` 归属，只用 display 0 的状态与 PaseoDual 日志。
- 按键是用 `adb shell input keyevent` 注入的，日志里 `device=Virtual`；**物理手柄的真实 `deviceName`/`source` 未验证**（见第 6 节）。

## 3. 逐题说明

### Q1 下屏能稳定渲染吗 —— PASS（常规状态）

1. 安装、`adb shell monkey -p sh.paseo.debug 1` 启动后，下屏出现诊断页（`displayId 4`、`1240x1080px`、`onLayout 538x468dp`、`displays 2`），上屏是原版 Paseo 欢迎页，右侧有 `PoC 0` 浮标：`Q1-5min-start-top.png`、`Q1-5min-start-bottom.png`。
2. 静置 5 分钟（302 s）后同一进程 `16592` 存活、`adb logcat -b crash -d` 为空、期间无新 `surface` 事件、两块屏画面正常：`Q1-5min-end-top.png`、`Q1-5min-end-bottom.png`。
3. 说明：上屏与 daemon 的实际对话没有测（设备上没连 daemon），"原版 Paseo 照常工作"只验证到欢迎页可用。

### Q2 两块屏共享 JS 状态吗 —— PASS

- 下屏 +1 按钮坐标 `(940, 252)`（1240×1080 屏幕坐标），点 3 次后下屏计数 3、上屏浮标 `PoC 3`：`Q2-bottom-after3bot.png`、`Q2-top-after3bot.png`。
- 上屏浮标 `(1812, 758)`，点 2 次后上屏 `PoC 5`、下屏计数 5：`Q2-top-after3bot2top.png`、`Q2-bottom-after3bot2top.png`。
- 双向都在一次 adb 往返内同步，肉眼无可感知延迟。

### Q3 焦点交接 —— FAIL

以 `Q3-R1/R2/R3` 三轮（屏幕常亮，每轮先 `am force-stop` 再冷启动）为准，三轮结果完全一致：

| 步骤                                       | 实测                                                                                                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a. 点下屏输入框 `(400,930)`                | `dumpsys input_method`：`mShowRequested=false mInputShown=false`；InputMethod 窗口始终 `mDisplayId=0`；下屏窗口变成 focusable（`focus bottomFocusable=true`），display 0 的 `mCurrentFocus` 变为 **null**，display 4 的 `mCurrentFocus` 变成 PoC 的 Presentation |
| a. 是否全屏输入模式                        | 不涉及：键盘根本没弹（两块屏截图都没有键盘），所以"不进全屏模式"这一条是"没机会发生"而不是"验证通过"                                                                                                                                                             |
| b. 输入期间按 BUTTON_A                     | PaseoDual **一行日志都没有**（`Q3-early-r1b-keyA-empty.txt` 为空文件）                                                                                                                                                                                           |
| c. `input text hello` + 点"发送"           | `hello` 没有进入下屏输入框（`Q3-early-text-hello-bottom.png`、`Q3-early-r1c-after-text.png` 仍是占位符"底部输入"）；点发送后按到的已经是 ANR 对话框                                                                                                              |
| d. 发送后不触摸屏幕按 DPAD_DOWN + BUTTON_A | 日志里没有这两个键；display 0 与 display 4 的 `mCurrentFocus` 都是 `null`；随后 `am_anr ... Application does not have a focused window`，进程被系统杀掉                                                                                                          |
| e. 点一下上屏空白再按                      | 只能在重启后观察：重启后点上屏，`mTopFocusedDisplayId=0`，DPAD_DOWN/A 正常进来（`window=top`）。说明**输入态一旦进入就不可恢复**，只能杀进程                                                                                                                     |

机制（有窗口级证据）：

- 进入输入态后，上屏 Activity 窗口的 flags 变成 `fl=NOT_FOCUSABLE LAYOUT_IN_SCREEN ...`（基线时没有 `NOT_FOCUSABLE`）：`Q3-window-flags.txt` 对比 R2/R3 里的 `基线:` 行。
- 点上屏空白或点"发送"之后，这面窗口**仍然**是 `NOT_FOCUSABLE`，display 0 的 `mCurrentFocus` 仍是 `null`：`Q3-window-flags-after-top-tap.txt`。
- 所以后续任何按键在 display 0 都找不到可聚焦窗口 → InputDispatcher 5 秒超时 → ANR。
- 与此同时 Presentation 在 display 4 上被反复挂载/卸载：每个进入过输入态的进程都是 `mounted=12 / unmounted(reason=input-mode)=11`，间隔约 150 ms（`Q5-surface-churn.txt`，例：pid 15018 的 `id=1..12`）。`live` 没有超过 1，但"同一时刻最多一个 Surface"之外还违反了"不重复挂载"。
- 因为 Surface 每 150 ms 重建一次，输入框拿到的焦点每轮都被重置，这也是键盘一直不弹、文字进不去的直接原因（日志里 `focus bottomIme shown=false` 一直为 false）。

### Q4 按键能统一处理吗 —— PARTIAL

做对的：

- 触摸下屏空白 `input -d 4 tap 200 800` 后 `mTopFocusedDisplayId` 仍是 0，紧接着注入 BUTTON_A，日志 `key BUTTON_A action=down window=top`（`Q4-step3-notes.txt` 第 3 段）。
- 14 个键依次注入（DPAD_UP/DOWN/LEFT/RIGHT、A/B/X/Y、L1/R1、L2/R2、START/SELECT），日志共 40 条 key 行、`window=top` 40 条、`window=bottom` 0 条（全量 `logcat.txt`，本次注入段 `Q4-14keys-window-top.txt`）。
- 按 BUTTON_B 后应用仍在前台、下屏窗口仍在、画面与计数（5）保留：`Q4-bottom-after-B.png`、`Q4-step3-notes.txt` 第 2 段。

不达标的：

- **输入态下收不到键**：`window=bottom` 出现次数为 0；在 Q3 的输入态里注入 BUTTON_A / DPAD_DOWN 都没有任何日志，并且直接引发 ANR（见 Q3）。规格要求"两处的 `dispatchKeyEvent` 都把手柄键转成 JS 事件"，下屏这一路实测没有生效。
- **BACK 没被吞掉**：单次 `input keyevent 4` 后 display 0 的 `mCurrentFocus` 从上屏 Paseo 变成 Launcher，即退回桌面；下屏 Presentation 窗口仍在（数量 1，画面仍是诊断页 `Q4-bottom-app-in-background.png`）：`Q4-back-key.txt`。规格要求"B 和 BACK 不会关掉下屏，也不会退回桌面"。
- **第一个 ACTION_DOWN 丢日志**：每个进程里，焦点建立后第一个注入键只记录了 `action=up`（14 键那段 DPAD_UP 只有 up 行；R1–R3 的 e 段 DPAD_DOWN 只有 up 行）。JS 侧因此会看到"只抬手、没按下"的半程事件。
- 无法验证的附带项：规格 T1 第 5 条要求点下屏"弹层测试"验证 Portal。截图里**没有找到这个按钮**（见第 5 节布局问题），未测。

### Q5 生命周期 —— PARTIAL

| 场景                             | 结果                                                                                 | 证据                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 深色模式 `cmd uimode night yes`  | 下屏正常变深色、计数器保留（2）、无重挂载、`live=1`、上屏也变深色                    | `Q5-night-yes-bottom.png`、`Q5-night-yes-top.png`、`Q5-night-yes-log.txt`        |
| 切回 `night no`                  | 同上，日志里 `surface`/`keys installed` 行为空（无重建）                             | `Q5-night-no-bottom.png`、`Q5-night-no-top.png`、`Q5-night-no-log.txt`（空文件） |
| HOME → 重新进入 ×5               | 每次都是同一个 pid、无重挂载、无崩溃；下屏每次都正常、计数保留（2）                  | `Q5-home-cycle.txt`、`Q5-home-1..5-bottom.png`                                   |
| `am force-stop` 后冷启动         | 下屏重建 1 个 Surface（`id=1 live=1`）、页面正常、计数器重置为 0（新进程，符合预期） | `Q5-coldstart.txt`、`Q5-coldstart-bottom.png`                                    |
| 关下屏 / 开下屏 / 合盖 10 秒再开 | **未测**（任务卡未列，设备侧需要物理开关或合盖）                                     | —                                                                                |

补充：改深色模式时上屏 Activity **没有重建**（日志里没有新的 `keys installed screen=top`，pid 不变），所以规格说的"上屏 Activity 重建（旋转或改深色模式）"这一条实际上没被触发；"重建后下屏能恢复"未验证。

### 隔离（包名共存）

`adb shell pm list packages | findstr paseo` 同时返回 `sh.paseo` 和 `sh.paseo.debug`，未卸载官方版：`Q6-packages.txt`。

## 4. 第 4 步三轮原始记录表（屏幕常亮固定后）

| 项                                 | 第 1 轮（pid 13612）                                    | 第 2 轮（pid 14396） | 第 3 轮（pid 15018） |
| ---------------------------------- | ------------------------------------------------------- | -------------------- | -------------------- |
| 基线：上屏 Activity `fl=`          | 无 `NOT_FOCUSABLE`                                      | 无 `NOT_FOCUSABLE`   | 无 `NOT_FOCUSABLE`   |
| a. 点下屏输入框后 `mShowRequested` | false                                                   | false                | false                |
| a. 点后 `mTopFocusedDisplayId`     | 0                                                       | 0                    | 0                    |
| a. display 0 `mCurrentFocus`       | **null**                                                | **null**             | **null**             |
| a. display 4 `mCurrentFocus`       | PoC Presentation                                        | PoC Presentation     | PoC Presentation     |
| a. 上屏 Activity `fl=`             | **含 NOT_FOCUSABLE**                                    | **含 NOT_FOCUSABLE** | **含 NOT_FOCUSABLE** |
| b. 输入态注入 BUTTON_A             | 无日志，进程存活                                        | 无日志，进程存活     | 无日志，进程存活     |
| c. 点发送后                        | 两块屏都变成 ANR 对话框                                 | ANR 对话框           | ANR 对话框           |
| d. 发送后注入 DPAD_DOWN+A          | 无日志；进程被杀（launcher 回前台）                     | 无日志；进程被杀     | 无日志；进程被杀     |
| e. 重启 + 点上屏空白后             | display 0 = PoC Activity，DPAD_DOWN/A 日志 `window=top` | 同左                 | 同左                 |
| 原始记录                           | `Q3-R1.txt`                                             | `Q3-R2.txt`          | `Q3-R3.txt`          |

三轮结论一致，可重复。

## 5. 与规格不一致的现象（清单）

1. **键盘不弹**：点下屏 `TextInput` 后 `mShowRequested=false`/`mInputShown=false`，IME 窗口始终在 `mDisplayId=0`，两块屏都看不到键盘。规格要求"键盘弹在下屏"。
2. **文字进不去**：`adb shell input text hello` 后下屏输入框仍是占位符（`Q3-early-text-hello-bottom.png`、`Q3-early-r1c-after-text.png`）。
3. **焦点没有还给上屏**：上屏 Activity 窗口被加上 `NOT_FOCUSABLE`，点发送或点上屏空白都不恢复，display 0 的 `mCurrentFocus` 一直是 `null`（`Q3-window-flags.txt`、`Q3-window-flags-after-top-tap.txt`、`Q3-R1~R3.txt`）。规格要求"失焦后 `mTopFocusedDisplayId` 回到 0，十字键再次作用于上屏"——`mTopFocusedDisplayId` 确实是 0，但它已经不代表能收键了，这是判据本身的盲区。
4. **Surface 反复挂载**：进入输入态后每 ~150 ms 卸载重建一次，单个进程累计 `mounted=12 / unmounted=input-mode 11`（`Q5-surface-churn.txt`）。`live` 始终 ≤1，但违反"不重复挂载"。
5. **下屏按键路由从未生效**：全程 40 条 key 行全是 `window=top`，`window=bottom` 出现 0 次；输入态下按键直接被吞掉并引发 ANR。
6. **输入态 → ANR → 进程被杀**：屏幕常亮下复现 5 次，原因固定为 `Input dispatching timed out (Application does not have a focused window)`（`Q3-anr-events-all.txt`）。这是本轮最严重的缺陷。
7. **BACK 未拦截**：一次 BACK 就把上屏退回桌面（`Q4-back-key.txt`），与 Q4 通过标准"B 和 BACK 不会……退回桌面"冲突。B 键本身是好的。
8. **第一个 ACTION_DOWN 丢失**：每个进程焦点建立后的第一个注入键只记录到 `action=up`（`Q4-14keys-window-top.txt` 里 DPAD_UP 只有 1 行；`Q3-R1~R3.txt` 的 e 段 DPAD_DOWN 只有 up）。
9. **下屏诊断页布局问题**：绿色计数卡片压住标题与 `displayId / 1240x1080px@ / onLayout` 那列文字；按键日志被输入栏裁断；页面里还有 `+12 -3` 这种没有含义标签的调试文本（见任意 `Q2-bottom-*.png`）。规格里的"弹层测试"按钮在截图中找不到，因此 Portal 方案未验证。
10. **日志字段**：`device=Virtual`（注入源决定），`displays reason=... state=on/off` 与屏幕实际状态一致；这两条不算缺陷，只是记录口径。

## 6. 未测 / 无法测

- 物理手柄按键的真实 `deviceName`、`source=gamepad`：本轮全部用 `adb input keyevent`（`device=Virtual`）注入，键盘源不是手柄源。
- 关下屏 / 开下屏 / 合盖 10 秒再开（需要设备物理操作）。
- 上屏与 daemon 的真实对话、双屏同时使用 5 分钟的交互流畅度（设备未连 daemon）。
- Portal 弹层测试（页面里没找到该按钮）。
- 中文输入（键盘根本没弹，无输入法师可测）。

## 7. 环境恢复与清理

- `stay_on_while_plugged_in` 已从 7 恢复为原值 `0`；`cmd uimode night` 已恢复为原始 `no`；`screen_off_timeout` 未改动（60000）。原始值记录在 `env-note.txt`。
- 没有卸载 `sh.paseo`，也没有改动任何代码或构建产物。
- 下屏上那个第三方模拟器 Activity 是测试前就在运行的，本报告没动它（仅记录它会占 display 4 焦点）。
- 屏幕常亮是通过系统设置临时打开的，验收结束已关闭。

## 8. 证据文件索引

| 文件                                                                                  | 内容                                                          |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `logcat.txt`                                                                          | 全程 `adb logcat -v time -s PaseoDual:*`，713 行              |
| `apk-sha256.txt`                                                                      | 下载 APK 的 sha256                                            |
| `Q1-5min-{start,end}-{top,bottom}.png`                                                | 5 分钟稳定性测试前后两屏截图                                  |
| `Q2-*.png`                                                                            | 计数共享的 4 张截图                                           |
| `Q3-R1.txt` `Q3-R2.txt` `Q3-R3.txt`                                                   | 第 4 步三轮权威原始记录（表格来源）                           |
| `Q3-early-*`                                                                          | 修正屏幕休眠前的早期记录与截图（与 R1–R3 结论一致，作为补充） |
| `Q3-invalid-r3/r4-screen-asleep.txt`                                                  | 被熄屏污染、不作为结论的两轮                                  |
| `Q3-window-flags.txt` `Q3-window-flags-after-top-tap.txt` `Q3-paseo-window-flags.txt` | 输入态 / 退出输入态后上屏窗口 `fl=`                           |
| `Q3-surface-churn.txt`                                                                | Surface 反复挂载统计与原文                                    |
| `Q3-anr-events-all.txt` `Q3-r0-anr*.txt` `diag-app-died-*.txt`                        | ANR / 进程被杀证据                                            |
| `Q4-14keys-window-top.txt` `Q4-step3-notes.txt`                                       | 14 键注入、B 键、下屏点按后的按键记录                         |
| `Q4-back-key.txt`                                                                     | BACK 退回桌面的前后焦点                                       |
| `Q4-bottom-after-B.png` `Q4-bottom-app-in-background.png`                             | B 之后 / 退到后台时下屏仍在                                   |
| `Q5-night-*` `Q5-home-*` `Q5-coldstart*` `Q5-home-cycle.txt`                          | 生命周期各组证据                                              |
| `Q6-packages.txt`                                                                     | 两个包名共存                                                  |
| `env-note.txt`                                                                        | 改动前的设备设置原值                                          |
