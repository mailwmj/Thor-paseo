# 关口 A 修复核对（Sol）

> 作者：总设计师（2026-11-09）。发给 `codex/gpt-6.1-sol`，xhigh，full-access，工作区 `wks_7766db9113542df4`（分支 `gate-a-fix`）。实现者是 Terra，你是独立的另一个模型。按"提速规则二"，本卡只核对一轮。

【角色】你是 Thor-paseo 的代码核对员，只读核对关口 A 修复。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑（`cd packages/app && npx vitest run <file> --bail=1`，从仓库根跑会在导入阶段报 `Unexpected token 'typeof'`）。不修改仓库文件，不提交，不 push。

【背景】修复范围 `git diff origin/thor..origin/gate-a-fix -- packages`（先 `git fetch origin`，确认 HEAD 为 `ac4fc25c4` 或更新）。必读：`docs/thor/reviews/GATE-A-review.md`（阻断 1、重要 1、重要 2、建议 1）、`docs/thor/specs/GATE-A-fix.md`（含总设计师对重要 2 的裁决）。先看代码得出结论，最后再看 `thor-results/GATE-A-fix/SUMMARY.md`。

【核对项（全部做完再回复）】

1. **宿主生命周期**：`dual-screen/composer/bottom-composer.tsx` 改完后，`ConsoleShell` / `ApprovalTakeoverHost` 是否在下屏只有一个实例，且在上屏换标签、跨工作区、ready 空档（原 `EmptyDock`）、fullscreen 切换、关下屏再开时都不重挂载（关下屏属于 surface 卸载，可以重建，但要说明状态的去向）。编辑器部分（草稿、`ComposerEditingScope`、`PaneProvider` target、键盘位移、fullscreen 回传）有没有因此出错，例如 A→B→A 的草稿还原、预览标签的收件 agent。
2. **用户导航 revision**：列出所有在接管期间仍可操作、并会改变上屏目标的入口（track 的子 agent、Changes、返回父 agent 的 pill、上屏标签回调、下屏 5 个标签中未被覆盖的入口等），逐个判断是否计入 revision；同时确认审批自己的程序导航（`navigateToAgent`、恢复原标签）没有计入。新增的上游调用是否都经由 `src/dual-overlays.ts`，开关关闭时是否为空操作。
3. **弹层抢占**：`overlays/approval-preemption.tsx` 和 host 的调用时机（只在队列从空变非空时调用）。确认请求（活动的和排队的）是否都 settle 为 `false`，并且旧的 `onConfirm` 不会在之后执行；关闭 Gorhom 栈是否只作用于下屏的栈、不波及上屏；收键盘是否会打断审批卡自身的输入（问答表单）。连续第二个审批到达时不再清理，这是否合理。
4. **测试有效性**：`approval-assembly.test.tsx` 的 5 个测试是否覆盖任务卡第 5 项的 6 个场景，用到的替身是否把被测逻辑本身替掉了。至少做一次反向验证：在临时副本或 `git stash` 下把 `ConsoleShell` 放回按 key 重建的 `FocusedDock` 内，确认测试会失败，然后还原（工作区最后必须干净）。
5. **规范**：上游文件（`components/model-browser.tsx`、`panels/agent-tracks.tsx`、`subagents/parent/pill.tsx`、`subagents/select.ts`、`subagents/subagent-list-item.tsx`）只做薄接入并带 `THOR(...)` 标记；`git diff origin/thor..origin/gate-a-fix` 里非 `src/dual-screen/`、非测试文件新增的 `from "@/dual-screen` 为零；开关关闭和单屏行为和原版一致。

【报告】写 `/tmp/thor-checks/GATE-A-fix-check.md`：开头一行结论（可合并 / 必须修改），每条标 阻断 / 重要 / 建议，带 文件:行号 + 原文 + 具体改法；静态得不出结论的写"不确定"和需要的真机证据。

【交付】最后回复不超过 6 行：结论、各项状态、报告路径。
