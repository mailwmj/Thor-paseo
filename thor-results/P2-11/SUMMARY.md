# P2-11 下屏 Git 标签：实现报告

> 实现：Claude Sonnet（总设计师的子 agent），提交 `ca50997dd`。子 agent 的写文件工具不允许它写报告，本文件由总设计师根据它的最终回复整理，内容未经独立核对。

## 改动

1. **Git 控制器去掉路由依赖**：抽出不读路由的 `useGitActionsController`，接收 `activeWorkspaceSelection` 参数；`useGitActions` 保留为路由 wrapper，原版行为不变。下屏传入上屏发布的 selection。
2. **改动文件列表**：`ChangesSurface` 拆成路由 wrapper 和 `ControlledChangesSurface`，下屏用后者并传 `presentation="tree"`，只显示文件名和数量。点击文件是空操作，因为下屏没有 pane 可以打开文件。另加了 `hideGitActions`，不让 surface 头部那个没有确认步骤的提交按钮出现在下屏。
3. **提交、推送、拉取**：都先经 `confirmBottomDialog`（走 `src/dual-overlays.ts`）确认，确认框显示"仓库 · 分支 → 远端"、改动文件数、"提交信息自动生成"；取消不做任何写操作。
   - **和卡片不一致**：成功后不显示提交号。commit 接口的返回里没有 sha，所以沿用原版的 Toast、按钮状态和 Commits 区。
4. **改动统计胶囊**：经 `dual-overlays.ts` 新增的 `showBottomGitTab` 调用 `setActiveTab("git")`，切到下屏的 Git 标签。
5. Git 内容接到 `renderTabContent()` 的 git 分支上。

## 测试

10 个文件，103 项通过。覆盖：

- 没有路由时控制器可用；原路由入口不变；
- tree 只显示文件名；
- 取消时三个 handler 一个都不调用，确认后各调用一次；
- pending 期间不能重复触发；
- 胶囊切到 Git 标签；不在下屏时胶囊行为不变。

typecheck、lint、format、`git diff --check`、CRLF 检查、不新增上游 `@/dual-screen` 静态 import，均通过。

未覆盖：

- 开关打开时 `showBottomGitTab` 的 require 路径（单元测试环境解析不到）。
- `bottom-screen-providers.test.tsx` 在本地报 Gorhom 错误。它不引用本卡改过的文件，但实现者没有在基线上跑过，无法确认是否本来就失败。

## 真机验证清单

1. 下屏 Git 标签显示改动文件名和数量，没有 diff。
2. 分别点提交、推送、拉取：确认框只出现在下屏；取消后仓库状态不变，并停在 Git 标签；确认后执行，结果 Toast 正确。
3. 文件树工具栏里的"打开 diff"项：确认会不会在上屏打开 diff 标签（这一项没有拦截）。
4. 输入区上方的改动统计胶囊：点击后切到下屏 Git 标签；零改动时隐藏。
5. 开关关闭的包：Git 相关行为和上游一致。
