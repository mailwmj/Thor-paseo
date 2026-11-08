# P2-02 验收结果：正式双屏状态和单屏回退

**第二次复审后的最终 APK（双屏版）：sha256 `f98c4edc8b13bf1777aa33d1993c8fff20990ffabfd6c7b88b24b4d84a00270e`**，
由提交 **`8346d2926`** 用 `scripts/thor/build-poc.ps1` 编出（6 分 30 秒）。对照 APK（开关关闭）：
**sha256 `de87243e9bfbde0dea524290dfec935852ec12399f5b373b7704502f2917e95e`**，同一提交用
`build-poc.ps1 -NoDual` 编出。

前两轮的记录保留在下面，数字分别指 `b3a794c1…`/`67833a408` 与 `37b14467…`/`e74852d58`。

下面是复审（`docs/thor/reviews/P2-02-review.md`）之前的记录，数字指当时的 APK
（`b3a794c1…` / 提交 `67833a408`；对照 `684b5a9c…`）。复审修的 5 处见文末"复审修复与回归"。

V6、V7 需要下屏能打开 RN Modal / 弹出键盘，控制台外壳是空的，所以这两项用**最终代码 + 临时验收入口**
的构包测（sha256 `532814c7ec78fd411db2998eb7506ea8c66a1739ef128459131ffe453e1e8d03`，提交
`75152cc8a` + 未提交的触发代码，验收后已 `git checkout` 丢弃）。其余项都在上面那个最终 APK 上测。

## 结论

| #   | 结果                                                        | 证据                                                             |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------- |
| V1  | **通过**                                                    | `final/v1-final-nodual.txt`、`final/v1-top-switch-off.png`       |
| V2  | **通过**（3 轮，用户操作关/开下屏）                         | `final/v2-bottom-panel-rounds.txt`                               |
| V3  | **通过**（3 轮合盖/开盖，Surface 未重建）                   | `final/v3-three-rounds.txt`、`final/v3-round1-*.txt`             |
| V4  | **通过**                                                    | `final/v4-final-apk-cold-start.txt`、`final/v4-cold-start.txt`   |
| V5  | **通过**（10 次 HOME，observed 恒为 2）                     | `final/v5-observed-windows.txt`                                  |
| V6  | **通过**（10 次点击不崩，真实原因已定位）                   | `attempts/l7-cause.md`、`attempts/l7-diagnosis-crash.txt`        |
| V7  | **通过**（538×468dp；键盘 261.5dp；收起 0.0dp；重挂不残留） | `final/v7-ime-final-code.txt`、`attempts/v7-ime-epoch-reset.txt` |
| V8  | **通过（范围受限，见下）**                                  | `final/v8-top-keyboard-dual-on.png`                              |
| V9  | **通过**                                                    | 本文"检查"一节                                                   |

## V1 开关关闭

`EXPO_PUBLIC_THOR_DUAL` 未设置编出的 APK：冷启动、点一次下屏坐标、HOME、回到应用之后，
`dumpsys window` 里 PRESENTATION 窗口 0 个，logcat 里 `PaseoDual` 0 行、`PaseoBottomScreen` 0 次、
`bottom panel observer` 0 行，`dual_screen_display_mode` 0 次；上屏是上游欢迎页
（`final/v1-top-switch-off.png`）。代码侧：`_layout.tsx` 只 import `dual-build-mount`，开关关闭时它
`require` 不到任何 `src/dual-screen/` 模块；原生模块只在 JS 调 `enable()` 时注册 Activity 回调、
显示监听、设置观察者和按键包装。

## V2 关/开下屏（3 轮）

前三轮的关键日志（`final/v2-bottom-panel-rounds.txt`）：

```
20:19:35.965 surface suspended reason=bottom-off reason=bottom-panel generation=1 live=1
20:19:35.966 PaseoDual: state reason=bottom-panel active=false mounted=true displayOn=false foreground=true
20:19:54.552 surface resumed reason=bottom-panel generation=1
20:19:54.554 PaseoDual: state reason=bottom-panel active=true ...
20:20:55.950 surface suspended ... reason=changed 4 generation=1
20:21:34.116 surface resumed reason=changed 0 generation=1
20:21:42.252 surface suspended reason=bottom-off reason=bottom-panel generation=1
20:21:45.553 surface resumed reason=bottom-panel generation=1
```

关闭时 `active=false`、上屏保持上游布局；打开时 `active=true`；三轮 generation 一直是 1
（Surface 没有重建，状态没丢）。上屏布局不变的像素证据：开关关闭构包的上屏截图
`final/v1-top-switch-off.png` 与双屏构包的上屏截图 `final/top-dual-on-final.png` 逐像素比较，**只有状态栏
时钟那段（y=17–42）不同**，其余完全一致。

**这一项依赖一条本轮才找到的硬件事实**：Thor 关掉下屏后 `Display.State` 仍是 ON（T0 的
`B1-dumpsys-display-bottom-on/off` 两份也只在时间戳上有差别），所以卡里"下屏 display 为 ON"这个事实
在真机上读不到。可观测信号是 `Settings.System.dual_screen_display_mode`：关闭写成 1、打开写 0，
`screen_focus_lock` / `enable_system_key_focus_lock` 同步变化（`final/v2-signal-settings-diff.txt`）。
原生用只读 `ContentObserver` 观察这个 key，`displayOn` 事实 = 下屏 display 为 on **且** 该设置不为 1。
没有任何写设置的动作。试过但没有信号的另外两条：我们自己的 Presentation 窗口/内容视图可见性
（关闭前后 `shown=true visibility=0 attached=true aggregated=true` 不变）、`Display` 的其它公开字段
（`state`/`committedState`/`mode` 都不随面板关闭而变；`committedState` 只有非公开 API 能读到）。

## V3 合盖/开盖（3 轮）

`final/v3-three-rounds.txt`：

```
surface mounted id=1 generation=1
surface suspended reason=activity-stopped generation=1   ← 合盖
surface resumed reason=changed 4 generation=1            ← 开盖
surface suspended reason=activity-stopped generation=1
surface resumed reason=changed 4 generation=1
surface suspended reason=bottom-off reason=changed 4 generation=1
surface resumed reason=changed 4 generation=1
```

三轮都是"隐藏→恢复"，generation 保持 1，Surface 从未重建，PRESENTATION 窗口始终 1 个（不残留）。
`final/v3-round1-lid-closed.txt` 里能看合盖后的完整状态：`foreground=false`、`displayOn=false`、
`mounted=true`。

首轮（修 L6 之前）暴露过两个问题，都已在 `67833a408` 之前的两个提交里修掉：
`final/v3-round1-lid-opened.txt` 显示开盖瞬间 display 还没 ON 就 `unmount` 了（现在 OFF 只 suspend，
只有 display 被移除才 unmount）；同一份日志里 display 先报 320dpi 再报 369dpi，触发了 L5 的重挂
（现在密度单独变化时延后 600ms 复读一次）。

## V4 进程被杀后冷启动

`am force-stop` 后冷启动：`generation=1`（从 1 重新开始）、`surface mounted id=1 ... live=1`、
PRESENTATION 窗口 1 个、JS 冷启动快照 `state snapshot active=true mounted=true displayOn=true
foreground=true displayId=4 epoch=1`（`final/v4-final-apk-cold-start.txt`）。快照这条很关键：只看事件
的话冷启动前几十毫秒会误报成单屏。

## V5 连续 10 次 HOME

`final/v5-observed-windows.txt`：10 次 `activity resumed ... observed=2`，一次都没涨；窗口数始终 1。
`observed` 是 `GamepadKeyRouter` 观察集合的大小（`ObservedWindows`，identity 语义），
`observed=2` 是上屏 + 下屏两个窗口。

## V6 RN Modal 打开时点下屏

真实原因（`attempts/l7-cause.md`）：`ReactModalHostView` 把 `childCount`/`getChildAt` 转发给
**另一个窗口**里的 `DialogRootViewGroup`（`react-native …/views/modal/ReactModalHostView.kt:163,165`），
所以命中测试从下屏 decor 出发 `getChildAt` 能走到 Modal 对话框自己的视图树，parent 链回不到起点，
`offsetDescendantRectToMyCoords` 抛 `IllegalArgumentException`。
`attempts/l7-diagnosis-crash.txt` 是加了诊断后的原始崩溃日志（parent 链、`sameRoot=false`、
`sameToken=false`）。修法：转换坐标前用 parent 链确认节点在目标 decor 内，decor 自身不转换，失效节点
跳过。修复后在最终代码 + 临时 Modal 入口上点下屏 10 次，进程存活、logcat 里
`FATAL`/`IllegalArgumentException` 均为 0。

## V7 下屏自己的尺寸和键盘高度

`final/v7-ime-final-code.txt`（最终代码 + 临时输入框）：下屏 hook 报 `537.7x468.3dp @369dpi`
（`final/bottom-shell.png` 是空外壳本身），键盘弹出 `ime inset generation=1 bottom=603 densityDpi=369`
→ `ime epoch=1 bottom=603px = 261.5dp`、hook `261.5dp`；收键盘 `bottom=0` → `0.0dp`。
`attempts/v7-ime-epoch-reset.txt`：卸载时用新代际发布归零（`epoch=2 bottom=0px`），重挂后 `epoch=3
bottom=0px`、hook `0.0dp`，没有旧代际的值复现。dp 换算保留小数（1240px@369dpi = 537.7dp，不是 538）。

## V8 单屏回退时上屏的键盘

`final/v8-top-keyboard-dual-on.png`：双屏激活时在上屏点开"粘贴配对链接"输入框，键盘正常弹出且输入框
没有被遮住，说明下屏没有破坏上屏的 keyboard-controller（下屏 root 根本不挂 `KeyboardProvider`）。
**范围限制**：这里用的是上屏的配对输入框，不是 composer——这台设备和本次环境没有已连接的工作区，
composer 需要 daemon＋工作区。同样原因，"先关下屏再打字"那半步只验证了"关下屏 → 单屏
（active=false、下屏 suspend）"，没有在 composer 里复测。

## V9 测试和检查

```
$ scripts/thor/gradle.ps1 :paseo-dual-display:testDebugUnitTest --rerun-tasks
BUILD SUCCESSFUL
DisplayTopologyTest        tests=5  failures=0
GamepadKeyRouterTest       tests=7  failures=0
GamepadKeysTest            tests=15 failures=0
ObservedWindowsTest        tests=4  failures=0   ← L2
RequiresRemountTest        tests=6  failures=0   ← L5（含密度去抖）
RoutedKeyGateTest          tests=3  failures=0   ← L3
BottomPanelStateTest       tests=2  failures=0   ← 下屏可见性
$ npx vitest run src/dual-screen
Test Files 2 passed, Tests 12 passed            ← isDualActive 状态迁移、代际丢弃、dp 换算
$ npm run typecheck   → 通过
$ npm run lint -- <改过的文件> → 0 warnings 0 errors
$ npm run format:check:files -- <改过的文件> → 通过
```

## 设备设置

全程没有写设备设置。实验期间临时 `settings put global dual_screen_display_mode 1` 探测语义，随后
`settings delete global dual_screen_display_mode` 恢复成"未设置"（`settings get` 返回 null）。运行的
代码只读 `Settings.System.dual_screen_display_mode`。`ime_fixed` / `ime_show_on_second` /
`screen_focus_lock` / `enable_system_key_focus_lock` 由 Thor 自己随下屏开关变化，我们没改。

## 遗留 / 需要裁决

1. **`Display.State` 在下屏关闭时仍为 ON**：V2 依赖 vendor 设置
   `Settings.System.dual_screen_display_mode` 才成立。如果以后要支持别的双屏设备（或 Thor 改掉这个
   设置键），这条事实要重新找来源。请确认把这个 vendor 设置作为唯一信号可以接受。
2. **V8 的 composer 部分未验证**：需要已连接的 daemon 和工作区。留给 P2-06/P2-19 的关口验收。
3. **合并进来的 P2-03 共享实例**：本卡没有接入（按卡要求留给 P2-05），`_layout.tsx` 里三处注入
   `thorSharedRootInstances` 已保留。

## 复审修复与回归（提交 `e74852d58`）

复审提出的 5 处都改了，证据来自上面那个最终 APK（`37b14467…`）和对照 APK（`ea8698b9…`）：

| #                             | 改动                                                                                                                                       | 验证                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 阻断：密度复查死循环          | `shouldWaitForSettledDensity()` 记住触发等待的读数；复查看到同一读数就按它重挂，不再每 600ms 重新调度                                      | `SettledDensityTest`（5 项：首次等待、同读数重挂、瞬时 320→369 不重挂、尺寸/displayId 变化立即重挂、连续两次等待以重挂结束）                                                          |
| 重要 2：Activity 实例交错     | `isHostActivity()` + `isCurrentHost()`：start/stop 只认当前宿主实例                                                                        | `CurrentHostTest`（3 项），日志 `activity stopped … host=true/false`                                                                                                                  |
| 重要 3：快照跨线程 + 订阅窗口 | 主线程构建不可变快照（`@Volatile` 整体替换），`getState` 只读引用；事件与快照共用一个单调序号，JS 只接受序号更大的；连接改为先订阅再取快照 | `dual-screen-connection.test.ts`（3 项：订阅顺序、快照不覆盖更新事件、冷启动起始状态）+ store 的序号测试（2 项）                                                                      |
| 重要 4：单屏仍拦按键          | `KeyRoutingGate` + `shouldRouteKeys()`：只在双屏有效时安装上屏 wrapper，退出双屏 release 并透传；下屏窗口在 suspend 时也释放               | `KeyRoutingGateTest`（3 项）；真机：`key routing dual=true`（21:18:49）→ 合盖 `key routing dual=false`（21:18:55）→ 开盖再 `dual=true`（21:19:00），见 `final/v3-rerun-lid-cycle.txt` |
| 重要 5：IME 回调代际          | probe 创建时捕获当时的 generation，回调只用捕获值                                                                                          | 代码 + `final/v7-rerun.txt`（代际 1 全程一致）                                                                                                                                        |
| 建议：observer 注销           | 保存注册时的 resolver，用它注销                                                                                                            | 代码                                                                                                                                                                                  |
| 建议：launcher class 缺失     | 不再观察所有 Activity，改为只用第一个 resume 的本应用 Activity 并打日志（`resolveHostClass`）                                              | `HostClassTest`（2 项）                                                                                                                                                               |
| 建议：MATRIX 链接             | `v7-ime-epoch-reset.txt` 改为 `attempts/` 下的真实路径                                                                                     | 本文                                                                                                                                                                                  |

回归结果（都在 `37b14467…` 上跑，除非注明）：

- **V1**（对照 APK `ea8698b9…`）：冷启动、点下屏坐标、按 B、HOME、回到应用之后，PRESENTATION 窗口 0、
  `PaseoDual` 0 行、`PaseoBottomScreen` 0 次（`final/v1-rerun-nodual.txt`）。
- **V2**：关下屏 → `settings system dual_screen_display_mode=1`、`active=false`、Surface 保留、
  窗口 1 个；开下屏 → `surface resumed`、`key routing dual=true`、`active=true`（`final/v2-rerun-rounds-and-keys.txt`）。
- **单屏按键**：关下屏后 `input -d 0 keyevent KEYCODE_BUTTON_B`，日志 0 行（键不再经过我们的 wrapper）；
  双屏有效时同一个键会记录 `key BUTTON_B action=down window=top`（21:15:17），两次都在同一构包上
  （`final/v2-rerun-bottom-off-keys.txt`）。
- **V3**：下屏点亮时合盖 → `surface suspended`、`key routing dual=false`、`active=false`；
  开盖 → `surface resumed`、`key routing dual=true`、`active=true`，generation 一直是 5（没有重建），
  窗口 1 个（`final/v3-rerun-lid-cycle.txt`）。
- **V5**：10 次 HOME，`observed=0` 恒定（面板关闭时本来就不装 wrapper），窗口数始终 1
  （`final/v5-rerun-observed-windows.txt`）。
- **V7**：最终代码 + 临时输入框（`e12950f0…`，已丢弃）上重测：0.0dp → 261.5dp → 0.0dp，
  `bottom metrics hook 537.7x468.3dp`（`final/v7-rerun.txt`）。

仍然是弱项：V8 的 composer 部分（需要已连接的 daemon＋工作区）没有复测。

## 第二轮复审修复与回归（提交 `8346d2926`）

| #                             | 改动                                                                                                                                      | 验证                                                                                                                                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 阻断：跨字段共用序号          | 原生每次变化只发**一份完整快照** `onDualSnapshot`（dual/尺寸/IME/generation/序号），JS 只保留序号最大的那份，删掉三种增量事件与逐字段合并 | `dual-screen-store.test.ts` 的"keeps the whole newer state"与"ignores a snapshot that is not newer"；`dual-screen-connection.test.ts` 的"does not let a snapshot published before an event overwrite that event"     |
| 重要：换窗后 gate 指向旧窗口  | `KeyRoutingGate` 记住实际装了 wrapper 的 `Window`；换窗先释放旧窗口再装新窗口                                                             | `KeyRoutingGateTest` 的"a replaced activity releases the old window before wrapping the new one"（旧实例尚未 stop）                                                                                                  |
| 重要：旧 IME 回调污染原生缓存 | 新增 `ImeInsetCache`，generation 不等于当前窗口的回调在原生边界就丢弃，快照不再被污染                                                     | `BottomPanelStateTest` 的"an IME reading from a window that is gone never enters the cache"                                                                                                                          |
| 重要：suspend 期间仍算双屏    | 新增 `surfaceVisible` 事实（mounted 且未 suspend），`isDualActive` 与按键路由都以它为准                                                   | store 的 `computeDualActive` 用例（`surfaceVisible:false` → false）；`KeyRoutingGateTest` 的 `shouldRouteKeys(surfaceVisible=false)` 用例；真机 V3 里开盖瞬间 `visible=false → active=false`，恢复后才 `active=true` |
| 建议：launcher class 缺失     | `resolveHostClass(launcher, remembered, candidate, remember)`：只有 resume 能钉住宿主类型，start 不会                                     | `HostClassTest` 的"a start does not pin the host class, only a resume does"                                                                                                                                          |
| 顺带：V1 构包陷阱             | `build-poc.ps1 -NoDual` 先删掉上一次的 JS 产物（Gradle 的 bundle 任务不认 `EXPO_PUBLIC_*`）                                               | 见下面 V1 一行                                                                                                                                                                                                       |

回归（同一批物理操作由用户完成）：

- **V1**（对照 APK `de87243e…`）：先核对设备上安装包的 sha256 与构包一致，再冷启动、点下屏坐标、
  按 B、HOME、回到应用：PRESENTATION 窗口 0、`PaseoDual` 0 行、`PaseoBottomScreen` 0 次
  （`final/v1-rerun4-nodual.txt`）。前面两次 V1 假失败的原因查清了：`adb install -r` 报
  `INSTALL_PARSE_FAILED_NO_CERTIFICATES`（复制 APK 时文件不完整），安装没成功、跑的还是上一个双屏包。
  所以现在 V1 的证据里带设备上安装包的 sha256；`build-poc.ps1 -NoDual` 的清理保留为防御措施。
- **V2**（后半段改为命令行完成，不再需要手按，见 `final/v2-cli-toggle.txt`）：
  `settings put system dual_screen_display_mode 1` → 快照 `visible=false displayOn=false`（active=false），
  `put ... 0` → `visible=true displayOn=true`（active=true），测完写回原值 0；全程窗口数 1。
  手按那半段：关下屏 → `settings system dual_screen_display_mode=1`、快照 `visible=false` `active=false`、
  Surface 保留、窗口 1 个；重开 → `surface resumed`、`key routing dual=true`、`active=true`
  （`final/v2-rerun2-bottom-off-keys.txt`、`final/v2v3-rerun2.txt`）。
- **单屏按键**：关下屏后 `input -d 0 keyevent KEYCODE_BUTTON_B` 日志 0 行；双屏有效时同键记录
  `key BUTTON_B action=down window=top`。
- **V3**：合盖 → `surface suspended`、`key routing dual=false window=none`、`active=false`；
  开盖瞬间 `visible=false` 仍 `active=false`，display 回来后 `surface resumed`、`key routing dual=true`、
  `active=true`，generation 始终 1、窗口 1 个（`final/v3-rerun2-lid-cycle.txt`）。
- **V7**：最终代码 + 临时输入框（`8520bdde…`，已丢弃）：0.0dp → 261.5dp → 0.0dp，
  快照 `ime=261.5dp`，`bottom metrics hook 537.7x468.3dp`（`final/v7-rerun2.txt`）。

测试：Kotlin 57 项（`SettledDensityTest` 5、`KeyRoutingGateTest` 4、`HostClassTest` 4、`ObservedWindowsTest` 4、
`BottomPanelStateTest` 3、`RoutedKeyGateTest` 3、`CurrentHostTest` 3、`RequiresRemountTest` 6、其余原有 21 项）、
JS 16 项全部通过；typecheck、lint、format、行尾检查通过。
