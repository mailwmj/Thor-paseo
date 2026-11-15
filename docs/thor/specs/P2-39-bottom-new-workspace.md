# Thor 下屏新建 workspace 规格

## 问题

下屏 `projects` 页项目行的"+"调用原版的 `router.navigate(buildNewWorkspaceRoute(...))`（`components/sidebar-workspace-list.tsx` 的 `handleBeginWorkspaceSetup`）。原版"新建 workspace"页面整个打开在上屏，带着自己的输入框、模型选择和模式选择：

- 手柄碰不到上屏，用户只能伸手点上屏；
- 上屏没有发布可见的 workspace，下屏输入栏显示"没有回复对象"，按 Y 也没有写入目标。

下屏标签栏的"+"（P2-08）只能在已有 workspace 里新建 agent，不能新建 workspace。

## 用户决定（11-15）

新建 workspace 的整个流程放在下屏。上屏在发送成功之前保持原来的内容，发送成功后切到新 workspace。

## 下屏"新建 workspace"页

```text
┌────────────────────────────┐
│ ← 新建 workspace · peach   │
│ 主机   DESKTOP-…        ›  │
│ 方式   新 worktree       › │
│ 分支   main              › │
├────────────────────────────┤
│ 发消息…             声纹 ↑ │  下屏原有输入栏
│ + 模型 · 思考 · 模式        │
└────────────────────────────┘
```

- 由项目行的"+"、项目"⋮"菜单里的"新建 workspace"、空项目行的新建入口打开。项目由入口带入。
- 页面是 `ConsoleShell` 中覆盖当前 tab 内容的子页，和 `conversation` 页一样，不改变 `activeTab`。按 B 返回入口所在的列表，焦点回到原来那一行。
- 主机、隔离方式、分支三项复用原版新建页的表单组件和设置模型（`screens/new-workspace/`）。每一项都是一个焦点停止点，A 打开下屏的选择列表（下屏浮层，不用 RN `Modal`）。只有一个可选值的项不显示。
- 输入用下屏原有的输入栏。它的回复目标是这个新建页：模型、思考强度、模式的选择在下屏弹出，按住 Y 可以语音输入，占位文字写"新建 workspace"。
- 发送时执行原版新建页的"创建 workspace + 第一个 agent"逻辑。把 `screens/new-workspace-screen.tsx` 里的 `handleSubmitNewWorkspace` → `createWorkspaceChatAgent` → `ensureWorkspace` → `createMultiplicityWorkspace` 抽成可导出的模块，原版页面也改为调用抽出来的模块。两边是同一套逻辑，不复制。
- 发送中禁止重复提交；失败时在页面内显示错误，草稿保留。
- 成功后：上屏切到新 workspace 的新 agent；下屏关闭新建页，打开该 agent 的对话页（`openBottomConversation`，进入来源记为 `projects`）。

## 不变的部分

- 单屏时，以及从上屏侧边栏进入时，仍然使用原版新建页。
- 原版新建页里的"导入会话"、终端启动、空 workspace 启动这次不搬到下屏。下屏只做"带第一条消息的新 workspace"。
- 项目设置仍然在上屏打开。

## 测试要求

- 项目行"+"在双屏下打开下屏新建页，不调用 `router.navigate("/new…")`；单屏下行为不变。
- 抽出的创建模块：原版页面和下屏页面调用同一个函数（组件测试或模块测试锁定）。
- 下屏输入栏在新建页上的回复目标；发送调用创建模块并带上所选主机、方式、分支、模型和模式。
- 成功后上屏的导航目标和下屏的对话页；失败时草稿保留并显示错误。
- B 返回原列表、焦点回到原行；十字键可以走遍所有选项和输入栏。

## 真机验收

1. 在下屏 `projects` 页对某个项目按"+"：上屏不变，下屏出现新建页。
2. 只用十字键、A、B 选择主机、方式和分支。
3. 按住 Y 说第一条消息，松手后文字进入输入栏；切换一次模型。
4. 发送：上屏切到新 workspace 的新 agent，下屏进入它的对话页。
5. 再开一次新建页，按 B：回到项目列表原来那一行。
