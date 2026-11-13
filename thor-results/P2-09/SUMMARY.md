# P2-09：文件（"更多 → 文件"）结果报告

2026-11-09。分支 `p2-09-files`（基线 `origin/thor` `696909eb1`），worktree `.thor-tmp/p2-09`。任务卡：`docs/thor/specs/P2-09-files.md`。

## 1. 现状审计

### 已经有的（关口 B 验过的那条路）

- 下屏"更多 → 文件"页已存在：`packages/app/src/dual-screen/console/tabs/more-tab.tsx` 的 `MoreFilesPage`，用上游 `FileExplorerPane` 画当前工作区文件树，点击文件调 `openWorkspaceTargetAtLocation({ workspaceKey, target: { kind: "file", path }, location: "main" })`。
- D2（预览标签绑定 agent）**上下两半都已实现**，不是本卡新写的：
  - 打开时绑定：`packages/app/src/stores/workspace-layout-store.ts` 的 `openTab` 里，双屏时把 `state` 包成 `__thorBottomComposer.agentId`（`THOR(bottom-composer): Capture a preview's agent before opening changes focus.`，`bindPreviewToFocusedAgent` 在 `workspace-tabs/bottom-composer-target.ts`）。
  - 输入指向绑定 agent：`packages/app/src/dual-screen/composer/bottom-composer.tsx:98-111` 用 `resolveBottomComposerTarget(layout)` 解析当前焦点标签，预览标签返回绑定的 agent。
  - 本卡只补了"这条链路在文件页打开文件时确实成立"的测试。

### 缺的（本卡补的两处）

1. **双屏时文件目标会落进隐藏的 Explorer pane（P2-04 移交的缺口）**。
   - 现象与原因：`openWorkspaceTargetAtLocation(location: "main")` 不带 `parentTabId` 时不传 placement，上游 `revealExistingTab`（`stores/workspace-layout-actions.ts`）只在 `mode: "pane"` 时才搬标签，其余情况 `store.focusTab` 就地复用已存在标签。若该文件标签当初开在 Explorer pane 里，`focusTab` 会把它留在 Explorer、并且把 Explorer pane 的 `hidden` 清掉（`stores/workspace-layout-store.ts:1509-1545`）。而双屏时上屏的 ExplorerFrame 由 `resolveThorCleanExplorerIsOpen` 强制关闭（`screens/workspace/workspace-screen.tsx:3831`），SplitContainer 又把 `hidden` 的子节点压成 0 尺寸 —— 结果是**点了文件，上屏什么都不出现**。
   - 证据：新测试 `packages/app/src/workspace-tabs/open-beside.dual.test.ts` 在修复前失败：
     `FAIL … moves a file the hidden Explorer holds into the upper main pane` /
     `AssertionError: expected 'explorer' not to be 'explorer'`（第 100 行，双屏开启、Explorer 里已有该文件）。
   - 补充事实：Android 上 `layoutMode` 是 `"single-pane"`（`workspace-tabs/layout-mode-publisher.tsx`，`supportsDesktopPaneSplits()` 只在 web 为真），所以 `revealWorkspaceTab` 里 compact 分支不会走；真正的问题在 pane 归属，不在移动端面板。
2. **"打开网页服务"入口完全没有**。上游有这一套能力（`screens/workspace/scripts/workspace-scripts-button.tsx` + `utils/workspace-script-links.ts` 解析服务地址 + `utils/open-service-url.ts` 打开），但入口绑在上屏工作区页头的脚本菜单上，下屏没有，也没有下屏能调用的"打开地址"函数。

对照 P2-UX 第 5 节流程 3（"下屏『文件』→ 选中 MD 或 HTML → 上屏打开预览标签；网页服务 → 上屏打开浏览器标签"）：预览标签部分只缺上面的 pane 归属；网页服务部分缺入口（浏览器标签本身是 P2-15）。

## 2. 改动列表

| 文件                                                                   | 改动                                                                                   | 原因                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/src/workspace-tabs/dual-main-placement.ts`（新增）       | `resolveDualMainPaneId` / `resolveDualFileTargetPlacement`                             | 双屏时给文件目标算出"上屏主区域"这个落点；标签已在 Explorer pane 就显式搬到主区域，否则只让新预览"优先主区域"，不动用户已摆好的标签                                                                                    |
| `packages/app/src/workspace-tabs/open-beside.ts`                       | `openWorkspaceTargetAtLocation` 末尾接上面两个函数（`// THOR(files-dual)`）            | 下屏文件页和会话里的文件链接都走这里，一处收口；`getIsThorDualActive()` 为假时返回 `null`，`?? placement` 让单屏行为与上游逐字一致                                                                                     |
| `packages/app/src/workspace-tabs/navigation.ts`                        | `revealWorkspaceTab` 的 `showMobileFileExplorer()` 加双屏守卫（`// THOR(files-dual)`） | 双屏上屏没有 Explorer，任何落点都不该把移动端 Explorer 面板弹出来                                                                                                                                                      |
| `packages/app/src/dual-screen/console/open-browser-target.ts`（新增）  | `openBrowserTarget(url)`                                                               | 占位函数：先用系统浏览器打开（复用上游 `openServiceUrl` 的"非桌面端走外部浏览器"分支）。P2-15 把它换成上屏浏览器标签，调用方不用改                                                                                     |
| `packages/app/src/dual-screen/console/tabs/files-services.tsx`（新增） | `FilesServices`：列出当前工作区里回答了地址的运行中服务，点一行调 `openBrowserTarget`  | 复用上游的地址解析（`resolveWorkspaceScriptLink`：公开代理地址 → 本机代理 → 用 daemon 连接主机拼出的直连地址）和无障碍文案键 `workspace.scripts.accessibility.openService`；没有服务时整块不渲染，不占位、不加说明文字 |
| `packages/app/src/dual-screen/console/tabs/more-tab.tsx`               | 文件页改为 `<FilesServices />` + 文件树                                                | 把"打开网页服务"放进"更多 → 文件"页（任务卡第 1 条）                                                                                                                                                                   |
| `packages/app/src/dual-screen/console/tabs/more-tab.test.tsx`          | 追加 `./files-services` 的 `vi.mock`，文件页测试加一条断言                             | 页面级测试保持只验"页面装了哪些块"，服务行的行为放它自己的测试文件                                                                                                                                                     |

未改动（有意）：`openWorkspaceTargetBeside`（用户显式"在侧栏打开"，不是文件预览路径）；compact 模式下 file 目标走 sheet 的分支；`packages/app/src/dual-screen/` 里已有的绑定/输入链路。

## 3. 测试

新增/更新的测试文件与结果（`packages/app` 下逐文件跑）：

| 文件                                                                                                  | 结果      | 覆盖                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/workspace-tabs/open-beside.dual.test.ts`（新增）                                                 | 5 passed  | ① 双屏 + Explorer 里已有该文件 → 标签被搬到主区域，Explorer 仍隐藏（single-pane 与 split-panes 各一条）；② 新预览绑定到上屏当时显示的 agent（`resolveBottomComposerTarget` 返回该 agent 与预览标签 id）；③ 重复点同一文件返回同一 tabId、只有一条标签；④ 双屏关闭时与上游一致，标签留在 Explorer |
| `src/dual-screen/console/tabs/files-services.test.tsx`（新增）                                        | 4 passed  | 列出运行中服务的地址；点击把地址交给 `openBrowserTarget`；有公开代理地址时优先它；服务停止/非服务脚本不出现                                                                                                                                                                                      |
| `src/dual-screen/console/tabs/more-tab.test.tsx`（更新）                                              | 11 passed | 原有页面/入口行为 + 文件页包含服务块                                                                                                                                                                                                                                                             |
| `src/dual-screen/console/console-shell.test.tsx`                                                      | 17 passed | 三个标签页 + 对话页的 shell 行为未受影响（三个标签组件已 mock）                                                                                                                                                                                                                                  |
| `src/workspace-tabs/navigation.test.ts`                                                               | 8 passed  | `revealWorkspaceTab` 原有行为                                                                                                                                                                                                                                                                    |
| `src/workspace-tabs/open-beside.test.ts`                                                              | 4 passed  | 上游放置/复用行为                                                                                                                                                                                                                                                                                |
| `src/workspace-tabs/explorer-sidebar.test.ts`                                                         | 5 passed  | P2-04 的 Explorer 收口守卫                                                                                                                                                                                                                                                                       |
| `src/screens/workspace/workspace-file-open-command.test.ts`                                           | 5 passed  | 上屏自己的文件打开命令                                                                                                                                                                                                                                                                           |
| `src/dual-top-clean.test.ts`                                                                          | 13 passed | P2-04 覆盖值 + 守卫                                                                                                                                                                                                                                                                              |
| `src/dual-screen/composer/target.test.ts`                                                             | 10 passed | 下屏输入目标解析                                                                                                                                                                                                                                                                                 |
| `src/dual-screen/console/tabs/more-tab-history-providers.test.tsx` + `more-tab-page-headers.test.tsx` | 6 passed  | "更多"页相邻子页未受渲染结构变化影响                                                                                                                                                                                                                                                             |

未跑全量测试：同时还有其他会话在同一仓库的别的 worktree 里跑，按任务卡只逐文件跑与改动相关的。

## 4. 门禁

- 类型检查：`packages/app` 下 `npm run typecheck`（`tsgo --noEmit`）**通过，0 错误**（首轮报过一处测试字面量 `lifecycle: "exited"` 不在联合类型里，改成 `"stopped"` 后复跑通过）。
- lint：`npx oxlint` 对 9 个改动文件 → **0 warnings, 0 errors**。
- 格式：`npx oxfmt --check` 对 9 个改动文件 → 3 个文件格式化后**全部通过**。
- `git diff --check` → **无输出**。

## 5. 需要真机确认的点

1. 双屏、上屏某文件预览曾在 Explorer 里打开过并且 Explorer 已关闭，此时下屏"更多 → 文件"点同一个文件：上屏主区域应出现该预览标签（修复前是"什么都不出现"）。
2. 上屏停在这个预览标签时，下屏输入框的收件人是绑定的 agent（占位文字"回复 …"，发送后进该 agent 的会话）。
3. 连续点同一个文件不新增第二个标签；点另一个文件按上游的替换/新开规则走。
4. 关掉下屏回到单屏后，同样的操作仍按上游行为复用 Explorer 里的标签（不能因为本卡改动而改变单屏行为）。
5. 工作区里有运行中的服务（`paseo.json` 里 `type: "service"`）时，文件页顶部出现一行"服务名 + 地址"，点击用系统浏览器打开；服务停止后该行消失。
6. 工作区没有这类服务时，文件页顶部不出现空白或占位块。

## 6. 未做 / 移交

- 浏览器标签本身（原生 WebView、绑定 agent）是 P2-15；本卡只做到 `openBrowserTarget(url)` 这个调用点，现阶段用系统浏览器。
- 任务卡第 1 条的前置条件是"原版有工作区脚本或服务地址的入口" —— 有（上屏页头的脚本菜单），因此按卡片复用其地址解析，未新增服务启停入口（启停仍在上屏脚本菜单里）。
- 上述真机项均未在设备上验证：本卡按要求不编包、不碰设备。
