# P2-02 独立审查

审查对象固定为 `origin/p2-02-dual-state` 的 `cb7da2aed`，行号指该提交；实现者正在修复的后续代码不在本次结论内。未运行构建、应用或测试，设备结果引用已有证据，不代表独立实测。

## 阻断

1. **密度变化可使重挂永远不发生（代码可确定）。** `PaseoDualDisplayModule.kt:282–286` 在仅密度变化时调用 `scheduleSettleCheck(reason)` 并返回；`:305–311` 延迟后再次调用同一个 `sync`，没有记录已经等待或应用稳定读数。新密度持续不同于已挂载密度时，每 600ms 重新调度，永远不到 `:289` 的 `mount`；下屏沿用旧密度，若此前隐藏也无法恢复。建议复查稳定读数后完成重挂，覆盖持续变化和隐藏后的恢复。

## 重要

1. **旧 Activity 的 stop 可隐藏新 Activity 的下屏（代码可确定触发条件，实际时序需真机确认）。** `PaseoDualDisplayModule.kt:149–154` 只检查 `isMainActivity(activity)`，然后无条件设置 `foreground = false` 并 `host?.suspend`。同类新 Activity 已恢复后，旧实例的 stop 仍会隐藏当前 host；start 同样缺少实例身份约束。建议按 Activity 身份处理交错的生命周期。
2. **快照与订阅之间有事件窗口（代码可确定，实际触发需确认）。** `dual-screen-connection.ts:25–26` 先获取并应用快照，`:33–52` 才订阅三个事件；其间变化可能丢失，状态可能停留在旧值。建议先订阅并以可排序的原子快照协调事件，不能只用同代 generation 排序。
3. **快照跨线程读取非原子状态（代码可确定线程边界，实际后果需确认）。** `PaseoDualDisplayModule.kt:65–69` 声明 JS 方法在 JS 线程运行，`Function("getState") { snapshot() }` 未切主线程；`:458–480` 直接读取主线程改变的 `host`、`foreground`、`surfaceEpoch`、metrics 和 IME。`node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/functions/SyncFunctionComponent.kt:21–27` 直接调用实现，没有调度主线程。快照可能混合不同生命周期时刻，且缺少同步可见性保证；设置读取也因此可能发生在 JS 线程。建议在主线程生成一致快照并通过明确同步机制提供给 JS，配合事件排序处理冷启动。
4. **单屏时仍拦截上屏手柄按键（代码可确定）。** `PaseoDualDisplayModule.kt:93–99` 在主 Activity resume 时调用 `keyRouter.observe`，`:260–270` 在检查是否存在且开启下屏之前也会 observe；下屏关闭的 `:272–277` 只 suspend，没有释放上屏 wrapper。`GamepadKeyRouter.kt:123–127` 对识别为手柄的键 emit 后返回 `true`。因此开关开启但没有可见下屏时仍吞键，违反任务卡 A 的单屏回退。建议仅在双屏有效时安装或启用路由，退出时失效并透传，验证无下屏、关闭和恢复。
5. **旧窗口的 IME 回调未捕获自身代际（代码可确定设计缺口，迟到触发需确认）。** `BottomScreenHost.kt:345–351` 的 listener 使用宿主可变字段 `generation`；`:170–173` 卸载后递增该字段，`:74` 新挂载时再次更新。若旧 listener 在移除后仍有迟到回调，它会带新代际发送，绕过 `dual-screen-store.ts:120–123` 的旧代际过滤。建议创建 probe 时捕获窗口代际，并验证旧回调不能覆盖新窗口。

## 建议及已核验项

1. **厂商设置及观察者。** `PaseoDualDisplayModule.kt:52–54` 使用 `ContentObserver(mainHandler)`，回调再经 `onMain`；`:217–226,232–240` 的 enable/disable 经 `:66,76` 的 `onMain` 调度，分别注册和注销；`:483–499` 有注册标记，正常上下文存活时成对。注销依赖 `appContext.reactContext?.contentResolver` 仍存在：若销毁时 context 已为空，标记仍清除但实际注销不执行，生命周期是否会出现该条件不确定；建议保存注册时的 resolver 并用同一个注销。`:501–504` 使用 `Settings.System.getInt(..., 0)`；缺项得到 0，`DisplayTopology.kt:70–75` 将其视为未关闭，再与 Display.State 相与，故缺项时确实回退到 Display.State，而非固定开或关。正常事件和注册读取在主线程，快照读取在 JS 线程，见重要 3。代码只读 System 设置，未申请写设置权限；该厂商键在目标固件上是否有额外读取限制、权限异常表现，无法仅凭本次本地源码确认，需目标设备验证。
2. **关闭开关和 P2-03 合并（代码可确定，运行结果依赖构建工具）。** `dual-build-flag.ts:7` 仅在环境变量为 `"1"` 时启用；`index.ts:17–23`、`dual-build-mount.tsx:11–14`、`_layout.tsx:161–166` 和 `workspace-screen.tsx:1338–1347` 的 dual-screen require 都被对应条件保护。`PaseoDualDisplayModule.kt:66,70–76,217–226` 仅 enable 后注册 Activity、display 和设置回调；关闭时没有安装 router 的调用路径。相对 `origin/thor`，上屏 `_layout.tsx:606–607,972` 保留 `sessions`、`registry`、`dispatcher` 三个共享实例注入；下屏目前是空壳，没有把它们接进下屏 provider，结果文档也说明留到后续卡。构包和按键效果本轮未实测。
3. **L1–L6 调用链。** L1：`OnDestroy` 经 `onMain` 调 `disable`，`:232–244` 在该路径上注销并释放。L2：`:108–128` 先释放被销毁 Activity 自己的 window，再按当前实例清理宿主；但 `:165–168` 找不到 launcher class 时 `return true`，会观察所有 Activity，严格限定主 Activity 在此情况下不成立。L3：`GamepadKeyRouter.kt:35–42,65–80,99–113` 先 invalidate，旧 wrapper 即使被外层持有也对键透传。L4：`BottomScreenHost.kt:199–200,219–236,246–269` 在卸载时取消键盘 post，执行时检查附着、窗口焦点与键盘；密度任务在 disable 和后续正常 sync 中取消（`PaseoDualDisplayModule.kt:288,305–319`），stop/off 的早退未立即取消，但任务执行时 `sync` 再检查条件；是否有停止后键盘 post 实际生效需设备确认。L5：`BottomScreenHost.kt:57–66` 比较 displayId、尺寸、density 并释放重挂，但密度复查阻断见上。L6：`PaseoDualDisplayModule.kt:133–154` start sync、stop suspend；`BottomScreenHost.kt:131–144` 用 hide/show 保留 surface，实例交错问题见重要 1。真机是否始终把屏幕还给系统、是否保留草稿，未独立复测。
4. **L7 根因有源码和诊断记录支持。** `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/views/modal/ReactModalHostView.kt:158–165` 的 `addView`、`getChildCount`、`getChildAt` 转发到 `dialogRootViewGroup`，`:360` 将其加入另一容器；`thor-results/P2-02/attempts/l7-diagnosis-crash.txt:1–2` 记录实际父链通往 Modal 的 decor，`sameRoot=false sameToken=false` 和异常。`BottomScreenHost.kt:287–291,307–315` 逐节点检查真实 parent 链到目标 decor，decor 自身跳过转换；同样覆盖其他返回非目标 decor 后代的代理 ViewGroup。诊断日志支持该次崩溃归因，修复后十次点击未独立实测。
5. **代际和冷启动。** `dual-screen-store.ts:18–19` 以三个原生事实计算 active；`:89–123` 拒绝小于 epoch 的数据，并在未挂载时清理尺寸和 IME；`:26–27` 保留 dp 小数。卸载 `BottomScreenHost.kt:170–175` 发布新代际归零；原生保存快照，方向符合 P2-01 重要 1，但线程、订阅窗口和 probe 代际缺口见重要 2、3、5。同一代内多个状态事件没有序号，不能仅靠 generation 排序；是否发生乱序取决于事件通道的实际保证，本轮未证明。
6. **Provider 树与设备证据。** `bottom-screen-providers.tsx:42–67` 包含共享 queryClient、I18n、SafeArea、Lucide、Toast、独立 portal host、独立 sheet provider 和 `THOR(per-window-sheet-stack)` 注释；未挂 KeyboardProvider、runtime bootstrap、SessionProvider 或 layout 发布者。`thor-results/P2-02/MATRIX.md` 声称 V1–V7 和 V9 通过，但 V8 自述没有在关下屏后的 composer 中验证；V6/V7 用临时入口构建，非最终 APK。结果文件中的 `final/v7-ime-epoch-reset.txt` 链接在被审提交中不存在，不能据此独立核验该项。

## 合并建议

**暂不建议合并进 `thor`。** 合并前须修复密度复查、Activity 实例交错、快照线程与事件衔接、单屏按键拦截和旧窗口 IME 代际，并针对这些行为验证。实现者的新提交需另行复审。

仍不确定：目标固件设置读取权限及 observer 销毁时 context 生命周期；同代事件的跨通道排序；旧 IME 回调是否可在移除后触发；V8 的关下屏后 composer 输入、L6 在设备上的完整表现，以及缺失的 V7 代际证据。上述真机和依赖运行时行为未在本机验证。
