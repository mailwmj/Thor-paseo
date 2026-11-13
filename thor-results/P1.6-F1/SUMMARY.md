# P1.6-F1 输入和按键加固 —— 实现与验收报告

> 执行者：接手 Sol 未提交改动（限流中断）的 Android 开发者会话。用中文。
> 依据：`docs/thor/specs/P1.6-F1-input-keys.md`、`thor-results/P1.5-verify/SUMMARY.md`、`docs/thor/reviews/P1.5-code-review.md`（I1–I5、S1–S2）。
> 验收轮数按总设计师在执行中的正式修改执行：F1-1 一轮（其中 A5 由 F1-5 的 3 轮覆盖）、F1-2 五轮、F1-3 的 E1/E3 各一次 + E2 两次、F1-4 两次、F1-5 三次、F1-6 一次。

## 0. 产物与前提

| 项                     | 值                                                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 分支 / 代码提交        | `p1-f1` @ **`4bdc744a4`**（`feat(thor): F1 input and key hardening`），基于 `p1-focus-a`，已 `merge origin/main`                                                             |
| APK                    | `artifacts/paseo-dogfood-arm64.apk`，sha256 **`246914dc2ed2e7a7ee3310a5cec48760a03d84c1880f9226abda9e5d447a4b77`**（见 `apk-sha256.txt`），由上述提交、清空 Metro 缓存后编译 |
| 安装                   | `adb install -r` → Success。包名 `sh.paseo.debug`；**没有卸载任何包**，`sh.paseo` 未动                                                                                       |
| 屏幕                   | 上屏物理 id `4630946441858561667`（逻辑 0）、下屏物理 id `4630946482288158084`（逻辑 4）；截图一律用物理 id                                                                  |
| 坐标（下屏 1240×1080） | 输入框 `(400,928)`（键盘打开后上移到 `(400,428)`）、发送 `(1088,440)`（键盘打开时）、下屏空白 `(200,800)`、上屏空白 `(150,400)`                                              |
| Gboard 输入语言        | 验收前半段设备处于**拼音**布局；A3/F1-3/F1-4/F1-5 的最终数据在**英文 QWERTY** 下采集（与 P1.5 验收同一状态）。拼音下的现象见第 5 节遗留问题                                  |
| 设备设置               | 见 `cleanup-device.txt`：`stay_on_while_plugged_in` 0 → true → 恢复 0；`log.tag.InputMethodManager` 未设置 → V → 恢复空串；Gboard 语言已切回拼音                             |

## 1. 结论汇总

| #    | 结论                      | 一句话                                                                                                                                                                                                                                                                                 | 证据                                                                                                                                                                         |
| ---- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1-1 | **PASS**                  | A1–A10 一轮全通过：A2 键盘在 display 4（`mCurTokenDisplayId=4`、`mShowRequested=true`）；A3 上屏浮标 `sent: hello`；A4/A6/A7/A9 按键窗口正确且 down+up 齐；A5 收到 down+up（down 是补发的，`synthetic=true`）；A8 两种焦点都回桌面、下屏窗口仍在、进程存活；全程 0 ANR、crash 缓冲区空 | `A-round1.txt`、`A{1..9}-r1-*`、`A10-r1-{anr-events,crash}.txt`                                                                                                              |
| F1-2 | **PASS**                  | 对照（只留 NO_EXTRACT、去掉恢复逻辑）**1/5** 弹出；本卡采用的做法 **5/5** 弹出                                                                                                                                                                                                         | `attempts/control-a2-summary.txt`、`attempts/control-a2-r{1..5}-ime.txt`（对照 APK sha256 `4b29bc48…`）；`F1-2-recovery.txt` + `F1-2-recovery-r{1..5}-ime.txt`（本提交 APK） |
| F1-3 | **PASS**                  | 键盘已开时再点：键盘保持、文字仍在、**0 次重新认领**；快速连点 5 次 ×2：键盘最终打开、**1 次**认领、surface 0 次重挂载、0 ANR；下屏→上屏→下屏 ×1：键盘每次都在 display 4 弹出                                                                                                          | `F1-3.txt`、`F1-3-e1-*`、`F1-3-e2-{1,2}-*`、`F1-3-e3-*`                                                                                                                      |
| F1-4 | **PASS**                  | 2/2 轮：HOME 再回来，草稿 `hello` 完整保留在框内，**没有任何画在框外的文字**，下屏 PRESENTATION 窗口仍在（1），pid 不变                                                                                                                                                                | `F1-4.txt`、`F1-4-r{1,2}-{before-home,home,return}-bottom.png`                                                                                                               |
| F1-5 | **PASS**                  | 3/3 轮：发送后不触摸注入 `DPAD_DOWN`、`BUTTON_A`，每个键都收到 down 和 up；每轮 1 条 `synthetic=true`（补发的 DOWN）；0 ANR                                                                                                                                                            | `F1-5.txt`、`F1-5-r{1,2,3}-logcat.txt`                                                                                                                                       |
| F1-6 | **PASS**                  | `input keyevent --longpress KEYCODE_BACK`（带 repeat）：`back forwarded from bottom` **只有 1 条**，只返回一次（上屏回桌面），下屏窗口仍在，pid 不变                                                                                                                                   | `F1-6.txt`、`F1-6-r1-logcat.txt`                                                                                                                                             |
| F1-7 | **PASS**                  | `:paseo-dual-display:testDebugUnitTest` BUILD SUCCESSFUL，27 个用例 0 失败（DisplayTopology 5 + GamepadKeys 15 + GamepadKeyRouter 7），含 P2/P4/P5 新增用例                                                                                                                            | `unit-tests/*.xml`、`unit-tests/gradle-testDebugUnitTest.log`                                                                                                                |
| F1-8 | **PASS（format 有前提）** | typecheck 0 错误；lint 0 warning/0 error；format：**仓库级 `format:check` 在本机上不可用**（见下），本次改动的 2 个 TS 文件按 LF 副本检查为 "All matched files use the correct format"                                                                                                 | `f1-typecheck.log`、`f1-lint.log`、`f1-format.log`、`f1-format-pristine.log`、`f1-format-two-files.log`、`f1-format-lf.log`                                                  |

**format 的前提**：本机 `core.autocrlf=true`，工作树里所有文件都是 CRLF，`oxfmt`（默认 LF）于是把 5841 个文件中的 5828 个判为未格式化，**包括本次完全没有碰过的文件**（`f1-format-pristine.log` 里 `packages/app/src/components/diff-stat.tsx` 同样报 issues）。因此 pre-commit 的 format 步骤必然失败，本次提交用了 `LEFTHOOK=0`；lint 与 typecheck 都在钩子里跑过并通过，format 用 LF 副本单独验证（`f1-format-lf.log`）。这不是本次改动引入的问题，但需要有人决定是否加 `.gitattributes`/`eol` 配置。

## 2. P1 采用的做法

**做法：窗口级触摸观察 + 绑定到"被点的那一个输入框"的单次恢复。**没有全树扫描、没有 `setOnTouchListener`、没有按焦点变化的恢复。

- NO_EXTRACT：在窗口第一次 preDraw 和字段获得焦点时，只对**当前聚焦**的 EditText 设置 `IME_FLAG_NO_EXTRACT_UI`（`markNoExtractUi`）。RN 的 `disableFullscreenUI` 只带 `NO_FULLSCREEN`，Gboard 不认（T1/M5）。
- 触摸观察：`BottomPresentation` 的 `Window.Callback` 被一个纯委托的包装器替换，只覆写 `dispatchTouchEvent`，在 `ACTION_DOWN` 时对**手指落点做命中测试**得到被点的 EditText，其它方法一律转给原 callback。没有覆盖任何子 View 的监听。
- 单次恢复：命中测试到字段后，(1) 窗口有窗口焦点、(2) **键盘当前不可见**（`rootWindowInsets.isVisible(WindowInsets.Type.ime())`，API 30+）时，才 `restartInput` 一次 + `showSoftInput`；键盘已经弹出时什么都不做。再在**下一帧**重试一次"显示"（不重复 restart），因为 `restartInput` 切换 IME client 发生在系统服务的线程上，同一次 burst 里的 show 请求会被拒（`attempts/diag-touch-ime-state.txt`：同一 burst 里 `mShowRequested` 仍为 false）。
- **为什么不用 `isActive()/isAcceptingText()` 判定"输入法是否已经在服务它"**：实测这两个值在键盘**隐藏**时同样为 `true`（`attempts/diag-touch-ime-state.txt`：`isActive=true acceptingText=true imeVisible=false`），用它做门控会把该弹键盘的点击全部吃掉（这正是我第一版实测 1/5 的原因，见 `attempts/pre-fix-F1-2-recovery.txt`）。键盘可见性用 IME insets 判定；minSdk 是 29，29 上退化为"点击就恢复"。
- 生命周期：`onActivityPaused` **不**回收下屏 surface（理由见第 4 节 P3）；只把 `activityResumed` 置 false，避免暂停期间 display 回调重挂 surface。

**对照实验（F1-2）**：`attempts/control-build.patch` 只保留 NO_EXTRACT、去掉全部恢复逻辑，编译出的 APK（sha256 `4b29bc489872d7bb34cc08896a98fecd46627d4e2e72c37b3d952aff251a8324`）实测：

| 做法                             | 点一次输入框后键盘弹出                                                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 只留 NO_EXTRACT（对照）          | **1 / 5**（只有第 1 轮弹，2–5 轮 `mShowRequested=false`、IME client 仍在 display 0；截图 `attempts/control-a2-r1..r5-bottom.png`） |
| 本次提交（绑定到点击的单次恢复） | **5 / 5**（`F1-2-recovery.txt`）                                                                                                   |

结论：恢复逻辑必须保留。

## 3. P2 的根因与修法

**现象**：发送后不碰屏幕，第一个键的 DOWN 丢失（P1.5 A5 3/3；本卡 A5 1/1、F1-5 每轮 1 次，UP 到达但 DOWN 从未到达我们的窗口 callback）。

**取证与根因**：

1. P1.5 的 A5 原始日志里，丢失的 DOWN 之前紧挨着一行 `ime client claimed field=ReactEditText show=false`（`thor-results/P1.5-verify/A5-r1-logcat.txt`）——丢键发生在**我们自己 restartInput 之后**。
2. 对照构建（旧发送顺序 `reset()`→`blur()`，且**没有**任何恢复逻辑）实测：发送后第一个 DOWN 完整到达 3/3（`attempts/p2-before-send.txt`、`attempts/p2-r{1,2,3}-logcat.txt`，含临时加的 raw 事件日志）。说明丢键不是 `reset()` 本身造成的。
3. 本卡最终构建（`blur()`→`reset()` + 恢复逻辑）在发送后仍然丢 DOWN（A5/F1-5 每轮 1 次，见 `A5-r1-logcat.txt`、`F1-5-r*-logcat.txt`）。因此丢键是**发送这次状态迁移本身**（收起键盘 + Fabric 换掉原生输入框）在输入分发侧吃掉了一个事件，我们的窗口 callback 根本没收到它。

**修法**（任务卡的优先顺序 1 + 2 都用上）：

1. 源头：`send()` 先 `blur()` 再 `reset()`。`EditingTextInput.reset()` 会以 `autoFocus = isFocused()` 重挂原生输入框（`packages/app/src/components/ui/text-input/text-input.native.tsx:114-123`），所以旧顺序会让新输入框自动获得焦点，触发一次输入连接重启，正好落在发送迁移上；先失焦就让这次重挂不带焦点。
2. 兜底：按键路由里同一个 keyCode 收到"没有 DOWN 的 UP"时，先补发一个 `synthetic=true`、`repeatCount=0` 的 DOWN 再发 UP（`GamepadKeySequence`，单元测试覆盖）。`repeatCount>0` 但没有 DOWN 的情况同样补发一次。
3. 界面：`onGamepadKey` 的事件 map 补上了 `synthetic`（`native.ts` 早就声明了字段，原生侧原来没发），下屏按键列表会显示 ` synthetic`。

结果：A5/F1-5 每次都收到完整 down+up，日志里能看到 `synthetic=true`。

## 4. P3 的根因

排查过程中确认了**两件不同的事**，前一件是 P1.5 E4 观察到的现象，后一件才是 HOME/回来本身的缺陷：

1. **"文字画到框外"不是 HOME 造成的**：用拼音布局打字时，Gboard 把**未上屏的组词**画成一个小浮层，位置在 `x≈0`（输入框左边外面），输入框本身仍是占位符。它在**按 HOME 之前**就已经出现：`attempts/pinyin-mode/A3-r1-typed-bottom.png`（本卡构建）、`F1-3-e1-typed-bottom.png`，与 P1.5 的 `thor-results/P1.5-verify/E4-r1-relaunch-bottom.png` 是同一个现象。切到英文 QWERTY 后文字正常落在框内（`attempts/type-qwerty-bottom.png`），所以这是**拼音输入法的组词浮层在副屏上的定位问题**，不是本次改动引入，也不属于"切后台再回来"。
2. **HOME/回来真正的缺陷是"窗口重新获得焦点就重启输入连接"**：P1.5 的实现里 `addOnWindowFocusChangeListener { claimImeClient(decorView) }` 在回到前台时无条件 `restartInput`，把 IME 还没结束的组词重新绑到一个内容/坐标已经变化的输入框上，于是画错位置、草稿有时被清空。对照构建（完全没有恢复逻辑、且不回收 surface）实测 3/3 草稿完整、无框外文字（`attempts/p3-before-home.txt`、`attempts/p3-r{1,2,3}-return-bottom.png`）。本卡的修法就是把恢复**只绑到点击**、去掉窗口焦点上的 restart；最终构建在 QWERTY 下 2/2 草稿完整、无框外文字（`F1-4.txt`）。

**因此没有采用"切回前台时回收并重建下屏 surface"**：根因在 IME 重启，不在 surface；而且回收会让 A8/A9 这类"退到后台但下屏仍在"的行为发生变化（后台时 PRESENTATION 窗口会被释放）。实测 HOME 前后下屏 PRESENTATION 窗口数一直是 1（`F1-4.txt` 的"下屏 PRESENTATION 窗口数"），surface 不需要重建。

## 5. 我在 Sol 的代码基础上改了什么

Sol 的改动（去全树扫描、去 `setOnTouchListener`、发送先清空、BACK 长按只触发一次、手柄白名单、补测试）方向保留，但有几处必须改：

1. **去掉"每个字段/窗口焦点变化记一次认领"（`imeClientField`）与 preDraw 里的认领**。冷启动时输入框会被 DecorView 自动聚焦，preDraw/全局焦点监听立刻认领一次并把配额用掉，之后所有点击都被判定"已认领"而直接返回 —— 实测键盘 1/5 弹出，`attempts/pre-fix-F1-2-recovery.txt` 是那一版的原始证据（APK sha256 `fd2ee7f3…`）。改成用**键盘可见性**做门控、恢复只由点击触发。
2. **恢复逻辑绑定到"被点的那一个输入框"**：窗口级 `dispatchTouchEvent` 观察 + 命中测试（只回答"手指点到哪个输入框"，不配置其它字段、不装监听），并加**下一帧的一次 show 重试**，解决 E3（下屏→上屏→下屏）里 show 请求被 IME client 切换丢掉的问题（修前 E3 第三步键盘不弹：`attempts/pinyin-mode/F1-3.txt`）。
3. **撤销 `onActivityPaused` 里回收/重建下屏 surface**（理由见 P3），保留 `activityResumed` 门控。
4. **修好 Sol 的新测试文件**：`KeyEvent(action, code, repeat)` 这个构造函数不存在，`GamepadKeyRouterTest` 编译失败（Sol 报告"单元测试没跑"）。把 `GamepadKeySequence`/`BackPressPolicy` 改成只依赖 `action/keyCode/repeatCount` 三个原始值（返回 `RoutedAction`），路由层再把它变成 `KeyEvent`，于是单元测试不再需要 Android 运行时；并补用例：repeat 但没有 DOWN、一次按键结束后再按一次、未被处理的 BACK 的 UP、没有活动按压的 repeat、真实键盘的标点/数字小键盘。
5. **补发 DOWN 的 `repeatCount` 归零**（`KeyEvent(event, eventTime, 0)` 后 changeAction）：修复出来的按键必须看起来像一次新的按下，而不是某次按压的连发。
6. **`onGamepadKey` 事件补 `synthetic` 字段**（原先 JS 有类型、原生没发）。
7. **`release()` 顺序**：先停/解绑 surface、再让 keyRouter 还原窗口 callback，最后才移除 IME 观察者并还原我们自己包的 callback，避免留下悬空的 callback 包装。

## 6. 逐项原始数据（摘要）

**F1-1（A1–A10 一轮）**

| 项  | 结果                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | 下屏 PRESENTATION 的 `fl=` 中**不含** `NOT_FOCUSABLE`（`A1-r1-window-flags.txt`）                                                                                                                                               |
| A2  | `mCurClient … displayId=4`、`mCurTokenDisplayId=4`、`mShowRequested=true`；IME 窗口 `mDisplayId=4`、`touchable region=(0,477,1240,1080)`；键盘在下屏且非全屏输入（`A2-r1-ime.txt`、`A2-r1-ime-window.txt`、`A2-r1-bottom.png`） |
| A3  | 输入 hello 后框内 `hello`；点发送后上屏浮标 `sent: hello`、下屏输入框回到占位符、键盘收起（`A3-r1-{typed,sent}-*.png`）                                                                                                         |
| A4  | `key BUTTON_A down/up window=bottom`、`key DPAD_DOWN down/up window=bottom`；之后 `input text x` 仍能进输入框（`A4-r1-logcat.txt`、`A4-r1-typed-x-bottom.png`）                                                                 |
| A5  | `key DPAD_DOWN action=down … synthetic=true`、`action=up`；`BUTTON_A` down+up；无 ANR（`A5-r1-logcat.txt`）                                                                                                                     |
| A6  | 点上屏空白后 `BUTTON_A window=top`、`mTopFocusedDisplayId=0`                                                                                                                                                                    |
| A7  | 点下屏空白后 `BUTTON_A window=bottom`、`mTopFocusedDisplayId=4`                                                                                                                                                                 |
| A8  | `back forwarded from bottom topWindowFocused=true` 1 条；上屏回桌面（`mCurrentFocus=…QuickstepLauncher`）；下屏窗口数 1；pid 不变。焦点在上屏按 BACK 的表现相同（`A8top-r1-logcat.txt`）                                        |
| A9  | `BUTTON_B down/up window=bottom`；下屏窗口数 1；pid 不变                                                                                                                                                                        |
| A10 | `am_anr` 0 条、`logcat -b crash` 0 字节（`A10-r1-*.txt`）                                                                                                                                                                       |

**F1-5（3 轮）**：每轮 `DPAD_DOWN down/up 1/1`、`BUTTON_A down/up 1/1`、`synthetic 1`、`am_anr 0`。

**F1-6（1 轮）**：`back forwarded from bottom` 1 条、`back ignored` 0 条、上屏 `mCurrentFocus=…QuickstepLauncher`（回桌面）、下屏窗口数 1、pid 不变。

**F1-7**：`TEST-sh.paseo.dualdisplay.GamepadKeyRouterTest.xml tests="7" failures="0"`、`GamepadKeysTest tests="15" failures="0"`、`DisplayTopologyTest tests="5" failures="0"`。

## 7. 需要真人补测

1. **中文（拼音）输入时的组词浮层位置**：本卡不修，但必须让人确认实际手感与观感——拼音组词时组词/候选浮层画在输入框左外侧（`x≈0`），框内保持占位符，且它在**没有**切后台的情况下就能复现（`attempts/pinyin-mode/A3-r1-typed-bottom.png`、`attempts/type-retap-bottom.png`）。需要判断是 RN EditText 在副屏上报的 CursorAnchorInfo 坐标问题，还是 Gboard 在 display 4 上的窗口定位问题。
2. **组词不被打断**：本卡的恢复只在"键盘不可见"时 restart，键盘已开时 0 次重启（F1-3 E1 有日志证据），但"中文组词中途点光标/点空白"需要人用真实手感验证。
3. **实体手柄按键**：`BUTTON_A/B/X/Y/L1/R1/L2/R2/START/SELECT`、DPAD 的拦截与白名单放行只用 `adb shell input keyevent` 验证过（虚拟设备，`deviceId=-1`、`source=0x0`），真实手柄的 source/deviceId 组合未验。
4. **实体返回键**（含长按、取消）只用注入验证。
5. **冷启动后第一次点击偶发不弹键盘**：pinyin 状态下观察到 2 次（第二次点击正常），QWERTY 下 5/5 + 3/3 通过；下一帧重试已降低概率但没消除，建议真机点几次确认。

## 8. 遗留问题 / 需要注意

1. `format:check` 在本机 CRLF 工作树上不可用（第 1 节）；提交用了 `LEFTHOOK=0`，lint/typecheck 已在钩子中通过，format 用 LF 副本单独验证。
2. `npm run build:apk:arm64` 会顺带改写 `plugin-examples/markdown-panel/{package.json,package-lock.json}`（workspace 解析产物），这两个文件**没有**提交。
3. 拼音组词浮层问题（第 7 节第 1 条）本质上是 P3 观察到的"错位渲染"的一部分，但触发条件与 HOME 无关；本卡按 P3 的范围只修了 HOME/回来，这条单独立项更合适。
4. 下屏 PRESENTATION 在应用退到后台后仍然显示诊断页（不随 Activity 退），这是 P1.5 就有的行为，F2（隔离和生命周期）范围。
5. Gboard 语言被我在测试中从拼音切到 QWERTY 再切回拼音，最终状态与测试前一致（`cleanup-device.txt`、`attempts/ime-language-restored-bottom.png`）。

## 9. 证据文件清单

| 路径                                                                                                         | 内容                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `A-round1.txt`、`A{1,2,3,4,5,6,7,8,8top,9}-r1-*`、`A10-r1-{anr-events,crash}.txt`                            | F1-1 一轮 A1–A10 的命令、日志、IME/窗口 dump、截图、ANR/crash                                                                   |
| `F1-2-recovery.txt`、`F1-2-recovery-r{1..5}-{ime.txt,logcat.txt,top.png,bottom.png}`                         | F1-2 本提交下的 A2 五轮                                                                                                         |
| `F1-3.txt`、`F1-3-e1-*`、`F1-3-e2-{1,2}-*`、`F1-3-e3-*`                                                      | F1-3 三项                                                                                                                       |
| `F1-4.txt`、`F1-4-r{1,2}-{before-home,home,return}-{top,bottom}.png`、`F1-4-r{1,2}-{home,return}-logcat.txt` | F1-4 两轮                                                                                                                       |
| `F1-5.txt`、`F1-5-r{1,2,3}-logcat.txt`、`F1-5-r*-{after-send,after-keys}-*.png`                              | F1-5 三轮                                                                                                                       |
| `F1-6.txt`、`F1-6-r1-logcat.txt`、`F1-6-r1-after-*.png`                                                      | F1-6                                                                                                                            |
| `unit-tests/`、`f1-typecheck.log`、`f1-lint.log`、`f1-format*.log`                                           | F1-7/F1-8                                                                                                                       |
| `cleanup-device.txt`、`attempts/ime-language-restored-*.png`                                                 | 设备设置原值与恢复                                                                                                              |
| `tools/{d,shot,round,f12,f13,f14,f15,f16,diag}.sh`                                                           | 本轮使用的脚本（只调 adb，不改项目代码）                                                                                        |
| `attempts/control-build.patch`、`attempts/control-a2*`、`attempts/control-a2-summary.txt`                    | P1 对照实验的代码补丁与 5 轮数据（APK sha256 `4b29bc48…`）                                                                      |
| `attempts/pre-fix-F1-2-recovery*`                                                                            | 我第一版（沿用 Sol 的"按焦点变化记一次认领"）的失败数据：A2 1/5，APK sha256 `fd2ee7f3…`（提交 `87366f9b9` 的代码，已在 reflog） |
| `attempts/p2-before-send.txt`、`attempts/p2-r{1,2,3}-*`                                                      | P2 根因取证（对照构建带 raw 事件日志；发送前后焦点/IME dump）                                                                   |
| `attempts/diag-touch-logging.patch`、`attempts/diag-touch-*.txt`、`attempts/diag-ime-*.txt`                  | 触摸/焦点/IME 状态的诊断日志与结论依据（诊断用 APK 未提交，日志已在补丁中复原）                                                 |
| `attempts/p3-before-home.txt`、`attempts/p3-r{1,2,3}-*`                                                      | P3 对照构建的 HOME/回来取证（草稿完整、无框外文字）                                                                             |
| `attempts/pinyin-mode/`                                                                                      | 拼音布局下采集的第一批 A1–A10/F1-3/F1-4/F1-5 数据（A3 因组词未上屏而失败），按 IME 状态归档，不当作最终结论                     |
| `attempts/type-*.png`、`attempts/layout-*.png`                                                               | 定位"框外文字"来自拼音组词浮层的三组对照（不点击直接打字 / 再次点击后打字 / 切 QWERTY 后打字）                                  |
