# P2-18b：点通知偶尔不分发（静态排查）

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`d8b88ae90`）。
> 依据：`origin/thor` 的 `thor-results/P2-18/SUMMARY.md` 第 4 节：dev 包一次 JS 热重载后，点通知只把应用拉到前台，`notification.open` 不再分发，`openAgent` 没被调用，重启进程也一样；同一路径此前两次成功。先读 `docs/notifications.md`。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。

【编译和真机】不编包、不碰设备（真机被 P2-14c 占用；它会在 release 包上复测这一项）。

【规范】上游文件只做薄接入，带 `// THOR(notifications): …`；不新增上游对 `@/dual-screen` 的静态 import。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/thor` 新建 `p2-18b-tap-dispatch`，worktree `.thor-tmp/p2-18b-tap-dispatch`，`node_modules` 用 junction。

【任务】

1. 读 `src/notification-open/`（router、source.native、react 的 `whenReadyToNavigate` 门禁和 `ready`/`waiters`）以及 expo-notifications 57 的响应监听和 `getLastNotificationResponse` 重放。列出点击后"应用到前台但不分发"的所有可能路径：模块级 `ready` 在热重载或双屏两个 root 下的状态、监听只注册一次、重放已被 `clear` 后不再触发、同一个通知 identifier 被覆盖后响应去重把它当成已处理等。
2. 特别查：P2-18 用"每 agent 一个固定 identifier"覆盖通知，上游 router 的去重是否按 identifier 或 request id，导致同一 agent 第二次的点击被当成重复丢掉——这和"之前成功、之后都不行"相符。
3. 能用单测复现的就写失败测试再修（只在双屏生效或修在 Thor 自己的代码里，例如给每次投递带唯一的 data 字段）；修不了或证据不够的，写清楚真机需要看的日志点（加 `dualLog`）。

【交付】`thor-results/P2-18b/SUMMARY.md`：候选原因逐条的结论（排除/确认/待真机）、改动、测试结果、真机复测步骤。提交并 push `p2-18b-tap-dispatch`。最后回复不超过 8 行。
