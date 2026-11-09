# ux2-top（会话 4）：U-01、U-02、U-03

分支 `ux2-top`，基线 `origin/ux-v2`（`3ee1b88e1`）。三个提交，每张卡一个：

| 提交        | 卡   |
| ----------- | ---- |
| `c20b5ec8b` | U-01 |
| `c1726645c` | U-02 |
| `c6bfffd10` | U-03 |

## U-01 上屏终端：去掉重复的键栏

类别 C。`components/terminal-pane.tsx`、`terminal/runtime/terminal-virtual-keyboard.ts`。

- `shouldShowTerminalVirtualKeyBar` 新增必填参数 `dualActive`；为真时返回 false。参数做成必填，避免调用点漏传后悄悄保留键栏（只有 `terminal-pane.tsx` 和它自己的测试调用它）。
- `terminal-pane.tsx` 用 `useIsThorDualActive()` 取值；双屏下 `FileDropZone`（终端内容区）加 `paddingHorizontal: spacing[2]`（8dp），单屏不加。
- 测试：`terminal-virtual-keyboard.test.ts` 原有断言补 `dualActive: false`，新增一条断言双屏下三种平台组合都返回 false。

验收里"上屏底部没有键栏""第一列字符距屏幕左边约 18px"（8dp）需要真机截图确认，代码侧只到"双屏下不渲染键栏 + 内容区 8dp 内边距"。

## U-02 上屏标签条：选中态和宽度

类别 C。`styles/surface-backdrop.ts`、`components/ui/trailing-action-scrim.tsx`、`components/status-icon.tsx`、`components/status-ring/frame.tsx`、`screens/workspace/workspace-tab-chip-backdrop.ts`、`screens/workspace/workspace-tab-layout.ts`、`screens/workspace/workspace-desktop-tabs-row.tsx`。

- `resolveWorkspaceTabChipBackdrop` 新增可选 `isDualActive`，为真且 `rail === "surface"` 时选中标签返回 `surface3`（原来 `surface2`）。未选中仍是 `surface1`/透明，文字仍是 `foregroundMuted`；选中文字 `foreground` 沿用上游 `tabLabelActive`。
- `surface3` 原先不在 `SurfaceBackdrop` 联合类型里，加进去后必须补齐三处按 token 查表的映射（`TrailingActionScrim` 的渐变底色、`StatusIcon` 状态点的挖底色、`StatusRing` 环的挖底色）。这三处都只是多一个键，已有取值的行为不变。挖底色必须跟着标签一起变，否则悬停时的关闭按钮渐隐和运行中的状态环会在新底色上留下一块浅色。
- 宽度：`WorkspaceTabLayoutMetrics` 新增可选 `activeTabMaxWidth` / `activeTabIndex`，`computeWorkspaceTabLayout` 按索引取上限（选中 280、其余 160、最小 64 不变），收缩逻辑不变。两个字段缺省时行为与改动前完全一致，所以单屏、桌面和侧边栏轨道不受影响。行组件里 `TAB_ACTIVE_MAX_WIDTH = 280`，只在 `useIsThorDualActive()` 为真时传入。
- 宽度直接作为 style 值下发，没有动画。
- 行组件把 `isDualActive` 一路传给 `ResolvedDesktopTabChip` → `TabChip` → `resolveWorkspaceTabChipBackdrop`。

测试：`workspace-tab-layout.test.ts` 新增两条——只有选中的 chip 能长到 280（含空间不足时按比例收缩后的期望值 `[131, 214, 131]`），以及不传 `activeTabMaxWidth` 时全部保持 160；另新增两条 backdrop 断言（双屏选中 `surface3`、侧边栏轨道和悬停不变）。

## U-03 上屏工作区身份

类别 C + B。新文件 `dual-screen/top/workspace-identity.tsx`、`dual-screen/top/workspace-identity-model.ts`（+ 单测）、`dual-overlays.ts`、`screens/workspace/workspace-desktop-tabs-row.tsx`。

- `ThorTopWorkspaceIdentity`：`useWorkspaceFields(serverId, workspaceId, …)` 读 `{项目名, currentBranch}`（deep 相等，L2/R2 切工作区立即跟着变）。渲染"项目名 · 分支"：`fontSize.sm`、`foregroundMuted`、容器 `maxWidth: 240`。项目名 `flexShrink: 1` + `ellipsizeMode="middle"`（中间省略两端可读），分支 `flexShrink: 0`（完整保留）。`HEAD`/空分支视为没有分支，只显示项目名；两者都没有时不渲染，不留空位。
- 尾部插槽：`workspace-desktop-tabs-row.tsx` 在行内最后一个位置渲染一个 `View`（不跟 `ScrollView` 一起滚动，距右 `spacing[4]`=16dp，`alignSelf: "stretch"` 垂直居中），并用 `onLayout` 量出的宽度加进 `layoutMetrics.actionsReservedWidth`，标签区因此在它左边结束、沿用上游溢出渐隐。
- 上游对 `@/dual-screen` 的静态 import 依旧是 0：组件经 `dual-overlays.ts` 的 `ThorTopWorkspaceIdentity` 导出（`THOR_DUAL_ENABLED` 为假时是 `null`，类型来自 `typeof import(…)` 会被擦除），和该文件已有的 `useTopTabFlash` 同一形状。开关条件收在 `resolveTopWorkspaceIdentitySlot` 里：双屏 active 且非 Explorer 轨道才渲染，所以双屏构建在单屏布局下与上游标签条完全一致。
- 测试：`workspace-identity-model.test.ts` 四条（项目+分支的拼接、`HEAD`/空白分支被丢弃、只有分支时只显示分支、都为空时不渲染）；`dual-overlays.test.ts` 补断言——开关关闭时该导出是 `null`（普通构建渲染不出插槽），开关打开时指向被 mock 的模块（新加的 require 分支被覆盖）。

## 验证

在 `.thor-tmp/ux2-top` 内执行，`node_modules` 为指向主工作区的 junction：

- `npx tsgo --noEmit`（`packages/app`）：每张卡改动后各跑一次，最后一次无输出（通过）；提交时 lefthook 的 `npm run typecheck`（全 workspace）也通过。
- `npx oxlint <改动文件>`、`npx oxfmt <改动文件>`：0 warning / 0 error。
- `git diff --check`：无问题。
- `npx vitest run`（在 `packages/app` 下用 app 的 vitest 配置）：
  - `src/terminal/runtime/terminal-virtual-keyboard.test.ts` 8 passed
  - `src/screens/workspace/workspace-tab-layout.test.ts` 28 passed
  - `src/dual-screen/top/workspace-identity-model.test.ts` 4 passed
  - `src/dual-overlays.test.ts` 3 passed
  - `src/screens/workspace/workspace-tab-trailing-accessory.test.tsx` 通过
  - 回归抽查：`src/dual-top-clean.test.ts`、`src/dual-screen/bottom-screen-overlays.test.tsx`、`src/components/terminal-pane-focus-claim.test.ts`、`src/screens/workspace/workspace-tab-layout.test.ts` 全通过。
  - 未跑全量测试（按规范）。

注意：从仓库根目录用根 `vitest.config.ts` 跑 `workspace-tab-layout.test.ts` 会在**改动前就失败**（`SyntaxError: Unexpected token 'typeof'`，基线 `origin/ux-v2` 同样失败），与本分支无关；改在 `packages/app` 下用 app 的配置跑，全通过。

## 需要真机截图确认的验收项

这一波不编包、不碰设备，以下都只完成了代码侧，**未验证**：

- U-01：截图 22 上屏底部无 `Esc Tab Ctrl …`；终端区一直到屏底；第一列字符距左边约 18px。
- U-02：截图 23 选中标签灰底（`#e4e4e7` 对白底）一眼可见；选中标签露出的标题比其它标签长。
- U-03：截图 01 / 23 上屏标签条右端出现"ledger-core · main"；按 R2 后补拍 `23b-top-workspace-switched-top.png` 变成另一个项目；长项目名时中间省略、分支完整。

## 偏离卡片的地方

1. **U-03 的插槽位置**：卡片写"给 `workspace-desktop-tabs-row.tsx` 加一个尾部插槽"，我按这个做了（尾部一个 `View` 插槽），但插槽内容不是由调用方传入，而是行组件自己经 `dual-overlays` 桥取值。原因：`WorkspaceDesktopTabsRow` 有两个渲染宿主（`workspace-screen.tsx` 的单窗格分支和 `split-container.tsx` 的多窗格分支），从调用方传就要改两个上游文件，而且分屏时会漏。现在只改一个上游文件，两种宿主都生效。
2. **U-02 多改了两个上游文件**：`components/status-icon.tsx`、`components/status-ring/frame.tsx` 和 `components/ui/trailing-action-scrim.tsx` 只是给 `SurfaceBackdrop` 的新取值补映射键（各 1–2 行），不补的话状态点/运行环/关闭按钮渐隐会按旧底色挖空，在新选中底色上留下浅色块。没有别的办法绕开按 token 查表的写法。
3. **U-01 把 `dualActive` 做成必填参数**而不是可选，为了让调用点无法漏传。这张卡只有一处调用。
