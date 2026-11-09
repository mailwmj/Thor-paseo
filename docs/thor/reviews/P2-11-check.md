必须修改

核对基线：`origin/thor...HEAD`，HEAD=`ca50997dd`（实现提交；`origin/p2-11-git-console` 另有其后的 SUMMARY 提交）。工作区核对前后均干净。

## 1. 路由剥离：建议（实现通过，保留回归）

- `packages/app/src/git/use-actions.tsx:319-333` 原文：`useGitActions` 只调用 `useActiveWorkspaceSelection()`，随后把它传给 `useGitActionsController`；controller 的签名改为接收 `activeWorkspaceSelection`，不再读 Router。controller 内归档描述、记忆工作区和 selection 来源仍沿用原主体。
- `packages/app/src/git/diff-pane.tsx:1491-1498` 原文：`ChangesSurface` 是路由 wrapper，`ControlledChangesSurface` 是无 Router 的主体；正常调用方仍通过 wrapper。`command-center/workspace-registration.tsx:206`、`git/workspace-actions.tsx:11` 等原调用方仍用 `useGitActions`，未被改成假路由。
- `packages/app/src/git/use-actions.controller.test.tsx:74-147` 覆盖无路由 controller、传入 selection 的归档回调和原 wrapper 读取路由。未发现此项阻断。

## 2. ChangesSurface 拆分：阻断

- `packages/app/src/dual-screen/console/console-git-tab.tsx:114-123` 确实传了 `presentation="tree"`、`onSelectDiffFile={noopSelectFile}` 和 `hideGitActions`，文件行本身不会打开 diff；`git/changed-files-tree.test.tsx:52-71` 也证明树不渲染 hunk 内容。
- 但 `packages/app/src/git/diff-pane.tsx:982-998` 的 tree options 菜单无条件渲染 `changes-open-tab`（“Open diff tab”），并由 `packages/app/src/git/diff-pane.tsx:1900-1914` 传入 `handleOpenDiff`。`useDiffTabNavigation` 的 `packages/app/src/git/diff-pane.tsx:1454-1459` 在 `isMobile` 为 false 时会调用 `openWorkspaceTab(..., { kind: "working_diff" })`。下屏不能依赖全局 Unistyles breakpoint 恰好判成 compact；该入口必须明确禁用/隐藏，否则会在上屏打开 diff 标签。
- 另一个入口是 `packages/app/src/git/diff-pane.tsx:1404-1428` 和 `2032-2039`：`presentation="tree"` 仍挂载 `CommitsSection`，展开后点 commit 会经 `onCommitPress` 进入 `openCommit`，而 `packages/app/src/git/diff-pane.tsx:1460-1467` 没有 `isMobile` 短路，直接打开上屏 `commit_diff` 标签。当前只把文件行设成空操作，未封住这个路径。
- `hideGitActions`（`diff-pane.tsx:1950-1960`）只把 Git split button 置 null；它没有限制 options、commits、PR/branch toolbar。测试 `console-git-tab.test.tsx:126-138` mock 了整个 `ControlledChangesSurface`，所以没有覆盖这些真实入口。
- 改法：给 controlled surface 增加只读能力参数（例如 `allowOpenDiff=false`、`showCommits=false`，默认值保持原版），下屏 tree 不渲染 “Open diff tab” 和 `CommitsSection`，并对仍保留的 PR/toolbar 导航明确设为空操作或下屏目标；增加真实 surface 测试，断言不会创建 `working_diff`/`commit_diff`。

## 3. 提交/推送/拉取确认：阻断

- 正向顺序基本正确：`packages/app/src/dual-screen/console/console-git-model.ts:67-90` 先检查 disabled/guard、等待 `confirm()`，再重新取 action 执行；`console-git-tab.test.tsx:164-223` 覆盖三项取消、确认一次、pending 禁用和重复点击；`/tmp/thor-checks/P2-11-reverse-probe.mjs` 的反向探针显示当前取消断言通过，去掉确认 gate 的刻意变体按预期失败。
- 但确认目标不是稳定快照。`packages/app/src/dual-screen/console/console-git-tab.tsx:65-87` 的确认文本从 `latest.current` 读取，确认返回后又从 `latest.current.gitActions` 取 action；上屏 workspace 在 sheet 打开期间切换时，弹框可以仍显示 A，却执行 B。改法：确认时捕获 `{serverId, workspaceId, cwd, actionId}` 和 action，确认后比较当前 visible selection/cwd/action identity；不一致则取消/关闭并要求重新确认，不能运行新 workspace 的 action。
- 成功反馈没有实现卡片要求的“提交号”。`packages/app/src/git/use-actions.tsx:495-503` 只显示静态 `workspace.git.actions.commit.success`（英文是 “Committed”）；`packages/app/src/git/actions-store.ts:185-198` 读取 `checkoutCommit` 的 `payload` 但只检查 error，丢弃成功结果。改法：让 action/store 保留可用的 commit SHA（或在提交后查询最新 commit），Toast/下屏状态显示短 SHA；若当前协议没有 SHA，补一个向后兼容的可选结果字段并保留旧 daemon fallback。
- 失败目前通过 `use-actions.tsx:501-524` 的原版 error Toast 可见，满足最低“可见”要求；但 Toast 是短暂的且没有重试入口，建议补一个可再次触发的持久状态/重试验证。

## 4. 胶囊：建议（主体通过，补一条测试）

- `packages/app/src/dual-overlays.ts:59-67` 的 `showBottomGitTab()` 在 `THOR_DUAL_ENABLED` 关闭时立即 return，不加载 console store；`dual-overlays.test.ts:76-114` 的毒模块测试验证了开关关闭为空操作。
- `packages/app/src/panels/agent-tracks.tsx:139-155` 只有 `isBottomSurface` 才调用它并 return；单屏仍走原来的 `openComposerChanges`。`panels/agent-tracks.diff-pill.test.tsx:105-134` 覆盖下屏切 Git、单屏打开 Changes。
- 建议补开关打开时真实 conditional-require 的测试；当前胶囊测试用 mock 直接调用 store，未验证 `dual-overlays.ts:62-67` 的 require 路径。零改动隐藏仍由原 `WorkspaceDiffStatPill` 保持，未见新逻辑破坏。

## 5. 测试有效性：重要

- 代码内新增测试覆盖了 controller、tree 内容、三条确认路径、pending/重复点击、胶囊和开关关闭；但 `console-git-tab.test.tsx:126-138` mock 掉真实 surface，未覆盖第 2 项的 diff/commit 导航；也没有失败结果 Toast/状态断言。
- 已做反向验证：`node /tmp/thor-checks/P2-11-reverse-probe.mjs` 输出“implemented helper cancellation: pass”和“deliberate no-confirm mutation: failed as expected”。
- 当前环境没有安装 workspace 依赖。逐文件运行 `cd packages/app && npx vitest run ... --bail=1` 在 config 阶段失败：`Cannot find module 'vitest/config'`（同时缺 `@vitest/browser-playwright`、`@babel/core`、`esbuild`），所以本轮不能独立宣称新增测试通过。
- 按要求在临时 worktree 的 `origin/thor` 基线上运行 `src/dual-screen/bottom-screen-providers.test.tsx`，同样在 config 阶段因缺依赖失败；该测试文件与 origin/thor 无 diff，因此没有证据证明它“本来就失败”，只能结论为基线结果未验证。改法：在依赖完整的 app 环境分别跑当前和 origin/thor 的该文件，记录实际 Gorhom 错误/通过结果；同时补真实 controlled surface、workspace 切换确认和失败反馈测试。

## 6. 规范：建议（静态检查通过）

- `git diff --check origin/thor...HEAD -- packages` 通过；改动文件无 CRLF。`rg` 检查非 `src/dual-screen/`、非测试文件新增的 `from "@/dual-screen"` 为零；新增上游接入均经 `src/dual-overlays.ts` 的条件 require，并带 `THOR(git-console)` 标记（`dual-overlays.ts:59`、`panels/agent-tracks.tsx:145`、`git/use-actions.tsx:324`、`git/diff-pane.tsx:1483`）。
- 新增行未出现 `useUnistyles()`；没有新增说明性界面文字（`console.git.filesChanged` / `commitMessageAuto` 是确认框要求的内容）。
- `packages/app/src/dual-screen/console/console-shell.tsx:77-79` 已把 Git tab 接到 `renderTabContent()`，但其下屏 surface 仍需按第 2 项封住 diff/commit 导航后才能合并。
