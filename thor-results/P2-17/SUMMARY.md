# P2-17 后台保持连接（前台服务）

- 分支 `p2-17-foreground-service`，基线 `origin/thor`（`696909eb1`）。
- 最终 release APK 见文末"最终 APK"。
- 一句话结论：**HOME（屏幕常亮）和灭屏两种情况下，后台 10 分钟后回到 app 连接都还在**（同一个 TCP
  四元组、本地端口没变，没有重连）；状态栏常驻一条"已连接"的低优先级通知，点击回到 app；下屏在挂起
  期间不再卸载。

## 0. 决定实现方式的那个事实

**只加前台服务不够。** React Native 在 host pause 时摘掉 JS 定时器的帧回调
（`JavaTimerManager.onHostPause → clearFrameCallback`，除非有 HeadlessJsTask 在跑），所以 app 一进
后台，daemon client 的 10 秒存活心跳和重连退避就全停了。实测：后台约 55 秒后 relay 主动关掉 WebSocket
（诊断日志 `connection.state from=connected to=disconnected event=TRANSPORT_CLOSE`）。

因此除了服务，原生还要在**后台期间**每 10 秒给 JS 发一个事件（事件投递不依赖定时器，pause 期间照常送达，
`onKeepAliveTick`），JS 用它做一次 `ensureConnectedAll({ verify: true })` —— 就是回到前台时走的那条路径：
连接健康时发一次存活心跳（保持 socket 有流量），断了就直接重连、不等退避。

不是推演出来的：**只加服务、还没加 tick 的那一版**（APK `33620449`）真机上后台 1 分钟还在、5 分钟就断了
（`evidence/fgs-service-only-home-10min.txt`，socket `895E` 在 T1 与 T5 之间消失）。

## 1. 现状测量（改之前，真机）

测法：`/proc/net/tcp{,6}` 里 uid `10128`（app）有没有 socket、本地端口变不变；
`dumpsys activity processes` 的 procState；`dumpsys window windows | grep -c ty=PRESENTATION`；logcat 的
`PaseoDual` 行。

| 场景                         | 1 分钟              | 5 分钟          | 10 分钟     | 证据                                  |
| ---------------------------- | ------------------- | --------------- | ----------- | ------------------------------------- |
| HOME，屏幕常亮               | socket 在（同端口） | **socket 没了** | socket 没了 | `evidence/baseline-home-screenon.txt` |
| HOME 后屏幕自行熄灭（54 秒） | socket 在（同端口） | **socket 没了** | socket 没了 | `evidence/baseline-home-run.txt`      |

- 进程没被杀：10 分钟时进程还在 prev/cached 列表里，`PRESENTATION` 窗口数一直是 1（隐藏、没销毁）。
- 回到 app 必须重连：`baseline-home-run.txt` 那次回来时本地端口从 `A35A` 变成 `A3D0`；诊断日志里是
  `TRANSPORT_CLOSE` → `reconnect.begin`。
- 合盖：**待补测**（物理操作，这一轮做不了）。

## 2. 改动

全部在 Thor 自己的文件里：没有改上游文件，没有新增对 `@/dual-screen` 的静态 import，开关关闭时整棵树不存在。

1. `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/KeepAliveService.kt`（新）
   —— 前台服务本体。`dataSync` 类型、`IMPORTANCE_LOW` 渠道、通知只有 app 名 + `已连接`、`setOngoing(true)`、
   `FOREGROUND_SERVICE_IMMEDIATE`（否则系统可能压后十秒才显示，正好错过进后台的窗口）、点通知用
   `getLaunchIntentForPackage` 回 app。`START_NOT_STICKY`：没有 JS 的复活只会留一条假通知。
   `startForegroundService` 被拒时返回 false 而不是抛给 JS（后台启动限制是这个 API 的正常答案）。
2. `.../android/src/main/AndroidManifest.xml`（新）—— 模块自带清单，只声明这个服务和最小权限：
   `FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_DATA_SYNC`、`POST_NOTIFICATIONS`。设备是 Android 13
   （targetSdk 36），通知权限已授予；模块自己声明，不依赖 `expo-notifications` 插件。
3. `.../android/src/main/res/values{,-zh}/strings.xml`（新）—— `Connected` / `已连接`。
4. `.../PaseoDualDisplayModule.kt` —— 新增 `startKeepAlive` / `stopKeepAlive`、`onKeepAliveTick` 事件、
   `updateKeepAliveTick()`。tick 只在**服务已启动且 activity 已 stop**时跑（前台时 JS 自己的定时器是好的）；
   服务启动/停止与模块销毁对称（`disable()` 里 `stopKeepAlive`），所有 tick 记账都在主线程上做。
5. `packages/app/src/dual-screen/keep-alive.ts`（新）—— 纯函数 `shouldStartKeepAlive({dualEnabled,
appState, running})` + `connectKeepAlive()`：第一次离开前台时启动服务；每个 tick 调一次
   `ensureConnectedAll({verify:true})`。**回到前台不停止服务**：已启动的服务让下一次进后台变成 no-op；
   停掉的话下一次启动会发生在后台，Android 12+ 会拒绝（`ForegroundServiceStartNotAllowedException`）。
   代价是常驻通知，设计上已经接受（`docs/thor/design/P2-UX.md` 第 8 节）。
6. `native.ts` / `native.android.ts` / `top-host.tsx` —— 契约加 `startKeepAlive`、`stopKeepAlive`、
   `subscribeKeepAliveTick`（非 Android 是空实现），由 `ThorDualHost` 挂载时接上。
7. `dual-screen-store.ts` / `composer/bottom-composer.tsx` —— 下屏挂起的修复（第 3 节）。

## 3. 下屏挂起（卡片第 3 条）

**仍然是问题，已修。** 改之前的真机 logcat 里，HOME 那一下同时有
`state reason=activity-stopped mounted=true visible=false foreground=false` 和 JS 侧
`PaseoDual: state … active=false mounted=true`（`evidence/baseline-home-run.txt`）；`bottom-composer.tsx`
的 `if (!active) return null` 就把整棵下屏树（控制台页面 + composer 编辑会话）卸载了。`surfaceMounted` 一直
是 true —— 说明"窗口隐藏"被当成了"下屏关闭"。

修复：渲染门禁从 `useDualActive()`（可见 && display on && 前台）换成 `useDualSurfaceMounted()`（surface 还在）。
真正卸载 surface（下屏被拔掉、模块销毁）才丢状态。另外加了一行 `PaseoDual: bottom tree engaged=…` 日志：
挂起期间不出现第二次就说明没重挂。

## 4. 测试

`packages/app` 下逐文件跑：

- `src/dual-screen/keep-alive.test.ts`（10/10）：`shouldStartKeepAlive` 四种输入（切后台启动、前台不启动、
  开关关闭不启动、已运行不重复启动）；`connectKeepAlive` 只在第一次离开前台调一次 native、native 拒绝时下次
  重试、开关关闭时一次都不调、卸载后不再调；每个 tick 触发一次 `maintain`；卸载后 tick 订阅被摘掉。
- `src/dual-screen/composer/bottom-composer.test.tsx`（4/4）：`active=false` 但 surface 还在时 composer
  仍挂着、控制台没卸载；surface 没了才变空并卸载。
- `src/dual-screen/composer/assembly.test.tsx`（8/8）：真实组件组装，挂起时上下两个编辑器共存、下屏编辑器
  是同一个 DOM 节点（没重挂），surface 卸载后只剩上屏的编辑器。
- `src/dual-screen/` 全目录：42 个文件 295 个用例通过（`bottom-composer.surface-measure.test.tsx` 的 mock
  跟着新语义加了一个钩子）。
- `npx oxfmt`（改动文件）、`npx oxlint packages/app/src/dual-screen`（0 warning / 0 error）、
  `npm run typecheck --workspace=@getpaseo/app`（EXIT=0）、`git diff --check` 干净。

## 5. 真机验收

### 5.1 HOME，屏幕常亮，后台 10 分钟

`evidence/fgs2-home-10min.txt`（APK `a9d7450`；每档都记 socket、procState、通知、前台服务、
PRESENTATION 数、logcat）：

| 采样           | socket             | 进程状态         | 前台服务            |
| -------------- | ------------------ | ---------------- | ------------------- |
| T0（前台）     | `88CC` ESTABLISHED | —                | 未启动              |
| T1（+21 秒）   | `88CC` ESTABLISHED | `fg-service-act` | `isForeground=true` |
| T5（+4.4 分）  | `88CC` ESTABLISHED | `fg-service-act` | `isForeground=true` |
| T10（+9.4 分） | `88CC` ESTABLISHED | `fg-service-act` | `isForeground=true` |

同一个本地端口从进后台到 10 分钟没变 → 没有重连（改之前 5 分钟就没了）。回前台后仍是 `88CC`。

同一份运行的 app 诊断日志（`evidence/fgs2-relay-timeline.txt`）：relay 连接只有一次
`idle → connecting → connected`，整个会话**没有** `TRANSPORT_CLOSE`；后台窗口内（t=38s…624s）
下行帧 209 个、上行消息 58 个，上行时间点正好每 10 秒一次（tick 驱动的心跳）。

### 5.2 灭屏，后台 10 分钟

`evidence/fgs3-screenoff-10min.txt`（APK `a9d7450`）：灭屏后 T1/T5/T10 都是 `88CC` ESTABLISHED，
`mWakefulness=Asleep`。`evidence/final-10min.txt`（APK `fda2bb1`）与
`evidence/final-apk-10min.txt`（最终 APK）用同一套采样复测，结论相同（见 5.3 的表）。

### 5.3 最终 APK 复核（灭屏 10 分钟）

APK `855c1a8a…`，`evidence/final-apk-10min.txt`（每一档都记 socket、cpu、procState、前台服务、通知、
PRESENTATION 数、wakefulness）：

| 采样           | socket             | 进程 CPU（utime+stime，ticks，100 Hz） | 屏幕   |
| -------------- | ------------------ | -------------------------------------- | ------ |
| T0（前台）     | `ACD0` ESTABLISHED | 1231+175 = 1406                        | Awake  |
| T1（+19 秒）   | `ACD0` ESTABLISHED | 2640+356 = 2996                        | Asleep |
| T5（+4.3 分）  | `ACD0` ESTABLISHED | 2755+373 = 3128                        | Asleep |
| T10（+9.3 分） | `ACD0` ESTABLISHED | 2885+394 = 3279                        | Asleep |

同一个本地端口从进后台到 10 分钟没变 → 没有重连；回前台后仍是 `ACD0`，`keep alive tick stop`，
generation 保持 1。T1→T10 这 9.0 分钟里进程 CPU 增量 283 ticks = **2.83 秒**（约单核的 0.5%）；
前一版 APK（`fda2bb1`，`evidence/final-10min.txt`）同一口径是 358 ticks = 3.6 秒 / 9.4 分钟。
`isForeground=true foregroundId=5889`（`paseo_connection` 渠道）全程不变。

### 5.4 通知与点击回 app

`evidence/fgs-notification-shade-final.png`（最终 APK）：下拉通知栏里 `Paseo Debug` + `已连接`
（静音组，低优先级；`dumpsys notification` 里 `id=5889 channel=paseo_connection importance=2`）。
点这条通知后 `mCurrentFocus=sh.paseo.debug/.MainActivity`，logcat 里 `activity resumed` +
`state … foreground=true`、`keep alive tick stop`，下屏 generation 保持 1（没有重建）。

### 5.5 冒烟

- 冷启动：`logcat` 里 `bottom tree engaged=false → true`，上下屏都正常（`evidence/final-apk-10min.txt`
  开头的 snapshot 行）。
- 关下屏再开（`settings put system dual_screen_display_mode 1|0`，已恢复原值 0）：
  `surface suspended reason=bottom-off reason=bottom-panel` → `surface resumed reason=bottom-panel`，
  generation 一直是 1；`bottom tree engaged` 全日志只有 2 行（挂载前后各一次），说明**没有卸载**；
  关下屏前后的下屏截图逐像素相同（`evidence/smoke-more-history.png` 与
  `evidence/smoke-after-panel-cycle.png`，两张都是"更多 → 历史"页，差异区为空）。
- "更多 → 历史"：`evidence/smoke-more-tab.png`、`evidence/smoke-more-history.png`，页面正常、无崩溃。
- crash 缓冲区：`adb logcat -b crash -d | wc -l` = **0**。

### 5.6 耗电

`evidence/batterystats-after-10min.txt`。`dumpsys batterystats` 在这台机器上**不给每 uid 的 mAh**
（`Estimated power use (mAh): Computed drain: 0`，`On battery measured charge stats: Not supported on this
device`），而且测试全程插着 USB、电量 100%，所以没有 mAh 数字。能给的替代证据：后台 9.2 分钟进程 CPU
增量 2.83 秒（5.3），`batterystats` 里 `Service sh.paseo.dualdisplay.KeepAliveService: Starts: 1,
launches: 1`，整个会话 `Proc sh.paseo.debug: CPU: 18s 600ms usr + 6s 460ms krn; 1m 22s 720ms fg`。

## 6. 没做到的 / 待补测

- **合盖**：物理操作，这一轮做不了。
- **后台期间发起的审批，回来后在下屏处理**：这一轮没造出来。这台 daemon 上临时起的探测 agent 在 provider
  认证上直接报错（`OAuth refresh failed for openai-codex`），没有产生 permission request，`paseo permit ls`
  一直是空的。能证明的是**后台期间 daemon→app 的下行帧照常到达**（5.1 的 209 个下行帧），而审批和它走同一
  条路径。完整的"后台收到审批 → 回来在下屏点"留作待补测。
- 通知权限：设备上已经授予（`POST_NOTIFICATIONS: granted=true`）。**冷装到一台没授权的新机器时，系统通知
  会不显示，但服务照常运行**；请求权限留给 P2-18（本地通知），这一轮按最小改动没有做权限请求 UI。

## 7. 最终 APK

- 编译：`scripts/thor/build-poc.ps1` 完整编译（00:09:43 起，约 5 分半，产物 00:15）。
- `artifacts/paseo-dogfood-arm64.apk`，sha256
  `855c1a8a694e95dc7fa80e1486457090c9e956d052c163c29f68207c6703cb1b`，
  设备上 `base.apk` 的 sha256 与之一致（`evidence/final-apk-10min.txt` 安装记录）。
- 代码提交：`6dcb72816`（APK 由这个提交的树编出；本文件是紧随其后的一个 docs 提交，不含代码改动）。
- 收尾状态：`stay_on_while_plugged_in` 恢复为 0，`dual_screen_display_mode` 恢复为 0，
  `adb reverse --list` 为空。
