# P2-08：新建 agent（"+" 流程）

2026-11-09。分支 `p2-08-new-agent`，基于 `origin/thor`（`696909eb1`）。任务卡：`docs/thor/specs/P2-08-new-agent.md`；设计依据 `docs/thor/design/P2-UX.md` §3a D3/D5、§3b/§3c，原型 `docs/thor/prototype/v6/index.html`。

纯 JS 改动。本机未编包、未跑 Gradle/Metro、**未碰设备**；只在仓库内的 `.thor-tmp/p2-08` worktree 里做，`node_modules` 用 junction 指到主工作区，未入库。未重启 daemon。

## 1. 现状审计（动手前）

P2-23 已经把"+"接到上游 `workspace.agent.new` 的路径上，所以卡上说的"关口 B 验过的部分"是这些：

| 卡上的要求                                       | 审计结论                                                                                                                                                      | 是否缺口            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1. 草稿建在上屏当前工作区                        | 已有：`open-new-agent-draft.ts` → `navigateToWorkspace({target: draft})`，用 `useVisibleWorkspace()` 拿上屏当前工作区                                         | 否                  |
| 1. 上屏没有工作区时，下屏弹出工作区选择          | **缺**：P2-23 的决定是"没有可见工作区时按钮 `disabled`"，按了什么都不发生（`console-tabbar.tsx` 的 `disabled={!selection}`）                                  | **是**              |
| 2. 草稿标签显示"新 agent @ 项目/工作区"（D3）    | **缺**：草稿标签来自 `buildDraftPanelDescriptor`，只有 `panels.draft.newAgent` = "New Agent"；双屏下 P2-04 已把上屏 `ScreenHeader` 隐藏，项目身份没有别处可见 | **是**              |
| 3. 下屏输入区、provider/模型、思考档位作用于草稿 | 已有：`resolveBottomComposerTarget` 认 draft，`DraftForDock` 挂上游 `DraftComposerSection` → `WorkspaceDraftComposer`（provider/模型/思考胶囊都在里面）       | 否（只补测试）      |
| 3. 发送后标签换成新 agent、下屏输入继续跟随上屏  | 已有：上游 `handleCreated` → `retargetCurrentTab({kind:"agent"})`，下屏按 layout 重新解析目标                                                                 | 否（只补测试）      |
| 4. 下屏对话页打开时点"+"：先关对话页再开草稿     | 半有：`setActiveTab("input")` 顺带清掉 `conversation`，但按下"+"到切标签之间对话页仍在外层，且没有测试锁住顺序                                                | **是（行为+测试）** |
| 5. 五条测试                                      | 缺：草稿期间输入目标、发送后跟随、对话页让位于"+"都没有测试                                                                                                   | **是**              |

草稿标签的显示内容（`WorkspaceDraftComposer` 本体）本来就是原版组件，没有动，也没有加说明文字。

## 2. 改动列表

| 文件                                             | 原因                                                                                                                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dual-screen/console/console-tab-store.ts`       | 新增 `newAgentPicker` 页面状态 + `openNewAgentPicker`/`closeNewAgentPicker`；`setActiveTab`/`openMoreSubpage`/`openConversation`/`reset` 都清掉它（和 `conversation`/`moreSubpage` 一致）          |
| `dual-screen/console/new-agent-picker.tsx`（新） | 工作区选择：页头（`‹` + 标题）+ 项目分组 + 工作区行。行直接用上游 `SidebarWorkspaceRow`，分组用 `SidebarSectionHeader`，数据用 P2-05 已有的 `useConsoleWorkspacesModel()`，没有另写一套推导        |
| `dual-screen/console/console-shell.tsx`          | 选择器打开时替换标签内容（和对话页同一层优先级）；选中后交给 `startNewAgentDraft`                                                                                                                  |
| `dual-screen/console/open-new-agent-draft.ts`    | 新增 `startNewAgentDraft(selection)`：开草稿 + 把下屏停在"输入"，两条入口（直接开 / 选完工作区）共用                                                                                               |
| `dual-screen/console/console-tabbar.tsx`         | "+" 不再禁用：先关对话页；上屏有工作区就直接开草稿，没有就打开工作区选择                                                                                                                           |
| `panels/draft-panel-descriptor.ts`（上游薄接入） | 新增可选 `workspaceIdentity` 与 `formatDraftWorkspaceIdentity`（`projectNameForWorkspace` + 工作区名）；有值时标签为 `New Agent @ 项目/工作区`，无值时与上游完全一致（`// THOR(new-agent-draft)`） |
| `panels/agent-panel.tsx`（上游薄接入）           | `useDraftPanelDescriptor` 读 `context.workspaceId` 的工作区身份，**只在双屏激活时**传给描述符（`useIsThorDualActive()`），单屏仍是 "New Agent"                                                     |
| `i18n/resources/*.ts`（9 个语言）                | 新增 `console.newAgent.chooseWorkspace`（选择工作区）                                                                                                                                              |

`src/dual-screen/` 之外没有新增 `@/dual-screen` 静态 import（上游只多了 `@/dual-top-clean`，`agent-panel.tsx` 本来就在用）；没有新增 `useUnistyles()`，样式只用 theme token 和 `density`。

### 为什么工作区选择是"页面"而不是 gorhom sheet

卡上写的是"下屏弹出工作区选择"。做成 `AdaptiveModalSheet` 时列不进去：sheet 的内容经 `@gorhom/portal` 渲染到 host 位置，**读不到调用点的 context**（`docs/floating-panels.md` Gotcha 7、`isolated-bottom-sheet-modal` 的 `contextBridge` 说明），而 `SidebarWorkspaceRow` 一上来就要 `useToast()`、`useKeyboardActionDispatcher()`（都在下屏 `PortalProvider` 之上），缺了会在真机上抛错 —— 这种错只在设备上出现，本机验不了。所以按 `conversation` / `moreSubpage` 的既有做法做成下屏内容区的页面（标签栏仍在上面，`‹` 返回原标签）。这是对卡面"弹出"的一处偏离，需要真机确认观感是否够"弹出"。

## 3. 测试（`packages/app` 下逐文件 `npx vitest run <file> --bail=1`）

全部通过：

| 测试文件                                              | 结果      | 覆盖的业务意图                                                                                                                                                                                                                           |
| ----------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dual-screen/console/console-tab-store.test.ts`       | 12 passed | 新增 2 条：打开选择器不改当前标签；切标签/进"更多"/开对话页/reset 都清掉选择器                                                                                                                                                           |
| `dual-screen/console/new-agent-picker.test.tsx`（新） | 4 passed  | 列出每个项目的每个工作区；按下某行回报 `{serverId, workspaceId}`；`‹` 关闭且不选；没有工作区时是空列表、没有文案                                                                                                                         |
| `dual-screen/console/console-shell.test.tsx`          | 21 passed | 上屏有工作区时"+"直接开草稿（原用例保留）；**没有工作区时"+"打开选择器且不导航**；对话页开着时"+"先关对话页再开草稿；对话页开着时"+"先关对话页再问工作区；选择器替换标签内容、`‹` 不影响其他状态；选择器选中的工作区开出草稿并回到"输入" |
| `dual-screen/console/open-new-agent-draft.test.ts`    | 2 passed  | 每次按"+"都是一个新草稿（`draftId: "new"` 由 `prepareWorkspaceTab` 换成新 id），开在上屏当前工作区                                                                                                                                       |
| `dual-screen/composer/bottom-composer.test.tsx`       | 5 passed  | 新增 1 条：**上屏标签是草稿时，唯一那个编辑器是草稿的 composer（带 draftId、没有 agent 编辑器）**；草稿转成 agent 后同一个编辑器跟随新 agent                                                                                             |
| `panels/agent-panel-descriptor.test.tsx`              | 20 passed | 新增 3 条：有 `workspaceIdentity` 时标签/副标题/提示为 `New Agent @ PaseoCore/main`；空白身份回退到上游 "New Agent"；身份串是 `项目/工作区`（项目改名优先，与侧边栏一致）                                                                |
| `dual-screen/composer/target.test.ts`                 | 10 passed | 回归：草稿在焦点上时下屏目标是草稿（原有用例）                                                                                                                                                                                           |

回归（未受本卡影响，重跑确认）：`composer/assembly.test.tsx` 8、`composer/approval-assembly.test.tsx` 4、`composer/bottom-composer.surface-measure.test.tsx` 2、`console/console-workspaces-tab.test.tsx` 8、`console/tabs/status-tab.test.tsx` 9、`console/tabs/more-tab.test.tsx` 11、`console/tabs/more-tab-page-headers.test.tsx` 4、`panels/agent-tracks.diff-pill.test.tsx` 2、`screens/workspace/workspace-pane-content.test.tsx` 4、`screens/workspace/workspace-tab-trailing-accessory.test.tsx` 3、`i18n/resources.test.ts` 40、`dual-overlays.test.ts` 3。

`packages/app` 下 `npx tsgo --noEmit`：通过（exit 0）。改动文件 `npm run lint -- <files>`：0 warning 0 error；`npm run format:files -- <files>` 已跑；`git diff --check` 干净。

## 4. 需要真机确认的点

1. **选择器的观感**：现在占满下屏内容区（标签栏还在上面），不是浮出的半屏 sheet。真机上如果觉得不像"弹出"，换成 sheet 需要顺带解决 `SidebarWorkspaceRow` 的 context（toast + 键盘 dispatcher）。
2. **草稿标签宽度**：`New Agent @ 项目/工作区` 在上屏标签里有最大宽度（`TAB_MAX_WIDTH`），真机上看会不会截成 `New Agent @ Pase…`；太挤的话可能要把身份放到 tooltip/副标题里。
3. **选择器里的工作区行**：行沿用原版（含 kebab 菜单：重命名、归档等）。在选择器里能不能接受这些操作，真机看一下；如果只允许"选"，要么加个"只读"变体，要么换成侧边栏的纯内容层（会变成重写行）。
4. **没有工作区 + 一个工作区都没有**：此时"+"会打开一个空列表（只有 `‹`）。点上去像"死按钮"，但没有文案可加（UI 不加说明），需要真机确认是否可接受。

## 5. 没做 / 有疑问的地方

1. **"+"没有做成"新建 sheet（选工作区、provider、模型、思考）"**。原型 v6 第 29 行写的是"`+` 只弹出新建 sheet（选工作区、提供方、模型、思考）"，任务卡第 1 条只要求"没有工作区时选工作区"，D5 也要求 provider/模型/思考由下屏输入区那一个编辑器承担。这里按任务卡做：provider/模型/思考仍在草稿 composer 的胶囊上，只有缺工作区时才问工作区。如果还要单独的选择 sheet，请裁决。
2. **`useDraftPanelDescriptor` 的双屏开关没有单元测试**。想为它拉一个 jsdom 宿主时，`@/panels/agent-panel` 与 `@/stores/session-store` 一起静态加载会撞上 vitest 的 `SyntaxError: Unexpected token 'typeof'`（Node 以 CJS 方式 require 了未转译的 TS 模块），试过三种绕法都没绕开，没有继续耗。取到的是：门控上一行的身份串（`formatDraftWorkspaceIdentity`）和描述符本身都有测试，门控那行 `dualActive ? workspaceIdentity : null` 只靠阅读确认。
3. 手柄（P2-13）在选择器里的十字键移动没做，本卡不涉及。
4. 上次"上屏没有工作区"的旧用例（断言按钮 `aria-disabled`）已按本卡改写为"打开选择器"，这是行为变化本身，不是放宽验收。
