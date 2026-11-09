# P2-11 下屏 Git 标签：实现报告

> 实现：Claude Sonnet（子 agent），提交 `ca50997dd`。本文件由总设计师整理；2026-11-09 核对后由接手会话补齐第 2、3 项阻断的修复。

## 改动

1. **Git 控制器去掉路由依赖**：`useGitActionsController`（`packages/app/src/git/use-actions.tsx:326`）接收 `activeWorkspaceSelection`；`useGitActions`（`:319`）保留为路由 wrapper。下屏传上屏发布的 selection。
2. **改动文件列表**：`ChangesSurface`（`packages/app/src/git/diff-pane.tsx:1545`）保持路由 wrapper，`ControlledChangesSurface`（`:1552`）增加只读能力参数 `allowOpenDiff`、`showCommits`、`allowOpenPullRequest`（`:1503-1507`），默认值仍是原版行为。下屏全部传 `false`（`packages/app/src/dual-screen/console/console-git-tab.tsx:147-149`），因此不渲染 "Open diff tab"（`diff-pane.tsx:1973` 的 `resolveOpenDiff` 返回 null）、不渲染 CommitsSection（`:2093` 的 `OptionalChangesCommits` 直接返回 null），PR 入口为空操作（`:1481`）。文件行仍是空操作，tree 只显示文件名和数量。
3. **提交、推送、拉取**：点按钮时把 `{serverId, workspaceId, cwd}` 和 action 一起捕获（`console-git-tab.tsx:91`），确认框关闭后重新读上屏 scope 并与捕获值逐项比较，任一项不一致就取消、不执行（`packages/app/src/dual-screen/console/console-git-model.ts:101-108`）；`currentScope` 从上屏发布的 selection 和工作区目录读取（`console-git-tab.tsx:54`）。确认框内容仍是仓库 · 分支 → 远端、改动文件数、自动生成提交信息。成功/失败沿用原版 Toast 和按钮状态。
   - 按 `docs/thor/PLAN.md` 2026-11-09 决策，**不显示提交号**：commit 接口不返回 sha，为此改协议不值得。
4. **改动统计胶囊**：`dual-overlays.ts:60` 的 `showBottomGitTab` 经条件 require 调 `setActiveTab("git")`；`panels/agent-tracks.tsx:147` 只在下屏调用。
5. Git 内容接到 `console-shell.tsx:77` 的 `renderTabContent()` git 分支。

## 测试

逐个文件运行（`cd packages/app && npx vitest run <file> --bail=1`），全部通过：

- `src/dual-screen/console/console-git-tab.test.tsx` — 16 项。用真实的 `ControlledChangesSurface`（不 mock）：只读下屏没有 options 菜单、没有 CommitsSection、点文件不创建 `working_diff`；默认能力下 options 与 CommitsSection 都在；确认框打开期间切换工作区，确认后不执行原 action。
- `src/dual-screen/console/console-git-model.test.ts` — 23 项。包括工作区漂移、目录漂移时取消，scope 一致时执行。
- `src/dual-overlays.test.ts` — 3 项。开关关闭时不加载任何 dual-screen 模块；开关打开时 `showBottomGitTab` 经 require 切到 git。
- `src/git/use-actions.controller.test.tsx` — 4 项。无路由 controller、原 wrapper 读路由。
- `src/git/changed-files-tree.test.tsx` — 1 项。tree 只出文件名。
- `src/dual-screen/console/console-shell.test.tsx` — 11 项。
- `src/panels/agent-tracks.diff-pill.test.tsx` — 2 项。下屏切 Git、单屏打开 Changes。

测试桩补了两处，真实 surface 在 jsdom 里渲染需要：`test-stubs/lucide-react-native.ts` 增加 `Maximize`；`test-stubs/react-native-unistyles.ts` 增加 `lineHeight`。

typecheck、lint、format、`git diff --check`、无 CRLF、非 `src/dual-screen/` 的新增 `from "@/dual-screen` 静态 import 为零，均已通过。

## 真机验证清单

1. 下屏 Git 标签显示改动文件名和数量，没有 diff。
2. 分别点提交、推送、拉取：确认框只出现在下屏；取消后仓库状态不变，并停在 Git 标签；确认后执行，结果 Toast 正确。
3. 确认框打开时在上屏切到另一个工作区，再点确认：不应执行到新工作区。
4. 下屏 Git 工具栏没有 "Open diff tab"，也没有 Commits 区；上屏的 diff/commit 标签不被下屏打开。
5. 输入区上方的改动统计胶囊：点击后切到下屏 Git 标签；零改动时隐藏。
6. 开关关闭的包：Git 相关行为和上游一致。
