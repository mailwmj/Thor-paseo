# UX-v2 会话 E：`r1-misc`（R1-05、R1-11、R1-12、R1-17、R1-18）

分支 `r1-misc`，基线 `origin/ux-v2`（`b62a40666`）。五个提交，一张卡一个，按卡片顺序：

| 提交        | 卡    |
| ----------- | ----- |
| `c334d6d75` | R1-05 |
| `ea1af8f4f` | R1-11 |
| `fef7d5df1` | R1-12 |
| `71935a8ed` | R1-17 |
| `68c2daa9e` | R1-18 |

没有编包、没有碰设备、没有动 daemon。尺寸/位置的验收都要靠真机截图，见第 4 节。

## 0. 检查与证据

每张卡都跑了：`npx tsgo --noEmit`（`packages/app` 的 `npm run typecheck`，无输出）、改动文件的
`npx oxlint` / `npx oxfmt`、改过的测试文件 `npx vitest run <file> --bail=1`、`git diff --check`。
五次提交的 pre-commit 钩子（format / lint / 仓库级 `npm run typecheck`）全部通过。

回归（最后一次提交后）：`src/dual-screen/` 65 文件 532 passed；`src/components/ui/menu/*`（除
`menu-overlay.browser.test.tsx`）+ `tooltip.test.tsx` + `tooltip.bottom-surface.test.tsx` +
`context-menu.test.tsx` 9 文件 34 passed；`src/panels/` + `src/command-center/` 24/25 文件通过。

**没跑成的**：`menu-overlay.browser.test.tsx` 和 `src/panels` 里的 `*.browser.test.tsx` 需要 Playwright
的 Chromium，本机没有安装（`Executable doesn't exist ... chrome-headless-shell.exe`），与本次改动无关；
我没有下载浏览器。

## 1. 各卡做了什么

### R1-05 下屏菜单画在下屏（C）

- 根因确认：下屏的 `DropdownMenu`（文件页/项目页/状态页的"⋯"）走 popover 分支，`MenuOverlay` 在原生上
  用 RN `Modal`；下屏开的 `Modal` 落到 Activity 所在的上屏，坐标还是下屏的，于是菜单画在上屏之外、
  上屏多一层遮罩。
- `components/ui/floating-panel-portal.tsx` 新增 `BOTTOM_SURFACE_PORTAL_HOST`
  （`"thor-bottom-floating-panels"`），`dual-screen/bottom-screen-providers.tsx` 的 `BOTTOM_PORTAL_HOST`
  改成引用它，两边不会再漂移。
- `components/ui/menu/menu-context.ts` 的 `useMenuState`：宿主名等于下屏那个常量时，`presentation`
  一律 `"sheet"`（不看 `compactMode`、不看窗口断点），下屏菜单和附件菜单同一条 sheet 路径，不再走
  `Modal`。上屏和单屏（宿主名是默认值或工作区自己的名字）行为不变。
- 测试：新增 `components/ui/menu/menu-bottom-surface.test.tsx` 3 passed（下屏把 `compactMode="popover"`
  的菜单改成 sheet；`"sheet"` 保持 sheet；默认宿主 + 宽屏仍是 popover）。

### R1-11 Git 页：推送禁用、去重复胶囊、图标颜色（B）

- **推送为什么一直是实的**（卡片要求写进报告）：policy 的 `GitAction.disabled` 只由
  `isActionDisabled(actionsDisabled, status)` 决定（`git/use-actions.tsx`），"没有可推送的提交"走的是
  `getPushUnavailableMessage` → `unavailableMessage`，而 `unavailableMessage` 只在点击时弹 toast
  （`runConfirmedGitAction`），并不禁用按钮。所以 `main...origin/main` 无领先时按钮仍是实心绿色。
  下屏按卡片的规则自己禁用：`console-git-model.ts` 新增 `resolveCommitsAhead(status)`（`aheadOfOrigin`，
  没有就退回 `aheadBehind.ahead`，两者都没有返回 `null` = 未知，不禁用），为 `0` 时推送按钮
  `disabled`（`Button` 自己的 `opacity[50]`），焦点 A 也不激活。
- 更多 → Git 子页隐藏轨道栏（`bottom-composer.tsx` 的 `useTrackRailHidden`）：页内已有同样的
  "+31 −2"，胶囊还占掉一行半列表；其他页面（含"更多"的其它子页、对话页）不变。草稿态的轨道栏同样隐藏。
- 提交按钮里的图标：`GIT_ACTION_ICONS` 里是预着色元素（`foregroundMuted`），`Button` 不会给它换色，
  所以绿底上是灰的。下屏 Git 页把 commit 图标换成 `accentForeground` 的
  `GitCommitHorizontal`（`CONSOLE_GIT_ACTION_ICONS`），其余图标不动。
- 测试：`console-git-model.test.ts` 3 条新增（`resolveCommitsAhead` 的三条规则）、
  `console-git-tab.test.tsx` 2 条新增（领先 0 时推送 aria-disabled 且不弹确认；没有上游时仍可用）、
  `bottom-composer.test.tsx` 1 条新增（Git 子页无轨道栏，换到"文件"子页恢复）。合计 52 + 7 passed。

### R1-12 终端 editor：单行输入框（B）

- `dual-screen/composer/terminal-composer.tsx` 不再用上游 `Composer`（那是"文字行 + 工具行"的两行方框，
  102dp），改成 Thor 自有的一行：外框 52dp、圆角 `lg`、左右 `gutter`；左边上游 `EditingTextInput`
  （不受控，等宽字体、`multiline={false}`、一行、超出横向滚动）；右边 40dp 回车圆，框内垂直居中，
  空行时 `opacity[50]` 且不响应；直通开着时 18dp `Gamepad2` 在文字前面。
- 行为对齐原来：`X` / 输入区的 A 仍经 `bottomSurfaceFocus.register` 聚焦这一行；粘滞 Ctrl + 下一个键
  仍变成 chord（并把这一个字符从行里撤回）；回车 / 回车圆把整行加 `\r` 交给终端并清空；键区
  （2×36dp + 6dp）和"键区到输入框 8dp"不变。
- 去掉随之无用的输入：`TerminalComposer` 的 `session` / `compact` / `surfaceHeight`（只有上游 composer
  用），`bottom-composer.tsx` 的调用点跟着改。上游 `Composer` 只在终端模式用到的 `textSource`/
  `textReplacement` 逻辑随之删除。
- 测试：`terminal-composer.test.tsx` 7 passed（编辑器桩改为驱动新的 `EditingTextInput`：直通标记、
  ctrl chord 撤回、回车圆提交、只走 keys/text 的 seam）；`bottom-composer-terminal.test.tsx` 2 passed、
  `bottom-composer.test.tsx` 7 passed。`test-stubs/lucide-react-native.ts` 补 `Gamepad2`（此前从未在
  测试里被渲染）。

### R1-17 上屏草稿：身份和草稿目标一致（B + C）

- **原因**（卡片要求写进报告）：三处读的是**两个不同字段**。标签"新建 Agent @ 项目/分支"来自
  `panels/draft-panel-descriptor.ts` 的 `formatDraftWorkspaceIdentity`，用的是
  `${projectNameForWorkspace}/${workspace.name}`；`workspace.name` 是工作区的**显示名**——创建时的分支名，
  或者有人改过的标题（`resolveWorkspaceName = title ?? displayName`）。镜像第二行（
  `dual-screen/top/draft-mirror.tsx`）和右上角身份（`workspace-identity.tsx`）用的是
  `workspace.gitRuntime.currentBranch`，即**当前 checkout**。工作区目录里换过分支（或 `name` 是旧值）时，
  两处就会像 13b 那样一个写 `feature/…`、一个写 `main`。
- 改法：`hooks/sidebar-workspaces-view-model.ts` 新增 `workspaceBranchLabel(workspace)`——有 checkout 用
  checkout，没有 git 数据时回退到 `name`（非 git 工作区、或还没拿到第一份状态）。标签的 `@` 后面、
  镜像第二行、右上角身份三处都从它取分支，从此只有一个来源；标签仍用 `项目/分支`，镜像和身份仍用
  `项目 · 分支`。
- 测试：`draft-mirror.test.tsx` 新增 2 条（checkout 变化时镜像跟着变、不再显示工作区旧名；没有 checkout
  时回退到 `name`），原来的 workspace mock 改成走真实的 `workspaceBranchLabel`；
  `agent-panel-descriptor.test.tsx` 新增 1 条（有 `gitRuntime.currentBranch` 时标签用 checkout，
  不是 `name`）。`src/dual-screen/top/` + `agent-panel-descriptor.test.tsx` 37 passed。

### R1-18 英文残留（C）

- `i18n/resources/zh-CN.ts` 只改这几个键：
  - `composer.attachments.addFile`：`Upload file` → `上传文件`（附件 sheet 最后一行）。
  - `workspace.header.actions.workspaceActions`：`Workspace 操作` → `工作区操作`（命令面板分组标题；
    同一个键的 `workspaceActionsUnhealthy` 一起改成 `工作区操作，有服务异常`）。
  - `workspace.git.actions.toasts.failedCommit/failedPull/failedPush`：`Commit/Pull/Push 失败` →
    `提交失败 / 拉取失败 / 推送失败`。
- 其他语言（en/es/ar…）和上游已有中文的键都没动。
- 测试：`i18n/resources.test.ts` + `command-center/workspace-contributions.test.ts` 55 passed（键齐平/分组
  文案没有回归）。

## 2. 偏离卡片的地方和理由

1. **R1-05 的下屏信号不是"宿主名不是默认值"，而是"宿主名等于下屏那个常量"。** 卡片说用 F-04 的同一信号，
   但上屏 `screens/workspace/workspace-screen.tsx` 在原生上也会给自己的面板设一个**非默认**宿主名
   （`WORKSPACE_FLOATING_PANEL_PORTAL_HOST_PREFIX:server:workspace`）。按"非默认"判断，上屏面板里的下拉菜单
   也会被改成 sheet，直接违反"上屏和单屏不变"。所以常量提到上游的 `floating-panel-portal.tsx`，
   下屏 provider 和菜单判断引用同一个字符串（上游因此不需要 import `@/dual-screen`）。
   F-04 的 tooltip 判断仍是"非默认"，本轮没有改它（不在我的卡里）——**上屏 workspace 面板里的 tooltip
   会被当成下屏画进自己的 portal host，这一点需要负责人确认**。
2. **R1-11 的推送禁用只在下屏做。** 卡片要求"下屏按钮以领先数 > 0 为准"，policy 的 `disabled` 语义
   （可用但点一下告诉你为什么不能推）保留给上屏和桌面，这样一处规则变化不会影响上游的两处调用方。
3. **R1-11 隐藏的是整条轨道栏，而不只是改动统计胶囊。** 卡片说"胶囊不显示、轨道栏高度回到 0"；胶囊由
   上游 `AgentTracks`/`ComposerTrackBar` 渲染，无法只挑一个胶囊，所以 Git 子页整条轨道栏不渲染
   （也就是发送反馈胶囊在 Git 子页也不显示）。
4. **R1-12 去掉了 `TerminalComposer` 的 `session`/`compact`/`surfaceHeight`。** 这三个只有上游 composer 用；
   单行编辑器不需要，留着就是死参数。代价：终端不再有上游 composer 的"全屏"入口和输入区宽度联动——
   上一轮的真机截图里终端 editor 没有全屏按钮，这个入口本来就不在下屏出现。
   同时 `bottom-composer-terminal.test.tsx` 里"布局变化不发任何东西"的一条断言被改成"seam 只有 keys/text"，
   因为组件不再接布局尺寸（原断言在新结构下不可能失败，留着就是假测试）。
5. **R1-17 的第三处改动落在上游 `hooks/sidebar-workspaces-view-model.ts`**（卡片允许 B，或身份插槽为 C）。
   分支规则只能有一份，而 `panels/draft-panel-descriptor.ts` 是上游文件、不能 import `@/dual-screen`；
   放到上游的视图模型模块里（`projectNameForWorkspace` 旁边）是唯一不重复也不越界的位置。

## 3. 跨会话依赖与需要裁决的事

- **R1-12 的"输入框到屏幕底 8dp"和"键区上沿 y ≥ 734px"依赖 R1-07（`r1-composer`）。** 输入框下面的
  间距来自 `composer/dock/index.tsx` 的 `paddingBottom: spacing[4]`（16dp，上游文件，R1-07 改成 8dp）。
  本分支单独看：键区 78 + 8 + 输入框 52 = 138dp，加 dock 16dp = 154dp，键区上沿约 y≈725px（差 9px）；
  合入 R1-07 后是 146dp / 约 743px，两条都满足。我没有为了过验收去动上游 dock（会和 R1-07 打架）。
- **R1-18 没有改的命令面板/侧栏残留（不在这张卡里，留给裁决）**：
  `sidebar.actions.menu` 仍是 `Workspace 操作`（命令面板分组现在叫"工作区操作"，同一个词两种写法）；
  `workspace.git.actions.toasts.failedPullAndPush` 仍是 `Pull 并 push 失败`；
  `attachments.dropFilesHere` 仍是 `Drop files here`；`composer.input.terminalAccessibilityLabel` 仍是
  `Terminal prompt`（中文包里）。

## 4. 要靠真机截图确认的验收项

- **R1-05**：新增 `06b-files-menu-bottom.png`（下屏文件页 ⋯ 弹出下屏 sheet，**同一时刻**上屏无遮罩）、
  `03b-status-row-menu-bottom.png`、`02c-projects-row-menu-bottom.png`。sheet 的高度和底部安全区只能看截图。
- **R1-11**：重拍 07 —— 无领先提交时推送半透明；按钮行下面直接是输入框（没有 "+31 −2" 胶囊）；
  提交按钮里的图标是白色。改动的列表因此多出约 40dp。
- **R1-12**：重拍 20、20b —— 键区上沿 y ≥ 734px（**依赖 R1-07，见第 3 节**；本分支单独量约 725px）、
  输入框只有一行高、回车圆在框内右侧居中、文字横向滚动、直通时手柄图标在文字前。
- **R1-17**：在 `feature/*` 工作区开草稿拍 `13c-draft-feature-workspace-top.png` —— 标签、镜像第二行、
  右上角三处的分支相同；重拍 13-top（停在草稿页，不打开命令面板）。
- **R1-18**：重拍 19（sheet 最后一行"上传文件"）；新增 `29-command-center-top.png`（分组标题"工作区操作"）。
