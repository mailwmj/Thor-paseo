# P2-18 本地通知：完成、需要审批、出错

- 分支 `p2-18-notifications`，基线 `origin/thor`（`0252790cd`，thor-v0.3.1）。
- 一句话结论：**应用在后台（含灭屏）时，agent 完成 / 需要审批 / 出错三类事件都会发本地通知，标题是"项目 · agent"、
  正文沿用应用里已有的状态文案；同一个 agent 的事件合并成一条；点通知回到应用并在下屏打开该 agent 的对话页
  一个 agent 一条通知；前台正看着那个 agent 时不发。**纯函数决策和点击路由有单元测试，真机有三类通知、
  合并、抑制和审批卡的照片与日志。

## 1. 改动

全部是 Thor 自己的文件，加两处上游薄接入；没有改 Kotlin，没有加对 `@/dual-screen` 的上游静态 import。

| 文件                                                             | 改动                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `packages/app/src/dual-screen/notifications/model.ts`（新）      | 纯决策：事件转通知、前台/看着的抑制、每 agent 一个 identifier、点击路由   |
| `packages/app/src/dual-screen/notifications/local.ts`（新）      | `expo-notifications` 投递；权限在第一次真的要发时才申请，一条失败只打日志 |
| `packages/app/src/dual-screen/notifications/connect.ts`（新）    | 订阅 session store（按签名去抖），拼出事实交给纯函数，逐条投递            |
| `packages/app/src/dual-screen/notifications/tap-open.ts`（新）   | 点击后在下屏打开该 agent 的对话页（workspace 从 store 取，不用通知里的）  |
| `packages/app/src/dual-screen/notifications/model.test.ts`（新） | 14 条用例                                                                 |
| `packages/app/src/dual-screen/top-host.tsx`                      | 挂 `connectAgentNotifications()`（只在上屏 host 挂一次）                  |
| `packages/app/src/dual-build-mount.tsx`                          | 新增 `openThorNotificationAgent`，开关关掉时是 no-op                      |
| `packages/app/src/notification-open/react/index.tsx`             | **上游薄接入**：`openAgent` 里加一行 `openThorNotificationAgent(target)`  |

**为什么用 store 订阅而不是 React effect**：RN 在 host pause 时会摘掉 JS 定时器的帧回调（P2-17 实测），
而这类通知恰恰全部发生在应用不在前台时。store 的写入来自 daemon 消息，paused 期间照常到达，订阅回调同步执行；
React 的调度器依赖定时器，后台期间不一定跑。

**决策（`planThorNotifications`，纯函数）**：

- 事件来自 `selectConsoleReminders`（P2-27 已有的跨工作区"待办"模型）：`needs_input` → 审批、`failed` → 出错、
  `attention` → 完成。派生方式和下屏提醒条完全一致，不另起一套。
- 一个 server 的第一次 hydrate 只当基线，不发通知（否则启动瞬间会把已有状态全推一遍）；没 hydrate 的 server 一条都不发。
- 每 agent 一个 `thor-agent:<serverId>:<agentId>` 作为通知 identifier：Android 用同一个 tag 覆盖，所以同一个 agent
  的新事件是更新而不是叠加；不同 agent 各自一条。
- 抑制：只有"应用在前台 **且** 上屏聚焦的就是它 **或** 下屏正在显示它的对话页"才不发。下屏关着（面板灭）
  时不算"看着"。

**正文和标题**：标题 `项目 · agent`（没有项目名时只留 agent 名），正文取 `consoleStatusWord` 已有的 i18n
文案（`等你回答` / `等你审批` / `失败` / `待查看`），不加解释性文字。

**点击**：上屏沿用上游 `@/notification-open`（`navigateToAgent`）——它负责去重、启动就绪门禁和
`clearLastNotificationResponse`；下屏由 Thor 这一行钩子打开该 agent 的对话页。需要审批的由已有的审批接管
（P2-28）把审批卡放进那个页面，所以点审批通知直接看到卡。

**权限**：`getPermissionsAsync` 已经授予就直接发；没授予且 `canAskAgain` 才调 `requestPermissionsAsync`，
整个进程只问一次。设备上早已授予（P2-17 记录的 `POST_NOTIFICATIONS: granted=true`），所以这次真机没看到系统弹窗。

**通知渠道**：`trigger: null` 的即时通知走 expo 的兜底渠道（`expo_notifications_fallback_notification_channel`，
IMPORTANCE_HIGH），展示行为由上游在 `@/notification-open/source.native` 装的那个 handler 决定（`shouldShowList: true`、
无横幅无声），所以通知会出现在通知栏、不出声。推送路径没动。

## 2. 测试

`packages/app` 下逐文件跑：

- `src/dual-screen/notifications/model.test.ts`（14/14）：首次 hydrate 只做基线；未 hydrate 不发；三类迁移各发一次；
  同一 agent 的问题变审批算新事件；已基线化的 server 里新出现的 agent 算事件；一个 agent 一个 identifier；
  提醒消失后签名被清掉；标题"项目 · agent"与无项目名的退化；正文是已有 i18n 文案；后台（两种屏幕状态）都发；
  前台看着不发、前台看别人照发；点击路由拿到对话页、拿不到 workspace 时返回 null。
- 回归：`npx vitest run src/notification-open src/dual-screen` → **71 个文件 / 628 条通过**（含 `src/dual-screen` 全部）。
- `npm run typecheck --workspace=@getpaseo/app` → EXIT=0。
- `npx oxlint` 改动文件 0 warning 0 error；`npx oxfmt` 与 `git diff --check` 干净。

## 3. 真机验收

设备 Android 13；`sh.paseo.debug` 的 `POST_NOTIFICATIONS: granted=true`。daemon 用**本地 dev daemon**
（`npm run dev --workspace=@getpaseo/server`，`PASEO_HOME=<repo>/.dev/paseo-home`，端口 6768，
`authRequired:false`），事件由 mock provider 造（`emit a synthetic turn failure` / `emit synthetic questions` /
普通 prompt），驱动脚本是临时的、未提交。**没有重启、也没有改用户那个 daemon 的配置**；app 通过
`EXPO_PUBLIC_LOCAL_DAEMON=localhost:6768` + `adb reverse tcp:6768` 连上这个 dev daemon（dev-loop 的 debug 包）。

### 3.1 后台（HOME，随后灭屏）时三类通知

`evidence/dumpsys-notifications.txt`（`dumpsys notification --noredact` 摘录，只留 dev host 的四条）：

| tag 后缀    | 标题                       | 正文       |
| ----------- | -------------------------- | ---------- |
| `b70f4c5e…` | `work · P2-18 F3 finish`   | `待查看`   |
| `93b35651…` | `work · P2-18 E3 error`    | `失败`     |
| `3427c83e…` | `work · P2-18 Y error`     | `失败`     |
| `69109061…` | `work · P2-18 Q3 question` | `等你回答` |

`evidence/shade-three-kinds.png`：下拉通知栏里 `Paseo Debug` 分组（6 条）露出 `work · P2-18 F3 finish 待查看`
和 `work · P2-18 E3 error 失败`。渠道是 expo 兜底渠道、`vis=PRIVATE`、无声。

### 3.2 合并（同一 agent 不刷屏）

`evidence/notify-decisions.txt` 里 `69109061…`（问题）出现了两次 `notify posted reason=permission`，而
3.1 的 `dumpsys` 里同一个 tag 只有**一条**通知 —— 第二次是覆盖，不是叠加。

### 3.3 点击

- 完成：点通知 → `PaseoDual: notify open agent=9409e546-…`，上屏切到该 agent 的标签、下屏显示它的对话页
  （当时的截图被后续截图覆盖，只剩这行日志；对话页在 3.4 的截图里是同一套渲染）。
- 审批：点通知 → `PaseoDual: notify open agent=f42dc590-…`，下屏显示该 agent 的对话页
  （`evidence/tap-question-top-screen.png` 上屏、`evidence/tap-question-shows-approval-card-bottom.png`
  是有 pending 问题时下屏直接显示审批卡的那一张）。

### 3.4 前台看着时不发

`evidence/notify-decisions.txt` 末尾两行：同一个 agent（`3427c83e…`）在后台时 `notify posted reason=error`，
回到前台、上屏和它自己的对话页都在这个 agent 上之后，再触发一次同样的错误 → `notify skip reason=error
agent=3427c83e-… watching`。

### 3.5 crash

`adb logcat -b crash -d | wc -l` = **0**。

## 4. 没做到的 / 待补测

- **点"出错"通知的那一次没能复现 dispatch**：15:02（一次 dev-client JS 重载）之后，点通知栏里的行只把应用
  拉到前台，不再触发 `notification.open` 的响应分发（`logcat` 里连 expo 的 notification 日志都没有），
  重启进程、重新 baseline、换坐标和 DPAD+ENTER 都一样；同一个代码路径在 15:00–15:01 的两次点击是成功的
  （3.3）。判断是上游 `@/notification-open` 的启动就绪门禁（`whenReadyToNavigate`）或 expo 57 的响应重放
  卡住，与本次改动无关（我加的日志在 `openAgent` 里，连它都没被调用），但没有查到根因，也没修。
- **权限弹窗**：设备早已授予，冷装到未授权设备的第一次申请路径只有代码和日志，没有真机证据。
- **只有"当前 host"的 agent 会发通知**：客户端 store 只装载活跃 host 的 agent 目录（换 host 才拉），所以在
  同一台设备上连着两个 daemon 时，非活跃那个的 agent 不会进 store，也就不会发通知。单 host（用户实际用法）
  没有这个问题，但这是本次实测暴露的上游行为，记在这里。
- 通知渠道用的是 expo 兜底渠道，没有自建渠道（`trigger: null` 的即时通知不能带 `channelId`）；要分组或
  单独调重要性得改成带渠道的 trigger，属于后续可选项。

## 5. 最终 APK

- `scripts/thor/build-poc.ps1` 完整 release 编译（`APP_VARIANT=development`、`EXPO_PUBLIC_THOR_DUAL=1`，
  未带 `EXPO_PUBLIC_LOCAL_DAEMON`），391.6 秒。
- `artifacts/paseo-dogfood-arm64.apk`，sha256
  `fdee02d3294b3200b7191de1b5043495183da61535985465b22c8b0ccaa3db0a`。
- 已装回设备（`lastUpdateTime=2026-11-10 16:13:39`）；启动后上下屏都起来
  （`PaseoDual: bottom tree engaged=true`、`active=true mounted=true visible=true`），crash 缓冲区 0 行。
- 代码提交 `2957fe963`（APK 由这个提交的树编出；本文件是紧随其后的 docs 提交，不含代码改动）。

## 6. 收尾状态

- `stay_on_while_plugged_in` 从我临时改的 `3` 恢复为原来的 `0`；`dual_screen_display_mode` 一直是 `0`；
  `screen_off_timeout` 未改（60000）。
- `adb reverse --list` 为空；Metro 已停；本地 dev daemon 已停，它用的 `.dev/paseo-home` 已删；
  用户自己的 daemon 全程没重启、没改配置。
- **设备上留下的 app 状态**：为了连本地 dev daemon，app 里多注册了一个 host（`localhost:6768`，现在不可达）。
  收尾时已把上屏切回用户自己的 host（relay）并停在那条会话上，dev host 上的 18 个 mock agent 已全部删除。
  那个不可达的 host 还留在 app 的 host 注册表里，要不要删由用户决定——删它不影响原来的配对。
