# P2-18b：点通知偶尔不分发（静态排查）

- 分支 `p2-18b-tap-dispatch`，基线 `origin/thor`（`d8b88ae90`）。
- 一句话结论：**确认一个原因**——P2-18 为了"一个 agent 一条通知（覆盖不叠加）"，让同一个 agent 的每次投递复用同一个
  identifier；而上游 `@/notification-open` 的点击去重正是按这个 identifier 做的，所以同一个 agent 的通知点过一次之后，
  后续每一次点击都被当成重复丢掉：Android 自己把应用拉到前台，JS 里 `openAgent` 不再被调用。已修（每次投递带唯一的
  `thorDeliveryId`，去重键带上它），单测把旧行为固定下来。另外两条上游放大因素只能真机确认，日志点已加。

## 1. 候选原因逐条结论

| #   | 候选                                                    | 结论                                   | 依据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 模块级 `ready` 在双屏两个 root 下的状态                 | 排除                                   | `NotificationOpenRouter` 只在 `packages/app/src/app/_layout.tsx` 挂一次（上屏 ExpoRoot 的根布局）；下屏 `packages/app/src/dual-screen/bottom-screen-providers.tsx` 明确不装 ExpoRoot 和框架路由，于是 `ready`/`waiters` 只有一个写者，不存在两个 root 互相清空。                                                                                                                                                                                                                               |
| 2   | 监听只注册一次                                          | 排除为本次原因                         | `notificationRouter.start()` 在 `NotificationOpenRouter` 的 effect 里；模块级 `launchTaken` 保证冷启动响应每个 JS 上下文只读一次。JS 重载是新的上下文，重新订阅一份，既不重复也不再保留旧状态。                                                                                                                                                                                                                                                                                                |
| 3   | 重放已被 `clearLastNotificationResponse` 清掉后不再触发 | 确认有重放                             | expo-notifications 57.0.23 Android 侧 `NotificationManager.kt`：`listeners` 为空时响应进 `pendingNotificationResponses`，之后**每一次**注册 listener 都把这个队列整体重放一遍，且不排空；`clearLastNotificationResponse` 只清 `lastNotificationResponseBundle`，碰不到这个队列。JS 重载后 `NotificationsEmitter` 重新注册，旧响应会再进一次 JS。它本身不会让点击"不分发"，但会把 #4 的坑在重启后重新埋上。                                                                                     |
| 4   | 同一个通知 identifier 被覆盖后，响应去重把它当成已处理  | **确认，根因**                         | `packages/app/src/notification-open/model.ts` 的 `handledIds` 用 `tap.id` 去重，`tap.id` 就是 `notification.request.identifier`（`source.native.ts` 的 `toTap`），这个 `Set` 在 JS 上下文内永不清；而 P2-18 的 identifier 是每 agent 固定的 `thor-agent:<serverId>:<agentId>`（Android 靠同一个 tag 覆盖）。于是同一 agent 的第二次投递被点击时必中 `handledIds` → 只到前台不分发。与"第一个 agent 成功、之后同一 agent 一直不行"完全吻合。单测 `tap-dispatch.test.ts` 第 3 条把旧行为固定住。 |
| 5   | 就绪门禁 `whenReadyToNavigate` 卡住                     | 确认是放大因素，**是否真的触发待真机** | `receive()` 先 `handledIds.add(tap.id)`，再 `await whenReadyToNavigate()`。只要 `canNavigate` 一直为 false（`startupBlocked`、路径停在 `/` 或 `/h/<host>`、registry 未 ready、selection 未 hydrate），那次点击既不落导航，也把 identifier 永久占住；重启进程后由 #3 的重放链重新占住。                                                                                                                                                                                                         |
| 6   | 响应根本没进 JS（连监听都没触发）                       | 待真机                                 | P2-18 记录"logcat 里连 expo 的 notification 日志都没有"，静态看不出原因。现在有 `notify tap` 这一行日志可以把两种情况分开（见 §4）。                                                                                                                                                                                                                                                                                                                                                           |

## 2. 改动

| 文件                                                               | 改动                                                                                                                                                                      |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/src/dual-screen/notifications/model.ts`              | 新增纯函数 `thorNotificationDeliveryId(now, sequence)` → `thor-delivery:<now>:<n>`，一次投递的标识。                                                                      |
| `packages/app/src/dual-screen/notifications/local.ts`              | 投递时把 `thorDeliveryId` 放进 `content.data`；`notify posted` 日志带上它，和点击日志对得上。                                                                             |
| `packages/app/src/dual-screen/notifications/tap-delivery.ts`（新） | `withThorNotificationDeliveries(source)`：包一层响应监听和冷启动读取，把 `tap.id` 变成 `identifier#delivery`（没有该字段时原样不动），并打 `notify tap id=… delivery=…`。 |
| `packages/app/src/dual-build-mount.tsx`                            | 导出 `thorNotificationOpenSource(source)`；开关关掉时原样返回，沿用已有的编译期隔离写法。                                                                                 |
| `packages/app/src/notification-open/react/index.tsx`（上游薄接入） | `source: thorNotificationOpenSource(createNotificationOpenSource())`，一行加 THOR 注释。                                                                                  |

**为什么这样修**：通知的 identifier 必须保持每 agent 固定，否则"一个 agent 一条、新事件覆盖旧的"（P2-18 §3.2 的验收项）
就不成立，通知栏会堆叠。所以不动 identifier，改成让**去重键**认得出"另一次投递"。`thorDeliveryId` 跟着 `data` 走，
被重放的响应带着自己那份 id 回来，所以重放照样被去重，新的投递照样能分发；没有这个字段的发送方（普通构建、推送）行为
不变。上游 `notification-open/model.ts` 一行未改。

## 3. 测试

`packages/app` 下逐文件跑：

- `src/dual-screen/notifications/tap-dispatch.test.ts`（新，6 条）：投递 id 唯一；没有 delivery 字段的响应原样处理；
  **上游只按 identifier 去重时，同一 agent 的第二次点击被丢掉（旧行为，修复前先红）**；带 delivery 后两次点击都分发
  且都 ack；同一 delivery 的重放仍然只分发一次；冷启动读取与监听同键（重放到监听的那一次被去重）。
- 回归：`npx vitest run src/dual-screen/notifications src/notification-open` → **3 文件 / 34 条通过**
  （`notifications/model.test.ts` 14、`tap-dispatch.test.ts` 6、`notification-open/model.test.ts` 14）。
- `npm run typecheck --workspace=@getpaseo/app` → 无输出，EXIT=0。
- `npx oxlint` 改动文件 0 warning 0 error；`npx oxfmt --check` 通过；`git diff --check` 干净。
- 没跑全量测试；按卡不编包、不碰设备。

## 4. 真机复测步骤（由 P2-14c 在 release 包上做）

1. 应用在后台，让**同一个 agent** 连续两次进入待办（例如完成 → 出错）：
   logcat 出现两行 `notify posted … delivery=thor-delivery:<t1>:<n>`、`…:<t2>:<n>`，通知栏里这个 agent 仍只有一条
   （同一 identifier 覆盖）。
2. 点它：`notify tap id=thor-agent:<serverId>:<agentId> delivery=…` 之后紧跟 `notify open agent=<agentId>`，
   上屏切到该 agent、下屏打开它的对话页。
3. 再让同一 agent 出一次事件、再点：**必须再出现一对** `notify tap` + `notify open`。回归前这里最多只有 `notify tap`。
4. 冷启动同一 agent：杀进程 → 点通知 → 上下屏都到位；随后再点该 agent 的新通知，仍要分发。
5. 判读日志：有 `notify tap` 没有 `notify open` → 被上游去重或就绪门禁挡住（报给上游，见 §5）；连 `notify tap` 都没有
   → 响应没到 JS，问题在 expo/native/Activity 那一侧（#6）。
6. 顺带确认响应里确实带 `data.thorDeliveryId`（expo Android 把 data 序列化进 `dataString`，再由 JS 解析回来）。
   如果这条字段在真机上丢了，行为退回修复前（不会更差），表现为 §5 的措辞需要再收紧。

## 5. 给上游的两条（本次没改上游逻辑）

1. `packages/app/src/notification-open/model.ts` 的 `receive()` 在 `await whenReadyToNavigate()` **之前** 就登记
   `handledIds`。准备期间到达、之后永远等不到 `ready` 的点击会把这个 id 永久占住，建议准备完成后再登记，等待期间
   重复到达的同一个响应复用同一次等待。
2. expo-notifications 57.0.23 Android 侧 `NotificationManager.pendingNotificationResponses` 在**每次**注册 listener
   时重放全部待处理响应且不排空；`docs/notifications.md` 只写了"清 last response 不会排空重放列表"，没写"每个新
   listener 都会再收到一遍"。

## 6. 收尾状态

- 只有本 worktree 的 `p2-18b-tap-dispatch` 分支改动；没编包、没碰设备、没起停 daemon、没改 daemon 配置、
  没跑 CLI onboarding。
- worktree 里 `node_modules` 和 `packages/*/node_modules` 用 junction 指回主工作目录（基线安装的依赖分布在这些目录里，
  否则 pre-commit 的全仓 typecheck 解析不到 `commander`、`chalk` 等包）；生成的测试缓存和 junction 都不进版本库。
- 断言范围：§1 的 #1–#5 来自源码（路径与行为如上），#4 额外有单测；真机现象本身**没有**在设备上复现（设备占用），
  §4 的步骤是待验证项，不是已验证结论。
