# P2-27：下屏对话

2026-11-09。分支 `p2-27-bottom-conversation`，基于 `origin/thor`（`f6a6e31b9`）。任务卡：`docs/thor/specs/P2-27-bottom-conversation.md`；设计依据 `docs/thor/design/P2-UX.md` §3b/§3c，原型 `docs/thor/prototype/v6/index.html`。

纯 JS 改动。本机未编包、未跑 Gradle/Metro、**未碰设备**；主工作区未动（在 `.thor-tmp/p2-27` worktree 里做）。

## 1. 做了什么

三个入口（"项目"的 agent 行、"状态"的行、"输入"的提醒）现在都在下屏打开该 agent 的对话页，上屏标签和滚动位置不动。如果这个 agent 就是上屏当前标签（含绑定到它的预览标签），不打开对话页，改为让上屏那个标签闪一下。对话页头：左「‹」返回（回到进入前的标签）、中间 agent 名、右「↑ 上屏打开」（切上屏 + 关对话页）。对话页打开期间，下屏唯一那个输入框发给这个 agent，占位文字「回复 <agent>」（上游 `composer.bottom.reply`），离开页面后恢复跟随上屏标签。

## 2. 改了哪些文件

| 文件                                                             | 原因                                                                                                                                                     |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `console/console-tab-store.ts`                                   | 新增 `conversation` 页面状态 + `openConversation`/`closeConversation`；`setActiveTab`/`openMoreSubpage`/`reset` 清掉它（和 `moreSubpage` 一致的做法）    |
| `console/conversation/conversation-model.ts`（新）               | 纯逻辑：`BOTTOM_CONVERSATION_RECENT_ITEMS = 20`、切片、agent → `AgentScreenAgent`、turn 状态、无上屏标签时的合成 tabId                                   |
| `console/conversation/open-conversation.ts`（新）                | 三个入口共用的动作：同上屏则请求闪烁，否则打开对话页；缺 `workspaceId` 时从 session 补                                                                   |
| `console/conversation/flash.ts`（新）                            | 闪烁信号（共享 store）+ `useTopTabFlash` 钩子，600ms 后自动结束                                                                                          |
| `console/conversation/use-viewed-conversation.ts`（新）          | 对话页打开期间把该 agent 加入 viewed timeline（否则上屏没开的 agent 没有时间线数据）                                                                     |
| `console/conversation/bottom-conversation.tsx`（新）             | 对话页：页头 + 复用 `AgentStreamView`（只喂最近 20 条），打开时滚到底                                                                                    |
| `console/console-shell.tsx`                                      | 对话页优先于标签内容渲染；提醒点击改为打开对话页（原来跳到"状态"标签）                                                                                   |
| `console/console-workspaces-tab.tsx`                             | agent 行按下改为 `openBottomConversation`（子 agent 行不变）                                                                                             |
| `console/tabs/status-tab.tsx`                                    | 行按下的 override：用侧边栏自己的 `workspaceAgentActivity` 找该工作区的 agent；找不到则回退到原来的 `navigateToWorkspace`                                |
| `components/sidebar/sidebar-status-list.tsx`（上游薄接入）       | 新增 `workspacePressOverride` 可选项 + context；侧边栏不传，行仍走原来的 `navigateToWorkspace`                                                           |
| `composer/bottom-composer.tsx`                                   | 对话页打开时输入目标改为对话的 agent（workspace 也换成它的），关掉后回到 `resolveBottomComposerTarget(layout)`；`FocusedDock` 不再要求上屏必须有一个标签 |
| `screens/workspace/workspace-desktop-tabs-row.tsx`（上游薄接入） | `TabChip` 用 `useTopTabFlash`，闪烁时加一层 `surface3` 填充                                                                                              |
| `dual-overlays.ts`                                               | 新增 `useTopTabFlash` 的条件 require 导出（开关关闭时恒为 `false`，不加载 `src/dual-screen/`）                                                           |
| `i18n/resources/*.ts`（9 个语言）                                | 新增 `console.conversation.openOnTop`                                                                                                                    |

上游三处改动都带 `// THOR(bottom-conversation): …`；`src/dual-screen/` 之外没有新增静态 import（`dual-screen` 内互相 import 不受限）。

## 3. 复用了什么，没重写什么

- 消息时间线：直接挂上游 `AgentStreamView`（`agent-stream/view.tsx`），不重写任何消息渲染。它不依赖路由（唯一的路由钩子 `use-fork-agent` 里的 `useRouter()` 返回的是全局命令式 router，第二个 root 里可用），所以**没有**像 P2-11 那样再抽一层；下屏只决定喂多少条。
- 工具调用默认折叠：上游 `ToolCallExpansion` 的默认行为，本卡未改。
- 时间线数据：`useAgentStreamTail`（上屏同一份）+ `selectAgentTurnPresentation`（上屏同一个 selector）。
- 工作区的 agent：侧边栏自己的 `session.workspaceAgentActivity`（`buildWorkspaceAgentActivityIndex` 的产物），没有另写一套推导。
- 打开对话页时的"这个 agent 被看着"：照 `screens/workspace/sheet-pane/sheet-pane.tsx` 的 `useViewedSheetAgent`（`prepareAgentTimeline` + `replaceVisibleAgentIds`）在下屏做了一份，因为那是文件内私有钩子，导出要动上游文件。
- 输入框：仍然是 `bottom-composer.tsx` 里那一个；草稿沿用 `buildDraftStoreKey({serverId, agentId})`，因此天然按 agent 分开。

## 4. 测试（逐文件 `npx vitest run <file>`）

全部通过：

| 测试文件                                                  | 项数 | 覆盖的业务意图                                                                                                   |
| --------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------- |
| `console/console-tab-store.test.ts`                       | 10   | 打开对话页不改当前标签；返回/切换标签/进"更多"/reset 都会清掉对话页                                              |
| `console/conversation/conversation-model.test.ts`（新）   | 7    | 短对话整段给出、长对话只给最新 20 条且顺序不变、不改 store 的 tail；agent → 时间线 context；turn 状态            |
| `console/conversation/open-conversation.test.ts`（新）    | 5    | 别的 agent 打开对话页且不动标签；同一 agent 不开对话页而是请求闪烁；缺 workspaceId 时补齐；未知 agent 什么都不做 |
| `console/conversation/flash.test.tsx`（新）               | 3    | 被指的标签闪 600ms 后自己停；别的标签不动；同一 agent 连续点两次能再闪                                           |
| `console/conversation/bottom-conversation.test.tsx`（新） | 4    | 页头显示 agent 名；只渲染最近 20 条（第 6~25 条）；打开时滚到底；返回回到进入前的标签；"上屏打开"切上屏并关页    |
| `console/console-shell.test.tsx`                          | 15   | 提醒按下 → 打开该 agent 的对话页、标签不变、上屏不动（原"跳状态标签"用例已按本卡改写）                           |
| `console/console-workspaces-tab.test.tsx`                 | 8    | "项目"的 agent 行 → 打开下屏对话，不再 `navigateToAgent`（子 agent 行仍走上屏）                                  |
| `console/tabs/status-tab.test.tsx`                        | 9    | "状态"的行 → 用该工作区的 agent 打开下屏对话；没有 agent 的工作区回退到原来的上屏跳转                            |
| `composer/bottom-composer.test.tsx`                       | 3    | 对话页打开时唯一那个编辑器发给对话的 agent（占位「回复 B」），关掉后回到上屏标签                                 |
| `composer/assembly.test.tsx`                              | 8    | 双屏组装回归（未受本卡影响，重跑确认）                                                                           |
| `composer/approval-assembly.test.tsx`                     | 10   | 审批接管回归（P2-28 会改这块，本次只确认没被带坏）                                                               |
| `composer/bottom-composer.surface-measure.test.tsx`       | 2    | 同上                                                                                                             |
| `composer/target.test.ts`                                 | 10   | `resolveBottomComposerTarget` 未改语义，重跑确认                                                                 |
| `dual-overlays.test.ts`                                   | 3    | 开关关闭时不加载任何 `src/dual-screen/` 模块（新增的 `useTopTabFlash` 也包含在内）                               |
| `i18n/resources.test.ts`                                  | 40   | 9 个语言的 key 与英文同步                                                                                        |
| `console/tabs/more-tab.test.tsx`                          | 11   | 回归                                                                                                             |
| `console/tabs/more-tab-page-headers.test.tsx`             | 4    | 回归                                                                                                             |
| `panels/agent-tracks.diff-pill.test.tsx`                  | 2    | 回归                                                                                                             |

`packages/app` 下 `npx tsgo --noEmit`：通过。改动文件 `npx oxlint`：0 warning 0 error。`npx oxfmt` 已跑。`git diff --check`：干净。

## 5. 没做 / 有疑问的地方

1. **闪烁的视觉没有组件级测试**。`workspace-desktop-tabs-row.tsx` 没有现成的测试宿主，为它拉一个 jsdom 宿主成本远大于本卡；目前覆盖到信号层（store + 钩子 + "同一 agent 触发闪烁"），视觉只在真机上能看。`surface3` 是标签rail 上"选中（`surface2`）再往上一格"，如果真机上对比度不够要换 token。
2. **"自动滚到底"和"键盘弹起时只留最后一条"**只有代码路径（打开时 `scrollToBottom("jump-to-bottom")`，之后交给上游的 end-pin），jsdom 里 `AgentStreamView` 被 mock，未验证；需要真机确认。
3. **下屏对话的时间线来源**：对话页打开时会把该 agent 加入 viewed timeline 并 `prepareAgentTimeline`；如果这个 agent 从来没被上屏打开过、也没有缓存副本，首帧会是空的再补上。真机上要看一下这个空窗有多长。
4. **同一工作区里多个顶层 agent**：状态行只能选中"侧边栏派生的那个 agent"（`workspaceAgentActivity`，即最近有动静的根 agent），与侧边栏的状态语义一致；Paseo 里一个工作区通常是单个会话，所以没为多 agent 情况另做选择器。
5. **子 agent 行**（"项目"标签里嵌套的托管/提供方子 agent）仍按原样上屏打开，本卡没改；它们的下屏对话留给后续卡。
6. **审批卡**（P2-28）没做：对话页给 `AgentStreamView` 传的是空的 `pendingPermissions`，上屏现有的审批接管逻辑一行没动。
