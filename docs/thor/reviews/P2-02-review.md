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

## 复审（e74852d58）

本节审查 `cb7da2aed..e74852d58` 的代码，行号指 `e74852d58`；结果文档在后续提交。未运行应用、构建或测试，也未独立复现真机现象。

### 原问题逐项结论

1. **阻断 1：已修复原死循环。** `PaseoDualDisplayModule.kt:357–366` 保存 `pendingSettleTarget = next`；`BottomScreenHost.kt:432–441` 在 `pendingSettle != next` 时才继续等待。相同密度复查会进入 mount。持续变化时继续等待符合去抖意图；实机表现未复测。
2. **重要 1：部分修复。** `PaseoDualDisplayModule.kt:171,190` 以 `isHostActivity(activity)` 过滤 start/stop，`:223–225` 通过当前实例判定，旧实例 stop 不再直接隐藏新实例。但新实例 resume 时的按键窗口切换仍有缺口，见下方新问题 2；实际生命周期交错未实测。
3. **重要 2：部分修复。** `dual-screen-connection.ts:28–57` 先订阅三个事件，后 `getDualSnapshot()`。但 `dual-screen-store.ts:101,118,134,145` 对不同字段共享一个最高序号，较早快照或事件被整体丢弃时，其独有字段不会补齐，见新问题 1。先前事件窗口被缩小，完整合并仍不正确。
4. **重要 3：部分修复。** `PaseoDualDisplayModule.kt:52–53,101` 用 `@Volatile` 引用读取快照，`:549–577` 主线程整体构造，避免 JS 线程直接读取可变字段。`:542–543` 的 `++sequence` 在本次追踪到的状态、尺寸和 IME 发布路径均由主线程执行，同一模块实例内未见重置；但快照不是每次字段更新都刷新，且可能保存过期数据，见新问题 1、3。模块重建会重置序号，而 JS store 是否同寿命重置未证明。
5. **重要 4：部分修复。** `PaseoDualDisplayModule.kt:320–329` 根据 `surfaceMounted`、`bottomDisplayOn`、`foreground` 更新上屏 gate；`BottomScreenHost.kt:133–148` 隐藏时释放、恢复时安装下屏 wrapper。普通单屏/双屏切换已处理；Activity 换窗及隐藏但仍判 active 的路径见新问题 2、4，不能认为所有路径成对。
6. **重要 5：部分修复。** `BottomScreenHost.kt:345,360` 的 `val probeGeneration = generation` 和 `publishImeInset(probeGeneration, ...)` 使旧 probe 事件携带原代际，JS 可丢弃。但原生快照缓存仍可被旧回调污染，见新问题 3。
7. **建议 1（resolver 注销）：已修复。** `PaseoDualDisplayModule.kt:595–598` 保存 `bottomPanelResolver = resolver`，`:602–606` 用它 `unregisterContentObserver(bottomPanelObserver)` 后清空，不再依赖销毁时的 reactContext。
8. **建议 3（launcher class 缺失）：部分修复。** `PaseoDualDisplayModule.kt:209–219` 不再无条件接受所有 Activity，而固定首个经过 `isMainActivity` 的类。但该函数也由 `onActivityStarted` 经 `isHostActivity` 调用（`:167–171,223–225`），并非注释所称一定是首个 resumed Activity；如果首次检查的是其他本应用 Activity，可能把它固定为宿主。建议从明确的主 Activity 身份取得类型，或在无法判定时明确禁用并报告；具体触发条件需设备确认。

### 新问题

1. **阻断：跨字段共用最高序号会丢失必要状态（代码可确定，乱序实际发生与否需确认）。** `dual-screen-store.ts:101–105,118,134,145` 对快照和三类增量事件统一比较 `state.sequence`，但单个 IME、尺寸、dual 事件只包含各自字段。例：快照序号 10 含 mounted=true 和尺寸；订阅后先收到 IME 事件序号 11，则 `applySnapshot` 因 `10 <= 11` 丢弃整个快照，dual 和尺寸仍为初始值，若没有后续相应事件可一直卡住。跨通道乱序时，先收到 dual 12 也会丢掉唯一的 metrics 11。`dual-screen-connection.ts:54–55` 声称逐字段比较，实际并非如此。建议对各字段分别维护序号并合并快照与事件，或让所有事件携带完整一致快照；覆盖不同字段交错、快照与事件竞争。
2. **重要：Activity 更换时 gate 仍指向旧窗口（代码可确定触发路径，实际时序需确认）。** `PaseoDualDisplayModule.kt:73–77` 的 observe/release 闭包每次读取可变 `activityRef`；`:125–127` 新 Activity resume 直接替换引用。若旧窗口仍在 routing=true 且新实例 resume 时双屏仍有效，`GamepadKeyRouter.kt:72–75` 因 `enabled == isRouting` 直接返回，新窗口没有安装 wrapper，旧窗口持续持有 wrapper，直到其 destroy；若随后关闭双屏，release 查的是新窗口，旧窗口可能继续吞键直到销毁。应由 gate 记录实际已安装的 Window，换窗时先释放旧窗口再观察新窗口，并覆盖旧实例尚未 stop/destroy 的交错。
3. **重要：迟到 IME 回调会污染原生快照（代码可确定条件，迟到回调是否发生需确认）。** `PaseoDualDisplayModule.kt:425–429` 对所有 IME 回调无条件覆盖 `imeBottomPx`、`imeGeneration` 并递增序号；`publishSnapshot()` 的 `:571–575` 原样采纳缓存。旧 probe 虽携带旧代际，其事件会被 store 拒绝，但它仍能污染原生缓存；之后其他状态触发新快照，`dual-screen-store.ts:101–111` 只检查快照总序号，直接采用旧 IME，可能恢复过期键盘高度。应在原生缓存边界拒绝过期代际，并确保快照各字段代际一致。
4. **重要：隐藏窗口仍可能被判为双屏并拦截上屏按键（代码可确定条件）。** 下屏 off 时 `PaseoDualDisplayModule.kt:347–352` suspend；重新打开后若仅密度不同，`:357–363` 调度等待并返回，尚未执行 `BottomScreenHost.kt:63–65` 的 `resume`。但 `updateKeyRouting` 的 `:320–325` 和 `publishDualState` 的 `:519–535` 仅看 `host.isMounted`、display、foreground；`BottomScreenHost.kt:53–54` 的 `isMounted` 对 suspend 仍为 true。等待期间窗口隐藏、上屏 gate 已启用、JS active=true；如果等待被反复延长，时间更长。应以实际窗口可见/已恢复作为 active 与按键路由事实，或推迟发布 active 到恢复完成。

普通同一窗口反复开关时，`GamepadKeyRouter.kt:23–24,35–42` 按窗口 identity 去重并释放，外层 wrapper 持有旧回调时 invalidate 后透传；重复切换可能留下外层引用的失效 wrapper 链，但是否产生实际增长取决于外层 wrapper 的生命周期，未独立验证。`KeyRoutingGate` 本身只记布尔值，不能证明跨窗口成对。

### 新的合并建议

**暂不合并。** 先修复跨字段事件合并、Activity 换窗时的按键 gate、过期 IME 缓存污染，以及 suspend 期间错误发布 active；对复审发现的交错场景补充有行为意义的验证。设备权限、真实迟到事件、跨通道乱序及 V8 composer 仍需设备或运行时证据；本轮不声称通过。
