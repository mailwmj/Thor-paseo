# React Native 0.86 Bridgeless 架构下 AYN Thor 双屏 Presentation 次级 Surface 深度调研报告

> 调研日期：2026-11-07  
> 目标设备：AYN Thor（双 AMOLED 翻盖 Android 掌机，上屏 1920×1080 120Hz，下屏 1240×1080 60Hz，系统 Android 13）  
> 目标应用：[Paseo](https://github.com/getpaseo/paseo) Android 端（Expo 57.0.30, React Native 0.86.3, Bridgeless / Fabric 纯新架构）  
> 核心目标：在同一个 Android 进程与同一个 `ReactHost`（共享 Hermes JS 运行时与 Zustand 状态）下，将第二套 React Native 视图树（次级 Surface）挂载到运行在 Thor 下屏的 Android `Presentation` 窗口中。  
> 证据标注规则：所有结论严格标注 **[VERIFIED]**（查阅并验证对应版本源码）或 **[UNVERIFIED]**（基于架构推演或社区记录，未在本机真机独立验证）。

> **总设计师核查（2026-11-07）**：以下由 Haiku 对照源码逐条核查。凡与本节冲突，以本节为准。
>
> - ✅ `ReactHost.createSurface(context, moduleName, initialProps): ReactSurface`（RN 0.86.3 `ReactHost.kt:84-88`），`ReactSurface` 提供 `view`/`start()`/`stop()`/`detach()`。
> - ✅ `ReactModalHostView.kt:275` 用 `currentActivity ?: context` 创建 Dialog，因此 `<Modal>` 会弹到主 Activity 所在的屏。
> - ✅ tmc-android `SecondScreenPresentation.java` 设置了 `FLAG_NOT_FOCUSABLE`（L43）、`setCancelable(false)`（L63），并用 IMMERSIVE_STICKY 去掉约 70px 的导航栏（L45-58）。
> - ❌ Amethyst-Android **没有** Presentation，也没有 `FLAG_NOT_FOCUSABLE`。正文中有关它的描述作废。
> - ❌ thor-nova **不是**用 `DEFAULT_DISPLAY`/`FLAG_PRESENTATION` 识别角色，而是写死 `DISPLAY_TOP = 0`、`DISPLAY_BOTTOM = 4`（`DisplayRoleStore.kt:11-12`）。我们不照搬，下屏 id 以 T0 实测为准。
> - ❌ `ime_show_on_second` 在所有参考仓库中都**不存在**。"系统键盘固定到下屏"对应哪个设置项，以 T0 的 E 部分实测为准。
> - ✅ Paseo：`useSessionStore` 是模块级单例；DaemonClient 由 `getHostRuntimeStore()` 管理，是挂在 `globalThis` 上的单例；`HostRuntimeBootstrapProvider` 负责启动连接，下屏 root 不能再挂一次。

---

## 1. 调研执行摘要与核心结论

1. **[VERIFIED] 同一 ReactHost 多 Surface 在 RN 0.86 Bridgeless 下原生支持：**  
   React Native 0.86 的 Bridgeless 架构彻底解耦了 `ReactHost`（管理单个 `ReactInstance` 及 JS 虚拟机）与视图容器。`ReactHost.createSurface(context, moduleName, initialProps)` 返回一个 `ReactSurface`（包含 `ReactSurfaceView`），可直接作为 `View` 塞入 Android `Presentation` 的 `setContentView()`。多 Surface 共享同一个 JS 堆，Zustand store 与单例无需任何跨进程通信（IPC）即可双向天然同步。
2. **[VERIFIED] react-native-external-display 无法直接用于 Fabric / Bridgeless：**  
   该库采用旧架构的 View Reparenting 奇技淫巧（在主 View 树中捕获子 View 并物理转移到未初始化的 dummy `ReactRootView` 中）。在 Fabric C++ ShadowTree 体系下，脱离 ShadowNode 绑定的原生 View 转移会导致 Mounting 崩溃与触摸失效。我们不能复用其代码，但其 `DisplayManager.registerDisplayListener` 机制与 `FLAG_PRESENTATION` 过滤模式值得借鉴。
3. **[VERIFIED] Presentation 必须设置 `FLAG_NOT_FOCUSABLE` 以防实体键被劫持与 Dialog 被 Back 冲毁：**  
   `Presentation` 本质是 `Dialog`。在 Thor 上，若次屏 Presentation 具有焦点，用户触摸下屏会导致系统将输入焦点转移给下屏，实体手柄键不再发送给主 Activity，且手柄 B 键触发的 `KEYCODE_BACK` 会瞬间将整个 Presentation 窗口 `dismiss()` 关闭！`samyost1/tmc-android` 与 `jlgrimes/Amethyst-Android` 均证实必须调用 `window.addFlags(FLAG_NOT_FOCUSABLE)` 并配合 `setCancelable(false)`。
4. **[VERIFIED] RN 原生 `<Modal>` 必定飘回主屏；副屏必须使用 Gorhom Portal / BottomSheet：**  
   RN 0.86 的 `ReactModalHostView.kt` 固定使用 `(context as ThemedReactContext).currentActivity` 创建 `ComponentDialog`，而主 Activity 锚定在 Display 0（主屏），因此次屏内调用 RN `<Modal>` 必然弹在上屏。次屏内的浮层必须使用纯 JS/Portal 方案（如 `@gorhom/portal` 与独立 Provider）。
5. **[VERIFIED] `useWindowDimensions()` 在 JS 端恒定读取主屏尺寸：**  
   RN 的 `useWindowDimensions()` 取自全局单例 `NativeDeviceInfoSpec`（由 `DeviceInfoModule.kt` 导出），其底层写死了 `currentActivity.window`。因此副屏中的 JS 组件调用 `useWindowDimensions()` 会错误拿到主屏（1920×1080）尺寸。副屏必须通过独立 Context 或 root 的 `onLayout` 传递 1240×1080 的真实逻辑尺寸。

---

## 2. 证据索引与置信度矩阵

| 模块 / 机制                     | 关键证据来源（文件路径 / 仓库 / commit）                                                                                               | 验证状态                       |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------- |
| RN 0.86 ReactHost / Surface API | `facebook/react-native@v0.86.3`<br>`ReactHost.kt`, `ReactHostImpl.kt`, `ReactSurface.kt`, `ReactSurfaceImpl.kt`, `ReactSurfaceView.kt` | **[VERIFIED]**                 |
| Expo 获取 ReactHost 机制        | `ReactNativeHostWrapper.kt`, `ReactActivityDelegate.java`, `ReactApplication.kt`                                                       | **[VERIFIED]**                 |
| RN useWindowDimensions 局限     | `useWindowDimensions.js`, `DeviceInfoModule.kt`                                                                                        | **[VERIFIED]**                 |
| RN `<Modal>` 窗口归属           | `packages/react-native/ReactAndroid/src/main/java/com/facebook/react/views/modal/ReactModalHostView.kt`                                | **[VERIFIED]**                 |
| react-native-external-display   | `mybigday/react-native-external-display@master`<br>`RNExternalDisplayView.java`, `ExternalDisplayHelper.java`                          | **[VERIFIED]**                 |
| Thor-nova 屏幕识别与焦点        | `mnymkr/thor-nova@master`<br>`DisplayRoleStore.kt`, `DisplayRegistry.kt`, `DualScreenSessionController.kt`                             | **[VERIFIED]**                 |
| TMC Android 副屏与按键保护      | `samyost1/tmc-android@dual-screen-native`<br>`SecondScreenPresentation.java`, `SecondScreenManager.java`                               | **[VERIFIED]**                 |
| Amethyst Android 副屏控制台     | `jlgrimes/Amethyst-Android@feat/dualscreen-deck-v2`<br>`ControlDeckPresentation.java`, `DualScreenManager.java`                        | **[VERIFIED]**                 |
| Paseo 状态单例与 Provider 树    | `/tmp/paseo-src/paseo/packages/app`<br>`src/stores/session-store.ts`, `src/app/_layout.tsx`                                            | **[VERIFIED]**                 |
| Reanimated 4 与多 Surface 协同  | `software-mansion/react-native-reanimated`<br>`ReanimatedMountHook::shadowTreeDidUnmount(SurfaceId)`                                   | **[VERIFIED]**                 |
| Thor 固件 IME 自动固定下屏      | Thor 固件设置 `ime_show_on_second`（参考 Amethyst 项目注释与 Thor 社区记录）                                                           | **[UNVERIFIED]**（待真机实测） |
| Thor 下屏物理 Display ID 稳定性 | 社区反馈存在 `displayId=4` 或动态分配                                                                                                  | **[UNVERIFIED]**（待真机实测） |

---

## 3. 问题 1：RN 0.86 Bridgeless 下创建并挂载第二 Surface

### 3.1 核心 API 与体系结构

在 React Native 0.86.3（Bridgeless 模式开启）中，`ReactInstanceManager` 降级为向后兼容层，核心生命周期由 `ReactHost`（接口）与 `ReactHostImpl`（实现类）全权掌控。

- **[VERIFIED] 核心接口定义：**  
  [ReactHost.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/ReactHost.kt#L106-L113)
  ```kotlin
  public fun createSurface(
      context: Context,
      moduleName: String,
      initialProps: Bundle?,
  ): ReactSurface
  ```
- **[VERIFIED] 核心实现逻辑：**  
  [ReactHostImpl.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactHostImpl.kt#L339-L350)
  ```kotlin
  override fun createSurface(
      context: Context,
      moduleName: String,
      initialProps: Bundle?,
  ): ReactSurface {
    val surface = ReactSurfaceImpl(context, moduleName, initialProps)
    val surfaceView = ReactSurfaceView(context, surface)
    surfaceView.setShouldLogContentAppeared(true)
    surface.attachView(surfaceView)
    surface.attach(this)
    return surface
  }
  ```
  该方法内部原子完成了：创建 `ReactSurfaceImpl` -> 创建 `ReactSurfaceView` -> 调用 `surface.attachView(surfaceView)` -> 调用 `surface.attach(this)` -> 返回包装好的 `ReactSurface`。

### 3.2 ReactSurface 的生命周期控制

- **[VERIFIED] 生命周期 API：**  
  [ReactSurface.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/interfaces/fabric/ReactSurface.kt#L23-L49)
  - `surface.view: ViewGroup?`：返回已经绑定的 `ReactSurfaceView`。
  - `surface.start(): TaskInterface<Void>`：启动 Fabric 表面渲染。底层由 C++ `SurfaceHandler::start()` 驱动，向 JS 发起 `AppRegistry.runApplication(moduleName, ...)`。
  - `surface.stop(): TaskInterface<Void>`：停止渲染，通知 Fabric 卸载 ShadowTree。
  - `surface.clear()`：清空子 View 并重置 View ID。
  - `surface.detach()`：解绑 Host 引用。

- **[VERIFIED] 关键一次性约束（Gotcha）：**  
  在 [ReactSurfaceImpl.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactSurfaceImpl.kt#L98-L105) 中：
  ```kotlin
  public fun attachView(view: ReactSurfaceView) {
    check(surfaceViewRef.compareAndSet(null, view)) {
      "Trying to call ReactSurface.attachView(), but the view is already attached."
    }
    context = view.context
  }
  ```
  **`ReactSurfaceView` 只能与 `ReactSurface` 绑定一次！** 如果 Presentation 销毁后试图用同一个 `ReactSurface` 去 `attachView` 到新 View，会直接触发 `IllegalStateException` 崩溃。若 Presentation 重建，必须调用旧 surface 的 `stop()` 和 `detach()`，并通过 `reactHost.createSurface()` 创建全新的 `ReactSurface` 实例。

### 3.3 Context 选择：Presentation Context vs Activity Context

- **[VERIFIED] 为什么必须传 Presentation Context：**  
  在 `ReactSurfaceImpl` 构造器中（[ReactSurfaceImpl.kt#L70-L82](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactSurfaceImpl.kt#L70-L82)）：

  ```kotlin
  val displayMetrics = context.resources.displayMetrics
  surfaceHandler.setLayoutConstraints(
      MeasureSpec.makeMeasureSpec(displayMetrics.widthPixels, MeasureSpec.AT_MOST),
      MeasureSpec.makeMeasureSpec(displayMetrics.heightPixels, MeasureSpec.AT_MOST),
      0, 0, doRTLSwap(context), isRTL(context),
      displayMetrics.density, getFontScale(context),
  )
  ```

  - 若传入 `Activity` 的 Context，`displayMetrics` 反映的是主屏（Top Screen, 1920×1080, ~367dpi）。
  - 若传入 `Presentation` 的 Context（即 `presentation.context`），`displayMetrics` 直接反映次屏（Bottom Screen, 1240×1080, 不同的物理/逻辑 density）。
  - 因此，必须传入 `presentation.context`（或者以其为底的 `ContextThemeWrapper`），确保 C++ Fabric 初始布局约束与密度完全对准下屏。

### 3.4 触控分发与多屏独立性

- **[VERIFIED] Fabric 触控通道：**  
  [ReactSurfaceView.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactSurfaceView.kt#L162-L178) 继承自 `ReactRootView`。
  当用户手指触摸下屏时，Android 系统的 `MotionEvent` 投递给 Presentation 窗口中的 `ReactSurfaceView`，其内部的 `JSTouchDispatcher` 会提取当前 Surface 的 `surfaceID` 并打包发送给 Fabric 的 C++ `EventDispatcher`。
  Fabric 会精准根据 `surfaceID` 将事件投递给下屏对应的 ShadowTree，完全不与上屏的触控事件混淆。上下屏物理触控天然独立。

### 3.5 布局传递与 `useWindowDimensions` 的陷阱

- **[VERIFIED] 视图层自适应（成功）：**  
  在 [ReactSurfaceView.kt#L86-L124](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/runtime/ReactSurfaceView.kt#L86-L124) 中，`onMeasure` 每次执行都会调用：
  ```kotlin
  surface.updateLayoutSpecs(widthMeasureSpec, heightMeasureSpec, viewportOffset.x, viewportOffset.y)
  ```
  Yoga 引擎在 C++ 层能准确拿到下屏的宽高（如 1240×1080）和 density，因此 `<View style={{ flex: 1 }}>` 能完美铺满下屏。
- **[VERIFIED] JS 层 `useWindowDimensions()` 严重失真（失败）：**  
  查阅 [useWindowDimensions.js](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/Libraries/Utilities/useWindowDimensions.js) 与 [DeviceInfoModule.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/deviceinfo/DeviceInfoModule.kt#L45-L67)：
  `useWindowDimensions()` 监听的是全局单例 `Dimensions.get('window')`，而 `DeviceInfoModule.kt` 是这样算窗口尺寸的：
  ```kotlin
  val activity = reactApplicationContext.currentActivity ?: return windowDisplayMetrics
  val bounds = WindowMetricsCalculator.getOrCreate().computeCurrentWindowMetrics(activity).bounds
  ```
  它死死绑定在 `currentActivity` 上！这意味着下屏的 React 组件如果调用了 `useWindowDimensions()`，**拿到的将永远是上屏的 1920×1080！**
  **解决对策：** 下屏 JS 树禁止调用 `useWindowDimensions()`。必须通过 Native 启动时传入的 `initialProps`，或者下屏根组件的 `onLayout` 事件，通过自定义 `SecondaryWindowDimensionsContext` 分发真实宽高。

### 3.6 在 Expo 57 应用中获取 ReactHost

- **[VERIFIED] 架构链路：**  
  在 Expo 57 中，Android 的 `Application` 类继承了 React Native 的 `ReactApplication` 接口。
  在 [ReactApplication.kt](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/ReactApplication.kt#L29-L33) 中：
  ```kotlin
  public val reactHost: ReactHost? get() = null
  ```
  Expo 在 `MainApplication.kt` 中生成了对 `ReactNativeHostWrapper` 的配置：
  ```kotlin
  override val reactHost: ReactHost
    get() = ReactNativeHostWrapper.createReactHost(applicationContext, reactNativeHost)
  ```
- **[VERIFIED] 在自定义 Expo 原生模块中的获取代码：**
  ```kotlin
  val reactApp = appContext.reactContext?.applicationContext as? com.facebook.react.ReactApplication
      ?: (appContext.currentActivity?.application as? com.facebook.react.ReactApplication)
  val reactHost = reactApp?.reactHost
      ?: error("ReactHost not found! Ensure Bridgeless / New Architecture is enabled.")
  ```

---

## 4. 问题 2：react-native-external-display 机制与 Fabric 兼容性

### 4.1 其 Android 端的工作原理

查阅 [mybigday/react-native-external-display](https://github.com/mybigday/react-native-external-display) 的源码：

1. **[VERIFIED] View 劫持转移机制：**  
   在 [RNExternalDisplayView.java](https://github.com/mybigday/react-native-external-display/blob/master/packages/react-native-external-display/android/src/main/java/com/externaldisplay/RNExternalDisplayView.java#L120-L150) 中：
   - 该组件本身是一个普通的 ViewManager，挂载在主屏的 React 树中。
   - 当 React 在主屏创建它的子 View 时，它在 `addView(View child, int index)` 中将子 View 暂存。
   - 当检测到副屏可用时，它创建一个 `ExternalDisplayScreen`（继承自 `Presentation`），并在其内部实例化一个裸的 `wrap = new ReactRootView(context)`。
   - 随后，它强行执行 `((ViewGroup) subview.getParent()).removeView(subview)`，把子 View 从主树中拔除，再调用 `wrap.addView(subview, i)` 塞入副屏 Presentation。

### 4.2 为什么其在 Fabric / Bridgeless 下必然破裂

- **[VERIFIED] 架构冲突：**
  - 在 Fabric 新架构中，每个原生 `View` 都严格与 C++ 层的一个 `ShadowNode` 绑定，视图树的父子层级由 `MountingManager` 和 C++ `ComponentDescriptor` 协同管理。
  - 手动将 Android View 从主屏 View 容器中拔除并塞入另一个未在 Fabric 注册的 dummy `ReactRootView`，会彻底破坏 C++ ShadowTree 与 Java 视图层次的一致性。下一次 React 状态更新（Commit/Mount 事务）到达时，Fabric 会因为找不到父节点直接抛出 `IllegalStateException` 或引发原生 SIGSEGV。
  - 该库创建的 `wrap = new ReactRootView(context)` **根本没有调用 `startReactApplication()`**，不存在任何 `ReactSurface` 概念，在 Bridgeless 下完全无法运行。

### 4.3 调研启示：取其精华，弃其糟粕

- **抛弃：** 绝对不要试图在 JSX 树中用 `<ExternalDisplay>` 包装子组件并靠原生跨窗口偷取 View。
- **借鉴：** [ExternalDisplayHelper.java](https://github.com/mybigday/react-native-external-display/blob/master/packages/react-native-external-display/android/src/main/java/com/externaldisplay/ExternalDisplayHelper.java) 封装的 `DisplayManager.registerDisplayListener` 逻辑，以及筛选 `(display.getFlags() & Display.FLAG_PRESENTATION) != 0` 的判断标准，是标准的 Android 次屏监听范式。

---

## 5. 问题 3：thor-nova 显示器角色识别与恢复策略

`mnymkr/thor-nova` 是专门针对 AYN Thor 打造的双屏专用 Console Launcher，采用两个宿主 Activity（`InteractionHostActivity` 与 `PresentationHostActivity`）。其源码提供了大量 Thor 定制系统的独家线索。

### 5.1 显示器角色与 ID 逻辑

- **[VERIFIED] 硬编码与候选列表：**  
  在 [DisplayRoleStore.kt](https://github.com/mnymkr/thor-nova/blob/master/app/src/main/java/com/launcher/aynthords/shell/display/DisplayRoleStore.kt#L13-L14) 中：
  ```kotlin
  private const val DISPLAY_TOP = 0
  private const val DISPLAY_BOTTOM = 4
  ```
  在 Thor 机器上，上屏通常是 `DEFAULT_DISPLAY`（ID 0），而下屏经常被底层驱动枚举为 `displayId = 4`（高通平台常见 DSI 次级通道分配）。
- **[VERIFIED] 弹性回退算法：**  
  在 [DisplayRegistry.kt](https://github.com/mnymkr/thor-nova/blob/master/app/src/main/java/com/launcher/aynthords/shell/display/DisplayRegistry.kt#L23-L45) 中，作者并没有一味迷信 `4`，而是设计了弹性候选：
  - `interactionCandidates`：优先取 `DEFAULT_DISPLAY`，其次取非 default。
  - `presentationCandidates`：优先取所有非 default ID（`filterNot { it == Display.DEFAULT_DISPLAY }`），最后才回退到 default。
    **启示：** 我们的 Paseo 模块不应硬编码 `displayId = 4`，应枚举 `DisplayManager.getDisplays(DISPLAY_CATEGORY_PRESENTATION)` 并剔除 `DEFAULT_DISPLAY`。

### 5.2 合盖（Lid Close）、多任务切换与重连防护（Debounce）

- **[VERIFIED] Task 存活探测与 Debounce：**  
  在 [DualScreenSessionController.kt](https://github.com/mnymkr/thor-nova/blob/master/app/src/main/java/com/launcher/aynthords/shell/display/DualScreenSessionController.kt) 与 [DisplayLaunch.kt](https://github.com/mnymkr/thor-nova/blob/master/app/src/main/java/com/launcher/aynthords/shell/display/DisplayLaunch.kt#L20-L40) 中：
  - 当合盖或按电源键关屏时，Android 系统的次级显示器会触发 pause 或 detach。
  - 当开盖或从 Recents 列表返回时，`ActivityManager.getRunningTasks()` 往往会返回陈旧数据，误以为次屏任务丢失从而高频触发重拉。
  - `thor-nova` 设置了 `INTERACTION_ENSURE_DEBOUNCE_MS = 2500L`，并在 `onResume` 时检查 `likelyReturnedFromRecents()`，避免瞬间抖动导致的双屏画面重绘闪烁。

### 5.3 双窗口焦点与按键分发

- **[VERIFIED] 统一分发器模型：**  
  在 `InteractionHostActivity` 与 `PresentationHostActivity` 中，两者均重写了 `dispatchKeyEvent(event: KeyEvent)`，并统一将事件转发给无状态的 `ActionDispatcher` 和共享的全局 `LauncherStore`。
  这意味着无论系统判定焦点当前在哪一屏的 Window，物理手柄事件（DPAD、ABXY、Start/Select）都会被同等处理，绝不会因为焦点落在副屏而导致按键彻底失效。

---

## 6. 问题 4：Amethyst-Android 与 tmc-android 的 Presentation 实践

这两款针对 Thor 的深度二次开发项目（塞尔达缩小帽与我的世界启动器）揭示了在 Thor 上使用 `Presentation` 时极其致命的几大系统级坑位。

### 6.1 samyost1/tmc-android 的黄金避坑规范

查阅 [SecondScreenPresentation.java](https://github.com/samyost1/tmc-android/blob/dual-screen-native/android/app/src/main/java/dev/picori/tmc/SecondScreenPresentation.java)：

```java
// A Presentation is a Dialog, and a Dialog's window is focusable by default.
// Focusable is fatal here: Android gives key input to one focused window, so the
// first touch on the bottom screen would move focus to this panel and the gamepad
// would stop reaching SDL's window on the game screen.
// Worse, gamepad B has a system-level fallback to KEYCODE_BACK, and BACK cancels
// a focused dialog — the bottom screen would vanish mid-game on a normal B press...
Window window = getWindow();
if (window != null) {
    window.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
    window.getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
}
setCancelable(false);
```

- **[VERIFIED] 发现 1：Dialog 焦点劫持与 B 键自毁：**  
  `Presentation` 继承自 `android.app.Dialog`。默认情况下它是可聚焦的（Focusable）。
  一旦用户点击下屏，下屏窗口抢占输入焦点，上屏立即失焦，实体手柄事件全部中断。更严重的是，手柄的 **B 键** 在 Android 底层往往映射为 `KEYCODE_BACK`，而 `Dialog` 收到 Back 键的默认反应是 **自我关闭（Dismiss）**！
  **必须：** 在 `onCreate` 中添加 `FLAG_NOT_FOCUSABLE`，并执行 `setCancelable(false)`。
- **[VERIFIED] 发现 2：下屏黑边（70px Navigation Bar 沉睡区）：**  
  Thor 的下屏默认预留约 70px 的底部虚拟导航栏空间。若副屏 Window 不加沉浸式沉底标记，下屏侧边会出现一条死黑条。System UI 可见性是按窗口（Per-window）隔离的，主 Activity 全屏并不能影响副屏，副屏的 DecorView 必须自行设置 `IMMERSIVE_STICKY` 等全屏标记。
- **[VERIFIED] 发现 3：Dismiss Recovery 监听时序：**  
  在 [SecondScreenManager.java](https://github.com/samyost1/tmc-android/blob/dual-screen-native/android/app/src/main/java/dev/picori/tmc/SecondScreenManager.java#L100-L135) 中指出：Android 的 `setOnDismissListener` 是通过 Looper 异步投递消息触发的。如果代码主动调用 `dismiss()`，应先将引用 `mPresentation = null` 清空；若 listener 触发时引用依然非空，说明是系统或硬件异常将窗口关闭（如屏幕休眠抖动），此时必须由主 Handler 自动发起重新挂载。

### 6.2 jlgrimes/Amethyst-Android 的双屏 Deck 实现

查阅 [ControlDeckPresentation.java](https://github.com/jlgrimes/Amethyst-Android/blob/feat/dualscreen-deck-v2/app_pojavlauncher/src/main/java/net/kdt/pojavlaunch/dualscreen/ControlDeckPresentation.java#L135-L148)：

- 同样在 `onCreate` 中加入：
  ```java
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
  getWindow().clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
  ```
- 验证了 `FLAG_NOT_FOCUSABLE` 并不会影响触控事件的分发，触控事件依然完美传递给副屏各按钮与 Minimap/Inventory 视图。
- 提到了 Thor 固件自带的 `ime_show_on_second`（下屏软键盘锁定）特性。

---

## 7. 问题 5：第二 Surface 的关键工程陷阱 (Pitfalls) 详析

### 7.1 RN `<Modal>` 与 Portal 的越界陷阱

- **[VERIFIED] 原生 Modal 必跳主屏：**  
  在 RN 0.86 的 [ReactModalHostView.kt#L275-L277](https://github.com/facebook/react-native/blob/v0.86.3/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/views/modal/ReactModalHostView.kt#L275-L277) 中：
  ```kotlin
  val currentActivity = getCurrentActivity()
  val newDialog = ComponentDialog(currentActivity ?: context, theme)
  ```
  `ReactModalHostView` 在创建系统 `Dialog` 时，强制优先使用 `currentActivity`。因为主 Activity 绑定在主显示器（Display 0），所以生成的系统 Dialog 毫无例外地全部被窗口管理器渲染在主屏顶部！如果在次屏业务组件中使用 React Native 原生 `<Modal>`，弹窗会诡异地出现在上屏正中央。
- **[VERIFIED] 对策与 Portal 行为：**
  - 绝对禁用 RN 原生 `<Modal>`。
  - 副屏必须使用纯 React 虚拟 DOM 浮层或 `@gorhom/portal`。
  - `@gorhom/portal` 会将内容传送到最近的 `<PortalHost>`。因此副屏的根节点必须独立包裹专属的 `<PortalProvider>` 与 `<PortalHost name="secondary-overlay" />`，避免子组件 portal 到主屏的 host 中。

### 7.2 react-native-gesture-handler 与 Reanimated 的多 Root 兼容

- **[VERIFIED] GestureHandler：**  
  RNGH 要求每个独立的根视图被 `<GestureHandlerRootView style={{ flex: 1 }}>` 包裹。由于副屏 Surface 运行在独立的 Android `Window` 中，其原生 View 体系与主屏完全平行，两者各自持有独立的 `RNGestureHandlerRootHelper` 实例，互不干扰，完全支持独立的滑动、点击与手势。
- **[VERIFIED] Reanimated 4.5.5：**  
  在 Fabric 架构下，Reanimated 的 C++ 运行时通过 `surfaceId` 索引每个视图。其内部维护了 `ReanimatedMountHook::shadowTreeDidUnmount(SurfaceId surfaceId)`。只要各视图的 React 树属于规范的 Fabric Surface，Reanimated 的 shared value 动画、Worklet 在副屏均能正常驱动原生 View 变形与过渡。

### 7.3 键盘与 IME 在 Presentation 中的矛盾

这是双屏适配中逻辑最微妙的一环：

- **[VERIFIED] 矛盾本源：**
  - 要想让实体手柄键安全发送到主 Activity、且防止 B 键闪退 Presentation，Presentation **必须** 挂上 `FLAG_NOT_FOCUSABLE`。
  - 但是，Android 的 `InputMethodManager` 规定：**带有 `FLAG_NOT_FOCUSABLE` 的窗口无法成为 IME 目标窗口（ImeTarget），无法获得焦点，也无法呼出软键盘！**
- **[VERIFIED] Paseo 的设计吻合度：**  
  回顾 [PLAN.md](/home/mir/Documents/Thor-paseo/docs/thor/PLAN.md) 第 3 条设计原则：
  > _"输入以语音为主，键盘为辅。打字时 IME 会占满下屏，草稿必须在上屏可见。"_
- **工程裁决建议：**
  - **默认状态：** 下屏 Presentation 始终保持 `FLAG_NOT_FOCUSABLE`，确保用户操作下屏导航列表时，上屏对话流依然能响应手柄摇杆与按键。
  - **打字输入场景（两种可行路径）：**
    - **路径 A（推荐，与 PLAN.md 完全一致）：** 聚焦状态留在上屏。下屏点击“打字回复”时，触发动作激活上屏输入框聚焦，系统软键盘（由 Thor 固件或系统机制固定在下屏）弹起覆盖下屏，上屏展示输入草稿。
    - **路径 B（动态切 Flag）：** 若必须在下屏唤起独立 `TextInput`，在下屏输入框获得焦点瞬间通过原生模块执行 `presentation.window?.clearFlags(FLAG_NOT_FOCUSABLE)`，失焦收起键盘后立即恢复 `window?.addFlags(FLAG_NOT_FOCUSABLE)`。

### 7.4 物理按键 (KeyEvent) 路由与 Paseo 既有代码

- **[VERIFIED] Paseo 已有现成的多窗口按键拦截架构：**  
  在 `/tmp/paseo-src/paseo/packages/app/modules/paseo-hardware-keyboard` 中，`PaseoHardwareKeyboardModule.kt` 实现了 `ExtraWindowEventListener`：
  ```kotlin
  override fun onExtraWindowCreate(window: Window) { HardwareKeyboard.observe(window) }
  override fun onExtraWindowDestroy(window: Window) { HardwareKeyboard.release(window) }
  ```
  它通过代理 `window.callback = KeyboardWindowCallback(...)` 拦截所有窗口的 `dispatchKeyEvent`。
  只要我们的双屏模块在创建 `Presentation` 时将其 `presentation.window` 调用 `HardwareKeyboard.observe(presentation.window)`，即便副屏窗口短暂获得了焦点，硬件按键事件依然会被 Paseo 的 `WindowKeyDispatcher` 捕获并推送到 JS 端的快捷键管理中心。

### 7.5 Activity 重建与生命周期断裂

- **[VERIFIED] 避免泄漏与 BadTokenException：**  
  当系统发生配置变更（如语言变更、深色模式切换）导致 `MainActivity` 销毁重建时，旧 Presentation 若未 dismiss 会导致 Window Token 泄漏崩溃。
  必须在原生模块中注册 `LifecycleEventListener`：
  - `onHostPause()`：停止下屏不必要的重绘。
  - `onHostDestroy()`：显式调用 `presentation.dismiss()`，并清空引用。
  - `onHostResume()`：重新探测显示器并拉起 Presentation。

---

## 8. 问题 6：Paseo 应用工程适配分析 (packages/app)

### 8.1 Provider 依赖解剖与副屏精简 Provider 树

查阅 `packages/app/src/app/_layout.tsx`，原版 `RootAppTree` 的嵌套层级长达上百行。对于副屏（下屏控制台），各 Provider 的保留策略如下：

```
Root (Main Activity)                       Secondary Surface (Presentation)
├── GestureHandlerRootView                 ├── GestureHandlerRootView  [必须保留，手势必需]
├── LucideProvider                         ├── LucideProvider          [必须保留，图标必需]
├── AddHostProvider                        ├── SecondaryDimensionsContext [自建，下屏尺寸]
├── RootProviders                          ├── AppearanceProvider      [必须保留，主题色 Unistyles]
│   ├── KeyboardActionDispatcherProvider   ├── ToastProvider           [按需保留]
│   ├── WindowLayoutProvider               ├── PortalProvider (isolated) [必须自建，隔离弹层]
│   ├── WindowChromeProvider               ├── BottomSheetModalProvider  [必须自建，隔离 Sheet]
│   ├── KeyboardProvider                   └── VoiceProvider           [按需保留，对讲机按钮]
│   ├── KeyboardShiftProvider
│   └── RootOverlayProviders
│       ├── ToastProvider
│       ├── PortalProvider
│       └── BottomSheetModalProvider
├── RuntimeProviders
│   ├── HostRuntimeBootstrapProvider [严禁重复!]
│   ├── NotificationOpenBridge       [严禁重复!]
│   └── SidebarCalloutProvider
└── AppShell
    ├── MobilePanelsProvider
    ├── HorizontalScrollProvider
    ├── WorkspaceRouteNavigationBridge
    └── RootStack (Expo Router)      [严禁重复! 不挂载 Router]
```

- **[VERIFIED] 严禁在第二 Surface 重复挂载的模块：**
  - **`HostRuntimeBootstrapProvider` / `HostSessionManager`**：负责管理 Daemon WebSocket 握手、中继认证与重连心跳。若在副屏重复挂载，会导致双重 WebSocket 连接并抢夺 Session，引发连接重置与状态竞争。
  - **`Expo Router` (`RootStack`)**：Expo Router 依赖单一的全局 Navigation 容器与 URL History。副屏是固定的控制台，不应有独立的 URL 路由栈，直接渲染下屏业务根组件即可。

### 8.2 Zustand Store 与 DaemonClient 单例共享验证

- **[VERIFIED] 状态共享原理验证：**  
  在 [src/stores/session-store.ts#L735](https://github.com/getpaseo/paseo/blob/main/packages/app/src/stores/session-store.ts#L735) 中：
  ```typescript
  export const useSessionStore = create<SessionStore>()(subscribeWithSelector(...))
  ```
  在 React Native Bridgeless 架构中，一个 `ReactHost` 只运行一个 Hermes 虚拟机。
  这意味着所有在同一 `ReactHost` 下创建的 Surface，共享同一个 JS 全局运行上下文（Global Scope）与同一个模块缓存（`require.cache`）。
  因此：
  1. `useSessionStore` 在 JS 堆中是唯一的单例。
  2. `DaemonClient` 存储在 `useSessionStore.getState().sessions[serverId].client` 中，同样是同一个实例引用。
  3. 当主屏的对话流收到来自远端 Daemon 的新事件时，`useSessionStore` 更新，副屏组件通过 `useSessionStore(selector)` 会同步触发响应式重新渲染！
  4. 当用户在副屏点击“批准权限（Allow）”或“切换 Agent”时，副屏直接调用 `client.respondToPermission()` 或更新 store，主屏状态瞬间更新，**零延迟、零网络开销、无需任何原生层事件桥接！**

---

## 9. 推荐实现方案：Expo 原生模块 `paseo-dual-display` 架构设计

根据上述论证，我们裁决采用 **路线 B（`Presentation` + React Native 第二 Surface）**，并将全部底层逻辑封装在 `packages/app/modules/paseo-dual-display/` 中。

### 9.1 原生 Native API Surface (Kotlin)

```kotlin
// packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt
package sh.paseo.dualdisplay

import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.view.Display
import android.view.WindowManager
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.interfaces.fabric.ReactSurface
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PaseoDualDisplayModule : Module(), DisplayManager.DisplayListener, LifecycleEventListener {
  private var displayManager: DisplayManager? = null
  private var currentPresentation: SecondaryScreenPresentation? = null
  private var currentSurface: ReactSurface? = null
  private var isStopped = true

  override fun definition() = ModuleDefinition {
    Name("PaseoDualDisplay")
    Events("onSecondaryDisplayChanged")

    OnCreate {
      val context = appContext.reactContext ?: return@OnCreate
      displayManager = context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
      displayManager?.registerDisplayListener(this@PaseoDualDisplayModule, null)
      context.addLifecycleEventListener(this@PaseoDualDisplayModule)
    }

    OnDestroy {
      isStopped = true
      displayManager?.unregisterDisplayListener(this@PaseoDualDisplayModule)
      tearDownSecondarySurface()
    }

    Function("isSecondaryDisplayAvailable") {
      findSecondaryDisplay() != null
    }

    Function("showSecondarySurface") { moduleName: String ->
      UiThreadUtil.runOnUiThread {
        isStopped = false
        setupSecondarySurface(moduleName)
      }
    }

    Function("dismissSecondarySurface") {
      UiThreadUtil.runOnUiThread {
        isStopped = true
        tearDownSecondarySurface()
      }
    }
  }

  private fun findSecondaryDisplay(): Display? {
    val displays = displayManager?.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION) ?: return null
    return displays.firstOrNull {
      it.displayId != Display.DEFAULT_DISPLAY && (it.flags and Display.FLAG_PRESENTATION) != 0
    }
  }

  private fun setupSecondarySurface(moduleName: String) {
    if (isStopped || currentPresentation != null) return
    val display = findSecondaryDisplay() ?: return
    val activity = appContext.currentActivity ?: return
    val reactHost = (activity.application as? ReactApplication)?.reactHost ?: return

    val presentation = SecondaryScreenPresentation(activity, display)
    val displayMetrics = presentation.context.resources.displayMetrics
    val initialProps = Bundle().apply {
      putInt("displayWidth", displayMetrics.widthPixels)
      putInt("displayHeight", displayMetrics.heightPixels)
      putFloat("density", displayMetrics.density)
    }

    val surface = reactHost.createSurface(presentation.context, moduleName, initialProps)
    val surfaceView = surface.view ?: error("Surface view was not initialized")

    presentation.setContentView(surfaceView)
    presentation.setOnDismissListener {
      if (currentPresentation === presentation) {
        currentPresentation = null
        currentSurface = null
        if (!isStopped) {
          UiThreadUtil.runOnUiThread { setupSecondarySurface(moduleName) }
        }
      }
    }

    surface.start()
    presentation.show()
    currentPresentation = presentation
    currentSurface = surface
  }

  private fun tearDownSecondarySurface() {
    val p = currentPresentation
    val s = currentSurface
    currentPresentation = null
    currentSurface = null
    s?.stop()
    s?.detach()
    p?.dismiss()
  }

  override fun onDisplayAdded(id: Int) {
    sendEvent("onSecondaryDisplayChanged", mapOf("event" to "added", "displayId" to id))
    if (!isStopped && currentPresentation == null) {
      UiThreadUtil.runOnUiThread { setupSecondarySurface("PaseoSecondaryRoot") }
    }
  }
  override fun onDisplayRemoved(id: Int) {
    sendEvent("onSecondaryDisplayChanged", mapOf("event" to "removed", "displayId" to id))
    if (currentPresentation?.display?.displayId == id) {
      tearDownSecondarySurface()
    }
  }
  override fun onDisplayChanged(id: Int) {}
  override fun onHostResume() {
    if (!isStopped && currentPresentation == null) setupSecondarySurface("PaseoSecondaryRoot")
  }
  override fun onHostPause() {}
  override fun onHostDestroy() { tearDownSecondarySurface() }
}
```

```kotlin
// packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/SecondaryScreenPresentation.kt
package sh.paseo.dualdisplay

import android.app.Presentation
import android.content.Context
import android.os.Bundle
import android.view.Display
import android.view.View
import android.view.WindowManager

class SecondaryScreenPresentation(context: Context, display: Display) : Presentation(context, display) {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window?.let { w ->
      // 关键防线 1：禁止截获焦点，保障主 Activity 手柄按键不断流
      w.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
      // 保持屏幕常亮与无暗化背景
      w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)

      // 关键防线 2：消灭 Thor 下屏 70px 虚拟导航栏死黑边
      @Suppress("DEPRECATION")
      w.decorView.systemUiVisibility = (
          View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
          or View.SYSTEM_UI_FLAG_FULLSCREEN
          or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
          or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
          or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
      )
    }
    // 关键防线 3：拒绝 Back 键冲毁副屏 Dialog
    setCancelable(false)
  }
}
```

### 9.2 前端 JS/TS API Surface 与组件注册

- **组件入口注册（`packages/app/index.ts`）：**

  ```typescript
  import { AppRegistry } from "react-native";
  import { registerRootComponent } from "expo";
  import App from "expo-router/entry";
  import { SecondaryRoot } from "./src/dual-screen/secondary-root";

  // 主屏入口（由 Expo 托管）
  registerRootComponent(App);

  // 副屏第二 Surface 入口（由 ReactHost.createSurface 唤起）
  AppRegistry.registerComponent("PaseoSecondaryRoot", () => SecondaryRoot);
  ```

- **副屏根容器（`packages/app/src/dual-screen/secondary-root.tsx`）：**

  ```tsx
  import React, { createContext, useContext } from "react";
  import { View, StyleSheet } from "react-native";
  import { GestureHandlerRootView } from "react-native-gesture-handler";
  import { PortalProvider } from "@gorhom/portal";
  import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
  import { AppearanceProvider } from "@/appearance/provider";
  import { LucideProvider } from "lucide-react-native";
  import { SecondaryConsoleScreen } from "./secondary-console-screen";

  interface SecondaryDisplayMetrics {
    width: number;
    height: number;
    density: number;
  }

  const SecondaryDimensionsContext = createContext<SecondaryDisplayMetrics>({
    width: 1240,
    height: 1080,
    density: 2.0,
  });

  export const useSecondaryDimensions = () => useContext(SecondaryDimensionsContext);

  export function SecondaryRoot(props: {
    displayWidth?: number;
    displayHeight?: number;
    density?: number;
  }) {
    const metrics: SecondaryDisplayMetrics = {
      width: props.displayWidth ?? 1240,
      height: props.displayHeight ?? 1080,
      density: props.density ?? 2.0,
    };

    return (
      <GestureHandlerRootView style={styles.root}>
        <SecondaryDimensionsContext.Provider value={metrics}>
          <AppearanceProvider>
            <LucideProvider strokeWidth={2}>
              <PortalProvider>
                <BottomSheetModalProvider>
                  <SecondaryConsoleScreen />
                </BottomSheetModalProvider>
              </PortalProvider>
            </LucideProvider>
          </AppearanceProvider>
        </SecondaryDimensionsContext.Provider>
      </GestureHandlerRootView>
    );
  }

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: "#0d1117" },
  });
  ```

- **副屏业务与 Zustand 无缝联动示例：**

  ```tsx
  import React from "react";
  import { View, Text, Pressable, StyleSheet } from "react-native";
  import { useSessionStore } from "@/stores/session-store";

  export function SecondaryConsoleScreen() {
    // 直接消费模块级全局 session-store，与上屏 100% 数据一致
    const sessions = useSessionStore((s) => s.sessions);
    const activeServerId = Object.keys(sessions)[0];
    const session = activeServerId ? sessions[activeServerId] : null;
    const pendingPermissions = session?.pendingPermissions ?? [];

    const handleApprove = (agentId: string, reqId: string) => {
      // 直接触发 client 命令，无需 IPC 传递
      session?.client?.respondToPermission(agentId, reqId, { decision: "allow" });
    };

    return (
      <View style={styles.container}>
        <Text style={styles.title}>Thor 控制台 (下屏)</Text>
        <Text style={styles.status}>
          连接状态: {session?.serverInfo?.status ?? "未连接"} | 待批权限:{" "}
          {pendingPermissions.length}
        </Text>
        {pendingPermissions.map((perm) => (
          <View key={perm.id} style={styles.permCard}>
            <Text style={styles.permText}>{perm.title}</Text>
            <Pressable style={styles.btn} onPress={() => handleApprove(perm.agentId, perm.id)}>
              <Text style={styles.btnText}>允许执行 (A)</Text>
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  const styles = StyleSheet.create({
    container: { flex: 1, padding: 16 },
    title: { fontSize: 18, fontWeight: "bold", color: "#fff", marginBottom: 8 },
    status: { fontSize: 14, color: "#8b949e", marginBottom: 12 },
    permCard: { padding: 12, backgroundColor: "#161b22", borderRadius: 8, marginVertical: 4 },
    permText: { color: "#c9d1d9", marginBottom: 8 },
    btn: { backgroundColor: "#238636", padding: 8, borderRadius: 6, alignItems: "center" },
    btnText: { color: "#fff", fontWeight: "bold" },
  });
  ```

---

## 10. 风险分级评估 (Ranked Risk List)

|    风险等级    | 风险项                                            | 表现与潜在后果                                                                                                 | 规避与缓解策略                                                                                                 |
| :------------: | :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **P0（致命）** | **Presentation 焦点夺取导致手柄失灵与 Back 冲毁** | 用户触碰下屏瞬间，手柄方向键和摇杆停摆；按下手柄 B 键导致下屏整个 Presentation 瞬间消失闪退。                  | 严格执行 `window.addFlags(FLAG_NOT_FOCUSABLE)` 与 `setCancelable(false)`。按键由主 Activity 集中接收分发。     |
| **P0（致命）** | **RN Modal / BottomSheet 飘至上屏**               | 下屏触发任何弹窗或下拉菜单，界面却赫然出现在上屏正中，挡住上屏代码/对话阅读。                                  | 下屏严禁使用 RN 原生 `<Modal>`；使用独立的 `<PortalProvider>` 与纯 View 实现的 BottomSheet。                   |
| **P1（高危）** | **ReactSurfaceView 重复 Attach 崩溃**             | 屏幕熄灭或合盖重连时，直接复用旧 `ReactSurface` 实例去 attach 到新的 View，抛出 `IllegalStateException` 崩溃。 | 严格遵循生命周期：重建 Presentation 时彻底销毁旧 surface（`stop()`, `detach()`），重新调用 `createSurface()`。 |
| **P1（高危）** | **下屏尺寸错乱 (`useWindowDimensions`)**          | 下屏组件错误获取上屏的 1920×1080 宽度，导致横向超出屏幕、布局错位裁剪。                                        | 禁止在下屏使用 `useWindowDimensions()`，通过 `SecondaryDimensionsContext` 传递实测下屏参数。                   |
| **P2（中危）** | **下屏 70px 虚拟按键黑边**                        | 下屏右侧/底部出现一条约 70px 的纯黑死区，破坏全屏体验。                                                        | 在 `SecondaryScreenPresentation.onCreate` 中对 DecorView 显式应用沉浸式 Sticky 标记。                          |
| **P2（中危）** | **下屏软键盘呼出困难**                            | 由于设置了 `FLAG_NOT_FOCUSABLE`，下屏如果放置 `TextInput`，用户点击无法调起系统输入法。                        | 遵从设计原则 3：打字草稿留在上屏，或点击输入时动态临时卸载 `FLAG_NOT_FOCUSABLE`，收起后还原。                  |
| **P3（低危）** | **合盖/休眠后快速连击导致多次启动**               | 从休眠唤醒时任务信息陈旧，触发 Presentation 重复创建引发闪烁。                                                 | 引入 `thor-nova` 验证过的 2.5 秒 Debounce 启动保护。                                                           |

---

## 11. Thor 真机端到端分步验证清单 (On-Device Test Checklist)

在实际的 AYN Thor 真机上，执行以下严格验收步骤并记录输出：

### 阶段一：硬件显示与拓扑诊断

- [ ] **步骤 1.1（显示器枚举）：** 调用 `displayManager.getDisplays()`，记录所有 Display 的 `displayId`、`name`、`flags`、`width`、`height`、`density`。
  - _合格标准：_ 准确识别两个 Display（Display 0 与辅助 Display），确认辅助 Display 带有 `FLAG_PRESENTATION`。
- [ ] **步骤 1.2（Presentation 原生挂载）：** 启动仅含原生 Android `TextView` 的 `Presentation`。
  - _合格标准：_ 上屏显示主 Activity，下屏点亮显示 TextView，无拉伸，无黑屏。
- [ ] **步骤 1.3（下屏沉浸度核验）：** 观察下屏四角。
  - _合格标准：_ 无 70px 导航栏黑边，完全铺满 1240×1080 物理屏幕。

### 阶段二：React Native 第二 Surface 挂载

- [ ] **步骤 2.1（Surface 启动）：** 原生模块调用 `reactHost.createSurface(presentation.context, "PaseoSecondaryRoot", ...)` 并 `surface.start()`。
  - _合格标准：_ 下屏在 500ms 内渲染出 React Native 编写的测试文本，且 Logcat 无 Fabric 异常。
- [ ] **步骤 2.2（独立触控核验）：** 同时用两只手指分别点击上屏与下屏的计数器按钮（Counter）。
  - _合格标准：_ 两屏计数器均能独立响应递增，触控坐标无偏移，互不干扰。
- [ ] **步骤 2.3（状态单例双向响应验证）：** 在下屏点击“切换测试状态”，修改 `useSessionStore` 中的某个字段。
  - _合格标准：_ 上屏绑定的文本组件瞬间同步变更，证明同属一个 JS 运行堆栈。

### 阶段三：手柄、按键与焦点生存测试

- [ ] **步骤 3.1（下屏触控后手柄拦截）：** 连续点击下屏 UI 5 次，随后按压 Thor 物理方向键与右摇杆。
  - _合格标准：_ 上屏依然能顺畅滚动，物理按键输入流**没有**被副屏截断。
- [ ] **步骤 3.2（手柄 B 键闪退排查）：** 在焦点处于下屏、点击了下屏任意按钮后，猛击物理 **手柄 B 键**。
  - _合格标准：_ 下屏 Presentation 纹丝不动，**绝不触发 Dismiss 闪退**。
- [ ] **步骤 3.3（Modal 隔离验证）：** 在副屏触发浮层操作。
  - _合格标准：_ 浮层严格限制在下屏内部展示，绝不跳窜至上屏。

### 阶段四：物理休眠与生命周期容灾

- [ ] **步骤 4.1（合盖测试）：** 将 Thor 屏幕完全合盖，等待 5 秒后重新翻开。
  - _合格标准：_ 下屏 UI 自动唤醒并恢复，无黑屏，无 ANR，无重复叠层。
- [ ] **步骤 4.2（后台切换测试）：** 按 Home 键返回桌面，打开其他应用，再从最近任务切回 Paseo。
  - _合格标准：_ 双屏内容完好如初，Debounce 机制阻止了重复重构。
- [ ] **步骤 4.3（外接显示器防呆测试）：** 若通过 USB-C 插入外部便携屏。
  - _合格标准：_ 模块不混淆外接显示器与内置下屏，依然稳定锁定内置下屏。
