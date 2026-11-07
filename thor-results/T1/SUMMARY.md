# P1 双屏 PoC — 结论汇总

> 分支 `p1-poc`。逐步过程、每步证据和踩坑记录见 `PROGRESS.md`，原始证据在本目录 M0–M7 子目录下。

## Q1–Q5

### Q1 同一个 ReactHost 上的第二个 Surface，能稳定渲染吗？— PASS

下屏 Presentation 里挂了 `reactHost.createSurface(presentation.context, "PaseoBottomScreen", props)`
返回的视图，显示尺寸 1240x1080、`onLayout 538x468dp`，与 T0 实测一致；上屏原版 Paseo 同时正常。

窗口属性与三个参考模拟器一致（`M2/windows.txt`）：`ty=PRESENTATION`、
`fl=NOT_FOCUSABLE NOT_TOUCH_MODAL ... FULLSCREEN`、`Requested w=1240 h=1080`、`shown=true`，无导航栏黑边。

证据：`M2/bottom.png`、`M2/top.png`、`M2/windows.txt`、`M7/poc-bottom.png`。
整个过程（多轮安装、灭屏、切后台、输入、按键）没有崩溃，`adb logcat -b crash` 为空。

### Q2 两个 Surface 共享 JS 状态吗？— PASS

同一份 zustand store：下屏点 `+1` 三次，上屏浮标即时变成 `PoC 3`；上屏浮标点两次，下屏变成 `5`。
两侧从同一初值连续计数，没有各从 0 开始的第二份状态。

证据：`M3/top-after-bottom3.png`、`M3/bottom-after-top2.png`。

### Q3 下屏输入：键盘在哪、全屏输入模式、输入后焦点能回到上屏吗？— PARTIAL

能。键盘停靠在下屏（`mInputShown=true`、`imeDisplayId=4`、`targetDisplayId=4`），不是全屏输入模式，
输入框和"发送"按钮都在；`adb shell input text hello` 进入下屏输入框；发送后上屏浮标显示 `sent: hello`。
证据：`M5/bottom-keyboard.png`、`M5/bottom-typed.png`、`M5/top-after-send.png`、`M5/ime.txt`。

代价与限制（这是 P1 最关键的发现）：

1. **必须先让下屏窗口变成可聚焦，而"原地改标志"没用。** 只 `clearFlags(FLAG_NOT_FOCUSABLE)` 之后 IME 仍拒绝：
   `WindowManager: isInputMethodClientFocus: display ID mismatch. from client: 4 from window: 0`。
   可行做法是**重建 Presentation**（不带 `FLAG_NOT_FOCUSABLE`），代价是下屏 Surface 也要重建（日志 `surface mounted id=23` → `id=24`）。
   因此 P2 的输入草稿必须存在 store 里，不能只放在组件 state。
2. **输入期间上屏 Activity 窗口要临时设成 `FLAG_NOT_FOCUSABLE`**，否则 IME 不接受下屏作为客户端。
3. `mTopFocusedDisplayId` 在发送后仍为 4，**下一次触摸上屏**才回到 0；触摸上屏后实测 `mTopFocusedDisplayId=0`，
   再注入 `DPAD_DOWN` 得到 `key DPAD_DOWN action=up window=top`。程序无法直接翻转这个值。
4. Gboard 横屏会进全屏输入模式，`disableFullscreenUI` 只设置 `IME_FLAG_NO_FULLSCREEN`；还需要
   `IME_FLAG_NO_EXTRACT_UI`。RN 的 `TextInputProps` 没有 `imeOptions`，PoC 是在原生侧给 `ReactEditText` 补的标志。

### Q4 按键能统一处理吗？— PASS（真机按键待补测）

上屏 Activity 与下屏 Presentation 的 `window.callback` 都包了一层，手柄键转成 `onGamepadKey` 并带窗口归属；
非手柄键、软键盘键原样交回上一层。与 `paseo-hardware-keyboard` 的共存是"包在它外层 + 只吃手柄键"，
切后台再回来 5 次后按一次键仍只有一条 `key` 日志，没有叠加包装。

14 个键（`DPAD_UP/DOWN/LEFT/RIGHT`、`BUTTON_A/B/X/Y`、`BUTTON_L1/R1/L2/R2`、`BUTTON_START/SELECT`）
各收到 down + up，共 28 条，全部 `window=top`；按完 `BUTTON_B` 应用仍在前台、下屏仍在。
先点下屏再按键，仍为 `window=top` 且 `mTopFocusedDisplayId=0`。

证据：`M4/m4-logcat.txt`、`M4/m4-wrap-check.txt`、`M4/bottom-keylog.png`、`M4/windows.txt`。
说明：以上用手柄键码经 adb 注入验证，**真实手柄与键盘需要人在场补测**。

### Q5 生命周期 — PARTIAL

| 场景                         | 结果                                                                                                                                       | 证据                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| 冷启动                       | `surface mounted` 正好 1 条                                                                                                                | `M6/cold-start.txt`           |
| 灭屏/亮屏（等价下屏 OFF/ON） | 先 `unmounted reason=bottom-off live=0`，再 `mounted id=2 live=1`，计数器保留                                                              | `M6/after-sleep-wake.png`     |
| 切后台再回来 ×3              | 每次 `activity resumed`，无多余挂载，`live` 始终 1，无崩溃                                                                                 | `M6/recreate-logcat.txt`      |
| 深色模式切换                 | Activity 不重建（`configChanges` 含 `uiMode`），无多余 Surface，无崩溃，计数器保留；下屏配色**部分**跟随（输入框变深、页面底色没变）       | `M6/dark.png`、`M6/light.png` |
| Activity 重建                | **未测到**：`always_finish_activities=1` 后 HOME 也未销毁 Activity（ActivityRecord 仍存在），本构建的 `configChanges` 覆盖了旋转/深色/字体 | `PROGRESS.md` M6 一节         |
| 关下屏按钮、合盖             | adb 无法操作，待补测                                                                                                                       | —                             |

## 改动的上游文件

| 文件                               | 为什么改                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `packages/app/index.ts`            | 开关打开时注册下屏 root 组件并调用原生 `enable()`；未打开时不注册、不加载下屏代码                              |
| `packages/app/src/app/_layout.tsx` | 在上屏挂一个 `<ThorPocHost />`（开关关闭时渲染 null）                                                          |
| `scripts/build-apk.mjs`            | 允许 `APP_VARIANT` 由环境变量覆盖（默认仍 `production`）；Windows 下用 shell 启动 npm/npx 并调用 `gradlew.bat` |
| `docs/thor/BUILD.md`               | Thor PoC 构建步骤、Windows 兼容说明、`ANDROID_SDK_ROOT` 冲突与 Metro 缓存注意事项、本机资源设置                |

新增代码全部在 `packages/app/modules/paseo-dual-display/`（Kotlin）与 `packages/app/src/dual-screen/`（TS）。

## 待用户在场补测

- 物理按键：十字键、ABXY、L1/R1、L2/R2（含模拟量扳机）、Start/Select，以及实体 BACK 键。
- 真实按键下按 B：是否只被 JS 路由吃掉，不返回上一页、不退回桌面。
- 输入模式下按实体键：此时应带 `window=bottom`。
- 外接键盘：方向键在 Paseo 列表里仍能用（`hardware-keyboard` 的 overlay 回归）、字母与中文输入正常。
- 关下屏按钮、开下屏、合盖 10 秒再开：下屏是否自动恢复、计数器是否保留。
- 下屏中文输入（Gboard 中文候选、语音听写）。
- 双屏连续使用 5 分钟：卡顿、发热、崩溃。
- 旋转、深浅色同时切换下的观感。

## 构建与产物

- 构建：`APP_VARIANT=development EXPO_PUBLIC_THOR_POC=1`，`npm run build:apk:arm64`，详见 `docs/thor/BUILD.md`。
- APK：`artifacts/paseo-dogfood-arm64.apk`，sha256 `d843e22fe3ef27ac78f4d8c5c8399e1e9aeac41fc0e4ac0751d3f457af9665bf`。
- GitHub prerelease：https://github.com/mailwmj/Thor-paseo/releases/tag/p1-poc-5bad449b5
