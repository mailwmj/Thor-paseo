# 关口 A 修复：审批接管的生命周期、用户导航和确认框

> 作者：总设计师（2026-11-09）。发给 `codex/gpt-6.1-terra`，xhigh，full-access，工作区 `wks_7766db9113542df4`。实现后由 Sol 核对。
> 依据：`docs/thor/reviews/GATE-A-review.md`（Terra 审查，阻断 1、重要 1、重要 2、建议 1）。阻断 1 总设计师已核对：`dual-screen/composer/bottom-composer.tsx` 的 `FocusedDock` 带 `key={workspaceKey:tabId:target}`，`ConsoleShell` 在它里面，审批导航一换标签就卸载 `ApprovalTakeoverHost` 和它的 `stateRef`。

【角色】你是 Thor-paseo 的实现者，修关口 A 审查发现的审批接管问题。**长任务：全部完成前不要结束回合**，中途不要只汇报调查结果。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试，只跑你改动或新增的测试文件（在 `packages/app` 下执行 `npx vitest run <file> --bail=1`）。上游文件只做薄接入：双屏代码放 `src/dual-screen/`，上游只能经 `src/` 根级条件 require 文件（如 `src/dual-overlays.ts`）接入，**不得新增 `from "@/dual-screen` 的静态 import**；上游接入处加 `// THOR(<主题>): <原因>`。开关关闭和单屏行为必须和原版一致。

【分支】从最新 `origin/thor`（`8950c34d8` 或更新）新开 `gate-a-fix`，push 到 origin。

【任务（全部做完再回复）】

1. **阻断 1：接管状态不随标签卸载。** 下屏只能有一个 `ApprovalTakeoverHost`，生命周期和下屏 surface 一样长：上屏切标签、跨工作区（含 ready 前的空档，`EmptyDock`）都不重建。做法自选：把 `ConsoleShell`（或至少 takeover host 及其状态）移到 `FocusedDock`/`EmptyDock` 以及随目标变化的 provider/key 之外；或把 takeover 状态提升到同样稳定的 owner。保持现有布局（P2-05 的 `renderTabContent()`、P2-06 的 `showReservedInputArea`、composer 位置）不变；注意不要因此让 composer 草稿、键盘位移、`PaneProvider` 的 target 出错。下屏 5 个标签的当前选择同样不能因上屏换标签而重置（顺带确认）。
2. **重要 1：用户导航都记入 revision。** 用户从任何在接管期间仍可操作的入口改变上屏目标，都要增加 `userNavigationRevision`：至少 `panels/agent-tracks.tsx` 的子 agent 打开（同工作区 `openPreferredWorkspaceTarget` 和跨工作区 `navigateToAgent`），以及上屏原有的标签回调。审批接管自己的程序导航不能记。上游文件经根级薄接入调用。
3. **重要 2：接管开始时清理下屏弹层。** 裁决：审批优先级最高。接管开始时关闭下屏所有 sheet（模型、思考档位、权限模式、"+"、Combobox、菜单），收起键盘；`BottomConfirmDialogHost` 里活动的和排队的确认请求一律 settle `false`（视为取消），旧操作不能在之后执行。处理完审批后不重开这些弹层。
4. **建议 1：** 给 Thor 引入的共享抽取和接入边界补 `THOR(...)` 标记（`subagents/select.ts` 的 `mergeSubagentRows`、`subagents/subagent-list-item.tsx` 文件头、`components/model-browser.tsx` 的改动处等）；纯搬迁不逐行标。
5. **测试（必须能因回归失败）：** 用真实 `BottomComposerScreen` + layout store + host 组装（只 mock 原生边界），覆盖：① 上屏 A，审批请求来自 B → 处理后回 A，且全程只有一个 host 实例；② 跨工作区、目标 ready 前出现空档 → 处理后仍回 A；③ 连续两个审批 → 全部处理后回 A；④ 接管中从 track 选子 agent（同工作区、跨工作区各一）→ 处理后不恢复；⑤ 确认框打开时审批到达 → 确认被取消且原操作没有执行；⑥ 模型 sheet 打开时审批到达 → sheet 关闭。保留并跑通现有 approval-takeover model / controller / integration、console-shell、bottom-composer 相关测试。
6. 收尾：`npm run typecheck`；对改动文件 `npm run lint -- <files>` 和 `npm run format:files -- <files>`；`git diff --check`；确认无 CRLF；`git diff origin/thor -- packages | grep '^+.*from "@/dual-screen'` 只出现在 `src/dual-screen/` 内或测试文件里。

【报告】写 `thor-results/GATE-A-fix/SUMMARY.md`：每项的改法（文件:行号）、测试列表和结果、自己没法静态证明、需要真机验证的点。提交并 push `gate-a-fix`。

【交付】最后回复不超过 8 行：分支和提交号、各项状态、测试结果、需真机验证的点。
