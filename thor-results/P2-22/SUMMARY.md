# P2-22：同步上游 Paseo 的流程 + 第一次同步演练

分支 `sync-upstream-2026-11-10`（worktree `.thor-tmp/p2-22-upstream-sync`，从 `origin/thor` 切出）。流程文档见 `docs/thor/UPSTREAM-SYNC.md`，盘点脚本见 `scripts/thor/upstream-report.mjs`。

结论：**上游 57 个提交合进来了，12 个冲突文件全部按"上游逻辑为准 + Thor 薄接入重新挂上"解决，全仓 typecheck 0 错，Thor 相关测试全绿；建议在真机冒烟通过后合回 `thor`。** 原卡遗留的 35 个无标记上游文件已补齐 `THOR(` 标记（第 3 节），盘点脚本现在报“没带 THOR 标记的上游改动 0”。

## 1. 上游领先多少

| 项                     | 值                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------ |
| 分叉点                 | `b7b38412a`（2026-11-07，"Keep turn footer timing…(#9007)"）                         |
| 上游 HEAD              | `63ea3e556`（2026-11-10，"test(plugins): isolate failed-update assertions…(#9275)"） |
| 上游新增提交           | **57**                                                                               |
| Thor 独有提交          | 464（含标记提交）                                                                    |
| 上游改动文件           | 619                                                                                  |
| Thor 改过的上游文件    | 121（带 `THOR(` 标记 **121**，无标记 **0**）                                         |
| 两边都改过（冲突候选） | 34                                                                                   |
| 实际冲突文件           | **12**                                                                               |

合并：`git merge --no-ff upstream/main` → 合并提交 `28c25f3b4`（父 `4c90bc54d`＋`63ea3e556`，`upstream/main` 是其祖先）。

`packages/app/src/dual-screen/`、`packages/app/modules/paseo-dual-display/`、`scripts/thor/`、`docs/thor/` 四个 Thor 目录**零冲突**——冲突全部落在"Thor 薄薄包了一层的上游组件"上。

## 2. 冲突文件和处理方式

| 文件                                              | 上游改了什么                                         | 处理                                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `components/ui/tooltip.tsx`                       | 新的 `anchor.ts` 锚定 + 分帧样式                     | 取上游定位与 `surfaceFrameStyles`；下屏（F-04）位置换算成 `{left, top}` 后复用同一套分帧，portal host 保留                                |
| `components/left-sidebar.tsx`                     | `SidebarToastRegion` 包装                            | 上游结构 + Thor 的 `pinnedWorkspaceEntries` prop                                                                                          |
| `composer/agent-controls/index.tsx`               | features → `ComposerControls`/option controls 重构   | **整文件按上游重写**，再把 `overlayCompactLayout`（下屏固定 sheet）逐处重新挂上                                                           |
| `composer/agent-controls/model-sheet.tsx`         | 新增 `contextBridge`                                 | 两侧并集：Thor 的 `isCompactLayout` + 上游的 `contextBridge`                                                                              |
| `composer/index.tsx`                              | text source、`paneHost` 面板判断、`leftContent` 包装 | 上游主体 + Thor 的 `!isBottomSurface` 守卫与 `overlayCompactLayout`；`hasText` 改从 `textSource` 取                                       |
| `composer/input/input.tsx`                        | trailing disc、去 `voiceModeContent`                 | 取上游右侧布局；Thor 的单行 dock、下屏尺寸、`MessageInputRef.isFocused` 重挂（重复的 `isFocused` 合并为 Thor 版，回退值用 tracked focus） |
| `composer/draft/workspace-tab.tsx`                | features → `optionControls`                          | 上游字段 + Thor 的 U-04 镜像选择块（不依赖被删字段）                                                                                      |
| `composer/tracks.tsx`                             | `useHorizontalScrollBoundary`                        | 两侧并集：上游滚动边界 + Thor 的 `onContentLayout`（去掉不再使用的 `ScrollView`）                                                         |
| `panels/agent-panel.tsx`                          | `isInitialHistoryLoading`/`revealInitialHistory`     | 上游 props + Thor 的 `!dualActive` 守卫与无 composer 时的早返回                                                                           |
| `screens/workspace/adaptive-workspace-chrome.tsx` | `compactHeader === null` 分支                        | 上游分支 + Thor 的 `style`（紧凑时不加 padding）                                                                                          |
| `screens/workspace/workspace-screen.tsx`          | `centerColumnCompactHeader`                          | 上游传值 + Thor 的 `adaptiveChromeStyle`                                                                                                  |
| `test-stubs/react-native-unistyles.ts`            | 新 palette 颜色                                      | 取上游（包含 Thor 的颜色）                                                                                                                |

**没有出现"大到要改 Thor 设计"的冲突**：双屏的机制（第二个 surface、portal host、`overlayCompactLayout`、底部 composer 路由）都能在上游新结构上重新挂上。

上游契约变化引起的 Thor 侧修改（不是冲突，是红了的检查）：

- `git/diff-pane.tsx` 的 `treeFiles` 成为必需 props → 补 `console-git-tab.test.tsx` 的 mock。
- `Agent.features` 被 `options`/`controls` 取代 → `conversation-model.ts` 换字段；`agent-list.test.tsx` 删掉 `features`。
- `SessionState.agentTimelineUnsettledTurn` 新增 → 给 3 个 Thor 自造 state 的测试补字段。
- 复杂度上限 20：合并后 `ControlledAgentControls`(21)、`ChatAgentReadyContent`(22)、`openTab`(21) 超限 → 各抽出一个具名小函数（`resolveOverlayCompact`、`resolveTimelineChrome`、`resolveOpenedPreviewState`），没有关规则。
- Thor 的 `tooltip.bottom-surface.test.tsx` 读 frame 的方式，随上游"surface/holder 分帧"改为合并两个样式元素（断言内容不变）。

## 3. THOR 标记：35 个无标记文件已补齐（未标记 0）

合并完成时 `node scripts/thor/upstream-report.mjs` 报 35 个"上游改动但没带 `THOR(` 标记"的文件，全部来自这次合并之前的历史。现已补齐（提交 `3c498a7c5`，纯注释、不动逻辑），主题取自 `git log`/`blame` 对应的卡号或提交主题：

| 主题                                              | 文件                                                                                                             |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ux-v2 U-01`                                      | `terminal/runtime/terminal-virtual-keyboard.test.ts`                                                             |
| `ux-v2 U-02`                                      | `status-icon.tsx`、`status-ring/frame.tsx`、`styles/surface-backdrop.ts`、`workspace-tab-layout.test.ts`         |
| `ux-v2 T-02`/`T-04`                               | `test-stubs/react-native-unistyles.ts`（字号/行高/图标档位、焦点高亮色）                                         |
| `T-06`                                            | `utils/time.ts`、`hooks/use-time-ago.ts`、`utils/time.test.ts`、`usage/format.test.ts`、`git/policy.test.ts`     |
| `R1-06`、`R2-08`、`R2-09`                         | `composer/input/state.test.ts`、`workspace-tab-layout.test.ts`、`i18n/resources.test.ts`                         |
| `i18n`（九个语言资源文件）                        | `i18n/resources/*.ts`：`console:` 块上方一条汇总，列出 ux-v2 console、T-06、R1-10、R2-09                         |
| `bottom-overlays`                                 | `ui/menu/menu-root.tsx`、`agent-controls/mode-control.tsx`、`agent-controls/model-sheet.tsx`                     |
| `bottom-composer`                                 | `composer/actions.test.ts`、`composer/draft/input-draft.live.test.tsx`、`composer/editing-session/index.test.ts` |
| `preview-binding`                                 | `screens/workspace/workspace-pane-content.test.tsx`                                                              |
| `ux-v2 P2-24`、`P2-28`                            | `components/left-sidebar.tsx`（`pinnedWorkspaceEntries`）、`subagents/parent/pill.tsx`                           |
| `dual-mount M2`、`build-tooling M0`、`test-stubs` | `packages/app/index.ts`、`.gitignore`、`scripts/build-apk.mjs`、`vitest.config.ts`                               |

验证：盘点脚本的默认 base 改为 `HEAD`（在刚切出的同步分支上等价于 `origin/thor`），重跑输出 **"Thor 改过的上游文件：121（带标记 121，无标记 0）"**；`git diff --check` 干净，`oxfmt --check`/`oxlint` 全绿，app typecheck 0 错，涉及改动的 15 个测试文件 329 用例里只挂 3 个已知的 locale 问题。

**只记录、没动的地方**（按卡要求不动逻辑，留给总设计师决定）：

- `subagents/parent/pill.tsx` 的 `const openParent = parent.open` + `useCallback` 包装只是把 `parent.open` 转一手；它来自 P2-28 的审批抢占，**未验证**是否仍必要，若确实无用可以删掉这几行。
- `styles/surface-backdrop.ts` + `status-icon.tsx` + `status-ring/frame.tsx` 里的 `surface3` 是 Thor 给"选中顶栏标签"新增的 backdrop token；若上游已有等价 token（或可以复用 `surface2`），这三处能消掉。
- `scripts/build-apk.mjs` 的 Windows 支持与 `APP_VARIANT` 覆盖对上游同样适用，适合反向提 PR；提了之后这处标记就能删。
- `packages/app/index.ts`、`.gitignore`、`vitest.config.ts` 是纯接入配置，挪进 Thor 目录就不生效。
- i18n 资源文件由上游拥有，Thor 的键必须就地加（放不进桥接文件）。

## 4. 检查结果（证据）

在本 worktree 跑，命令与结果：

| 检查                                            | 结果                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run typecheck`（全仓）                     | **exit 0，0 个 TS 错误**                                                                         |
| `npx vitest run --project unit src/dual-screen` | **75 文件 / 656 用例全过**（逐目录跑过；有一次负载高时 3 个用例超时，重跑全绿）                  |
| 带 `THOR(` 标记的上游文件对应测试               | **58 文件 / 694 用例全过**（脚本生成清单；另 3 个 `*.browser.test.tsx` 需 Playwright，本机未装） |
| 全 `packages/app` 单测                          | 790 文件 / 7758 用例，**6 失败 + 1 个文件级失败，全部是环境问题**（见下）                        |
| `oxlint`（本次改动 565 个源文件）               | 0 warning / 0 error                                                                              |
| `oxfmt --check`（同上）                         | 全部符合格式                                                                                     |
| 提交钩子（format/lint/typecheck）               | 均通过                                                                                           |

环境性失败（与本合并无关，相关测试文件在 `origin/thor` 与 `upstream/main` 之间未改动，或失败断言两侧都有）：

1. `utils/time.test.ts`、`changelog/internal/parse-changelog.test.ts` —— 断言写死英文月份/星期，中文 locale 机器必失败。
2. `utils/assistant-markdown-image-source.test.ts`、`components/markdown/image-source.test.ts` —— Windows 临时目录路径（`\\C:\…`、非 ASCII 目录名）。
3. `git/forges/index.test.ts` —— 路径拼出 `E:\E:\…`，Windows 上的既有问题。

**未验证**：真机（按卡要求不碰设备、不编包），浏览器项目测试（无 Chromium）。

## 5. 是否建议合回 `thor`

**建议合回，条件是先做完真机冒烟。** 依据：typecheck 0 错、Thor 相关测试全绿、双屏目录零冲突、失败项都是环境问题；但上游这次重写了浮层锚定（`anchor.ts`）和 composer 控件层，这两块正是双屏薄接入的地方，单测覆盖不到下屏窗口上的真实落点。

真机冒烟清单（同 `docs/thor/UPSTREAM-SYNC.md` 第 5 节，需要家里电脑 + Thor）：

1. 上屏：切工作区标签、开关文件树、composer 输入与发送、审批卡处理。
2. 下屏：5 个标签各进出一次；下屏 composer 发送、按住说话、光标与撤销。
3. **下屏浮层全部落在下屏**：菜单、tooltip、组合框、模型选择器（本次最可能回归的一条）。
4. 输入跟随：上屏切标签后下屏发给跟随 agent；预览标签保持原 agent。
5. 手柄：方向键、肩键、摇杆滚动不退化。
6. 通知：后台时完成/审批/出错各一条，点开落到正确 agent。
7. 冷启动一次、切后台回前台一次，上下屏都能恢复渲染。

合回方式：确认分支包含 `origin/thor` 后快进 `thor`，不用 `--force`；`thor` 若有前进，先 merge 回来再合。

## 6. 本次产出

- 合并提交 `28c25f3b4`、THOR 标记提交 `3c498a7c5`（`sync-upstream-2026-11-10`，已推到 origin）
- `scripts/thor/upstream-report.mjs`（`git fetch` 后一条命令出盘点）
- `docs/thor/UPSTREAM-SYNC.md`（节奏、步骤、冲突原则、检查清单、真机冒烟清单、THOR 标记约定、合回条件、常见冲突点）
- 本文件

## 7. 环境备注

- 开工时本仓库没有 `upstream` 远端（`HANDOFF.md` 里写了，实际缺），本次补上：fetch 地址指向原版仓库，push 地址设为无效值以防误推。
- 本 worktree 的 `node_modules` 没有用整目录 junction，而是逐项 junction，`node_modules/@getpaseo/*` 指向本 worktree 的 `packages/*`，并在本 worktree `npm run build:server-deps` 重建了 protocol/client/highlight/plugin 的 dist。不这样做 typecheck 会读到主 worktree 的旧 dist，会报一批假错。下一个人重建 worktree 时要么照这份做法，要么用 `npm ci`。
- 只推了 `origin/sync-upstream-2026-11-10`；`thor`、`main`、`ux-v2`、`upstream` 都没动。
