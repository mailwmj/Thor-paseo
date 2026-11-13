# P2-01 能力矩阵：下屏的浮层、弹窗和键盘

> 诊断和裁决卡。所有"最终证据"都来自本文末尾写明的那个 APK（sha256 + 提交号）；诊断阶段（dev-loop / build-fast 编的 debug 或中间版本）的截图单独标为"诊断阶段"。
> 实验页在 `packages/app/src/dual-screen/overlay-lab/`（受 `EXPO_PUBLIC_THOR_POC` 控制），下屏入口是 `packages/app/src/dual-screen/bottom-screen-root.tsx`。

## 0. 结论表

| #             | 结果                             | 一句话原因                                                                                          | 证据                                                                                       |
| ------------- | -------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| O1 Portal     | 直接复用（两个小前提）           | 下屏自带 PortalProvider + 独立 host 名后，Portal 画在下屏且触摸可达；用默认 host 名会和上屏互相覆盖 | `final/02`、`final/03`、`diagnostic/portal-isolation-log.png`                              |
| O2 Sheet      | 需要桥接（已裁决：每窗口一个栈） | 跨 root 继承不了上屏的 modal 栈（context 为 null），只能每窗口一个栈；compact 判定还读的是上屏断点  | `final/01`、`final/04`、`final/windows-sheet.txt`、`final/08`                              |
| O3 RN Modal   | 不可行（下屏禁用）               | 从下屏打开时窗口出现在 display 0（上屏），下屏不显示；Modal 开着点下屏还会崩                        | `final/05-o3-modal-top.png`、`final/windows-modal.txt`、`attempts/crash-find-field-at.txt` |
| O4 Alert      | 不可行（下屏禁用），已给桥接原型 | `Alert.alert` 同样开到上屏；用下屏自己的 sheet 做确认框即可替代                                     | `final/06`、`final/07`、`final/08`、`final/windows-alert.txt`                              |
| O5 系统选择器 | 只能接受它在上屏；返回后要补焦点 | 选择器是系统 Activity/Dialog，开在 display 0；返回后 IME 客户端已回上屏，键盘不自动恢复             | `final/12`、`final/13`、`final/o5-picker-windows.txt`、`final/o5-after-back-ime.txt`       |
| O6 键盘测量   | 需要桥接（原型已验证）           | 下屏 IME 正常，但 keyboard-controller 量的是 activity 窗口，下屏 shift 恒为 0，dock 被键盘盖住      | `final/10`、`final/o6-ime.txt`、`diagnostic/dock-without-ime-bridge.png`                   |
| O7 断点/尺寸  | 需要桥接                         | 下屏 root 里的 `useWindowDimensions`/`Dimensions` 报的是上屏 833×468dp，compact=false               | `final/01`（日志）                                                                         |
| O8 拼音浮层   | 不需要改                         | 同一块屏、同一个 Gboard，系统设置和我们的输入框表现逐像素一致                                       | `final/11`、`final/11b`                                                                    |

## 1. 每项细节

### O1 Portal

- 原因：`@gorhom/portal` 的 Context 不跨 RN root，`portalHostElements` 又是模块级 Map。
- 证据：下屏没有 PortalProvider 时日志记 `'PortalDispatchContext' cannot be null`，上屏同时弹 Render Error（诊断阶段探针，`diagnostic/portal-isolation-log.png`、`diagnostic/portal-isolation-render-error-top.png`）。
- 自带 provider + `thor-bottom-floating-panels` 后：Portal 画在下屏，点 Portal 内按钮出现 `O1 Portal 内的按钮被点击（触摸到达 Portal 子树）`（`final/03-o1-portal-touch.png`）。
- host Map 覆盖实验（`final/02`、`final/03` 的日志）：默认 host 先是 `833×468`（上屏）→ 下屏挂一个同名 host 后变成 `538×468`（下屏）→ 卸掉下屏同名 host 后是 `null`（上屏条目已永久丢失，虽然上屏 host 还在）。
- 建议：下屏永远用自己的 host 名。
- 上游改动：无。

### O2 Sheet

- 原因：Gorhom 的 modal 栈存在 React context 里，下屏 root 读到 `null`（`final/01-lab-bottom.png`：`02 gorhom modal 队列 context: null`）。下屏自带 `BottomSheetModalProvider` 后正常：sheet 画在 display 4 的窗口内，paseo 窗口仍只有两个（`final/windows-sheet.txt`），可触摸、可关闭（`final/04-o2-sheet-bottom.png`）。
- 独立缺陷：`useIsCompactFormFactor()` 两屏读同一个 UnistylesRuntime（833dp），sheet 打开时日志 `02 sheet 打开时 compact=false`，实际走的是桌面/原生对话框分支，不是 composer 在手机上用的 compact sheet（形态见 `final/04`）。
- **裁决（总设计师已批准，双屏模式的例外）**："每个窗口一个栈"。理由：gorhom 把 modal 渲染进 provider 所在的 React 树，就算能把上屏的 context 转到下屏，sheet 也只能画在上屏窗口里，跨 root 共用一个栈在物理上做不到；上游要求一个栈是为了"sheet 里再开的 sheet 叠上去、关掉后露出下面那个"，这个语义在每个窗口内部仍然成立。
- 后续卡必须遵守的约束：
  1. 只在双屏模式下生效。下屏 root 只多挂一个 `BottomSheetModalProvider`，所有 sheet 仍走 `IsolatedBottomSheetModal` / `SheetHostScope`；不复制、不改写上游组件，不做第三种弹层引擎。单屏行为与上游完全一致。
  2. 下屏触发的 sheet 只进下屏的栈，上屏触发的只进上屏的栈，永远不跨窗口 present。
  3. 手柄 A/B/Back 按"下屏栈优先，其次上屏栈"交给有 sheet 打开的那个窗口的最上层 sheet（实现在 P2-07 与 P2-13）。
  4. 挂下屏 provider 的位置加注释 `// THOR(per-window-sheet-stack): …` 写明原因并链到这条结论。
- compact 判定仍需要 surface 尺寸入口（与 O7 同一个改动）：`components/adaptive-modal-sheet.tsx` + `constants/layout.ts`。

### O3 RN Modal

- 原因：RN Modal 建的是 activity 的 Dialog 窗口，displayId 跟 activity。
- 证据：`final/windows-modal.txt` 多出 `Window #20 … MainActivity mDisplayId=0`；`final/05-o3-modal-top.png` 上屏被整块遮罩，`final/05-o3-modal-bottom.png` 下屏只有 dim。
- 附带：Modal 打开期间点下屏，必现崩溃（`attempts/crash-find-field-at.txt`，见第 3 节）。
- 建议：下屏的对话框/确认/选择一律走本屏 Sheet 或 Portal。
- 上游改动：无（改调用点）。

### O4 Alert

- 证据：`final/windows-alert.txt` 新增 `mDisplayId=0` 的窗口，`final/06-o4-alert-top.png` 可见，`final/o5-…` 之外还有 `final/08` 里的 `04 confirmDialog 打开 → 04 确认结果 false`。
- 桥接原型（`BottomConfirmCase`，`final/07-o4-bottom-confirm.png`）：下屏自己的 sheet 确认框，画在下屏、不新增窗口、按钮可点，日志 `04 下屏确认框：确定 / 取消`；调用点保持 `Promise<boolean>`。
- 建议：下屏确认框由 Thor 侧封装提供，语义与 `confirmDialog` 一致。
- 上游改动：无（`utils/confirm-dialog.ts` 不动）。

### O5 系统选择器

- 证据：`final/12-o5-picker-top.png`（上屏是系统文件选择器）、`final/o5-picker-windows.txt`（`PickActivity mDisplayId=0`）。
- 返回后：`final/13-o5-after-back.png` 的序列是 `08 输入框获得焦点 → IME inset=603px → DocumentPicker 打开 → inset=0 → 文件返回 0 个`；`final/o5-after-back-ime.txt` 为 `mCurTokenDisplayId=0`、`mInputShown=false`，且没有 `08 输入框失去焦点`。
- 建议：接受选择器开在上屏；返回后由 Thor 侧重新要焦点/键盘。
- 上游改动：无。

### O6 键盘

- 下屏 IME 正常：`final/o6-ime.txt`（`mCurTokenDisplayId=4`、`mInputShown=true`、`InputMethod mDisplayId=4`）。
- 但 shift 恒为 0：`react-native-keyboard-controller` 把 inset 回调挂在 activity 的 content view 上（`EdgeToEdgeReactViewGroup.setupKeyboardCallbacks` 用 `reactContext.content`/`currentActivity`），下屏窗口的 IME 传不到；诊断阶段 `diagnostic/dock-without-ime-bridge.png` 里 dock 的输入行被键盘盖住。
- 桥接原型：原生从下屏窗口 insets 读 `ime inset bottom=603 densityDpi=369`（=261dp），广播到 JS，dock 用它抬起；日志 `06 下层 IME 实测 inset=603px (261dp)`，关键盘回落 `inset=0px (0dp)`（`final/10-o6-dock-with-keyboard.png`）。
- 上屏不受影响：`final/09-o6-top-before.png` 与 `final/10-o6-top-with-keyboard.png` 逐像素 diff 为空。
- 建议：下屏的键盘位移用本窗口的 inset；不要复制 dock 布局算法。
- 上游改动：无（`packages/app/modules/paseo-dual-display/` 加事件）。

### O7 断点/尺寸

- 证据（`final/01-lab-bottom.png` 日志）：`compact=false useWindowDimensions=833x468 Dimensions.get=833x468`，而同一时刻本屏 `onLayout=468dp`、native 传的是 `1240×1080px @369dpi`（=538×468dp）。
- 建议：把 surface 尺寸传进下层 subtree，用它判定 compact 与容器宽度；不全局改断点，也不在下屏调用 `setLayoutMode`。
- 上游改动：需要 `components/adaptive-modal-sheet.tsx` 等给一个 surface 尺寸入口（和 O2 是同一个改动）。

### O8 拼音组词浮层

- 我们的输入框：`final/11-o8-pinyin-lab.png`；系统设置搜索框：`final/11b-o8-pinyin-settings.png`。
- 两边的组词串（`ong`）都在键盘左上角同一相对位置，候选条都在键盘第一行上方；两次输入都丢了最开始两下，说明是我们之外的输入法行为。
- 建议：不改；`CursorAnchorInfo` / `requestCursorUpdates` 方向不必再走。
- 上游改动：无。

## 3. 附带发现（不属于本卡范围，但不该被埋掉）

**下屏点一下就崩**（`attempts/crash-find-field-at.txt`）：P1.5 的输入法修复 `BottomScreenHost.findFieldAt` 里 `offsetDescendantRectToMyCoords` 抛
`IllegalArgumentException: parameter must be a descendant of this view`。触发条件是命中测试期间被点的 view 已不在 decorView 树里；实测在 RN Modal 打开时点下屏必现（16:29:13 抓到，之后同一操作再复现）。这是 P1.5 的既有缺陷，不是本卡引入，但它会毁掉"下屏永远可用"的前提，建议单独开卡（命中测试前判断 `view.rootView === decorView.rootView`，或对瞬态 detach 安全）。

## 4. 未验证 / 需要真人确认

- **O6 的上屏 timeline 视口与终端行列数**：本次上屏没连 daemon，只有欢迎页。替代证据是上屏截图逐像素不变 + 上屏窗口未被 IME 改变；真正的 timeline/终端需要在接上 daemon 后复测（P2-10 会再遇到）。
- **O5 的实际使用体验**（选择器在上屏、要抬头看、返回后要点一下）：需要真人用一次判断可接受性。
- **手柄 A/B 对浮层的作用**：本卡用 `input keyevent KEYCODE_BUTTON_A/B` 注入，日志证明键到达下屏窗口（`key BUTTON_A action=down window=bottom`），**B 不会关掉 sheet、不会退出应用**；但没有浮层响应该按键（符合预期，P2-13/P2-14 才接）。真实手柄留 P2-13 验收。
- **O2 的"每窗口一个栈"**：总设计师已批准（约束见第 1 节 O2），不再是待定项。

## 5. 本卡产出的桥接原型（都在 `packages/app/src/dual-screen/` 下，P2-02 会删）

| 文件                                                                                         | 作用                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `overlay-lab/providers.tsx`                                                                  | 下屏最小 provider 树：QueryClient / I18n / SafeArea / Lucide / KeyboardProvider / KeyboardShiftProvider / Toast / Portal / BottomSheetModal + `thor-bottom-floating-panels` host |
| `overlay-lab/ime-bridge.ts`、`native.ts`、`native.android.ts`、`modules/paseo-dual-display/` | 本窗口 IME inset 的桥：原生从下屏窗口 insets 取值广播，JS 折成 dp                                                                                                                |
| `overlay-lab/cases.tsx` 的 `BottomConfirmCase`                                               | 下屏确认框，替代 `Alert.alert`，保持 `Promise<boolean>`                                                                                                                          |

## 6. 证据来源

- 最终 APK：`artifacts/paseo-dogfood-arm64.apk`，**sha256 `31936ae2118346b87ac59c217448c5ee12bb9cd4e0338dc7e038d0d9808125a3`**，由提交 **`a26610622`** 编出（`scripts/thor/build-poc.ps1`，7m22s）。装这个 APK 复测过的项：实验页启动、O1 的 host 覆盖日志、O2 sheet 在下屏窗口（`final/windows-sheet.txt` 仍只有两个 paseo 窗口）、O6 的 IME inset 603px/261dp 与 dock 位置（`final/10-o6-dock-with-keyboard.png`、`final/o6-ime.txt`）、O7 的 `compact=false 833x468` 日志。其余各项的证据来自上一个同一份代码的 APK（`7cd441a6f`，sha256 `ade38593…2a2b6`），两者之间只差一条注释与文档。
- 诊断阶段截图只用于"下屏没有 PortalProvider"和"没桥接时 dock 被盖住"两条，存 `diagnostic/`。
- 设备设置：开测前读过 `ime_fixed=0 / ime_show_on_second=null / screen_focus_lock=0 / dual_screen_display_mode=0`（`baseline.txt`），**全程没有改动任何设备设置**；`am start --display 4` 只是打开系统设置观察输入法，没有写入。
- 检查：`npm run typecheck`、`oxlint`、`oxfmt --check` 通过；Kotlin 改动后 `:paseo-dual-display:testDebugUnitTest` 通过（20s）。
