# UX-v2 第二轮：R2-07、R2-08、R2-09

分支 `r2-misc`，基线 `origin/ux-v2`（`bcd453e95`）。三张卡各一个提交，另加本文件的提交：

| 卡片                     | 提交        |
| ------------------------ | ----------- |
| R2-07 状态页行标题可辨认 | `aec6b4fe6` |
| R2-08 标签截断与 × 压字  | `bdd0ae846` |
| R2-09 标为已读/未读翻译  | `c7d87825a` |

没有编包、没有碰设备、没有重启 daemon、没有改 daemon 配置、没有跑 onboarding。所有验收截图
（第 2 节）**都没有在真机上拍过**，由真机会话统一重拍。

## 0. 检查与证据

- `npm run typecheck`（仓库根，全部 workspace，即 pre-commit 钩子跑的那条）：三个提交各自提交时通过。
- `npx oxfmt`、`npx oxlint`（每张卡改过的文件）：正确格式，0 warnings、0 errors。
- `git diff --check`：干净。
- 跑过的测试（`npx vitest run <file> --bail=1`，全部通过）：
  - `src/dual-screen/console/tabs/status-tab.test.tsx`：14 条。
  - `src/screens/workspace/workspace-tab-layout.test.ts`：31 条。
  - `src/i18n/resources.test.ts`：40 条。
- **没跑**：`*.browser.test.*`（E2E 不在本卡范围）；`src/screens/workspace` 下其他用例没有逐个跑（只跑了改动文件对应的那个）。

## 1. 逐卡说明

### R2-07 状态页行标题改用项目名（`aec6b4fe6`）

- 行标题从 `resolveSidebarWorkspacePrimaryLabel()`（默认取分支名，主工作区都是 `main`）改成 `workspace.projectName`。
- 次行改为 `[主机名] · 分支 · 相对时间`；分支取 `workspace.currentBranch ?? workspace.name`，和同目录
  `console-workspaces-tab.tsx` 的写法一致。分支和标题相同时去掉（保留 R1-14 的去重规则），主机仍只在
  连了 2 台以上时出现。
- 行首身份色块、分组标题、焦点、选中态都没动。
- 改的文件：`packages/app/src/dual-screen/console/tabs/status-tab.tsx`（+ 测试）。
- 测试：新增"标题=项目、次行=分支 · 时间"和"同一项目两个工作区靠分支区分"两条；原来断言"次行含项目名"
  和"两个主机行是 `home · PaseoCore`"的两条按新规则改写。

**偏离**：卡片说"次文字 = 分支 · 相对时间"，所以用户给工作区起的自定义标题（`workspace.title`）在状态页
不再出现——行标题是项目名、次行是分支。如果希望自定义标题优先于分支，需要在 `resolveSidebarWorkspacePrimaryLabel`
和"分支"之间再定一次优先级，这属于设计决定，没擅自加。

### R2-08 标签截断加省略、× 不压字（`bdd0ae846`）

先确认了上游单屏的样子：`tabTrailingOverlay`（48dp 绝对定位，内含渐隐 + 18dp 关闭按钮）和
`TAB_CLOSE_BUTTON_RESERVED_WIDTH = 0` 都是上游 `ab274d635` 的代码，Thor 没改过；round1 的 `23` 里
同样是"文字渐隐到 × 下面、没有省略号"。U-02 之后变化的是选中底色（`surface3`）和选中标签可以到 280dp，
渐隐色本身是跟 `chipBackdrop` 一致的。

选了卡片给的第一个选项（省略号），只在双屏生效：

- 标签盒右内边距 = 关闭按钮的 `right: 4` + 18 + 4dp 间隙 = 26dp，标题在自己的盒子里截断，省略号落在
  × 左边，中间至少 4dp 空隙（× 图标实际空隙约 7dp）。
- 渐隐宽度同时收到关闭按钮那一块（22dp），否则 48dp 的实心渐隐会把省略号盖掉——这正是"看不出省略号"的原因。
- `trailing-action-scrim.tsx`：solid stop 夹到 100%，宽度小于固定渐隐长度时不再请求越界的 offset。
- 把"是否画关闭控件"从组件里抽成 `shouldShowTabCloseControl()`（`workspace-tab-layout.ts`）：原样搬移，
  行为不变；不抽的话 `TabChip` 的 lint 复杂度会从 20 涨到 21（上限 20），被 `oxlint` 拦下。
- 改的文件：`screens/workspace/workspace-desktop-tabs-row.tsx`、`components/ui/trailing-action-scrim.tsx`、
  `screens/workspace/workspace-tab-layout.ts`（+ 测试）。
- 测试：`shouldShowTabCloseControl` 三条（native 常显、web 悬停/关闭中显示、没有关闭按钮时不显示）。

**偏离**：单屏（含桌面宽屏）完全保持 U-02 之前的样子，只有 `isDualActive` 时才预留和收窄渐隐——这是
cards.md 第 0 节对 C 类改动的要求（只在双屏生效）。卡片里"双屏只保持一致，不另造样式"我理解为
"不要新造一套标签样式"，省略号是卡片明确允许的两个做法之一。

**未验证**：省略号是在 RN `Text numberOfLines={1} ellipsizeMode="tail"` 上生效的，没有真机截图，靠 `23`、`13c`
重拍确认。

### R2-09 "Mark as read / unread" 中文化（`c7d87825a`）

- `sidebar-workspace-menu.tsx` 里两处硬编码英文换成 `t("sidebar.workspace.actions.markAsRead")` /
  `t("sidebar.workspace.actions.markAsUnread")`，键放在同文件已有的 `sidebar.workspace.actions.*` 命名下。
- 英文原文不变（`Mark as read` / `Mark as unread`），中文 `标为已读` / `标为未读`。
- 类型 `TranslationResources` 要求 9 个语言键齐全，`resources.test.ts` 也断言键同步，所以同时给
  ar / es / fr / ja / ko / pt-BR / ru 补了译文（内容按各语言常规 UI 用语，没有上游参考）。
- 测试：`resources.test.ts` 的 Batch 4C 用例里加了中英四个断言。

## 2. 要靠真机截图确认的

- **R2-07**：重拍 `03`（状态页）——三行标题是项目名（`beacon-api / ledger-core / harbor-web`），次行是
  `main · 2 分钟前` 这样的格式，没有一行标题与次行重复。
- **R2-08**：重拍 `23`、`13c`——长标题末尾有 `…`，× 和文字之间有可见空隙，选中标签和未选中标签都一样；
  顺带确认单屏模式下标签外观没变（本次只有双屏走新分支）。
- **R2-09**：重拍 `03b`（下屏 ⋮ 菜单）——条目是"标为已读"。

## 3. 环境备注

worktree 里除根 `node_modules` 外，`packages/*/node_modules` 也要各自指向主工作区的同名目录，否则根
`npm run typecheck` 会因同一包的两套类型（`commander` 的 7 与 12）报错，与本分支改动无关。这些 junction
不入库。
