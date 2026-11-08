# P1 双屏 PoC 独立代码审查

审查日期：2026-11-08。结论：**可以保留同一 ReactHost、多 Surface、共享 store 的技术方向；当前提交不宜直接作为第 2 阶段的可靠代码基线。先修复 3 个阻断问题，再补生命周期与实体输入验证。**

## 范围与证据边界

- 已执行 `git fetch origin`，并在审查末尾再次 fetch。被审分支仍为 `origin/p1-poc`，提交 **`acfcdfdbf2cd8e8edb28d5fd5fc09284c9e95604`**，标题 `fix(thor): drive bottom surface from application activity callbacks (M6)`。
- 范围为 `git diff origin/main...acfcdfdbf2cd8e8edb28d5fd5fc09284c9e95604`，共 57 个文件。末次 fetch 时 `origin/main` 为 `b9ecb6ae1a6efa309436800713e02ef999fb1367`。已覆盖 M0–M6；尚无 M7 提交，不把尚未交付的 M7 当作已通过。
- 已读根目录 `CLAUDE.md`、`docs/coding-standards.md`、`docs/thor/PLAN.md`、两份 P1 规格/计划，以及路由、浮层和次级 Surface 资料。计划与规格冲突时以开发计划为准。
- 代码和行号均取自上述固定提交，通过 `git show` 读取，未切换分支。参考了 hardware-keyboard 的 Android 实现，以及仓库已安装的 RN 0.86.3 / Expo Modules Core 57.0.23 源码。
- **没有读取 `thor-results/T1/PROGRESS.md` 的内容。**只将它列入文件清单。原始日志可能来自中途版本；历史异常不直接算作最终代码仍有的异常。
- 未运行 Gradle、APK 编译、安装、测试、typecheck、lint 或 formatter。没有修改实现、生成目录或任何已有受跟踪文件；本次仅新建此报告，未提交。

问题计数：**阻断 3 / 重要 8 / 建议 3**。以下“会发生”指可由代码路径确定的行为；具体设备表现没有证据时另标“不确定”。

## 变更文件清单

以下目录前缀与文件名拼接即完整路径；所有 57 个文件均列出。

### 新原生模块：11 个

前缀 `packages/app/modules/paseo-dual-display/`：

- `package.json`
- `expo-module.config.json`
- `android/build.gradle`
- `android/src/main/java/sh/paseo/dualdisplay/BottomPresentation.kt`
- `android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt`
- `android/src/main/java/sh/paseo/dualdisplay/DisplayTopology.kt`
- `android/src/main/java/sh/paseo/dualdisplay/GamepadKeyRouter.kt`
- `android/src/main/java/sh/paseo/dualdisplay/GamepadKeys.kt`
- `android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt`
- `android/src/test/java/sh/paseo/dualdisplay/DisplayTopologyTest.kt`
- `android/src/test/java/sh/paseo/dualdisplay/GamepadKeysTest.kt`

### JS/TS：7 个

前缀 `packages/app/src/dual-screen/`：

- `bottom-screen-root.tsx`
- `native.android.ts`
- `native.ts`
- `poc-badge.tsx`
- `poc-host.tsx`
- `poc-store.ts`
- `poc.ts`

### 上游挂接：2 个

- `packages/app/index.ts`
- `packages/app/src/app/_layout.tsx`

### 构建脚本：1 个；文档：1 个

- `scripts/build-apk.mjs`
- `docs/thor/BUILD.md`

### 原始结果与进度文件：35 个

前缀 `thor-results/T1/`：

- M0：`M0/apk-badging.txt`、`M0/pm-list.txt`、`M0/top.png`
- M1：`M1/m1-logcat.txt`
- M2：`M2/bottom.png`、`M2/crash.txt`、`M2/input.txt`、`M2/m2-logcat.txt`、`M2/top.png`、`M2/windows.txt`
- M3：`M3/bottom-after-top2.png`、`M3/bottom-initial.png`、`M3/top-after-bottom3.png`、`M3/top-initial.png`
- M4：`M4/bottom-keylog.png`、`M4/m4-logcat.txt`、`M4/m4-wrap-check.txt`、`M4/windows.txt`
- M5：`M5/bottom-after-send.png`、`M5/bottom-idle.png`、`M5/bottom-keyboard.png`、`M5/bottom-typed.png`、`M5/displays.txt`、`M5/ime-log.txt`、`M5/ime.txt`、`M5/top-after-send.png`、`M5/top-while-typing.png`、`M5/windows-typing.txt`
- M6：`M6/after-recreate.png`、`M6/after-sleep-wake.png`、`M6/cold-start.txt`、`M6/dark.png`、`M6/light.png`、`M6/recreate-logcat.txt`
- `PROGRESS.md`（仅列名，未读内容）

## 阻断

### B1．关闭 PoC 开关仍安装原生按键拦截，普通构建行为会改变

**证据：**

- `packages/app/index.ts:16`：`import { startThorPoc, THOR_POC_ENABLED } from "./src/dual-screen/poc"`。
- `packages/app/src/dual-screen/poc.ts:1`：`import { enableDualDisplay } from "./native"`。
- `packages/app/src/dual-screen/native.android.ts:20`：`const module = requireNativeModule<PaseoDualDisplayNativeModule>("PaseoDualDisplay")`，位于模块顶层。
- `packages/app/src/dual-screen/poc-host.tsx:2`、`:5` 无条件导入 badge 和 store；`poc-store.ts:25` 在加载时创建 store。
- `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:37`：`OnCreate { registerActivityCallbacks() }`；`:58–62` 的 `onActivityResumed` 无 `enabled` 判断，直接 `keyRouter.observe(activity.window, "top")` 并打日志。
- 同文件 `:111–115`：`disable()` 遇到 `!enabled` 直接返回，连已安装的路由也不释放。

**问题与后果：**开关确实限制了第二个组件的注册与 `enable()` 调用，但没有隔离模块求值和原生 Activity 监听。普通 Android 构建初始化模块后，再次进入前台即可安装路由、产生 PaseoDual 日志并吃掉手柄键，而没有 PoC 订阅方处理它们。违反总规则 5 和 M7 普通构建回归标准。

**建议修法：**在入口直接以构建期条件加载整个 PoC 模块树；布局也只在启用时加载/渲染宿主。原生 Activity 监听应由 `enable()` 开始，所有回调检查启用状态，清理不应因从未 enable 就跳过已经创建的资源。保留关闭开关时不注册 Surface 的现有约束。

### B2．每次开始编辑都会销毁输入框，焦点重试继续操纵已卸载的 root

**证据：**

- `packages/app/src/dual-screen/bottom-screen-root.tsx:36–45`：每次 `attemptFocus` 都先 `setBottomFocusable(true)`，再 `requestAnimationFrame` 调用 `inputRef.current?.focus()`；失败后 `setTimeout(() => attemptFocus(attempt + 1), 120)`，最多 11 次，未取消。
- 同文件 `:86`：`onPressIn={beginEditing}`，已在编辑时再次点输入框也走这条路径。
- `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:197`：`active.remount(focusable = true, reason = "input-mode")`，没有“已经处于输入模式”的判断。
- `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:85–88`：`release(reason)` 后 `mount(display, focusable)`。
- `packages/app/src/dual-screen/bottom-screen-root.tsx:83–91` 未传入草稿或恢复焦点状态；原有 `packages/app/src/components/ui/text-input/text-input.native.tsx:33` 默认 `initialValue = ""`，`:43–44` 使用组件内 `initialTextRef`、`textRef` 保存文本。

**问题与后果：**每次触摸输入框都会停止整棵 RN 下屏树。再次点输入框调整光标会丢失未发送草稿。原 root 卸载后，它闭包中的 ref 会清空；重试仍持有旧 ref，却继续让原生重建新 Surface，无法保证聚焦新输入框。快速操作、失焦、发送后仍可能收到旧重试，再次进入输入模式。

**建议修法：**优先在现有 Presentation 上切换 flags，并由窗口获得焦点后的明确回执驱动新输入框聚焦。若设备确实必须重建，先形成有证据的方案：输入模式变化幂等，草稿与焦点意图保存在 Surface 外，新 root 挂载后接收意图；取消旧 root 的 RAF 和定时器。不要在每次重试时重建窗口。

**证据限制：**`M5/bottom-keyboard.png`、`M5/bottom-typed.png` 确实显示下屏非全屏键盘和 `hello`。这证明某条操作序列成功过；无法据此证明最终代码的一次点击、再次点光标、连续发送流程可靠。

### B3．输入期间下屏消失后，上屏可能一直保持不可获得焦点

**证据：**

- `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:193`：输入开始对上屏执行 `activityWindow?.addFlags(FLAG_NOT_FOCUSABLE)`。
- 同文件 `:200–202`：只有显式 `setBottomFocusable(false)` 分支会清除上屏标志并恢复焦点。
- 同文件 `:181–187`：没有 host 或 bottomWindow 时，退出输入调用直接返回。
- 同文件 `:136–138`：下屏 OFF/移除只执行 `host?.unmount(...)`；`:111–118` 的模块销毁也没有恢复上屏 flags。
- `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:69–81` 的 release 不重置 `focusable`；`:27` 下一次 mount 默认沿用它。

**问题与后果：**输入中关下屏/移除显示器，原生会销毁 Presentation，却没有收回对上屏 flags 的修改。即使卸载引发 JS onBlur，调用到原生时 bottomWindow 已为空，仍无法执行恢复。重新打开下屏还会沿用 `focusable=true`，破坏“平时下屏不可聚焦”的不变量。上屏无法正常接收按键，单屏回退失效。

**建议修法：**让输入模式有一个统一退出路径，在 OFF、移除、dismiss、Activity 更换、模块销毁和发送时都恢复其拥有的上屏 flags，重置下屏输入模式；这个退出不能依赖下屏窗口仍存在。Activity 销毁时避免主动重新拉起应用。真机验证“输入中关下屏再开”以及“输入中退后台”。

## 重要

### I1．按键判定过宽，BACK 和文字键并没有明确放行

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/GamepadKeys.kt:20–23` 把 `SOURCE_DPAD` 与手柄来源同等处理，并使用 `source == ...`；`:31–36` 为：

```kotlin
if (isGamepadButton(keyCode)) return true
if (isGamepadSource(source)) return true
return deviceId < 0 && keyCode in DPAD_KEYS
```

`GamepadKeyRouter.kt:40–52` 只预先排除软键盘 flag 和非 down/up 动作，命中后直接 `return true`。`android/src/test/java/sh/paseo/dualdisplay/GamepadKeysTest.kt:26–34` 甚至把 `SOURCE_JOYSTICK` 的 `KEYCODE_ENTER` 被吃掉写成了正确结果。

**问题与后果：**`KEYCODE_BACK + SOURCE_GAMEPAD` 会直接被拦截；同来源的字母、退格、回车也会被拦截，没有输入模式或 composing 判断。独立 `SOURCE_DPAD` 的实体方向键也被无条件吃掉，超过计划限定的手柄/负 deviceId 范围。来源比较还没有实现计划要求的“包含 SOURCE_GAMEPAD/JOYSTICK”；组合位值可能漏判。普通 `SOURCE_KEYBOARD` 的正 deviceId 方向键目前会放行，这一条是正确的。

**建议修法：**先明确排除 BACK 和需要保留的文字输入键；DPAD 只允许已确定的手柄来源或 PoC 的负 deviceId 注入例外；来源使用完整常量掩码判断，不能仅检查共享的 SOURCE_CLASS_BUTTON 位。不确定 Thor 实体键是否产生组合 source，必须抓实体事件确认。修正已有测试对 ENTER 的错误预期，补 BACK、输入状态和 DPAD 来源边界用例。

### I2．模块销毁路径未切到主线程

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:38–40` 直接调用 `disable()`；`:115–116` 释放 window callback 和 Presentation。最终执行到 `BottomScreenHost.kt:77–78` 的窗口操作和 `dismiss()`，以及 `GamepadKeyRouter.kt:27` 的 `window.callback = ...`。

本地依赖调用链也没有自动切主线程：`node_modules/expo-modules-core/android/src/main/java/expo/modules/adapters/react/NativeModulesProxy.java:119–122` → `kotlin/AppContext.kt:279–287` → `kotlin/ModuleHolder.kt:109–112` 同步派发 OnDestroy。RN 的 `ReactHostImpl.kt:1563–1581` 在 `bgExecutor` 执行 `ReactInstance.destroy()`，后者 `ReactInstance.kt:428` 调用 TurboModule invalidation。

**问题与后果：**启用和显示器/Activity 回调已有 `onMain`，销毁却没有同样保证。React runtime reload/销毁时可能从后台线程碰视图和窗口，并与主线程 callback 操作竞争，导致线程异常或资源清理失败。历史 `M2/crash.txt:4` 是另一条已修复方向的线程异常，不能当作此路径已经复现。

**建议修法：**所有窗口与宿主状态统一在主线程修改，销毁先停止接收新事件，再在主线程完成释放；保证排队的旧任务无法在清理后重建资源。不要把同步 `Function` 或 Expo OnDestroy 当成 UI 线程契约。

### I3．Activity 监听范围与 resumed 状态不准确，还会遗留旧 Activity 引用

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:58–60` 把 application 内任意 resumed Activity 记为上屏 Activity；`:77–78` 的 pause/stop 为空；`:128–129` 只检查 finishing/destroyed。`:66–67` 在销毁的 Activity 不是当前 Activity 时直接返回。`GamepadKeyRouter.kt:15` 的 identity set 强引用每个观察的 Window，Window 又关联 Activity。

**问题与后果：**HOME 后 Activity 仍存活，若下屏在后台经历 OFF→ON，sync 可以新建 Presentation，违反 M2 的 resumed 挂载条件。若进程内另一 Activity 恢复，宿主会跟随错误 Activity；旧 Activity 随后销毁时跳过 `keyRouter.release`，其 Window 留在集合直到整个模块销毁。`WeakReference<Activity>` 并未消除这条强引用链。

**建议修法：**只跟踪实际 Paseo React Activity，并明确记录它的 resumed 状态；非 resumed 时不能新建下屏。销毁任何曾观察的 Activity 都释放其 Window，而只对当前宿主执行 host 清理。不确定当前发布包的实际流程能否触发第二个同进程 Activity；应覆盖允许出现它的流程与开发工具页面。

### I4．正常 resume 不会叠层，但被其他 wrapper 包住后无法撤销自己的 callback

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/GamepadKeyRouter.kt:24–27` 先从 observed 移除 Window，只在最外层 `callback is RoutedWindowCallback` 时恢复 previous。参考 `packages/app/modules/paseo-hardware-keyboard/android/src/main/java/sh/paseo/keyboard/PaseoHardwareKeyboardModule.kt:26–34`，键盘模块也只会恢复自己处于最外层的 wrapper。

**问题与后果：**两个模块在已有观察记录时都幂等，所以**不能据此声称 onResume 五次就一定叠五层**。但若链为 `Hardware → Routed → Activity`，dual-display release 只删记录，Routed 仍在链里，继续持有 emit（绑定旧模块）并可能吞键。反向包装且按另一顺序清理，也可能留下旧 keyboard wrapper。runtime reload 后复用 Window 会把新 wrapper 叠到遗留链上。

**建议修法：**记录自己安装的 wrapper 实例，释放时无论是否在最外层都先使它失活并断开对模块的事件引用；位于最外层时再恢复 previous。嵌在链内的失活 wrapper 必须只委托。用已有测试机制覆盖两种安装和两种清理顺序及 runtime reload；无需为正常 resume 再造一套遍历链机制。

### I5．延迟焦点任务没有失效条件，会在用户离开后把应用拉回来

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:198` 无条件安排 400ms 后的 `showBottomIme`；`:231–239` 安排 300ms 后恢复任务，只检查 Activity 未销毁；`:242–245` 原地修改 `activity.intent` 并 `startActivity(intent)`，未确认仍是当前编辑会话，也未指定 display 0。

**问题与后果：**发送后立即 HOME，300ms 后 Activity 仍有效但无窗口焦点，于是重新 start 自己，覆盖用户离开的决定。旧编辑会话的任务也可能在新输入已开始时强行恢复上屏；旧 IME 任务则操作当时 host 的最新窗口，而非发起任务的窗口。`hasWindowFocus()` 是窗口状态，不是系统 `mTopFocusedDisplayId` 的直接测量。

**建议修法：**焦点/IME 延迟操作绑定当前 Activity、Presentation 和编辑会话，退出输入、pause、卸载或销毁时取消；执行前重新核验仍需要该操作。恢复路径使用新的 Intent，并按计划显式限制目标显示器。真机分别记录 requestFocus 与 reorder 的结果，不能以固定等待时间替代窗口焦点回执。

### I6．显示器角色改变后仍可能保留原来的挂载目标

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:133–149` 每次重新选择 bottom，并交给 host.mount；`BottomScreenHost.kt:27–30` 却在 `presentation != null` 时立即返回，尚未比较 displayId、尺寸或 density。

**问题与后果：**当 presentation category 的首个非默认显示器变了，但原窗口没有被系统销毁时，JS 上报的 bottom 和实际显示内容可能属于不同显示器；现有实例上的参数也保持旧值。OFF→ON 恰好先 unmount 的路径可恢复，不代表所有 changed/added 路径都正确。

**建议修法：**把已挂载目标与新目标比较，仅在同一目标且配置未发生需要重建的变化时跳过；目标改变时先释放旧实例再挂新实例。真机是否存在多外接屏顺序变化不确定，此项是当前枚举契约下的逻辑缺口。

### I7．缺少规格要求的 Portal 诊断，不能据此确认第 2 阶段浮层方案

**证据：**`packages/app/src/dual-screen/bottom-screen-root.tsx:61–108` 的完整返回树只有 GestureHandlerRootView、诊断文本、输入框和两个按钮，没有 Portal provider/host 或弹层测试入口。规格 `docs/thor/specs/P1-dual-display-poc.md:34` 明确要求“一个用 Portal 实现的弹层测试按钮”，`:60` 要求观察弹层在哪块屏。

**问题与后果：**普通内容能够显示，不能证明下屏 Portal、上下文与 host 所属屏幕正确。后续权限审批和菜单依赖这条能力，直接进入第 2 阶段会带着一个未经回答的架构问题。

**建议修法：**使用现有纯 JS Portal 能力，在下屏自己的 host 内做一个最小弹层诊断，记录上下屏截图；不要挂第二份运行时 bootstrap。M2 计划写的是暂时只挂 GestureHandlerRootView，没有后续 Portal 里程碑，**不确定这是计划遗漏还是有意延后**；应由总设计师明确豁免或补入验收，不能默认为已经验证。

### I8．M6 的重建日志不能证明实际发生过 Activity 重建与对称卸载

**证据：**`thor-results/T1/M6/recreate-logcat.txt:2`、`:5`、`:8` 三次都只有 `activity resumed MainActivity topWindowFocused=false`，每次随后是显示器枚举；全文件 10 行，没有 `activity destroyed`、`surface unmounted`、`surface mounted`。计划 `docs/thor/specs/P1-dev-plan.md:169` 要求每次 mounted 前有对应 unmounted，且恢复 always_finish_activities 原值后再次确认。

**问题与后果：**当前原始日志只证明三次 resume，无法区分“旧 Activity 回前台”和“真正销毁并重建”。单张 `after-recreate.png` 无法证明计数器跨重建保留、旧实例释放和全程 live≤1。此项影响 Q5 及能否作为下一阶段基线的判断。

**建议修法：**由真机执行方补同一最终 APK 的连续记录，包含 Activity 实例身份、destroy/resume、Surface ID 的卸载/挂载配对、计数器前后值和设置恢复确认。不确定现有日志是否截取不全或操作没有触发重建；不能猜测已经失败，也不能判 PASS。M7 尚未提交，SUMMARY、普通构建回归和发布证据也仍待交付。

## 建议

### S1．动态 require 用类型断言绕过了模块导出的检查

**证据：**`packages/app/index.ts:22–24`：

```ts
const { BottomScreenRoot } = require("./src/dual-screen/bottom-screen-root") as {
  BottomScreenRoot: React.ComponentType<Record<string, unknown>>;
};
```

**问题与后果：**require 的结果未根据真实导出校验，而被断言成宽泛 ComponentType；导出名或 props 变化不会由这里发现。新增 TS 没有显式 `any`，但这里确实使用了 `as`，与“无类型断言绕过检查”的要求不符。

**建议修法：**把注册逻辑放入启用时才加载的模块，由该模块静态导入 BottomScreenRoot，入口只负责条件加载；让 props 和导出检查保留在编译器内。

### S2．Surface ID 和 live 计数不足以支撑进程级不重复挂载的证据

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:22–23` 的 `nextInstanceId = 1`、`liveInstances = 0` 均属于 host 实例；`:80` 卸载日志没有实例 ID；`PaseoDualDisplayModule.kt:155–156` 更换 Activity 时创建新 host。

**问题与后果：**每次换 host 都可能再次打印 id=1、live=1；两个 host 即使因缺陷重叠，各自也能报 live=1。现有数字只能描述局部对象，无法证明计划要求的全进程上限，也无法配对卸载与挂载。

**建议修法：**将诊断 ID 与 live 计数放在进程级唯一位置，日志同时标识 Activity、Presentation 和 RN surface，并在卸载中包含同一 ID。保留简单日志，不另建诊断框架。

### S3．忽略 Surface 异步任务结果，mounted 日志不等于成功渲染

**证据：**`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:59–61` 调用 `created.start()` 后立即发布 mounted；`:75–76` 调用 `stop()` 后立即 detach。RN 0.86.3 `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactSurfaceImpl.kt:132–157` 的 start/stop 返回 TaskInterface，实际操作在 `ReactHostImpl.kt:207–233` 排入后台执行。

**问题与后果：**日志反映请求已经发出，不能证明异步任务已成功完成。出错时诊断仍可能显示 mounted/live=1；同理，当前日志不能证明旧 Fabric 树完成卸载之后新树才运行。**不确定是否实际存在任务交错或资源泄漏**，不能只凭紧邻 stop/detach 断定会崩溃。

**建议修法：**至少区分请求、任务成功/失败与首次布局证据，按已有 TaskInterface 能力观察错误。若需要证明严格串行卸载与重建，在任务完成边界推进下一步；不要同步阻塞主线程等待。

## 原生与 JS 逐项核对

| 检查项                     | 静态结论                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DisplayListener 注册/注销  | enable 有幂等，register 使用 mainHandler，disable 有对应 unregister。关闭开关时 Activity 监听仍运行，见 B1。                                                                                                  |
| Presentation show/dismiss  | 正常 mount/release 成对；OnDismissListener 用实例身份检查，release 先清空引用，避免递归清理。输入退出清理不完整，见 B3。                                                                                      |
| Surface start/stop/detach  | 每次 createSurface 新建实例，正常 release 调用 stop、detach，未重复 attachView。异步完成未观察，见 S3。                                                                                                       |
| Activity 回调              | 有注册/注销方法，但不受 enable 控制、不筛选宿主、不跟踪 pause，见 B1/I3。unregister 再从 appContext 取 Application，context 已丢失时是否还能注销不确定；宜保存注册时的 Application 身份，随生命周期统一释放。 |
| window.callback 幂等与委托 | observe 用 identity set，hardware-keyboard 用 Window map；单一窗口正常 resume 不增加层数。RoutedWindowCallback 的 `Window.Callback by previous` 和未命中时委托正确。嵌套卸载有缺口，见 I4。                   |
| 主线程                     | enable、setBottomFocusable、display/Activity 回调通过 onMain；getDisplays 在 JS 线程只枚举/读取显示参数，没有操作 View。OnDestroy 例外见 I2。                                                                 |
| 强引用                     | activityRef 是弱引用；host 持 Activity 是显示窗口期间的必要所有权。observed Window 集合和 application 回调均为长期所有权，I3/I4 描述其释放缺口。延迟任务短时持有 Activity/host，需取消，见 I5。               |
| 下屏选择                   | assignRoles 选 category 内首个非 DEFAULT_DISPLAY，无硬编码 4；其他显示器记 other；ON/OFF/unknown 映射正确。已有实例的目标更新见 I6。                                                                          |
| 单实例限制                 | 单个 host 用 presentation 非空避免重复 mount，hostFor 换宿主时先 release。未观察异步任务，现有计数也不是全进程证据，见 S2/S3。                                                                                |
| 按键                       | down/up 和 FLAG_SOFT_KEYBOARD 的前置过滤存在；真实 SOURCE_KEYBOARD 的方向键放行，负 deviceId 注入例外有注释。BACK、文字键、SOURCE_DPAD 的边界见 I1。                                                          |
| 输入与焦点                 | disableFullscreenUI 存在；另加 NO_EXTRACT_UI。实际通过重建窗口和暂时禁用上屏焦点实现，未遵循计划的原窗口 flags 切换，见 B2/B3/I5。                                                                            |
| 开关与平台文件             | `.android.ts` + 基础 `.ts` 空实现符合计划；Android 类型导入为 type-only，没有运行时自循环。关闭开关不注册第二 Surface，但模块树和原生行为没有完全隔离，见 B1。                                                |
| effect/订阅                | ThorPocHost effect 返回两个 unsubscribe；native 订阅包装都提供 remove。输入重试和原生 Handler 任务没有同等清理，见 B2/I5。                                                                                    |
| 下屏 Provider              | 仅 GestureHandlerRootView；复用全局 Unistyles 配置和 DiffStat。没有 Router，没有 HostRuntimeBootstrapProvider，未重复建立 daemon 运行时。Portal 未验证，见 I7。                                               |
| 类型                       | 新增 TS 没有显式 any、ts-ignore 或 ts-expect-error；入口有一次宽泛 as 断言，见 S1。Kotlin 的 Map<String, Any> 是异构事件 payload，并非 TS any 规避。                                                          |
| Kotlin 测试                | 两个测试文件均已静态阅读、未执行。角色/虚拟 DPAD/真实键盘用例有价值；ENTER 测试固化了错误行为。DisplayTopologyTest 主要测试 bottomDisplay 辅助函数，而生产 sync 自己筛选，不能替代宿主生命周期验证。          |

## 对上游文件的改动是否必要、最小

| 文件                                          | 判断                                                                                                                                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/index.ts:12–28`                 | 第二 root 注册与启用入口是必要挂接，位置合理；当前无条件 import 及断言不满足隔离/类型规则，按 B1/S1 缩为条件加载。保留原 RootApp 渲染顺序。                                               |
| `packages/app/src/app/_layout.tsx:51`、`:571` | 添加一个 import 和一个宿主节点，属于最小 UI 挂接，位置沿用 AppDiagnosticHost。但节点和导入都无条件存在，宿主内部 return null 无法消除模块求值，应随 B1 调整。没有改路由所有权或恢复策略。 |
| `scripts/build-apk.mjs:19`、`:28–44`          | APP_VARIANT 覆盖是计划明确要求；Windows 的 shell/gradlew.bat 兼容也是计划明确允许的最小扩展，不应仅因超过一行就判违规。没有改 Gradle 参数、产物路径或构建步骤。                           |
| `docs/thor/BUILD.md:167` 起                   | 补 development 包名、PoC 环境开关、variant 切换清理与 Windows 命令，必要。原兼容性说明同步更新合理。但其中“未设开关与上游行为一致”的保证目前被 B1 否定，修代码并补回归后才能成立。        |

**Linux/macOS 构建行为：**当不提供 APP_VARIANT 时，仍取 production；isWindows 为 false，spawnSync 从默认 shell=false 变为显式 false，仍直接执行 `./gradlew`，命令参数与输出路径未变。这部分可静态判断一致。若已有 APP_VARIANT 环境值，旧脚本会覆盖成 production，新脚本会尊重它，**因此不能称所有环境下完全不变**；这是计划要求的有意变化。未运行脚本，不声称经过 Linux/macOS 实编回归。

## 对照 Q1–Q5 与总规则

| 项目                         | 审查判断与偏离                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1：同 ReactHost 稳定渲染    | `BottomScreenHost.kt:31–37` 复用 application.reactHost、传 Presentation context，方向正确。`M6/cold-start.txt:8–9` 有单次 mounted 记录。5 分钟正常对话、性能与无崩溃无法静态判 PASS。                                                                                                                      |
| Q2：共享状态、100ms          | 双屏导入同一个模块级 Zustand store，未另建连接或复制 store。已查看 `M3/bottom-after-top2.png`，计数为 5。100ms 延迟没有带时间的配对证据，不确定。                                                                                                                                                          |
| Q3：下屏输入、焦点返回       | 原始截图显示键盘和英文输入曾成功；B2/B3/I5 表明最终代码不具备可靠的输入生命周期。`M5/windows-typing.txt:703–706` 仍显示 topFocusedDisplayId=0 和 display 0 的 IME 目标，`M5/ime-log.txt:7–14` 记录 display mismatch，不能把这些中途原始文件误当最终输入成功证据。需要最终版本同一序列的窗口/IME/按键记录。 |
| Q4：统一按键与返回键         | 两窗口都接入同一事件入口；`M4/m4-logcat.txt:3–57` 可见 14 个注入键的 down/up；wrap-check.txt:13–15 中一次 BUTTON_A 只有一组事件。实体来源、输入模式 bottom 路由、BACK 原样放行尚未证明；I1 有确定逻辑缺口，Portal 附带项缺失。                                                                             |
| Q5：生命周期                 | OFF/移除和 destroy 有释放设计，但输入中 OFF 的标志恢复缺失，后台挂载与 Activity 所有权也有缺口；M6 重建证据不足。不能判完整 PASS。                                                                                                                                                                         |
| 总规则 3/隔离目录            | diff 未改 packages/app/android，也未改 daemon、protocol 或 hardware-keyboard；新原生/TS 各自集中在指定目录，符合薄挂接方向。                                                                                                                                                                               |
| 总规则 4/参照模块            | gradle、package、expo-module.config 和包名风格沿用现有模块。改用 Application callbacks 不天然错误，但当前实现欠缺现有 React Activity listener 所提供的宿主范围约束。                                                                                                                                       |
| 总规则 5/PoC 开关            | 不满足，见 B1。                                                                                                                                                                                                                                                                                            |
| 总规则 6/自查与总规则 9/报告 | 本次按审查任务禁令不运行构建/测试。未读取 PROGRESS，不能独立确认实施者每个里程碑的检查顺序、格式化或报告内容；M7 尚未交付。                                                                                                                                                                                |
| 总规则 7/日志                | 主日志使用 PaseoDual 和事件前缀；Module.kt:102、Host.kt:32、:39 使用 Log.w，和“一律 Log.i”有小偏差；主要不足是实例配对和异步含义，见 S2/S3。                                                                                                                                                               |
| 总规则 8/停止条件            | 没有读 PROGRESS 的尝试记录，不确定 M5 的多种试法及重建窗口方案是否履行停止/裁决流程，不据提交结果猜测过程违规。                                                                                                                                                                                            |
| 规格/计划冲突                | 独立新模块、不改 hardware-keyboard、事件名带 on 前缀、先交 p1-poc 均以较新的计划为准，不列为缺陷。规格“BACK 不退桌面”与计划“BACK 原样放行”存在行为口径冲突；按计划保留原返回行为，但必须真机记录并由总设计师澄清，不能通过吞 BACK 偷换验收。                                                               |

## 做得好、可以作为第 2 阶段基础的部分

- **ReactHost 与 context 的选择正确。**复用同一 host，在 Presentation context 上 createSurface，每次重建创建新的 Surface，避开重复 attachView；可以继续沿用这条技术主线。
- **共享状态实现直接。**counter、显示器和最近 30 条 keyLog 都放在单一模块级 Zustand store；稳定递增 key id，双屏各自按字段订阅，没有跨 Surface IPC 或重复业务运行时。
- **模块边界清楚。**Android 与非 Android 文件后缀分开，未改协议、daemon、键盘模块或生成目录；两处 app 挂接足够薄，修复隔离后利于继续同步上游。
- **基础生命周期有正确结构。**监听 changed 而不只 added/removed；不硬编码下屏 id；release 先清引用并用 OnDismiss 身份检查避免递归；正常 resume 的 callback 安装幂等，未命中事件委托 previous。
- **下屏 root 保持克制。**没有重复挂 HostRuntimeBootstrapProvider 或 Expo Router；用 DiffStat 实际探测 Unistyles，共用原有 Button/EditingTextInput，传入物理尺寸并用 onLayout 观察逻辑尺寸。
- **构建脚本改动范围可控。**development 包名允许和官方版共存，Windows 适配只影响平台分支，保留非 Windows 默认执行方式。

## 无法静态判断、需要真机验证的点

以下使用最终修复提交的一份 APK，保留 APK 哈希、提交号与连续原始日志；本审查没有在本机编译或驱动设备。

1. **Q1/Q2：**双屏连续正常使用至少 5 分钟；上屏真实 agent 对话不中断；双向计数更新时间是否在 100ms 内。单张截图不能判断时延与稳定性。
2. **实体输入：**Odin Controller 的真实 source/deviceId/keyCode；DPAD、ABXY、L/R、Start/Select；L2/R2 是否为模拟轴。当前没有 generic motion 路由，注入 keyevent 不代表模拟量已支持。
3. **返回与键盘回归：**实体 BACK、BUTTON_B 在上屏、下屏输入中、IME 展开/关闭后各自的行为；外接真实键盘方向键导航与字母、退格、回车；中文 composing 是否完整。
4. **Q3 完整序列：**一次点下屏输入→英文/中文→再次点光标→发送→第二次输入→失焦；每步配对上下屏截图、IME display、mTopFocusedDisplayId、最终 DPAD 的 window 字段。验证键盘不是全屏、上屏仍可见且内容刷新。
5. **交错操作：**输入中关下屏/合盖 10 秒、输入中退后台、发送后立刻 HOME、快速连续点击输入/发送。重点看上屏 NOT_FOCUSABLE 是否清除、是否被延迟任务拉回前台、草稿是否丢失。
6. **Q5 真重建：**带 Activity 实例身份的 destroy→unmounted→resume→mounted 连续记录，至少三轮；计数保留、全局 live≤1，并保存 always_finish_activities 修改前与恢复后读数。深色模式是否触发重建应先核对 configChanges，不能从颜色变化推断。
7. **窗口回调：**五次正常前后台切换、完整 runtime reload、两种模块安装/卸载顺序，分别确认无重复事件、无残留吞键及旧 Activity 持有。
8. **下屏浮层与显示状态：**Portal 确实落在下屏、主题更新正确；OFF/ON、物理移除与额外 presentation display 不造成错误挂载或黑屏。
9. **普通构建回归：**不开 EXPO_PUBLIC_THOR_POC，冷启动并切前后台、连接实体控制器，确认无 Surface 注册、无 PaseoDual 日志、原有导航输入正常；完成后再装回 PoC 版。

这份报告可以支持“继续验证 RN 多 Surface 路线”的决定；第 2 阶段开始前，应把开关隔离、非破坏性输入模式与统一退出清理作为代码基线的准入条件。
