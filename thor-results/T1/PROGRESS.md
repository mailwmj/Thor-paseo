# P1 进度报告

> 执行者：本机 pi agent。分支 `p1-poc`。每节记录提交号、结果、证据与遗留问题。

## M0 分支、编译链路、包名 — 通过

提交：见本文件所在提交。

改动：

- `scripts/build-apk.mjs`：`APP_VARIANT` 允许环境变量覆盖（默认仍为 `production`）；`process.platform === "win32"` 时对 npm/npx 用 shell 启动、改用 `.\gradlew.bat`（Windows 关闭了当前目录查找，必须写 `.\`）。Linux/macOS 分支不变。
- `docs/thor/BUILD.md`：新增「Thor PoC 构建」一节（PowerShell 环境变量、切 variant 前删 `packages/app/android`、验包名命令），并把「官方脚本兼容性说明」改成现状。

构建：`APP_VARIANT=development EXPO_PUBLIC_THOR_POC=1 npm run build:apk:arm64`，产物 `artifacts/paseo-dogfood-arm64.apk`，Gradle `BUILD SUCCESSFUL`。

验收：

- [x] APK 编译成功。
- [x] 包名 `sh.paseo.debug`、显示名 `Paseo Debug` — `M0/apk-badging.txt`。
- [x] 设备上同时存在 `sh.paseo` 与 `sh.paseo.debug` — `M0/pm-list.txt`。
- [x] `monkey -p sh.paseo.debug 1` 能启动，上屏是原版 Paseo 界面 — `M0/top.png`。

遗留 / 环境注意：

1. 本机 shell 从 bash 继承环境，Windows 用户级环境变量（`MISE_DATA_DIR`、`ANDROID_HOME`、`JAVA_HOME`）不在其中。构建前必须把用户环境导回 `$env:`，否则 mise 会新建一份空的 SDK 目录并报 NDK 许可缺失。
2. `.mise.toml` 的 `ANDROID_HOME` 与 mise android-sdk 插件导出的 `ANDROID_SDK_ROOT` 文字不同但指向同一个 SDK，AGP 直接报错中止。构建前清掉 `ANDROID_SDK_ROOT`，已写进 BUILD.md。
3. 构建机首次编译 development variant 时，下载 `expo-dev-launcher` 相关 Gradle 依赖发生过一次 TLS 握手失败，重试即通过。

## M1 模块骨架、显示器枚举与监听 — 通过

改动（全部新增，只动上游 `index.ts` 三行）：

- `packages/app/modules/paseo-dual-display/`：`expo-module.config.json`（模块名 `PaseoDualDisplay`）、`package.json`、`android/build.gradle`、`DisplayTopology.kt`（角色/状态映射、下屏选取，纯函数可测）、`PaseoDualDisplayModule.kt`（`enable`、`getDisplays`、`DisplayListener`、事件声明、`PaseoDual` 日志）、`DisplayTopologyTest.kt`。
- `packages/app/src/dual-screen/native.ts`（契约 + 其他平台空实现）、`native.android.ts`（`requireNativeModule`）、`poc.ts`（`EXPO_PUBLIC_THOR_POC` 开关）。
- `packages/app/index.ts`：`startThorPoc()`。

验收：

- [x] logcat 有 `displays`：id 0 `内置屏幕` role=top 1920x1080 369dpi on，id 4 `Screen-2` role=bottom 1240x1080 369dpi on — `M1/m1-logcat.txt`。整行原文：
      `displays reason=changed 4 count=2 {displayId=4 name=Screen-2 state=on 1240x1080 369dpi role=bottom} {displayId=0 name=内置屏幕 state=on 1920x1080 369dpi role=top}`
- [x] 关屏/亮屏时 `DisplayListener.onDisplayChanged` 会重新上报（日志里 `reason=changed 4`，state 由 off 变 on），证实"关下屏只是状态变化"。
- [x] 单元测试 `:paseo-dual-display:testDebugUnitTest` BUILD SUCCESSFUL（角色分配、多显示器、下屏关闭不挂载）。
- [ ] 不开 PoC 开关时无 PaseoDual 日志（按计划合并到 M7 验证）。

关键发现：`createDisplayContext(display).getSystemService(WindowManager::class.java).maximumWindowMetrics.bounds`
对下屏（id 4）返回的是上屏的 1920x1080，不可用。尺寸改用 `display.mode` 加 `display.rotation` 换轴之后才正确
（下屏 1080x1240 旋转 90° → 1240x1080）。这行 bounds 值保留在日志里作证据。

## M2 下屏 Presentation + 第二个 RN Surface — 通过

改动：

- `BottomPresentation.kt`：`setCancelable(false)`，`FLAG_NOT_FOCUSABLE | FLAG_NOT_TOUCH_MODAL | FLAG_FULLSCREEN`，
  并用 IMMERSIVE_STICKY 隐藏系统栏。
- `BottomScreenHost.kt`：唯一的下屏宿主；`reactHost.createSurface(presentation.context, "PaseoBottomScreen", props)`
  → `setContentView(surface.view)` → `show()` → `surface.start()`；卸载时 `stop()` + `detach()` + `dismiss()`，
  每次挂载新建 surface（`attachView` 只能一次），每次分配递增 id 并打印 `surface mounted id=N live=K`。
- `PaseoDualDisplayPackage.kt`（活动生命周期监听）、`PaseoDualDisplayModule.kt` 增加挂载/卸载编排与
  `onBottomSurfaceState` 事件；`sync()` 规则：下屏 on 且 Activity resumed 才挂载。
- JS：`src/dual-screen/bottom-screen-root.tsx`（只挂 `GestureHandlerRootView`，不挂 Router 与
  `HostRuntimeBootstrapProvider`，用现有 Unistyles 组件 `DiffStat` 验证主题），`index.ts` 在开关打开时
  `AppRegistry.registerComponent("PaseoBottomScreen", ...)`。

验收：

- [x] 下屏显示 `PaseoBottomScreen`、displayId 4、1240x1080px @369dpi、onLayout 538x468dp、`+12 -3`（Unistyles 主题色正常）— `M2/bottom.png`。
- [x] 上屏原版界面正常 — `M2/top.png`。
- [x] 下屏无黑边、无系统导航栏 — `M2/bottom.png`。
- [x] logcat 只有一条 `surface mounted id=1 live=1` — `M2/m2-logcat.txt`。
- [x] `input -d 4 tap 600 500` 之后 `mTopFocusedDisplayId=0`（触摸下屏不抢焦点）。
- [x] 窗口属性与参考模拟器一致：`M2/windows.txt` 中 `ty=PRESENTATION`、`fl=NOT_FOCUSABLE NOT_TOUCH_MODAL ... FULLSCREEN`、`Requested w=1240 h=1080`、`shown=true`。

坑（已修，记下来防止复发）：Expo Module 的 `Function(...)` 跑在 JS 线程（`mqt_v_js`）。在 JS 线程里创建
`ReactSurfaceView` 会让视图层级归属 JS 线程，随后主线程的 Fabric mount 抛
`CalledFromWrongThreadException: Only the original thread that created a view hierarchy can touch its views`，
应用直接崩溃。所有窗口/视图操作必须走主线程（`onMain {}`）。

另一个环境事实：`screencap -d 4` 在这台机器上产出 0 字节，必须用物理 display id
（`screencap -d <physicalId>`，取自 `dumpsys SurfaceFlinger`）才能截到下屏。

## M3 两屏共享状态 — 通过

改动：

- `src/dual-screen/poc-store.ts`：zustand store（`counter`、`increment`、`keyLog` 最多 30 条、`displays`、`lastSent`）。
- `src/dual-screen/poc-badge.tsx` + `poc-host.tsx`：上屏右下浮标，订阅原生事件、渲染 `PoC <n>`；开关关闭时 `ThorPocHost` 返回 null。
- `src/dual-screen/bottom-screen-root.tsx`：居中诊断信息 + 右上角 `+1` 按钮（`Button` 组件，遵守 `no-raw-pressable`）。
- `src/app/_layout.tsx`：在 `<AppDiagnosticHost />` 后挂 `<ThorPocHost />`（唯一一处上游改动）。

验收坐标（下屏 1240x1080、上屏 1920x1080）：

- 下屏 `+1` 按钮中心 ≈ `(917, 252)`（`input -d 4 tap 917 252`）。
- 上屏浮标中心 ≈ `(1807, 764)`（`input -d 0 tap 1807 764`）。

验收：

- [x] 下屏点 3 次 → 上屏浮标显示 `PoC 3` — `M3/top-after-bottom3.png`。
- [x] 上屏浮标点 2 次 → 下屏显示 `5`，两侧数字一致，没有出现两份互不相通的 store — `M3/bottom-after-top2.png`。

说明：`displays` 计数在下屏显示为 0，因为原生 `onDisplaysChanged` 只在 `enable()` 时报一次，早于 React 订阅；
已在 `ThorPocHost` 挂载时补一次 `getDisplays()` 的初始值（下一次构建生效）。

## M4 按键统一入口 — 通过

改动：

- `GamepadKeys.kt`：判定规则 + 键名（`KEYCODE_BUTTON_A` → `BUTTON_A`）。判定顺序：`KeyEvent.isGamepadButton`、
  `source` 等于 `SOURCE_GAMEPAD`/`SOURCE_JOYSTICK`/`SOURCE_DPAD`、以及 `deviceId < 0` 时的十字键。
  最后一条是为 `adb shell input keyevent` 留的（注入源是虚拟键盘，`source=0`、`deviceId=-1`），真实键盘的方向键仍然原样放行。
- `GamepadKeyRouter.kt`：包装 `window.callback`，保留并委托 previous；同一 window 只包一次，
  重复 resume 不会叠加。非手柄键、软键盘键、非 DOWN/UP 事件全部交回 previous。
- `PaseoDualDisplayModule.kt`：上屏 Activity 窗口在 `onActivityResumed` 与 `sync()`（`enable()` 之后才拿到 Activity）各观察一次；
  下屏 Presentation 窗口在创建/销毁时观察/移除。发 `onGamepadKey` 并打 `key ...` 日志。
- `bottom-screen-root.tsx`：显示最近 10 条按键（`keyName action window`）。

验收（`M4/m4-logcat.txt`、`M4/m4-wrap-check.txt`、`M4/bottom-keylog.png`、`M4/windows.txt`）：

- [x] 14 个键全部收到 down 和 up，共 28 条 `key` 日志，`window=top`：
      `DPAD_UP/DOWN/LEFT/RIGHT、BUTTON_A/B/X/Y、BUTTON_L1/R1/L2/R2、BUTTON_START/SELECT`。
- [x] 按完 `BUTTON_B` 后应用仍在前台（`mCurrentFocus=sh.paseo.debug/...MainActivity`），`ty=PRESENTATION` 窗口只有 1 个，下屏仍在。
- [x] 先 `input -d 4 tap 917 252` 点下屏，再注入 `BUTTON_A`：收到，`window=top`，`mTopFocusedDisplayId=0`。
- [x] 切后台再回来 5 次后按一次键：只有 2 条 `key` 日志（一次按键的 down + up），没有叠加包装 —
      `M4/m4-wrap-check.txt`。同文件里没有任何新的 `keys installed` 行，证明没有重复包装。
- [x] `:paseo-dual-display:testDebugUnitTest` 通过（含新增的 `GamepadKeysTest` 5 例）。
- [ ] 外接实体键盘的方向键回归：无法用 adb 模拟，列入待补测清单。

坑：`InputDevice.SOURCE_KEYBOARD/DPAD/GAMEPAD` 共享 `SOURCE_CLASS_BUTTON` 位，用 `source and SOURCE_GAMEPAD != 0`
判断会把普通键盘误判成手柄（单元测试当场抓到了）。KeyEvent 的 source 是单值，必须逐个等值比较。

## M5 输入模式：在下屏打字 — 部分通过

改动：

- 原生 `setBottomFocusable(focusable)`：true 时把上屏 Activity 窗口设为 `FLAG_NOT_FOCUSABLE`，并**重建**下屏窗口
  （新建 Presentation 时不带 `FLAG_NOT_FOCUSABLE`）；false 时重建为不可聚焦、恢复上屏窗口标志、`requestFocus()`。
  重建是必须的：原地清 `FLAG_NOT_FOCUSABLE` 后 IME 仍然拒绝，日志为
  `WindowManager: isInputMethodClientFocus: display ID mismatch. from client: 4 from window: 0`。
- `showBottomIme(window)`：重建后 400ms 对 `decorView.findFocus()`（ReactEditText）补一次 `showSoftInput`，
  并临时加上 `IME_FLAG_NO_EXTRACT_UI`（RN 的 `TextInputProps` 没有 `imeOptions`，`disableFullscreenUI` 只设置
  `IME_FLAG_NO_FULLSCREEN`，不足以阻止 Gboard 横屏全屏输入）。
- JS：`bottom-screen-root.tsx` 用 `EditingTextInput`（仓库规定的入口，非裸 TextInput）+ `onPressIn` → `setBottomFocusable(true)`
  → 跨帧重试 `focus()`；`onBlur`/发送 → `setBottomFocusable(false)`；发送后写入 store 的 `lastSent`，上屏浮标显示 `sent: <内容>`。

验收（`M5/ime.txt`、`M5/bottom-keyboard.png`、`M5/bottom-typed.png`、`M5/top-after-send.png`、`M5/bottom-after-send.png`）：

- [x] 点下屏输入框 → `mInputShown=true`，`imeDisplayId=4`，`targetDisplayId=4`；截图里键盘停靠在下屏底部，
      **不是**全屏输入模式，输入框和"发送"按钮都还在（`bottom-keyboard.png`）。
- [x] `adb shell input text hello` → 文字进入下屏输入框（`bottom-typed.png`）。
- [x] 点"发送"→ 上屏浮标显示 `sent: hello`（`top-after-send.png`），下屏输入框清空、键盘收起（`bottom-after-send.png`）。
- [x] 发送后原生日志 `focus restore attempt=requestFocus ok=true topWindowFocused=true`，上屏 Activity 重新获得窗口焦点。
- [~] `mTopFocusedDisplayId` 在发送后仍是 4，直到**下一次触摸上屏**才回到 0。触摸上屏后实测
  `mTopFocusedDisplayId=0`，再注入 `DPAD_DOWN` 得到 `key DPAD_DOWN action=up window=top`。
  即：焦点确实回到上屏窗口，但 WM 的"顶部焦点屏"只随触摸切换，程序无法直接翻转。
- [ ] 中文输入：需要真人，列入待补测清单。

已知代价（写进报告）：

1. 输入模式会重建下屏窗口与 Surface（日志 `surface mounted id=23` → `id=24`），因此输入框草稿不能只存在组件 state 里，
   P2 应把草稿放进 store。
2. 输入期间上屏 Activity 窗口是 `FLAG_NOT_FOCUSABLE`，这是 IME 愿意在下屏弹出的前提。

## M6 生命周期 — 部分通过

改动：Activity 生命周期从 `ReactActivityLifecycleListener`（随 Activity 创建，错过 JS 启动前那次 resume）
换成 `Application.ActivityLifecycleCallbacks`，并删掉 `PaseoDualDisplayPackage.kt`。这样 Activity 销毁时下屏
Presentation 一定会被 `stop()` + `detach()` + `dismiss()`，不会留下挂着已销毁 Activity 的窗口。

验收：

- [x] 深色模式：`MainActivity` 的 `configChanges` 含 `uiMode`，`cmd uimode night yes/no` **不会**重建 Activity；
      整个过程没有任何 `surface mounted/unmounted`（`live` 保持 1），`logcat -b crash` 为空，计数器保留。
      下屏配色**部分**跟随：输入框底色变深，页面底色与文字没跟着变（`M6/dark.png`、`M6/light.png`）——部分通过。
- [x] 灭屏/亮屏（等价于下屏 OFF/ON）：`surface unmounted reason=bottom-off reason=changed 4 live=0` →
      `surface mounted id=2 live=1`，计数器保留（`M6/after-sleep-wake.png` 显示 2）。
- [x] 切后台再回来 3 次：`activity resumed MainActivity` ×3，没有多余挂载，`live` 始终 1，无崩溃。
- [~] 确定性重建：先记录 `always_finish_activities=0`，置 1 后 HOME → 重启应用 3 次。**Activity 并没有被销毁**
  （`dumpsys activity activities` 仍是 paused 的 ActivityRecord，没有 `activity destroyed` 日志），
  所以"每次 mounted 前都有 unmounted"这条在本构建上测不到。测完已恢复 `always_finish_activities=0` 并再次 get 确认。
- [x] 冷启动：`am force-stop` 后启动，`surface mounted` 正好 1 条（`M6/cold-start.txt`）。
- [~] 关下屏、合盖：adb 无法操作，列入待补测清单。

说明：本构建的 Activity 声明了 `orientation|screenSize|screenLayout|uiMode|smallestScreenSize`，
旋转、深色、字体缩放都不会重建 Activity，所以"Activity 重建"这条只有在进程级变化或系统回收时才发生。

## M7 收尾 — 通过

- 不带 `EXPO_PUBLIC_THOR_POC` 编包并安装：logcat 里 **0 条 PaseoDual**，下屏没有我们的内容（`M7/plain-bottom.png`），
  上屏原版正常（`M7/plain-top.png`）。验完已装回 PoC 版并确认下屏恢复（`M7/poc-bottom.png`）。
- 坑：`EXPO_PUBLIC_*` 由 Babel 在打包时内联，**只改环境变量不清 Metro 缓存会编出沿用旧值的包**。
  第一次"无开关"构建因此仍是 PoC 行为；删掉 Metro 缓存后重编才正确。已写进 BUILD.md。
- 构建资源：按用户补充，本机（48 GiB 内存、2 TiB 磁盘）不再限核。`GRADLE_OPTS` 改为
  `-Xmx8g -XX:MaxMetaspaceSize=2048m -Dkotlin.daemon.jvm.options=-Xmx2g -Dorg.gradle.caching=true`，
  `NODE_OPTIONS=--max-old-space-size=8192`，去掉 `JAVA_TOOL_OPTIONS`/`CMAKE_BUILD_PARALLEL_LEVEL`/`MAX_JOBS`。
  实测该配置一次完整编译 `BUILD SUCCESSFUL in 7m 38s`（之前约 9–10 分钟）。
- `scripts/build-apk.mjs` 里上游写死的 `--no-daemon --max-workers=2 -Dorg.gradle.parallel=false` 未改动，
  所以 Gradle daemon 用不上；如果要进一步加速，需要总设计师决定是否在 PoC 分支覆盖这几项。
- 结论汇总见 `SUMMARY.md`（Q1–Q5、上游改动清单、待补测清单）。
