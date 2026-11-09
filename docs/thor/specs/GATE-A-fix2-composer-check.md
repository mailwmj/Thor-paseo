# 关口 A B2 修复核对（Sol）

> 作者：总设计师（2026-11-09）。发给 `pi/tk-gpt/gpt-6.1-sol`，xhigh。实现者是其他模型（GPT Terra 起头，Claude Sonnet 完成）。只核对一轮。

【角色】你是 Thor-paseo 的代码核对员，只读核对 `docs/thor/specs/GATE-A-fix2.md` 的 B2。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑（`cd packages/app && npx vitest run <file> --bail=1`）。不修改仓库文件，不提交，不 push；探针放 /tmp。

【背景】分支 `gate-a-fix2-composer`（先 `git fetch origin`，HEAD 应为 `8e30d4b8d` 或更新），范围 `git diff a3876ef4f..origin/gate-a-fix2-composer`。证据：origin `gate-a` 分支的 `thor-results/GATE-A/SUMMARY.md`、`evidence/A4-ime-data-r3.txt`、`evidence/run3/A4-ime-bottom.png`、`evidence/run3/A6-*`、`evidence/run3/logcat-dual-timeline.txt`（用 `git show origin/gate-a:<路径>`）。先看代码，最后再看 `thor-results/gate-a-fix2-composer/SUMMARY.md`。

【核对项】

1. **键盘位移**：实现者推断"系统平移窗口 + JS 抬升"导致位移算了两次，在 `BottomPresentation.kt` 加了 `SOFT_INPUT_ADJUST_NOTHING`。核对两点：这个推断和证据（截图几何、`bottom ime hook`/`metrics` 日志）是否吻合；加上 ADJUST_NOTHING 之后，原生侧上报的 IME inset 是否仍然有效（查 inset 是怎么取到的，ADJUST_NOTHING 会不会让 `WindowInsets` 的 IME 值变成 0）。`keyboard-lift.ts` 的计算和测试，是否对"surface 468.3dp、IME 261.5dp"得出输入框完整可见的结果。写出家里验证时要看哪几行日志。
2. **权限模式**：实现者认为不是缺陷（pi agent 没有模式可选）。核对：`modes: []` 时控件是否本来就不显示；如果显示但点不动，那就是缺陷。看新增的两个测试是否真的覆盖"有模式时能打开、能选"。
3. **子 agent 名字**：结论是测试员看错了（"‹ 父 agent"是原版的返回父 agent 按钮），已恢复原样。核对：占位文字确实是收件 agent 的名字；父 agent 按钮的行为和上游一致。
4. 规范：上游文件只做薄接入；不新增上游对 `@/dual-screen` 的静态 import；开关关闭时行为不变；测试会因回归而失败（至少做一次反向验证）。

【报告】写到 `/tmp/thor-checks/GATE-A-fix2-composer-check.md`：开头一行结论（可合并 / 必须修改），每条标 阻断 / 重要 / 建议，带 文件:行号 + 原文 + 具体改法；静态得不出结论的，写"不确定"，并说明需要什么真机证据。

【交付】最后回复不超过 6 行。
