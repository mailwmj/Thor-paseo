# P2-12：审批抢占下屏结果

代码核对基线：`d0bd563ce2d873466914af1813759501d04b8ae5`；已合并 `origin/thor` 和 `origin/main`。任务卡见 `docs/thor/specs/P2-12-approval-takeover.md`，复查见 `docs/thor/reviews/P2-12-blocker-recheck.md`。

## 复查问题

1. 请求消失时撤销 owner 并通知订阅者；在途调用结束前保留身份锁，重现时不能并发提交。`packages/app/src/agent-stream/permission-request-controller.ts:47`、`:99` 在提交和 RPC 前核对 pending、owner 代次和屏幕资格。旧调用失败不会激活旧代次。测试：`approval-takeover-controller.test.tsx:121` 的 `invalidates old callbacks and unlocks a reappeared request after %s`（旧调用成功、失败两种收尾）；`:190` 的 `rejects a stale upper-screen callback after ownership moves to the bottom screen`。
2. `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:73` 传入 ready；`approval-takeover-model.ts:158` 仅由用户导航版本变化判断用户切走，ready 用于观察目标落地，程序导航前后的快照变化都不会被误认为用户动作。测试：`approval-takeover-model.test.ts:373` 的 `restores after a programmatic navigation gap`、`:399` 的 `restores after a programmatic change following navigation landing`（程序换标签及空目标），以及显式改变版本的落地前后用户切换用例。

上屏 `pending-permission-cards.tsx` 只将下屏当前身份设为只读，下屏 `approval-takeover-host.tsx:153` 使用同一 controller；单屏仍由原卡片处理。上下屏复用原权限卡和问答卡，问答草稿按 host 与请求身份保存。合并后的 `console-shell.tsx` 保留工作区标签渲染、输入区条件与审批覆盖层。

## 验证

在 `packages/app` 逐文件运行指定测试：components 11、controller 9、integration 7、model 18、console-shell 11、assembly 6、dual-overlays 2，合计 64 通过。Sol 的边界反例 7/7 通过（`/tmp/p2-12-r3-boundaries.log`），第一轮反例 1/1 通过（`/tmp/p2-12-r3-repro.log`）。integration 的导航 helper 由测试替身提供，不能视为真实 Router 端到端证据。

`npm run typecheck`、定向 `npm run lint` 和 `npm run format:files` 通过。检查 `origin/thor..HEAD` 的 app 差异，上游非测试文件没有新增直接从 `@/dual-screen` 导入；改动文件无 CRLF。未运行全量测试、Gradle/APK、Metro、模拟器或 daemon。

## 真机验证清单（未执行）

- 请求出现时下屏抢占、上屏进入对应 agent；允许和拒绝后两屏恢复原标签。
- 多 action、Plan 和问答表单可操作；切换容器后草稿保留；多请求按顺序显示。
- 连点、关闭下屏及前后台切换时检查发送次数和两屏可提交状态；失败后重试。
- 请求在途时消失后又出现，记录 RPC 发送次数和请求 identity，确认没有并发发送。
- 冷 host 或延迟打开目标标签时，记录 selection、ready 和 userNavigationRevision，确认处理后自动恢复原标签；另验证用户主动切换时不恢复。
- 后台及归档 agent、多个 host 的相同请求 key、下屏暂停和重建均需检查。记录每次屏幕切换的 active、identity、pending 和发送次数，以确认跨 root 可交互时序。
