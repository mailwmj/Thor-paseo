# P1 开发计划（逐步执行版）

> 作者：总设计师。执行者：家里电脑上的 agent。
> 目标和背景见 `docs/thor/specs/P1-dual-display-poc.md`（下称"规格"），本文件把规格拆成 8 个里程碑（M0–M7），每个都写明要改的文件、自查命令和验收标准。
> **规格和本文件冲突时，以本文件为准；两者都没写到的情况，停下来报告，不要自己发挥。**

## 总规则（每个里程碑都适用）

1. **隐私（最高优先级）**：只在仓库目录内工作。不扫描仓库以外的目录，不用桌面或屏幕操控工具。回复、日志、提交里不能出现本机 IP、网络配置、用户名、仓库以外的路径或环境变量的值，也不能出现 adb 无线调试的地址。缺工具或缺信息就问用户。
2. **分支**：所有代码都在 `p1-poc` 分支上开发，不推 `main`。每个里程碑结束时提交一次，并 `git push origin p1-poc`。
3. **不改生成的目录**：`packages/app/android/` 是 `expo prebuild` 生成的，被 git 忽略，**不要手改**。原生改动只能放在 `packages/app/modules/paseo-dual-display/` 里；确实需要修改 MainActivity 或 MainApplication 时，仿照 `modules/paseo-scroll/app.plugin.js` 写 config plugin。
4. **照着现有模块写**：新模块的目录结构、`expo-module.config.json`、Kotlin 包名风格、Package 类的写法，都照 `packages/app/modules/paseo-hardware-keyboard/` 来。动手前先把那个模块的每个文件读一遍。
5. **PoC 开关**：所有 PoC 行为都受构建期环境变量 `EXPO_PUBLIC_THOR_POC=1` 控制。原生侧通过 JS 调用 `enable()` 来启用，不调用就什么都不做；JS 侧用 `process.env.EXPO_PUBLIC_THOR_POC === "1"` 判断。不开启时，应用必须和原版完全一样。
6. **每个里程碑的自查顺序**：
   - `npm run typecheck --workspace=@getpaseo/app`
   - `npm run lint -- <你改动的文件>`
   - `npm run format:files -- <你改动的文件>`
   - 编译（命令见 `docs/thor/BUILD.md` 中"家里电脑"一节）
   - 安装：`adb install -r <apk>`，**不要卸载 `sh.paseo`**
   - 按本里程碑的"验收"逐条执行，把证据存进 `thor-results/T1/M<n>/`
   - 提交并推送
     不要跑全量测试（见仓库根目录 CLAUDE.md）。
7. **日志**：原生代码一律用 `Log.i("PaseoDual", ...)`，每条日志以事件名开头，例如 `displays ...`、`surface ...`、`key ...`、`focus ...`。验收时抓 `adb logcat -s PaseoDual:*`。
8. **停下来的条件**：同一个验收项，用 3 种**不同的**思路都没能通过时，停止这个里程碑，在报告里写清现象、日志和你试过的 3 种做法，然后跳到下一个**不依赖它**的里程碑。不要为了通过验收去改验收标准，也不要绕开规格。
9. **报告格式**：每个里程碑结束后，在 `thor-results/T1/PROGRESS.md` 里追加一节，写明：提交号、通过 / 部分通过 / 失败、证据文件、遗留问题。

## 原生模块对 JS 的接口（M1–M5 逐步实现）

模块名 `PaseoDualDisplay`，Kotlin 包名 `sh.paseo.dualdisplay`，平台只有 android。JS 侧放在 `packages/app/src/dual-screen/native.ts`，用 `requireNativeModule` 引入；其他平台的入口返回空实现（用 `.android.ts` 和普通 `.ts` 两个文件区分）。

```ts
type DisplayRole = "top" | "bottom" | "other";
type DisplayInfo = { displayId: number; name: string; state: "on" | "off" | "unknown";
  widthPx: number; heightPx: number; densityDpi: number; role: DisplayRole };
type GamepadKeyEvent = { keyCode: number; keyName: string; action: "down" | "up";
  repeatCount: number; window: "top" | "bottom"; deviceName: string };
type BottomSurfaceState = { state: "mounted" | "unmounted"; reason: string; displayId: number | null };

enable(): void                        // 打开 PoC：开始监听显示器、按键，按需挂下屏
getDisplays(): DisplayInfo[]
setBottomFocusable(focusable: boolean): void   // M5
// 事件
"onDisplaysChanged"   -> { displays: DisplayInfo[] }
"onGamepadKey"        -> GamepadKeyEvent
"onBottomSurfaceState"-> BottomSurfaceState
"onFocusChanged"      -> { topFocusedDisplayId: number | null, bottomFocusable: boolean }   // M5，能拿到就报
```

**选定下屏**：在 `DisplayManager.getDisplays(DISPLAY_CATEGORY_PRESENTATION)` 的结果里，取 `displayId != DEFAULT_DISPLAY` 的第一个，role 记为 `bottom`；`DEFAULT_DISPLAY` 记为 `top`；其余记为 `other`。**不要写死 4**。在 Thor 上应当选到 id 4、名为 `Screen-2` 的那块屏。

---

## M0 分支、编译链路、包名

**改动**：

- 从 `main` 切出 `p1-poc` 分支。
- `scripts/build-apk.mjs` 第 19 行：`APP_VARIANT: "production"` 改为 `APP_VARIANT: process.env.APP_VARIANT ?? "production"`。只改这一行。如果在 Windows 原生环境下需要额外的兼容改动，改动要尽量小，并在 PROGRESS 里说明。
- `docs/thor/BUILD.md`：补一节"Thor PoC 构建"，写明用 `APP_VARIANT=development EXPO_PUBLIC_THOR_POC=1` 构建，以及切换 variant 前要先删掉 `packages/app/android`。

**验收**：

- [ ] APK 编译成功。
- [ ] `aapt dump badging <apk> | findstr package`（Windows）或 `grep package` 显示 `name='sh.paseo.debug'`。
- [ ] 安装后，`adb shell pm list packages | findstr paseo` 同时列出 `sh.paseo` 和 `sh.paseo.debug`。
- [ ] `adb shell monkey -p sh.paseo.debug 1` 能启动，上屏是原版 Paseo 的界面（截图存 `M0/top.png`）。

---

## M1 模块骨架、显示器枚举与监听

**改动**：新建 `packages/app/modules/paseo-dual-display/`，结构照 `paseo-hardware-keyboard`，暂时只做 android：

- `expo-module.config.json`、`package.json`、`android/` 下的 Kotlin 文件。
- `PaseoDualDisplayModule`：`Name("PaseoDualDisplay")`；`Function("enable")`、`Function("getDisplays")`；`Events(...)` 声明上面列出的 4 个事件。
- `enable()` 注册 `DisplayManager.DisplayListener`。added、removed、changed 三种情况都重新计算 `getDisplays()`，发出 `onDisplaysChanged`，并打日志 `displays <JSON>`。state 由 `Display.getState()` 映射而来：`STATE_ON` 对应 `on`，`STATE_OFF` 对应 `off`，其他对应 `unknown`。
- JS：`src/dual-screen/native.ts`（加平台区分的文件）。在 `index.ts` 里，开关打开时调用 `enable()`。

**验收**：

- [ ] 启动后，logcat 里有一条 `displays`，其中 id 0 的 role 为 `top`，id 4（名为 `Screen-2`）的 role 为 `bottom`，两者 state 都是 `on`。
- [ ] 不开 PoC 开关编译出的 APK，logcat 里没有任何 PaseoDual 日志。这一项可以合并到 M7 一起验。

---

## M2 下屏 Presentation + 第二个 RN Surface

**改动**：

- Kotlin `BottomPresentation : Presentation`：
  - `onCreate` 里设置 `window.addFlags(FLAG_NOT_FOCUSABLE or FLAG_NOT_TOUCH_MODAL or FLAG_FULLSCREEN)`、`setCancelable(false)`，并用 immersive 隐藏系统栏（参考规格里提到的 tmc-android 写法）。
  - 内容是 `reactHost.createSurface(context, "PaseoBottomScreen", initialProps)` 返回的 surface 的 `view`，然后调用 `surface.start()`。initialProps 包含 `displayId`、`widthPx`、`heightPx`、`densityDpi`。
  - `reactHost` 用 `(activity.application as ReactApplication).reactHost` 获取。
- **挂载时机**：下屏为 `on` 且上屏 Activity 处于 resumed 状态，才挂载。Activity 用 `appContext.currentActivity` 拿，或者仿照 hardware-keyboard 用 `ReactActivityLifecycleListener` 监听。
- **卸载时机**：下屏变为 `off` 或被移除、Activity 被销毁时，`surface.stop()` 然后 `dismiss()`。Activity 重新 resume，且下屏为 `on` 时重新挂载。
- 全进程只能有一个 BottomPresentation 实例，挂载前先检查。
- 每次挂载和卸载都发出 `onBottomSurfaceState` 事件，并打日志 `surface mounted|unmounted reason=...`。
- JS：在 `index.ts` 里，开关打开时执行 `AppRegistry.registerComponent("PaseoBottomScreen", () => BottomScreenRoot)`。`BottomScreenRoot` 放在 `src/dual-screen/bottom-screen-root.tsx`，暂时只显示"PaseoBottomScreen"、displayId 和尺寸。Provider 只挂 `GestureHandlerRootView`，不用 Expo Router，**不要**挂 `HostRuntimeBootstrapProvider`。

**验收**：

- [ ] 下屏显示"PaseoBottomScreen"、id 4 和尺寸，截图存 `M2/bottom.png`；上屏原版界面正常，截图存 `M2/top.png`。
- [ ] 下屏没有约 70px 的黑边，也没有系统导航栏（看截图）。
- [ ] logcat 中有 `surface mounted id=N live=K`，且整个过程只出现一次；live 始终 ≤ 1。每个 surface 和 Presentation 实例都分配一个递增 id 并写进日志。Presentation 每次重建都新建 surface（`attachView` 只能调用一次），旧的 surface 要 `stop()` 并 `detach()`。
- [ ] 下屏渲染一个使用 Unistyles 主题的现有小组件，能正常显示。如果不能，记入 PROGRESS，下屏改用纯 StyleSheet，不要卡在这一项。
- [ ] 在下屏上点几下（`adb shell input -d 4 tap 600 500`）之后，`adb shell dumpsys window | findstr mTopFocusedDisplayId` 仍为 `0`。

---

## M3 两屏共享状态

**改动**：

- `src/dual-screen/poc-store.ts`：一个 zustand store，包含 `counter`、`increment()`，以及 `keyLog`（最近 30 条，供 M4 用）和 `displays`。
- M2 用来验证 Unistyles 的组件，由执行者从 `packages/app/src/components/` 里挑一个只依赖主题色的最小组件，选择和理由写进 PROGRESS。
- 下屏：`BottomScreenRoot` 显示计数器和一个大的"+1"按钮，放在右上区域，具体坐标写进 PROGRESS，供 adb 点击用。
- 上屏：仿照 `_layout.tsx:569` 附近 `AppDiagnosticHost` 的挂法，加一个右下角浮标 `PocBadge`（开关打开时才渲染），显示计数器，点一下 +1。

**验收**：

- [ ] 用 `adb shell input -d 4 tap <下屏 +1 坐标>` 点 3 次，上屏浮标显示 3（截图）。
- [ ] 用 `adb shell input -d 0 tap <浮标坐标>` 点 2 次，下屏显示 5（截图）。
- [ ] 两边数字一致，没有出现两份互不相通的 store（例如数字各自从 0 开始）。

---

## M4 按键统一入口

**改动**：

- 仿照 `PaseoHardwareKeyboardModule.kt` 里替换 `window.callback` 的做法，给**上屏 Activity 的 window** 和 **BottomPresentation 的 window** 都包一层 callback。**不修改 hardware-keyboard 模块，也不调用 `onExtraWindowCreate`**。只处理手柄来源的事件，真实键盘的事件原样交给 previous。
- **防止重复包装**：hardware-keyboard 会在 onCreate 和 onResume 时调用 `observe()`。先读懂它判断"已经包过"的逻辑，保证不管 onResume 多少次，包装层数都不会增长。
- 只处理手柄键：`KeyEvent.isGamepadButton(keyCode)` 为真，或者事件来源包含 `SOURCE_GAMEPAD`/`SOURCE_JOYSTICK`。`KEYCODE_DPAD_*` 只在来源是手柄，或 `deviceId < 0`（`KeyCharacterMap.VIRTUAL_KEYBOARD`，即 adb 注入，为 PoC 验收而留，代码里要注释说明）时拦截；真实键盘的方向键一律原样交给 previous，不能影响 hardware-keyboard 的列表导航。命中的键发出 `onGamepadKey`，打日志 `key ...`，然后**吃掉**这个事件（return true）。
- **不要拦截 `KEYCODE_BACK`**，系统返回键交给应用原有的逻辑。B 键是 `KEYCODE_BUTTON_B`，吃掉它就能阻止系统把它转换成返回键。
- 输入法正在使用、或下屏处于输入模式时，字母、退格、回车不拦截（这些键也不在上面的手柄键范围内）。
- JS：`poc-store` 订阅 `onGamepadKey`，写进 `keyLog`；下屏显示最近 10 条，格式为 `keyName action window`。

**验收**：依次执行 `adb shell input keyevent`，键码依次为：`KEYCODE_DPAD_UP DPAD_DOWN DPAD_LEFT DPAD_RIGHT BUTTON_A BUTTON_B BUTTON_X BUTTON_Y BUTTON_L1 BUTTON_R1 BUTTON_L2 BUTTON_R2 BUTTON_START BUTTON_SELECT`。

- [ ] logcat 和下屏的按键日志里，14 个键都有 down 和 up 两条，window 为 `top`（截图）。
- [ ] 按完 `BUTTON_B` 后，应用仍在前台（`dumpsys window | findstr mCurrentFocus` 显示 `sh.paseo.debug`），下屏仍在。
- [ ] 先 `input -d 4 tap` 点一下下屏，再注入 `BUTTON_A`：仍然被收到，且 window 为 `top`。
- [ ] 切后台再回来 5 次（`input keyevent KEYCODE_HOME` 加 `monkey -p sh.paseo.debug 1`）之后，注入一次 `BUTTON_A`，日志里只出现一条 `key ... down`（说明包装层数没有增长）。
- [ ] 待补测清单里加一项：外接键盘的方向键在 Paseo 列表里仍然能用。
- [ ] 回归：真机上 adb 无法模拟实体键盘，hardware-keyboard 原有的行为留给用户补测，写进待补测清单。

---

## M5 输入模式：在下屏打字

**改动**：

- Kotlin `setBottomFocusable(focusable)`：true 时 `clearFlags(FLAG_NOT_FOCUSABLE)`，false 时 `addFlags(FLAG_NOT_FOCUSABLE)`，打日志 `focus bottomFocusable=...`。
- 下屏加一个 `TextInput`，设置 `disableFullscreenUI`。由于窗口平时不能获得焦点，直接点输入框弹不出键盘，所以流程是：
  1. 用户点输入框所在的区域（`onPressIn`）→ 调用 `setBottomFocusable(true)` → 等下一帧 → 对输入框 `ref.focus()`。
  2. `onBlur` 或 `onSubmitEditing` → `setBottomFocusable(false)` → 把焦点还给上屏。
- **把焦点还给上屏**：恢复 flags 之后，检查 `mTopFocusedDisplayId` 是否回到 0。如果没有回到 0（焦点落到了下屏的 SecondaryDisplayLauncher 上），按顺序尝试下面三种做法，第一种能用就停：
  - (a) 对上屏 Activity 的 decorView 调用 `requestFocus()`；
  - (b) 用 `FLAG_ACTIVITY_REORDER_TO_FRONT` 在 display 0 上重新 `startActivity` 自己；
  - (c) 其他有依据的办法（写明出处）。
    每种做法的结果都记进 PROGRESS。
- 下屏加一个"发送"按钮：把输入框内容追加到 store 的 `lastSent`，然后清空输入框、让它失焦。上屏浮标显示 `lastSent`。

**"上屏不受影响"的判定**：输入期间，上屏保持可见、不被键盘遮挡、内容照常刷新；这段时间上屏失去焦点是可以接受的。输入结束后，焦点必须回到上屏。

**验收**：

- [ ] 点下屏输入框后，`adb shell dumpsys input_method | findstr /i "displayId"` 显示键盘在 display 4。截图证明不是全屏输入模式，输入框和"发送"按钮仍然可见。
- [ ] 用 `adb shell input text hello` 输入，内容进入下屏输入框（截图）。
- [ ] 点"发送"后，上屏浮标显示 `hello`；`dumpsys window | findstr mTopFocusedDisplayId` 为 `0`；注入 `DPAD_DOWN` 后，日志里的 window 为 `top`。
- [ ] 中文输入需要真人操作，列入待补测清单。

---

## M6 生命周期

**改动**：根据测试结果修补挂载和卸载逻辑。不能出现重复挂载，也不能泄漏旧的 surface。

**验收**（可以自动执行的部分）：

- [ ] 深色模式：先查 `MainActivity` 的 `configChanges` 里有没有 `uiMode`，结论写进 PROGRESS。然后 `adb shell cmd uimode night yes`，等 3 秒，截下屏；再 `night no`，截下屏。要求：live 始终为 1、不崩溃、计数器保留、下屏颜色跟着切换。测完把深色模式恢复成测试前的值（测试前先用 `cmd uimode night` 查一下）。
- [ ] 确定性的 Activity 重建：先记下 `settings get global always_finish_activities` 的原值，再 `settings put global always_finish_activities 1`，然后 HOME → 重新启动应用，重复 3 次。要求：每次 `mounted` 前都有对应的 `unmounted`、live 始终 ≤ 1、计数器保留。**测完必须恢复原值，并再次 get 确认。**这是本计划唯一允许的 settings 写操作。
- [ ] 冷启动：`adb shell am force-stop sh.paseo.debug` 后重新启动，surface 只挂载一次。
- [ ] 切到后台再回来：`adb shell input keyevent KEYCODE_HOME`，等 3 秒，然后 `adb shell monkey -p sh.paseo.debug 1`。下屏恢复，surface 只有一个。
- [ ] 连续执行上面两项各 5 次，应用不崩溃（`adb logcat -b crash -d` 为空）。
- [ ] 关下屏、合盖：adb 做不到，列入待补测清单。

---

## M7 收尾：回归与报告

**验收**：

- [ ] 不带 `EXPO_PUBLIC_THOR_POC` 编一个 APK，装上后：下屏没有我们的内容，logcat 没有 PaseoDual 日志，上屏行为和原版一致（截图）。验完重新装回 PoC 版。
- [ ] `thor-results/T1/SUMMARY.md`：按规格中 Q1–Q5 逐条给出 PASS / PARTIAL / FAIL / 未测，附证据文件名。
- [ ] `thor-results/T1/SUMMARY.md` 里有"**待用户在场补测**"清单，至少包括：真实的物理按键（十字键、ABXY、L/R、L2/R2 扳机的模拟量、Start/Select）、实体返回键、开关下屏、合盖 10 秒再开、下屏中文输入、外接键盘的回归测试、正常使用 5 分钟。
- [ ] `thor-results/T1/SUMMARY.md` 里有"改动的上游文件"清单，每个文件一句原因。
- [ ] 把 PoC 版 APK 作为 GitHub prerelease 发到 origin（tag 为 `p1-poc-<shortsha>`），说明里写上 sha256；地址写进 SUMMARY。
- [ ] 推送 `p1-poc` 分支。

**最后回复总设计师**：分支和最后的提交号、prerelease 地址、每个里程碑的状态（一行一个）、Q1–Q5 的结论、待补测清单、没解决的问题。
