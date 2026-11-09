# 关口 A B1 修复核对（Sol）

> 作者：总设计师（2026-11-09）。发给 `pi/tk-gpt/gpt-6.1-sol`，xhigh。实现者是其他模型（Sonnet 起头，agy 完成）。只核对一轮。

【角色】你是 Thor-paseo 的代码核对员，只读核对 `docs/thor/specs/GATE-A-fix2.md` 的 B1。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑。依赖缺失导致 vitest 在 config 阶段失败时，报告写"未能运行"。不修改仓库文件，不提交，不 push；探针放 /tmp。

【背景】分支 `gate-a-fix2-approval`，HEAD `211958db4` 或更新，范围 `git diff a3876ef4f..origin/gate-a-fix2-approval`。证据：origin `gate-a` 分支的 `thor-results/GATE-A/SUMMARY.md`、`evidence/run3/A8-question-*.png`、`evidence/run3/logcat-dual-timeline.txt`。必读：`docs/thor/reviews/GATE-A-fix-check.md`。先看代码，最后再看 `thor-results/gate-a-fix2-approval/SUMMARY.md`。

【核对项】

1. **根因**：实现者给出的根因，能否解释证据里"上屏已切过去、下屏停在文件标签、没有卡片"这个现象。如果根因不是"identity 在卡片挂载之前就被设置"，而是卡片根本没被渲染（例如覆盖层的条件、question 类请求被过滤、高度为 0），那这次修复只是掩盖了问题，请指出。
2. **不变式**：`use-bottom-owns-request` 和 `approval-card-boundary`。核对三点：下屏卡片挂载后才设 identity；卡片卸载或出错时清除 identity；不会出现两屏同时可以提交，或两屏都不能提交的窗口（包括下屏挂载那一帧、关下屏、前后台切换、队列切到下一项）。和 P2-12 的唯一提交 owner（`permission-request-controller`）是否一致。
3. **问答卡布局**：上游文件 `question-form-card.tsx` 的改动是否只做了薄接入、带 THOR 标记、开关关闭时与上游一致；在下屏，内容可以滚动，提交按钮始终可见。
4. **回归**：审批接管已有的行为，即恢复时比对目标、等待 ready、抢占下屏弹层、track 导航 revision，是否都保持。测试能否因回归失败：至少做一次反向验证，例如把 identity 改回在挂载前设置，看测试是否失败。
5. 规范：不新增上游对 `@/dual-screen` 的静态 import；无 CRLF；报告里引用的 文件:行号 抽查 5 处，看是否属实。

【报告】写 `/tmp/thor-checks/GATE-A-fix2-approval-check.md`：开头一行结论，每条标 阻断 / 重要 / 建议，带 文件:行号 + 原文 + 改法。

【交付】最后回复不超过 6 行。
