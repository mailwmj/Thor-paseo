# P1.5 方案 A 验收报告：下屏 Presentation 一直可以获得焦点

> 执行者：实现 + 自测的同一个会话（家里的 agent）。
> 规格：`docs/thor/specs/P1.5-focus-experiment.md`（commit `e400b2e9e`，在 `origin/main` 上；本分支基于 `origin/p1-poc`，所以规格文件不在工作区里，用 `git show origin/main:...` 读的）。
> 本报告所有验收证据都来自下面这一个 APK —— 它由本节写的那个提交编出来、装到 Thor 上测的。中途失败的三次尝试的证据已删除，只在第 6 节用文字记录。

## 0. 被测对象

| 项                     | 值                                                                                                                                                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 分支 / 提交            | `p1-focus-a` @ `6594bb405c91142ecf39a99a279e82008b92c53e`（`feat(thor): P1.5 always-focusable bottom presentation`）                                                                                                                                                                       |
| APK                    | `artifacts/paseo-dogfood-arm64.apk`                                                                                                                                                                                                                                                        |
| APK sha256             | `95266f1b6b0898d3b346a5ba7c29e7f1d01e947f21ae4ee0b235d71df92d377e`（`apk-sha256.txt`）                                                                                                                                                                                                     |
| 包名                   | `sh.paseo.debug`（`APP_VARIANT=development`），`versionName=0.15.3`                                                                                                                                                                                                                        |
| 编译开关               | `EXPO_PUBLIC_THOR_POC=1`；编译前删掉了 `/tmp/metro-cache` 和 `/tmp/metro-file-map-expo-*`                                                                                                                                                                                                  |
| 编译命令               | `mise exec -- npm run build:apk:arm64`（`APP_VARIANT`/`EXPO_PUBLIC_THOR_POC`/`GRADLE_OPTS`/`NODE_OPTIONS`/`CI` 按 BUILD.md 设置）。注意：本机 mise 同时注入 `ANDROID_SDK_ROOT` 与 `ANDROID_HOME` 且两者路径不同，Gradle 会直接报错，必须在 `mise exec` 之后再 `set ANDROID_SDK_ROOT=` 清掉 |
| 安装                   | `adb install -r`（没有卸载 `sh.paseo`；`pm list packages` 同时有 `sh.paseo` 和 `sh.paseo.debug`）                                                                                                                                                                                          |
| 编出来的代码和提交一致 | APK 的 `classes6.dex` 里能找到本次新增的日志字符串 `ime client claimed`；工作区在编译时除未跟踪的 `thor-results/P1.5/` 外没有改动                                                                                                                                                          |

## 1. 结论

**方案 A 成立。** A1–A11 全部通过，A2–A9 连做三轮结果一致：下屏 Presentation 从创建起就带 `FLAG_NOT_TOUCH_MODAL | FLAG_FULLSCREEN`（**没有 `FLAG_NOT_FOCUSABLE`**）、全程不切换焦点属性，键盘在下屏（display 4）弹出且不是全屏输入模式，打字进得去，手柄键在下屏窗口也能收到（`window=bottom`），BACK 交给上屏 Activity 处理且不关下屏，BUTTON_B 被路由吃掉、应用仍在前台，全程没有 ANR、没有崩溃。

有两处改动超出了规格“改动范围”的字面清单（都是为了满足 A2 的“不是全屏输入模式、输入框可见”），见第 4 节，**请总设计师裁决**。如果这两处不被接受，A2 就不成立，其余结论仍然成立。

## 2. 代码改动清单

| 文件                              | 改了什么，为什么                                                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `BottomPresentation.kt`           | 去掉 `focusable` 参数与 `FLAG_NOT_FOCUSABLE`；保留 `NOT_TOUCH_MODAL                                                                                                                                                         | FULLSCREEN`、immersive、`setCancelable(false)`（规格 1） |
| `BottomScreenHost.kt`             | 删掉 `focusable` 字段、`remount()`、`bottomWindow`（没有调用方了）；新增 `keepKeyboardInline()` / `markNoExtractUi()` / `claimImeClient()`（见第 4 节）                                                                     |
| `PaseoDualDisplayModule.kt`       | 删掉 `setBottomFocusable`、`showBottomIme`、`restoreTopFocus`、`reorderToFront`、`onFocusChanged` 事件（规格 2，整套输入模式机制）；新增 `dispatchBackToTop()`，BACK 落到下屏时转交上屏 `onBackPressedDispatcher`（规格 3） |
| `GamepadKeyRouter.kt`             | BACK 在下屏窗口：只有 `ACTION_DOWN` 转发一次给上屏，DOWN/UP 都吃掉，`setCancelable(false)` 保证下屏不关；上屏窗口的 BACK 原样交给 Activity                                                                                  |
| `GamepadKeys.kt`                  | 先排除 `KEYCODE_BACK` 和文字键（字母、数字、退格、前向删除、回车、小键盘回车、空格）；DPAD 只在来源含 GAMEPAD/JOYSTICK 或 `deviceId < 0` 时拦截；来源判断改成完整常量掩码（规格 4、审查 I1）                                |
| `GamepadKeysTest.kt`              | 17 项里 12 项是按键判定：修正原来把 `SOURCE_JOYSTICK` 的 ENTER 当“该吃掉”的错误预期，补 BACK（手柄来源、adb 注入）、各类文字键、DPAD 来源边界（真实键盘、`SOURCE_DPAD`、手柄来源、adb）、组合掩码用例                       |
| `native.ts` / `native.android.ts` | 删掉 `setBottomFocusable`、`subscribeFocus`、`FocusState`                                                                                                                                                                   |
| `bottom-screen-root.tsx`          | 删掉 `beginEditing`/`endEditing` 和 `requestAnimationFrame` + `setTimeout` 重试；输入框就是普通 `TextInput`，点了就聚焦；`send` 只保留清空和 blur                                                                           |

自查：`npm run typecheck --workspace=@getpaseo/app` 通过；`npm run lint -- <3 个改动文件>` 0 warning 0 error；`npm run format:files -- <3 个改动文件>` 无改动。

## 3. 验收结果（A1–A11）

三轮（R1/R2/R3）都从 `am force-stop` + 冷启动开始，每一步都先 `adb logcat -c`。

| #   | 通过标准                                                                                                | 实测                                                                                                                                                                                                                    | 结果                                               |
| --- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| A1  | 下屏显示诊断页；PRESENTATION 窗口 flags 里没有 `NOT_FOCUSABLE`                                          | `ty=PRESENTATION`、`mDisplayId=4`、`fl=NOT_TOUCH_MODAL LAYOUT_IN_SCREEN FULLSCREEN …`，块里没有 `NOT_FOCUSABLE`；下屏截图是诊断页；日志 `surface mounted id=1 live=1 displayId=4`                                       | **PASS**                                           |
| A2  | `dumpsys input_method` 显示 IME 在 display 4、`mShowRequested=true`；截图键盘在下屏、非全屏、输入框可见 | `mCurClient=… displayId=4`、`mCurTokenDisplayId=4`、`mShowRequested=true mInputShown=true`、`mExtractViewHidden=true`；截图为下屏底部键盘 + 上方应用内容（输入框和“发送”可见）                                          | **PASS**（三轮）                                   |
| A3  | 上屏浮标显示 hello；输入框清空                                                                          | `input text hello` 后输入框显示 `hello`（`R*-A3-bottom-typed.png`）；点“发送”后上屏浮标 `PoC 0 / sent: hello`，下屏输入框回到占位符                                                                                     | **PASS**（三轮）                                   |
| A4  | 日志有 BUTTON_A、DPAD_DOWN 且 `window=bottom`；文字没被吃掉                                             | 6 条 `window=bottom`（A 键 down/up + 两次 DPAD_DOWN 的 down/up）；随后 `input text x` 进到输入框                                                                                                                        | **PASS**（三轮）                                   |
| A5  | 发送后不触摸，注入 DPAD_DOWN、BUTTON_A：日志收到且无 ANR                                                | `DPAD_DOWN action=up window=bottom`、`BUTTON_A action=down/up window=bottom`；`logcat -b events` 里 10:00 之后没有 `am_anr`（只有 08:05–08:08 旧 P1 版本的 5 条记录）                                                   | **PASS**（三轮）                                   |
| A6  | 点上屏空白再按 BUTTON_A：`window=top`、`FocusedDisplayId=0`                                             | `FocusedDisplayId: 0`，4 条 `key … window=top`，0 条 bottom                                                                                                                                                             | **PASS**（三轮）                                   |
| A7  | 点下屏空白再按 BUTTON_A：收到且 `window=bottom`                                                         | `FocusedDisplayId: 4`，4 条 `key … window=bottom`                                                                                                                                                                       | **PASS**（三轮）                                   |
| A8  | 焦点在下屏时按 BACK：下屏仍在；和焦点在上屏时 BACK 一致                                                 | 下屏 BACK：日志 `back forwarded from bottom` **只 1 条**，上屏 `mCurrentFocus` 变成 launcher、下屏 Presentation 仍在（窗口仍在，画面仍是诊断页）。对照：焦点在上屏按 BACK，日志没有 forwarded 行，结果同样回到 launcher | **PASS**（三轮，表现为“回到桌面”，两种焦点下一致） |
| A9  | 焦点在下屏时按 BUTTON_B：被路由、下屏仍在、应用仍在前台                                                 | `key BUTTON_B action=down/up window=bottom`；下屏窗口仍在；上屏 `mCurrentFocus` 是 Paseo Activity                                                                                                                       | **PASS**（三轮）                                   |
| A10 | A2–A9 重复 3 轮，结论一致，无 ANR/崩溃                                                                  | 三轮逐项一致（见上）；每轮 `logcat -b crash -d` 为**空文件**；`pidof sh.paseo.debug` 三轮都是同一个进程（R1 11119 / R2 11951 / R3 12775，轮内不变）                                                                     | **PASS**                                           |
| A11 | `:paseo-dual-display:testDebugUnitTest` 全过，含新增 BACK、文字键、DPAD 来源用例                        | 17 项（`DisplayTopologyTest` 5 + `GamepadKeysTest` 12），failures=0 errors=0；最终提交上用 `--rerun-tasks` 重跑仍是 `BUILD SUCCESSFUL`                                                                                  | **PASS**                                           |

判定（照规格第 5 节）：A1–A10 全部通过 → **方案 A 成立，P2 的输入设计以它为准**。

## 4. 超出规格字面改动范围的两处，需要裁决

A2 的两条“键盘在下屏”和“不是全屏输入模式”在纯规格改动下**只有前一条成立**：第一次测试时键盘在下屏弹出了，但 Gboard 进入了全屏提取模式（`mExtractViewHidden=false`，下屏整屏被 Gboard 的编辑区占满，应用自己的输入框不可见），而且之后点输入框时系统直接把请求丢掉。为把 A2 真正做通，加了两处原生代码，都在 `BottomScreenHost.kt`：

**（1）`IME_FLAG_NO_EXTRACT_UI`（`markNoExtractUi`）。**
RN 的 `disableFullscreenUI` 只设 `IME_FLAG_NO_FULLSCREEN`，Gboard 不看这个标志。实测 `dumpsys input_method`：只有 `imeOptions=0x2000006` 时 `mExtractViewHidden=false`（全屏提取）；加上 `0x10000000`（`imeOptions=0x12000006`）后 `mExtractViewHidden=true`。P1 的 M5 版本里同一台设备的 `T1/M5/ime.txt` 就是 `0x12000006` + `mExtractViewHidden=true`，可以对照。标志在 `addOnPreDrawListener`（首个可编辑控件出现时）和失焦→聚焦时补，发生在任何点击之前。

**（2）点击输入框时认领 IME client（`claimImeClient`）。**
下屏窗口和上屏 Activity 是两个 IME client，`InputMethodManagerService` 只接受**当前 client** 的 `showSoftInput`。下屏的 `EditText` 在窗口获得焦点时就被系统自动聚焦了，之后再点它不会重新 `startInput`，于是请求被丢：logcat 里能看到
`D/InputMethodManager: showSoftInput() view=ReactEditText{…}` 紧跟
`W/InputMethodManagerService: Ignoring showSoftInput of uid 10128 : com.android.internal.view.IInputMethodClient$Stub$Proxy@…`。
现在的做法是在 `EditText` 上装一个 `OnTouchListener`（返回 `false`，不改变事件流），`ACTION_DOWN` 时同步 `restartInput` + `showSoftInput`，让这个窗口成为 IME 的 client、并把键盘请求发出去。`decorView` 的 `OnWindowFocusChange` / `OnGlobalFocusChange` 里也会在“窗口有焦点 + 文本框有焦点”时认领一次，覆盖启动时那次自动聚焦。

**风险与代价（未被卡片要求，也无法在本轮验证）：**

- 每次点下屏输入框都会 `restartInput`，理论上会打断正在进行的 composing（中文拼音候选）。本轮只测了英文注入，**中文 composing 需要真人补测**（本来也在“需要真人”清单里）。
- 这两处属于“IME 协调”，和规格“删掉所有延迟的焦点和 IME 任务”的意图有张力；但它们没有延迟、没有定时器、不重建窗口、不切换焦点属性、不动上屏窗口的 flags，和 P1 被否掉的那套机制（重建窗口 + 上屏 NOT_FOCUSABLE + 400ms/300ms 延迟 + `startActivity` 拉回前台）不是一类东西。
- 如果总设计师认为不该有这两处，那么删掉它们后 A2 的实测结果是：键盘在下屏弹出、`mShowRequested=true`、`mExtractViewHidden=false`（全屏提取），第一次点输入框时键盘不弹（第二轮起偶发成功，取决于哪块窗口最后拿到 IME client）。

## 5. 环境与前提（影响结论解读）

- 上屏 displayId `0`（物理 id `…8561667`），下屏 displayId `4`（物理 id `…158084`）。截图一律用**物理** id（`screencap -d 4` 会得到 0 字节）。
- 规格里的 `mTopFocusedDisplayId` 在 Android 13 的 `dumpsys input` 里叫 **`FocusedDisplayId`**（`Input Dispatcher State` 段第一处；文件后面还有一段是上次 ANR 的历史快照，别读错）。
- 下屏（display 4）上仍有测试前就在运行的第三方模拟器 `com.antutu.ABenchMark`，未动它；我们的 Presentation 一直在它之上。
- 键盘在下屏弹出时窗口是 `adjust=pan`，整页会上移：输入框会跑到屏幕上方，点“发送”用的坐标是 (1087, 441)（未弹键盘时输入框 (400, 925)、发送 (1087, 922)）。
- 按键全部用 `adb shell input keyevent` 注入，日志里 `device=Virtual`；**实体手柄的真实 source/deviceId 未验证**。
- 已知系统怪癖（不是本次改动引入，T1 的 Q4 也记录过）：焦点变化后的**第一个** `ACTION_DOWN` 不会进 `dispatchKeyEvent`，只看到它的 `ACTION_UP`。三轮 A5 都复现（`DPAD_DOWN action=up` 后面才是完整的一对）。所以按键注入都做了两次，判定用的是“日志里收到该键”。
- 屏幕常亮：测试开始时 `svc power stayon true`，**结束已恢复**（`stay_on_while_plugged_in` 回到原值 `0`）。测试过程中临时打开过 `log.tag.InputMethodManager=VERBOSE` 取日志，结束时已设为 `INFO`（等于未设置时的默认行为；该属性重启后彻底消失）。
- 没有卸载 `sh.paseo`，没有改任何系统设置的其他项；测试结束时 `sh.paseo.debug` 仍在前台运行（就是被测应用本身）。

## 6. 中间过程（证据未保留，仅文字记录）

A2 一开始不通过，按“同一个问题 3 种思路”处理，一共试了三版，每版都重新提交、重编、从头测：

1. 只加 `IME_FLAG_NO_EXTRACT_UI`（在视图获得焦点时设）：全屏提取没了，但第一次点输入框系统丢请求（见第 4 节 (2) 的 logcat）。证据已删。
2. 再加“窗口获得焦点时 `restartInput` 认领 client”：手工按顺序测时通过（`mShowRequested=true`、`mExtractViewHidden=true`），但脚本化的三轮里 3/3 都不通过——启动时这次认领和上屏窗口的 `startInput` 谁后发生是竞态的。证据已删。
3. 最终版：认领条件改为“窗口有焦点 且 文本框有焦点”，并在点击输入框的 `ACTION_DOWN` 上同步认领 + `showSoftInput`。三轮 3/3 通过，即本报告的证据。

中途还删掉过一个只在下屏 BACK 的 DOWN/UP 上都转发的写法（会让一次按键产生两次返回），改成只转发 DOWN。

## 7. 需要真人补测 / 本轮没做的

1. **实体手柄**的真实 `source`（是否 `SOURCE_GAMEPAD`/`SOURCE_JOYSTICK`）和 `deviceId`：本轮全是 `input keyevent` 注入（`device=Virtual`、来源不是手柄）。按键判定现在依赖“来源含 GAMEPAD/JOYSTICK”或“`deviceId<0`”，需要用真手柄确认 ABXY/十字键/肩键仍然被路由。
2. **中文输入**：拼音 composing 是否被“点输入框时 restartInput”打断（第 4 节的风险）。
3. 下屏输入中的**关下屏 / 开下屏 / 合盖 10 秒**、输入中**退后台**：A2–A9 没覆盖；现在没有输入模式、没有上屏 flags 改动，理论上不再有 P1 的 B3 问题，但未实测。
4. **BACK 的口径**：本轮实测“焦点在下屏按 BACK = 回桌面”，与“焦点在上屏按 BACK”一致（规格 A8 允许这两种表现之一，要求两种一致）。规格正文的“应用内返回，还是回到桌面”需要总设计师确认这就是要的口径。
5. **Portal 弹层**：P1 的审查 I7 指出下屏没有 Portal 诊断入口，本轮没加（不在本卡范围），仍未验证。
6. 上屏与 daemon 的真实对话（设备未连 daemon）；本次只验证到上屏欢迎页 + PoC 浮标。
7. 第一个 `ACTION_DOWN` 丢失（第 5 节）：属于系统/焦点变化行为，本轮未修。

## 8. 证据文件索引

全部在 `thor-results/P1.5/`，`R{1,2,3}` 对应三轮，`A{1..11}` 对应验收项。

| 文件                                          | 内容                                                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `apk-sha256.txt`                              | 被测 APK 的 sha256                                                                                 |
| `R*-A1-logcat.txt`                            | 启动后的 PaseoDual 日志（`surface mounted id=1 live=1`）                                           |
| `R*-A1-window-windows.txt`                    | `dumpsys window windows`，含下屏 PRESENTATION 的 `fl=` 行（判 A1）                                 |
| `R*-A1-{top,bottom}.png`                      | 上下屏启动截图                                                                                     |
| `R*-A2-ime.txt`                               | `dumpsys input_method`（判 A2：`mShowRequested`、`mCurClient` 的 displayId、`mExtractViewHidden`） |
| `R*-A2-bottom-keyboard.png`                   | 下屏键盘截图（非全屏、输入框可见）                                                                 |
| `R*-A2-{logcat,focused-display,top}.png/.txt` | 该步日志、`FocusedDisplayId`、上屏截图                                                             |
| `R*-A3-bottom-typed.png`                      | 输入 `hello` 后的下屏                                                                              |
| `R*-A3-top-sent.png`                          | 上屏浮标 `sent: hello`                                                                             |
| `R*-A3-bottom-after-send.png`                 | 发送后的下屏（输入框已清空）                                                                       |
| `R*-A4-logcat.txt` / `R*-A4-bottom.png`       | 输入框聚焦时 A/DPAD 的 `window=bottom` 记录，页面上的按键日志，文字 `x` 进入输入框                 |
| `R*-A5-logcat.txt`                            | 发送后不触摸注入的 DPAD_DOWN / BUTTON_A                                                            |
| `R*-A5-events-full.txt`                       | `logcat -b events` 全量（里面 08:05–08:08 的 `am_anr` 是旧 P1 版本留下的，本轮没有新的）           |
| `R*-A6-*` / `R*-A7-*`                         | `window=top` / `window=bottom` 与 `FocusedDisplayId` 0 / 4                                         |
| `R*-A8-*`                                     | 下屏 BACK（`back forwarded from bottom` 1 条、下屏窗口仍在、上屏到 launcher）与上屏 BACK 对照      |
| `R*-A9-*`                                     | BUTTON_B 路由、下屏仍在、上屏仍是 Paseo                                                            |
| `R*-A10-crash-buffer.txt`                     | `logcat -b crash -d`（空）                                                                         |
| `R*-A10-pid.txt`                              | 该轮的进程号                                                                                       |
| `A11-unit-tests/TEST-*.xml`                   | 单元测试结果（17 项，0 失败）                                                                      |
| `A11-unit-tests/gradle-rerun.log`             | 最终提交上 `--rerun-tasks` 的 `BUILD SUCCESSFUL`                                                   |
