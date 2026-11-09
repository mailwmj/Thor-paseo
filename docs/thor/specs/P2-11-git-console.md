# P2-11 下屏 Git 标签

> 作者：总设计师（2026-11-09）。实现：Claude Sonnet（总设计师的子 agent，独立 worktree）。核对：Sol（pi）。
> 依据：`docs/thor/design/P2-UX.md` 第 3 节"Git"、第 3a 节第 3、9 条；`docs/thor/design/P2-reuse-map.md` 表格 L4–L8 行、第 83、85 行的两段说明、第 7 节 P2-11 行。

【角色】你是 Thor-paseo 的实现者，做下屏控制台的 Git 标签。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑（`cd packages/app && npx vitest run <file> --bail=1`）。上游文件只做薄接入：双屏代码放 `src/dual-screen/`，上游只经 `src/` 根级条件 require 文件（如 `src/dual-overlays.ts`）接入，**不得新增 `from "@/dual-screen` 的静态 import**；上游接入处加 `// THOR(git-console): <原因>`；开关关闭和单屏行为和原版一致。带平台后缀的文件不得按基名导入同族文件。界面不加说明文字（用户偏好：让布局说话）。遵守 `docs/unistyles.md`（禁止 `useUnistyles()`）和 `docs/design.md`。

【分支】从 `origin/thor` 新开 `p2-11-git-console`，push 到 origin。

【要做】

1. **去掉 Git 控制器的路由依赖**（reuse-map 第 83 行）：`git/use-actions.tsx` 的 `useGitActions` 无条件调用 `useActiveWorkspaceSelection`，而后者读路由。把 hook 的非路由主体抽成接受 `activeWorkspaceSelection` 参数的 controller；原入口保留为路由 wrapper，原版行为不变。下屏传入上屏发布的 selection（`dual-screen/shared/visible-workspace`）。不要造假路由，也不要加全局兜底。
2. **改动文件列表**：复用 `git/diff-pane.tsx` 的 `ChangesSurface`，显式传 `presentation="tree"`（渲染 `ChangedFilesTree`）。只显示文件名和数量，不显示 diff，不新写 changed-files 组件（reuse-map 第 85 行）。点击文件的行为：先不打开 diff；如果原组件必须给回调，就传一个空操作，或者"在上屏主区域打开该文件"（二选一，在报告里说明理由）。
3. **提交、推送、拉取**：复用 `useGitActions` 的 `handleCommit`、`handlePush`、`handlePull`，以及 policy 的可用性和 pending 状态（`git/actions-store.ts`）。**执行前确认**：用 P2-07 的下屏确认框 `confirmBottomDialog`（经 `src/dual-overlays.ts`），内容按 P2-UX 3a 第 9 条：仓库 · 分支 → 远端、改动文件数、自动生成的提交信息。取消时不做任何写操作，并停在 Git 标签；执行中、成功（提交号、推送成功）、失败都要有反馈，用原版的 Toast 或状态，不新造样式。
4. **改动统计胶囊**（L8）：下屏输入区上方的 `WorkspaceDiffStatPill`（`composer/diff-stat-pill.tsx`）点击后切到下屏 Git 标签（`console-tab-store` 的 `setActiveTab("git")`），不再打开上屏。零改动时隐藏，保持原逻辑。
5. 下屏 Git 标签的内容接到 P2-20 外壳 `renderTabContent()` 的 git 分支上，替换现有占位。
6. **测试**（会因回归失败）：controller 在没有路由时可用；原路由入口行为不变；tree presentation 只出文件名；确认取消时三个 handler 都没被调用；确认后各调用一次；pending 期间按钮不可重复触发；胶囊切到 Git 标签；开关关闭时原版胶囊行为不变。
7. 收尾：`npm run typecheck`；对改动文件 `npm run lint -- <files>` 和 `npm run format:files -- <files>`；`git diff --check`；无 CRLF；`git diff origin/thor -- packages` 里，非 `src/dual-screen/`、非测试文件新增的 `from "@/dual-screen` 为零。

【报告】写 `thor-results/P2-11/SUMMARY.md`，包括：

- 复用的每个函数和组件（文件:行号，必须是你亲自打开看过的）；
- 新写的代码各有多少行、为什么不能复用；
- 测试列表和结果；
- 真机验证清单，写成家里可以直接照做的步骤。

提交并 push。
