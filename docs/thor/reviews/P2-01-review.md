# P2-01 独立审查

未运行构建、应用或测试；未核验截图。设备现象引用 MATRIX，源码结论独立核对。行号指 `origin/p2-01-overlays`，除非另有说明。

## 阻断

1. **确认框原型不具备声称的接口和语义（代码可确定）。** `overlay-lab/cases.tsx:121–133` 称“返回值保持 `Promise<boolean>`”，但 `BottomConfirmCase` 实际只接收 `visible`、`onCancel`、`onConfirm` 并返回组件；`:135–139` 把关闭和消失都接到 `onCancel`。这既不是 `confirmDialog` 可直接替换的调用接口，也未证明重复关闭、卸载和并发调用的 Promise 结算语义。P2-07 应设计并验证与现有 `utils/confirm-dialog.ts` 一致的接口和行为，不能直接采用此原型。

## 重要

1. **IME 桥可能丢初值或保留旧值（代码可确定其缺少同步机制，实际触发需真机确认）。** `BottomScreenHost.kt:245–247` 在原生创建 probe 后 `requestApplyInsets()`；`overlay-lab/index.tsx:50` 随后通过 effect 订阅，`ime-bridge.ts:16–23` 仅接收后续事件，且取消订阅不重置模块级 store。`BottomScreenHost.kt:251` 仅移除 probe，没有发布归零。事件若先于订阅、窗口重建或订阅重启，状态可能不反映当前窗口。建议设计可读取的当前快照及窗口生命周期归零/代际机制，并验证重建和卸载。dp 计算 `bottomPx / (densityDpi / 160)` 在密度有效时正确，但取整损失小数；原生 probe 的视图注册和移除成对，UI 线程执行依赖调用链，尚未完整核实。

2. **崩溃原因仍不能归为瞬态 detach（代码与证据限制）。** `attempts/crash-find-field-at.txt:3–6` 报 `parameter must be a descendant of this view`，堆栈显示 `findFieldAt$search` 多次递归；`BottomScreenHost.kt:140–144` 在下屏 window 的 ACTION_DOWN 同步调用，`:164–166` 以该 window 的 decor 为目标，`:193–206` 从 decor 开始，只用 `getChildAt(index)` 递归，再以 `decorView.offsetDescendantRectToMyCoords(view, bounds)` 换算。正常稳定的 Android view 树中，每个递归子节点都应是该 decor 后代；另一窗口的 Modal view 不会仅因打开 Modal 就自动成为 decor 的 child。若遍历时 parent 链发生变化、某自定义 ViewGroup 暴露的 child 与 parent 链不一致，或存在其他破坏祖先关系的情况，就可能失败；当前堆栈无法区分这些情形，也不能证明 Modal view 被遍历。`view.rootView === decorView.rootView` 不充分：同根的两个兄弟不是彼此后代。建议在 UI 线程上记录失败时 view 类、parent 链、decor 和窗口身份以定位，再在转换前验证实际 parent 链到达目标 decor；decor 自身单独处理，失效节点跳过。若能将命中测试改为逐层父子坐标变换，也应保留真实树变动情况下的明确处理。需要真机复现验证，不能将某个推测写成已证实根因。

3. **实验性状态不宜直接作为正式桥接。** `overlay-lab/ime-bridge.ts:16–23` 使用模块级 Zustand store 和实验日志；`cases.tsx:198–206` 通过外层 `paddingBottom` 直接移动 dock，未证明与现有 keyboard shift、动画和 safe area 的组合。应保留测量方案作为起点，正式接入现有键盘位移契约并验证生命周期与动画。

## 建议

1. **Portal 的同名覆盖结论成立（代码可确定）。** `packages/app/src/components/ui/floating-panel-portal.tsx:23` 为 `const portalHostElements = new Map<string, View>()`，`:67` 为 `portalHostElements.set(name, host)`；同名后注册者覆盖前者，删除时没有恢复旧值。下屏使用独立名称是合理约束。

2. **Provider 结构初步符合边界，但尚未完成全量核对。** `overlay-lab/providers.tsx:40–76` 按数据、键盘、浮层嵌套，使用共享 `queryClient`，额外挂 `BottomSheetModalProvider` 和独立 host；文件中没有 `HostRuntimeBootstrapProvider` 或 layout mode 发布者。需在正式集成时结合复用地图完整检查所有必需 provider 和顺序。

3. **APK 来源声明成立（代码可确定）。** `git diff -w --ignore-cr-at-eol 7cd441a6f a26610622 -- packages/` 仅显示 `overlay-lab/providers.tsx:65` 起新增的 `THOR(per-window-sheet-stack)` 注释，没有其他 packages 差异。这不独立证明 APK 与提交对应或截图内容。

4. **O6 根因：监听 Activity 窗口，结论有源码支持。** `packages/app/node_modules/react-native-keyboard-controller/android/src/main/java/com/reactnativekeyboardcontroller/extensions/ReactContext.kt:27–31` 的 `content` 是 `currentActivity?.window?.decorView?.rootView?.findViewById(androidx.appcompat.R.id.action_bar_root)`，并非下屏 Presentation 的 content。`views/EdgeToEdgeReactViewGroup.kt:153–172` 执行 `val root = reactContext.content`、`root?.addView(eventView)`，再对该 `eventView` 注册 `setWindowInsetsAnimationCallback` 和 `setOnApplyWindowInsetsListener`。同文件 `:103–106` 还对 Activity 的 root view 安装 inset listener。因此共享 ReactContext 下它测 Activity 窗口，而非第二个窗口；“本次测试 shift 为 0”仍是设备观察，不是所有时刻必为 0 的源码定理。另需注意第二个 `KeyboardProvider` 也会触及同一 Activity root 的 inset listener；对上屏影响需真机验证。

5. **O7 根因：尺寸是共享 Activity 窗口值，断点使用共享 runtime。** `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/deviceinfo/DeviceInfoModule.kt:41–46` 用 `reactApplicationContext.resources.displayMetrics`，再取 `reactApplicationContext.currentActivity` 和 `computeCurrentWindowMetrics(activity).bounds`；`:56–62` 在非 edge-to-edge 时使用该 Activity decor 的 insets，`:70–75,93–100` 导出 `windowPhysicalPixels` 和 `Dimensions`。`node_modules/react-native/Libraries/Utilities/Dimensions.js:51–54,63–75,89,119–126` 从模块级 `dimensions` 读取，以物理像素除 scale，初始化于 `NativeDeviceInfo.getConstants().Dimensions` 并由全局事件更新；`useWindowDimensions.js:21,37–41` 使用 `Dimensions.get('window')` 和同一 change 事件。`packages/app/src/constants/layout.ts:51–53` 通过 `useUnistyles()` 的 `rt.breakpoint` 判断；`node_modules/react-native-unistyles/src/core/useProxifiedUnistyles/useProxifiedUnistyles.ts:10–12` 的 `getMiniRuntime` 返回 `UnistylesRuntime.miniRuntime`。同一 JS runtime 的两个 root 因此不会自动得到各自窗口断点。具体 833×468 和 compact=false 仍是 MATRIX 的设备实测。

6. **O3/O4 原生窗口链支持 Activity 归属，但 display 路由需结合设备证据。** `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/views/modal/ReactModalHostView.kt:275–276` 为 `val currentActivity = getCurrentActivity()` 和 `ComponentDialog(currentActivity ?: context, theme)`；`modules/dialog/DialogModule.kt:120–124,155` 通过 Activity 的 fragment manager 显示 Alert，`AlertFragment.kt:44–45,137–142` 以 `requireActivity()` 传入并创建 `AlertDialog.Builder(activityContext)`。这些源码支持 Activity 窗口链；具体 Android display 选择及 MATRIX 截图在本次未独立复验。

7. **开关关闭与单屏路径（代码可确定，效果未实机复验）。** `packages/app/index.ts:19–25` 仅在 `THOR_POC_ENABLED` 时 require 并注册下屏 root；`dual-screen/poc.ts:7–11` 开关关闭时不调用 `enableDualDisplay`。`PaseoDualDisplayModule.kt:135–147` 的 `sync` 要求 enabled、Activity resumed 且存在开启的 bottom display，否则不 mount；`BottomScreenHost.kt:40–61` 仅在 mount 创建 probe，`:90–94` 卸载移除。`overlay-lab/index.tsx:38–50` 只在下屏组件挂载时 effect 订阅并随 effect cleanup 退订，事件只在 probe callback 触发时由 `PaseoDualDisplayModule.kt:177–181` 发送。故开关关闭或从未发现下屏时不会执行新增 probe、发送 inset 或订阅；`native.android.ts` 仅增加事件类型和订阅函数，`native.ts` 增加无操作实现。`bottom-screen-root.tsx:19–26` 将原 PoC 下屏内容替换为实验页，改变双屏 PoC 行为；不会因单屏而渲染到上屏。模块的既有 Activity lifecycle 和 top key router 仍可能执行，不是本次新引入；不能把开关关闭描述为模块完全不初始化。下屏存在时新增第二个 KeyboardProvider 对上屏 listener 的潜在影响见上条，像素截图只能说明测试时静态画面未变化。

## 对后续卡的影响

- **P2-02：** 下屏尺寸应来自该 surface；IME 状态必须有初始快照和重建/卸载语义。O7 的尺寸路径已核实。
- **P2-03：** provider 没有再挂 runtime bootstrap 是正确方向；跨 root 身份共享尚未审查。
- **P2-07：** 按既定 O2 裁决使用每窗口栈和独立 portal host；确认框接口与生命周期须重新实现并验证；崩溃需另行修复。
- **P2-13：** 下屏优先的窗口栈和按键仲裁需实现并用真实手柄验证。

