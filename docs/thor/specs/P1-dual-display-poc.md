# P1：双屏 PoC 规格（实现 + 真机验收）

> 作者：总设计师。依据：`docs/thor/PLAN.md`、`thor-results/T0/`、`docs/thor/notes/secondary-surface.md`（以开头的核查结论为准）。
> 这是一个**诊断用的 PoC**，不是产品界面。目标是回答 5 个问题，答案决定第 2 阶段的架构。
> 实现者要先读上游 `CLAUDE.md`、`docs/coding-standards.md`、`docs/floating-panels.md`、`docs/expo-router.md` 和 `packages/app/modules/*` 现有模块的写法。

## 要回答的 5 个问题

| #   | 问题                                                                                                                         | 通过标准                                                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | 在同一个 ReactHost 上用 `createSurface` 建第二个 RN Surface，挂进下屏 Presentation，能稳定渲染吗？                           | 下屏显示 RN 内容，上屏的原版 Paseo 照常工作，5 分钟内不崩溃                                                                                                                               |
| Q2  | 两个 Surface 共享 JS 状态吗？                                                                                                | 在任意一块屏改动同一个 zustand store，另一块屏在 100ms 内跟着更新                                                                                                                         |
| Q3  | 下屏平时不可获得焦点。点下屏输入框时临时变为可获得焦点：键盘弹在下屏吗？打的字进下屏的输入框吗？输入结束后焦点能回到上屏吗？ | 点下屏的 `TextInput`（`disableFullscreenUI`），键盘在下屏弹出，不进全屏模式；输入框失焦后，`mTopFocusedDisplayId` 回到 0，十字键再次作用于上屏，而不是落到下屏的 SecondaryDisplayLauncher |
| Q4  | 按键能统一处理吗？                                                                                                           | 平时触摸下屏后焦点仍在上屏（`mTopFocusedDisplayId=0`）；十字键、ABXY、L1/R1、L2/R2、Start/Select 都由同一个 JS 路由收到；B 和 BACK 不会关掉下屏，也不会退回桌面                           |
| Q5  | 生命周期                                                                                                                     | 关下屏、开下屏、合盖再开、上屏 Activity 重建（旋转或改深色模式）、切到后台再回来，这几种情况下，下屏都能自动恢复，不黑屏、不重复挂载、不崩溃                                              |

## 实现范围

### 原生：新建 Expo 模块 `packages/app/modules/paseo-dual-display/`（Kotlin）

- **显示器**：枚举 `DisplayManager.getDisplays(DISPLAY_CATEGORY_PRESENTATION)`，按 PLAN.md 的规则选出下屏；监听 add、remove、change 事件，并且把**状态**（ON/OFF）一起上报；向 JS 发事件 `displaysChanged`，内容包括 `{displayId, name, state, widthPx, heightPx, densityDpi, role}`。
- **Presentation 宿主**：下屏 ON 时创建 Presentation，在里面放 `reactHost.createSurface(presentationContext, "PaseoBottomScreen", props)` 返回的 view；下屏 OFF 或被移除时 `stop()` 并 `dismiss()`；ON 时重新建。整个进程同一时刻**最多只有一个**下屏 Surface。
  - `setCancelable(false)`；用 immersive 全屏去掉约 70px 的导航栏（参考 tmc-android `SecondScreenPresentation.java:45-63`）。
  - 窗口 flags 照搬 DraStic、Azahar、melonDS（见 `thor-results/T0/G-*-windows.txt`）：默认 `FLAG_NOT_FOCUSABLE | FLAG_NOT_TOUCH_MODAL | FLAG_FULLSCREEN`。
  - **输入模式**：下屏的 `TextInput` 获得焦点前，由原生代码去掉 `FLAG_NOT_FOCUSABLE` 并请求焦点；失焦或发送后，恢复 `FLAG_NOT_FOCUSABLE`，并让焦点回到上屏的 Activity。如果系统不会自动把焦点还给上屏，要找出可行的办法，并在报告里写明。
  - 把下屏的尺寸和 density 作为 initialProps 传进去，同时用 `onLayout` 校验。不要依赖下屏 Surface 里的 `useWindowDimensions()`。
- **按键统一入口**：平时按键只会进上屏 Activity；输入模式下也可能进 Presentation。两处的 `dispatchKeyEvent` 都把手柄键转成 JS 事件 `gamepadKey`，内容为 `{keyCode, action, repeatCount, source: "top"|"bottom", deviceName}`，转发后**吃掉**这些事件，不再交给系统，免得 B 退回桌面。文字输入相关的键（IME 正在用时的字母、退格、回车）不要拦截。先看现有的 `modules/paseo-hardware-keyboard` 能不能扩展，能扩展就不另起炉灶。
- **日志**：所有显示器事件、Surface 生命周期、按键事件，都用 tag `PaseoDual` 打到 logcat，方便家里的 agent 直接抓日志填表。

### JS：`packages/app/src/dual-screen/`

- `AppRegistry.registerComponent("PaseoBottomScreen", ...)`：下屏 root 只挂最少的 Provider（手势、主题、Portal），不用 Expo Router，也不再挂一次 `HostRuntimeBootstrapProvider`。
- 一个诊断用的 zustand store `dual-screen-poc-store`：一个计数器，一份最近 30 条按键日志，以及当前的显示器信息。
- **下屏诊断页**：显示器信息、计数器和"+1"按钮、按键日志、一个 `TextInput`（`disableFullscreenUI`）、一个用 Portal 实现的弹层测试按钮。
- **上屏诊断浮标**：在原版界面右下角放一个小浮标，显示同一个计数器，点一下就 +1。
- **构建开关**：所有 PoC 代码都要受构建期变量 `EXPO_PUBLIC_THOR_POC=1` 控制；不设这个变量时，应用和原版完全一样。对上游文件的改动只限于挂接点，交付时要列出改了哪些上游文件。

### 包名：和官方 Paseo 共存

`scripts/build-apk.mjs` 第 19 行把 `APP_VARIANT` 写死成 `"production"`，生成的包名 `sh.paseo` 和 Thor 上的官方版冲突。改成 `APP_VARIANT: process.env.APP_VARIANT ?? "production"`（只改这一行），Thor 版用 `APP_VARIANT=development` 编，得到 `sh.paseo.debug`。切换 variant 时 prebuild 的产物可能残留旧包名，在 BUILD.md 里写明需要先清理什么（比如删掉 `packages/app/android` 再编）。验证方法：`aapt dump badging <apk> | grep package` 或 `adb shell pm list packages | grep paseo`。

### 不做

产品界面、实体键的产品化映射、改协议、改 daemon。

## 交付

1. 代码提交并 push 到 `origin/main`（或者新开 `p1-poc` 分支，在报告里写明），要通过 `npm run typecheck` 和 `npm run lint`。
2. 在 `docs/thor/BUILD.md` 里补上开启 PoC 的构建方法（`EXPO_PUBLIC_THOR_POC=1`）。
3. 列出改动的上游文件清单，每个文件说明为什么要改。

## 真机验收（T1）

结果放在 `thor-results/T1/`：`logcat-PaseoDual.txt`、每一步的上下屏截图，以及 `SUMMARY.md`（逐条回答 Q1 到 Q5，给出 PASS / FAIL / PARTIAL 和证据）。

1. 装 APK，启动应用。下屏出现诊断页了吗？上屏的原版 Paseo 正常吗？（Q1）
2. 在下屏点 +1，上屏浮标跟着变吗？在上屏点 +1，下屏跟着变吗？（Q2）
3. 点下屏的输入框，打一句英文和一句中文：键盘弹在哪？是不是全屏输入模式？上屏还看得见吗？抓一次 `adb shell dumpsys input_method`。然后让输入框失焦（发送或点空白处），抓 `dumpsys window | grep mTopFocusedDisplayId`，再按十字键，看是不是上屏在响应。（Q3）
4. 先点上屏，依次按十字键、ABXY、L1/R1、L2/R2、Start/Select、B；再点下屏，同样按一遍。下屏的按键日志里每个键都有吗？source 对吗？按 B 之后，下屏还在吗？应用退出了吗？（Q4）
5. 下屏点"弹层测试"：弹层出现在哪块屏？（Q4 的附带项，用来验证 Portal 方案）
6. 依次做：关下屏 → 开下屏 → 合盖 10 秒再开 → 切到深色模式再切回来 → 按 Home 键让应用回到后台，再切回来。每一步之后，下屏的诊断页恢复了吗？计数器的值保留了吗？（Q5）
7. 双屏都开着用 5 分钟，在上屏正常和 agent 对话，有没有卡顿或崩溃？（Q1）
