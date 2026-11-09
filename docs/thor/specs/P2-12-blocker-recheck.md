# P2-12 阻断复查（Sol，Codex 恢复后派）

> 作者：总设计师（2026-11-09）。发给 `codex/gpt-6.1-sol`，xhigh，full-access，工作区 `p2-12-approval-takeover`（`wks_7766db9113542df4`）。
> 背景：P2-12 的修复由 Terra 实现（Codex 额度中断后由公司 DeepSeek 收尾，只补测试和报告）。第 3–9 条总设计师已核对通过；本卡只复查两条阻断和一个不确定项。

【角色】你是 Thor-paseo 的代码核对员，只读复查 P2-12 修复里风险最高的并发和归属逻辑。实现者是 Terra，你是独立的另一个模型。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试。不修改仓库文件、不提交、不 push。

【背景】分支 `p2-12-approval-takeover`，修复范围 `git diff d40a4241b..b6bef5529 -- packages`（核对时先确认 HEAD）。必读：`docs/thor/reviews/P2-12-check.md` 的第 1、2 条（原问题）、`docs/thor/specs/P2-12-approval-takeover.md`、`packages/app/src/dual-screen/dual-screen-store.ts`（`computeDualActive` 和 suspended 语义）。先只看代码得出结论，最后再看 `thor-results/P2-12/SUMMARY.md`。依赖源码在 `packages/app/node_modules/`。

【核对项（全部做完再回复）】

1. **唯一提交 owner**：`agent-stream/permission-request-controller.ts` 的模块级 owner（按 `serverId + key` 为键）是否在任何双屏状态切换（active→suspended→active、关下屏、前后台）中都只允许一次提交在途；上下屏卡片是否都经由它提交，没有残留的第二个 `useMutation`；owner 被删除（请求消失）时仍挂着的卡持有旧引用会不会再次提交；失败后的重试是否只能从当前可提交的那屏发起。
2. **没有无人可处理的请求**：`agent-stream/pending-permission-cards.tsx` 的 `readOnly = active && identity === <下屏当前显示的请求>`，是否保证任何时刻每个待处理请求恰好一个可提交入口（含后台/归档 agent、多 host、队列中非当前的请求、下屏 host 刚挂载还没设置 identity 的那一帧）。
3. **不确定项**：`dual-screen/console/approval/approval-takeover-model.ts` 约 229–231 行：程序导航落地前，上屏既不是目标也不是基线时就记为"用户切走"。追 `navigateToAgent` 的实现，判断它是否会产生中间状态导致误判、不恢复原标签。
4. 测试：`cd packages/app && npx vitest run src/dual-screen/console/approval/approval-takeover-integration.test.tsx --bail=1` 和 `approval-takeover-controller.test.tsx`；判断这些测试会不会因为上述逻辑回归而失败。

【报告】写到 `/tmp/thor-checks/P2-12-blocker-recheck.md`：开头一行结论（可合并 / 必须修改），每条标 阻断 / 重要 / 建议，带 文件:行号 + 原文 + 具体改法；静态得不出结论的写"不确定"和需要的真机证据。

【交付】最后回复不超过 6 行：结论、各项状态、报告路径。
