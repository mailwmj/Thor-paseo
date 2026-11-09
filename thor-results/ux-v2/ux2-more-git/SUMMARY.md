# UX-v2 会话 7：`ux2-more-git`（S-04 … S-07）

分支 `ux2-more-git`，基线 `origin/ux-v2`（`3ad424440`，含第一波全部卡）。提交：

| 提交        | 卡                                                    |
| ----------- | ----------------------------------------------------- |
| `da1307bf9` | S-04                                                  |
| `09f29ab19` | S-05                                                  |
| `d636697d9` | S-06                                                  |
| `cff29f942` | S-07                                                  |
| `6abb5634d` | S-05（补：页头按钮 44dp）                             |
| `4e9215f60` | S-05（补：`file-explorer-pane` 的改动收敛成一条样式） |

在 worktree `.thor-tmp/ux2-more-git` 里做。没有编包、没有碰设备、没有重启 daemon、没有改 daemon 配置、没有跑 onboarding。下屏菜单不显示的既有问题（真机会话在修）没有动，需要菜单的地方照常调用。

## 1. 各卡做了什么

### S-04 更多：两列入口块（B）

`packages/app/src/dual-screen/console/tabs/more-tab.tsx`：

- 入口从一列行改成两列网格：`flexWrap: "wrap"`、`gap: spacing[2]`（8dp）、外边距 `gutter`、上 12dp；每块 `tileHeight` 64dp、`surface1` 底、圆角 `xl`（12）、无描边、按下 `interactionHighlight`；块内左右 12dp，20dp 图标（`iconSize.lg`，`foregroundMuted`）、间隔 12dp、名称 `fontSize.lg`。
- 顺序行优先：Git、文件 / 历史、搜索 / 计划、主机 / 设置。7 块 4 行 292dp（含上方 12dp），一屏放下。
- 打开到上屏的「搜索」「设置」右上角（距上/右各 8dp）加 14dp `ArrowUpRight`（`foregroundMuted`），带 `testID …-upper` 便于断言。
- 列宽用 `flexBasis: "45%"` + `flexGrow: 1` + `maxWidth: "49%"`：两个一行，第七块（设置）不会拉满整行，留在左列左下角。

### S-05 文件页：工具行收进页头（B + 一处 C）

- 新文件 `dual-screen/console/tabs/files-page.tsx`：`MoreFilesPage` 自己画页头（标题「文件」、返回键 `console-more-back-files`、trailing 一个 44dp「⋯」按钮），下面是服务行（`FilesServices`）和文件树。页头不再由 `more-tab` 的 `MorePage` 画（新增 `pageOwnsHeader` 判定，files/git 自己画）。
- 「⋯」打开 `DropdownMenu`（下屏 Portal，`BOTTOM_PORTAL_HOST` 由 `BottomScreenProviders` 提供）：排序方式（子菜单：名称 / 修改时间 / 大小，当前项带勾，root 行显示当前值）、新建文件、新建文件夹、显示隐藏文件（带勾）、刷新。图标沿用 Explorer 工具行的同一组字形。
- C 改动 `packages/app/src/components/file-explorer-pane.tsx`，两个带 `THOR(ux-v2)` 注释的可选参数：
  - `toolbar?: "inline" | "hidden"`（默认 `inline`）：`hidden` 时那条 43dp 工具行不占位置（`display: "none"`，只加一条样式，不重排那上百行 JSX）。
  - `onToolbarCommandsChange?`：把工具栏本来要画的命令（排序、新建文件/文件夹、隐藏文件切换、刷新、刷新中、是否有新建能力）发布给调用方。必须由 pane 发布，因为新建条目的草稿行、刷新、隐藏文件时的展开目录还原都只在它内部；页面自己重写一套会分叉。
- 新 i18n 键 `console.files.sortBy`（排序方式 / Sort by）和 `console.files.moreActions`（文件操作 / File actions），9 个语言资源都补了。

### S-06 Git 页：分支进页头、操作条挪到底部（B + 一处 C）

`dual-screen/console/console-git-tab.tsx`：

- 页头自己画：标题「Git」、返回键 `console-more-back-git`、trailing 是 32dp 分支胶囊（复用上游 `BranchSwitcher`，分支列表/加载/报错行为不变，`testID` = `console-git-branch`）。原来单独一行的分支选择（surface 自带的那行 43dp）去掉。
- 顶部三个大按钮去掉，改成内容区底部的操作条：高 `actionBarHeight` 64dp、上边 1px `border`、左右 `gutter`、按钮等宽高 `actionButtonHeight` 48dp、间距 8dp；从左到右 拉取 / 推送 / 提交（新常量 `CONSOLE_GIT_ACTION_BAR_ORDER`），提交 `default`（accent）在最右，禁用仍沿用 policy 的 `disabled`。
- 上游「全部更改 ▾ / +27 −1 / 刷新 / ⋯」那一行（surface 的对照行）不动。
- C 改动 `packages/app/src/git/diff-pane.tsx`：`ControlledChangesSurface` 新增 `hideRepositoryRow?`（默认 false，`// THOR(ux-v2)` 注释），只跳过 surface 自带的分支行，对照行照旧。上屏和单屏不传，样子不变。

### S-07 提交确认：按内容收高（B）

- `dual-screen/overlays/bottom-confirm-dialog.ts`：`confirmBottomDialog` 的入参类型改为 `BottomConfirmDialogInput extends ConfirmDialogInput`，新增可选 `bodyLines`（内容仍然是上游那套 `ConfirmDialogInput`，`message` 保留）。没有 `bodyLines` 的确认沿用原来的卡片，行为不变。
- `dual-screen/overlays/bottom-confirm-dialog-host.tsx`：
  - 有 `bodyLines` 时改用新结构：拖拽条（gorhom 自带）→ 48dp 标题行（标题 `fontSize.lg`/`medium`，右侧 44dp 关闭 ×）→ 逐行信息（`fontSize.base`、行高 24、第一行 `foreground`、其余 `foregroundMuted`）→ 64dp 操作条（上边 1px `border`，左右 `gutter`，两个等宽 48dp 按钮：「Ⓑ 取消」`secondary` /「Ⓐ 提交」`default`，字母用 T-05 的 `KeyHint`）。
  - sheet 高度不再固定 65%：由正文行数算出必需高度（`confirmSheetHeightDp`：拖拽条 24 + 标题 48 + 行 × 24 + 底 12 + 操作条 65），再按当前窗口高度换算成 snap 百分比（`confirmSheetSnapPercent`，夹在 30%–90%）。三行 = 221dp ≈ 47% → 顶边 y≈572px。
  - 有 `bodyLines` 时不传上游 `header`（否则会出现第二个标题/关闭键），关闭由标题行的 × 负责。
- `dual-screen/console/console-git-model.ts`：`buildGitConfirmInput` 现在同时返回 `message`（老契约）和 `bodyLines`；提交确认三行 = 「项目 · 分支 → 远端」「N 个文件有改动」「提交信息自动生成」，推送确认 = 「项目 · 分支 → 远端」+「N 个提交」（新键 `console.git.commitsToPush`，9 个语言资源都补了）。`commitsAhead` 取 `status.aheadOfOrigin ?? status.aheadBehind?.ahead`。

## 2. 验证

每张卡提交时 lefthook 的 pre-commit 跑了 `oxfmt --check` + `oxlint` + 全 workspace `npm run typecheck`（`tsgo --noEmit`），全绿（每个提交的输出都在终端记录里）。另外：

- `npx oxfmt --check packages/app/src/dual-screen packages/app/src/i18n/resources packages/app/src/components/file-explorer-pane.tsx` → all matched。
- `npx oxlint packages/app/src/dual-screen packages/app/src/dual-screen/console packages/app/src/i18n` → 0 warnings / 0 errors。
- `git diff --check` 每次提交前都干净。

改动/新增的测试文件（逐个跑）：

| 测试文件                                                   | 结果      |
| ---------------------------------------------------------- | --------- |
| `dual-screen/console/tabs/more-tab.test.tsx`               | 13 passed |
| `dual-screen/console/tabs/files-page.test.tsx`（新）       | 7 passed  |
| `dual-screen/console/console-git-tab.test.tsx`             | 22 passed |
| `dual-screen/console/console-git-model.test.ts`            | 25 passed |
| `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx` | 8 passed  |
| `dual-screen/overlays/bottom-confirm-dialog.test.ts`       | 5 passed  |

回归：`npx vitest run src/dual-screen/console src/dual-screen/overlays` → **32 files / 279 tests passed**；`npx vitest run src/git` → 54 files / 523 tests passed，另有 `src/git/forges/index.test.ts` 失败，原因是它用 `new URL(import.meta.url).pathname` 拼路径，Windows 上变成 `E:\E:\…`；同样的失败在**未改动的主工作区**里一样出现（已单独复现），与本次改动无关，没有改它。

新写的测试保护的是卡片的行为，不是实现细节：

- S-04：七个入口的行优先顺序；每块 64dp 且无描边；只有搜索/设置带右上角箭头。
- S-05：页面把 `toolbar: "hidden"` 和命令回调交给 pane；菜单各行分别调到排序/新建文件/新建文件夹/隐藏切换/刷新；排序当前值和带勾；没有命令时各行禁用；返回键回调。
- S-06：页头有返回键和分支胶囊（并断言传给分支切换器的 scope 与分支名）；surface 自带的分支行消失而对照行还在；操作条在文件树之后、高 64dp、从左到右 pull/push/commit、按钮 48dp；提交确认带 `bodyLines`；推送确认第二行是提交数。
- S-07：结构化卡片有标题行（无上游 header）、逐行信息、44dp 关闭、Ⓑ/Ⓐ 徽标；sheet 高度 221dp、百分比随行数变化并在 90% 处封顶；关闭键 settle false、Ⓐ settle true。

## 3. 只能靠真机截图确认的验收项

S-04（重拍 05）：7 个入口一屏全部可见、「设置」在左下角、搜索/设置右上角有小箭头、入口块没有描边。

S-05（重拍 06 + 新增 `06b-files-menu-bottom.png`）：页头下直接是文件树、页头右边有「⋯」、点开后菜单出现在**下屏**、菜单项顺序与卡片一致。

S-06（重拍 07）：页头右边是「main ▾」、页面顶部没有大按钮、输入区上方是「拉取 推送 提交」且提交绿色在最右。另外要确认分支胶囊里的字号（见第 4 节第 2 条）。

S-07（重拍 08）：sheet 顶边在 y≈570px 以下、第一行有「→ origin」、按钮带 Ⓑ / Ⓐ。推送确认的截图卡片没给编号，需要时用同一编号补拍（标题「推送」、第二行「N 个提交」）。

焦点环（S-12 的 27b：Git 页焦点在「提交」）不在本分支——S-12 还没做，Git 页的 `console-git-commit` 与本卡的操作条同一 DOM 位置，接入时不需要改位置。

## 4. 偏离卡片的地方和理由

1. **S-04 的块顺序按卡片重排，改了一条既有断言**：`more-tab.test.tsx` 原来断言一列顺序（文件、Git、主机、历史、搜索、计划、设置），现在是行优先顺序（Git、文件、历史、搜索、计划、主机、设置）。这是卡片要求的顺序，不是回归。
2. **S-06 分支胶囊的字号是上游的 `fontSize.sm`，不是卡片写的 `base`**：胶囊复用上游 `BranchSwitcher`（卡片说「现有分支切换器的触发器」），它的触发器 `ToolbarLabelSelectTrigger` 字号写死 `sm`，要 `base` 就得给上游组件加参数、并影响上屏工具行。用一个 Thor 外壳提供 32dp 高、`surface2` 底、`radius.full` 的胶囊形状，字形仍是上游的。截图时如果觉得太小，需要一张卡去给 `BranchSwitcher` 加尺寸参数。
3. **S-06 没有做「没有可推送的提交时推送禁用」的新逻辑**：按钮的 `disabled` 完全来自 git policy（`action.disabled`），policy 已经按 `aheadCount/aheadOfOrigin` 判定推送是否可用。卡片这句的意图是「按状态禁用」，沿用 policy 比在下屏再算一遍安全。
4. **S-05 改上游 `file-explorer-pane.tsx` 的方式收敛过**：第一版把整块 `PaneContentToolbar` JSX 包进一个条件、多出约 100 行纯缩进的改动，对后续同步上游不利。改成给这个容器加一条 `display: "none"` 样式后，整个文件只剩 73 行**新增**、0 行删除。代价是隐藏时工具栏子元素仍挂载（只是不参与布局），本卡没有副作用。这个 `display` 开关本身没有单测（上游这个组件没有渲染测试），被覆盖的是调用方的契约（`toolbar: "hidden"` + 命令回调）。
5. **S-05 的 44dp 页头按钮用了局部常量**：`THOR_BOTTOM` 里没有 44（`minTarget` 是 48，页头返回键用的就是它）。为了不改 T-01 的共享常量表，在 `files-page.tsx` 里留了带注释的 `HEADER_BUTTON_SIZE = 44`。如果之后要统一，应该给 `THOR_BOTTOM` 加一个 `headerButtonHeight: 44` 并由 T-01 的持有人改。
6. **S-07 的 sheet 高度是算出来的，不是真正的内容自适应**：`AdaptiveModalSheet` 的 compact 分支把 `enableDynamicSizing` 关掉了（固定 snap 点），打开它要改上游并且对所有 sheet 生效，本卡不动上游。所以由正文行数算出 dp 高度再换算成 snap 百分比；行数变化时高度跟着变，但正文换行（长仓库名）不会让它再长高，超出部分滚动。
7. **S-07 推送确认是两行**：卡片写「第三行换成『N 个提交』」，但推送确认没有「文件数」「自动生成提交信息」这两行，实际是「项目 · 分支 → 远端」+「N 个提交」。如果设计上要固定三行（例如中间放一条别的信息），需要卡片补一句。
8. **S-05 的「显示隐藏文件」用了固定文案 + 勾**：上游工具栏的同一按钮在打开时会换成「隐藏隐藏文件」（`hideHiddenFiles`），卡片要求的是「显示隐藏文件（带勾）」，所以菜单里文案固定为 `showHiddenFiles`、用 `selected` 表示当前状态。也就是说这一项**不会**像上游那样把文案反过来。
9. **表格里 `sortBy` 的 root 行带当前值**：卡片只写了「排序方式（子菜单：名称、修改时间…）」，按仓库的菜单约定（docs/menus.md：「root 行读起来就是答案」）把当前排序值挂在行尾，和侧边栏「Grouping Project ›」一致。
10. **本机环境的两件事**（不是代码问题，但会影响别人复现）：worktree 里 `packages/*/node_modules` 需要各自指向主工作区的 junction，否则 `npm run typecheck` 会在 `packages/cli` 报 commander 类型冲突（两处解析到不同副本）；`oxfmt`（不是 prettier）才是仓库的格式化工具，`npx prettier --write` 会把数组对象展开成多行且 `oxfmt` 不会折回去。

## 5. 需要别人决定的事

- 第 4 节第 2 条：分支胶囊里的分支名要不要 `fontSize.base`（现在 `sm`）。要就得给上游 `BranchSwitcher` 加一个尺寸参数。
- 第 4 节第 5 条：以后是否给 `AdaptiveModalSheet` 加「按内容收高」的可选参数（`enableDynamicSizing`），如果加，S-07 可以换成真正的内容自适应，别的小卡片也能用。
- 第 4 节第 6 条：推送确认保持两行，还是补齐成三行。
- S-12 接入 Git 页焦点时，操作条的三个按钮已经在一个独立容器里（`console-git-action-bar`），首个焦点应是「提交」（没有改动时「拉取」），可以直接按这个容器里的顺序注册。
