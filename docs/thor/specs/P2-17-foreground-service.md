# P2-17 后台保持连接（前台服务）

> 作者：总设计师（2026-11-09）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`696909eb1`）。
> 设计依据：`docs/thor/design/P2-UX.md` 第 8 节"通知方案"（`origin/main`）。P2-18 本地通知会建在这张卡上。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名和邮箱涂黑。用户不在家，造数据自己来，不问用户；物理操作做不了的记为"待补测"。改过的设备设置结束时恢复原值。绝不重启 daemon。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import；开关关闭（`EXPO_PUBLIC_THOR_DUAL` 不为 1）时不启动服务，行为与上游一致。原生代码放在现有的 Thor 原生模块旁边（和 `BottomPresentation.kt` 同一处），不另起新模块，除非现有结构做不到。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【编译和真机】调试和中间回归用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro 热更新）；改了 Kotlin 用 `build-fast.ps1`；`build-poc.ps1` 只在最终证据时编一次，并在结束前装回 release 包、清掉 `adb reverse`。用法见 `docs/thor/BUILD.md`"快速迭代"一节。

【并行】同时有四个会话在 `.thor-tmp/` 下的 worktree 里做纯 JS 卡（P2-08、P2-09、P2-10、P2-13），它们不编包、不碰设备。主工作区和真机归你。

【分支】从 `origin/thor` 新建 `p2-17-foreground-service`，在主工作区做。

【要做的】

1. **现状**：先在真机上测清楚现在的行为：按 HOME、灭屏、合盖（合盖做不了就记待补测）后，过 1、5、10 分钟，app 和 daemon 的连接还在不在（看 daemon 侧的连接状态或 app 恢复后是否要重连），下屏 Presentation 是否被销毁。
2. **前台服务**：app 在后台时启动一个前台服务，保持 JS 运行和到 daemon 的连接；回到前台时停止或保持（选更简单可靠的一种，写明理由）。状态栏常驻一条低优先级通知，只有图标和"已连接"这类最短的系统文案，点击回到 app。需要的权限（Android 13 的通知权限、`FOREGROUND_SERVICE` 及对应的 type）按最小集合申请。
3. **下屏挂起**：HANDOFF 里记过一个待办——下屏后台挂起时 `bottom-composer.tsx` 的 `if (!active) return null` 会卸载下屏的宿主。P2-28 之后审批不再有恢复基线，先在真机上确认这个问题是否已经不存在；仍有影响就在本卡修掉（挂起期间保留下屏状态，真正关闭下屏时才丢）。
4. **测试**：JS 侧服务开关的逻辑（进入后台启动、开关关闭时不启动）写单测；原生部分用真机证据。
5. **真机验收**：
   - 按 HOME 和灭屏后 10 分钟，回到 app 不需要重连，期间发起的审批回来后能在下屏处理；
   - 状态栏通知出现、点击回到 app；
   - 冷启动、关下屏再开、"更多 → 历史"冒烟；crash 缓冲区 0 行；
   - 测一下 10 分钟后台的耗电（`dumpsys batterystats` 能取到就附上，取不到写明）。

【交付】`thor-results/P2-17/SUMMARY.md`：现状测量、改动、证据文件名、最终 APK 的 sha256 和提交号。提交并 push `p2-17-foreground-service`。最后回复不超过 12 行。
