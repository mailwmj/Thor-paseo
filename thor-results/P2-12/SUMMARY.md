# P2-12：审批抢占下屏结果

代码核对基线：`51293d19cc337680d78c925627686d9f2542ee35`；已合并 `origin/thor` 和 `origin/main`。任务卡见 `docs/thor/specs/P2-12-approval-takeover.md`，复查见 `docs/thor/reviews/P2-12-blocker-recheck.md`。

## 复查问题

1. 请求消失时撤销 owner 并通知订阅者；在途调用结束前保留身份锁，重现时不能并发提交。`packages/app/src/agent-stream/permission-request-controller.ts:47`、`:99` 在提交和 RPC 前核对 pending、owner 代次和屏幕资格。旧调用失败不会激活旧代次。测试：`approval-takeover-controller.test.tsx:121` 的 `invalidates old callbacks and retains the in-flight lock when a request reappears`；`:166` 的 `rejects a stale upper-screen callback after ownership moves to the bottom screen`。
2. `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:73` 传入 ready；`approval-takeover-model.ts:158` 在程序导航落地前根据用户导航版本判断用户动作，落地后继续保护用户选择。测试：`approval-takeover-model.test.ts:373` 的 `restores after a programmatic navigation gap`（空 selection、未 ready 和旧标签），以及 `does not restore when the user changes tabs before navigation lands`。

上屏 `pending-permission-cards.tsx` 只将下屏当前身份设为只读，下屏 `approval-takeover-host.tsx:153` 使用同一 controller；单屏仍由原卡片处理。上下屏复用原权限卡和问答卡，问答草稿按 host 与请求身份保存。合并后的 `console-shell.tsx` 保留工作区标签渲染、输入区条件与审批覆盖层。

## 验证

在 `packages/app` 逐文件运行指定测试：components 11、controller 8、integration 7、model 16、console-shell 11、assembly 6、console-workspaces-tab 8，合计 67 通过。Sol 的外部反例 1/1 通过（`/tmp/p2-12-r2-repro.log`）。integration 的导航 helper 由测试替身提供，不能视为真实 Router 端到端证据。

`npm run typecheck`、定向 `npm run lint` 和 `npm run format:files` 通过。检查 `origin/thor..HEAD` 的 app 差异，上游非测试文件没有新增直接从 `@/dual-screen` 导入；改动文件无 CRLF。未运行全量测试、Gradle/APK、Metro、模拟器或 daemon。

## 真机验证清单（未执行）

- 请求出现时下屏抢占、上屏进入对应 agent；允许和拒绝后两屏恢复原标签。
- 多 action、Plan 和问答表单可操作；切换容器后草稿保留；多请求按顺序显示。
- 连点、关闭下屏及前后台切换时检查发送次数和两屏可提交状态；失败后重试。
- 请求在途时消失后又出现，记录 RPC 发送次数和请求 identity，确认没有并发发送。
- 冷 host 或延迟打开目标标签时，记录 selection、ready 和 userNavigationRevision，确认处理后自动恢复原标签；另验证用户主动切换时不恢复。
- 后台及归档 agent、多个 host 的相同请求 key、下屏暂停和重建均需检查。记录每次屏幕切换的 active、identity、pending 和发送次数，以确认跨 root 可交互时序。
