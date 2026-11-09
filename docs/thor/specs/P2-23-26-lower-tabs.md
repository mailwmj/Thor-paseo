# P2-23～26 下屏标签重排（四张卡并行）

> 作者：总设计师（2026-11-09）。依据：`docs/thor/design/P2-UX.md` 第 3b 节（用户 11-09 定稿）。全部发给家里 DeepSeek，四个新会话并行，每个会话在自己的 worktree 里做。

## 通用（四张卡都适用）

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。**不编译，不碰设备**：主工作区和设备正被关口 A 收尾占用，不要切主工作区的分支，也不要动主工作区的文件。

【worktree】`git fetch origin`，然后 `git worktree add -b <分支> .thor-tmp/<分支> origin/thor`，全程在这个 worktree 里工作。依赖：如果 worktree 里没有 `node_modules`，就在 worktree 里 `npm ci`；装不上的话，跑测试时用主工作区的依赖，但不改主工作区。做完 push 分支以后，删除 worktree。

【规范】双屏代码放 `src/dual-screen/`；上游文件只做薄接入，加 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import（经 `src/dual-overlays.ts` 等根级条件 require 接入）；开关关闭时行为和上游一致。**复用原版组件和 view-model，不重写**；原版组件读路由的，按 P2-11 的做法抽出不读路由的主体，原入口保留为 wrapper（参考 `git/use-actions.tsx` 的 `useGitActionsController`、`git/diff-pane.tsx` 的 `ControlledChangesSurface`）。不要展开 unistyles `StyleSheet` 上的常量（例如 `absoluteFillObject`，在真机上是 `undefined`），直接写出具体值。界面不加说明文字，不用 `useUnistyles()`。vitest 只在 `packages/app` 下逐个文件跑；收尾跑 `npm run typecheck`，对改动的文件跑 `npm run lint -- <files>` 和 `npm run format:files -- <files>`，再跑 `git diff --check`。

【报告】`thor-results/<卡号>/SUMMARY.md`：复用的函数和组件（文件:行号，必须是亲自打开看过的）；新写了多少行、为什么不能复用；测试；真机验证清单。提交并 push。**长任务：全部完成前不要结束回合。** 最后回复不超过 6 行。

【接口约定（四张卡共用，防止冲突）】

- 标签 id：`input`、`projects`、`status`、`usage`、`more`。
- 内容组件放在 `src/dual-screen/console/tabs/` 下：`status-tab.tsx` 导出 `ConsoleStatusTab`，`usage-tab.tsx` 导出 `ConsoleUsageTab`，`more-tab.tsx` 导出 `ConsoleMoreTab`。三个组件都不接收 props，自己从 `visible-workspace` 和 session store 取数据。
- P2-23 负责建这三个文件的**最小占位版本**（只渲染一个空 View 和 testID）。P2-24、25、26 各自只改自己那一个文件和它的测试，**不碰** `console-shell.tsx`、`console-tabbar.tsx`、`console-tab-store.ts`。合并时如果占位文件冲突，以内容卡的版本为准。

## P2-23 标签重排（分支 `p2-23-tab-layout`）

1. `console-tab-store.ts` 的标签 id 改成上面那 5 个，默认 `input`。旧 id 的持久化值迁移到 `input`。
2. 标签栏：5 个标签，右端加一个"+"按钮，用原版图标按钮组件。"+"打开新建 agent：P2-08 还没做，所以先调用现在"新建 agent"标签用的入口；如果没有现成入口，就把"新建 agent"原来的内容放到一个 sheet 里。
3. "输入"标签：复用现在首页的提醒条（`reminders-model.ts`、`home-reminder-row.tsx`），只保留需要处理的提醒（等待审批、失败、刚完成未读）；**点提醒切到"状态"标签**，不再直接切换上屏。没有提醒时，内容区是空的。
4. "项目"标签就是现在的工作区标签（`console-workspaces-tab.tsx`），改个名。
5. 建 `tabs/` 下的三个占位文件，并在 `renderTabContent()` 里接好。
6. "更多"里要放文件和 Git：P2-26 会把它们做成二级页面，本卡只需要把输入区上方的改动胶囊（`dual-overlays.ts` 的 `showBottomGitTab`）改成切到 `more`，并通过 store 记下"打开 Git 子页"（例如 `moreSubpage: "git"`）。P2-26 负责读这个值。
7. 测试：标签 id 迁移；默认标签；点提醒切到 status；"+"能打开新建 agent；胶囊会切到 more 并记下 git 子页。

## P2-24 "状态"标签（分支 `p2-24-status-tab`）

复用侧边栏的**按状态分组**：置顶、失败、运行中、完成，以及侧边栏的行组件（P2-05 已经复用了侧边栏的行和 view-model，见 `thor-results/P2-05/SUMMARY.md`）。先找到侧边栏切换分组方式的那个选项，看按状态分组的 view-model 函数是哪个。点 agent 的行为和 P2-05 一样（上屏切过去）；当前项高亮。只写 `tabs/status-tab.tsx` 和它的测试，必要时加 view-model 的薄接入。

## P2-25 "用量"标签（分支 `p2-25-usage-tab`）

找到 Paseo 原版的用量界面（设置里或主机页里的 usage），复用它的内容组件，去掉路由依赖；显示上屏当前工作区所在主机的用量（多主机时，先看原版是怎么选主机的，沿用它的做法）。只写 `tabs/usage-tab.tsx` 和它的测试，加必要的上游薄接入。

## P2-26 "更多"（分支 `p2-26-more-tab`）

`tabs/more-tab.tsx`：一列入口，依次是文件、Git、主机、历史（归档的会话）、搜索、定时任务（`app/schedules.tsx`、`components/schedules/`）、设置。点进去是二级页面，带返回。

- Git 子页直接用现有的 `console-git-tab.tsx`；文件子页用现在下屏的"文件"标签内容。
- 主机、历史、搜索、定时任务、设置：复用原版界面的内容组件，去掉路由依赖。如果某一项的路由依赖太深、改动超过约 150 行，就先只做入口加"在上屏打开"，并在报告里列出原因，不要硬拆。
- 读取 store 里的 `moreSubpage`（由 P2-23 定义；本卡先在自己的分支里按约定加上这个字段，合并时以 P2-23 的版本为准），值为 `git` 时直接打开 Git 子页。
- 测试：每个入口都能打开对应的子页并返回；`moreSubpage=git` 时直达 Git。
