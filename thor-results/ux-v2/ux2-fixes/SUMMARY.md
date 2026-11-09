# UX-v2 会话 2：F-01、F-04、F-05

分支 `ux2-fixes`，基线 `origin/ux-v2`（`3ee1b88e1`），worktree `.thor-tmp/ux2-fixes`。三张卡按顺序做完，一张卡一个提交：

| 提交        | 卡   |
| ----------- | ---- |
| `f651d260e` | F-01 |
| `132a0f206` | F-04 |
| `9118f4185` | F-05 |

本机没有设备、没有编包（按本波约定），所以下面标"需真机"的验收项一条都没有真跑，只写代码证据和测试证据。

## F-01 草稿态输入框完整可见

**根因**（与卡片一致）：`bottom-composer.tsx` 往下屏 `PaneContextValue` 里塞 `openImportSheet: noop`，`composer/draft/workspace-tab.tsx` 的 `resolveImportPillPress` 看到函数就渲染"导入会话"胶囊——多占一行，把输入框推出屏幕，而且按了没反应。

**改法**：把 `PaneContextValue.openImportSheet` 改成可选，下屏传 `undefined`，胶囊不再渲染。`workspace-pane-content.tsx` 按同一文件里 `openTargetToSide` 已有的写法处理可空（`useStableEvent(x ?? noop)` + 值本身仍是 `undefined`）。没有改 `resolveImportPillPress`，上屏/单屏行为不变。

**改了哪些文件**

- `packages/app/src/dual-screen/composer/bottom-composer.tsx`：`openImportSheet: noop` → `undefined`（B，带 `THOR(ux-v2 F-01)`）。
- `packages/app/src/panels/pane-context.tsx`：字段改可选（C，纯类型）。
- `packages/app/src/screens/workspace/workspace-pane-content.tsx`：可空透传（C，照 `openTargetToSide` 的写法）。
- `packages/app/src/dual-screen/composer/bottom-composer.test.tsx`：mock 的 `DraftComposerSection` 读 `usePaneContext()` 并把"有没有导入入口"写进 `data-import-sheet`；断言下屏草稿态是 `no`。

**测试**：`npx vitest run src/dual-screen/composer/bottom-composer.test.tsx --bail=1` → 5 通过；同一改动波及的 `src/screens/workspace/workspace-pane-content.test.tsx` → 4 通过。`npm run typecheck`（全 workspace）通过，`oxlint`/`oxfmt --check` 干净。

**需真机**：截图 13 的三条验收（输入框完整可见、下沿距屏幕底边 ≤ 12dp、没有"导入会话"胶囊）。代码层面只能保证那一行不再渲染（行高 ≈ 胶囊高度 + 行距）。

## F-04 上下文浮层画在下屏

**根因**：`Tooltip` 在原生上用 RN `Modal`（`tooltip.tsx` 原 `return <Modal …>`），下屏打开的 `Modal` 画在 Activity 所在的上屏。

**改法**：`TooltipContent` 用一个信号判断"这棵树在哪块屏"——`useFloatingPanelPortalHostName()` 不等于默认 host（下屏 root 在 `bottom-screen-providers.tsx` 里换成了 `BOTTOM_PORTAL_HOST`）。命中时不用 `Modal`，改用 `@gorhom/portal` 的 `Portal hostName={…}` 画进下屏自己的 portal host，锚点算法照 `hover-card.tsx`：`measureFloatingPanelPortalHost` 取下屏 rect，坐标换成相对下屏；上沿在触发点上方、间距取调用方的 `offset`（上下文圈传 8）；最宽 280dp；左右越界时收到距边 12dp。其余 root（上屏、单屏、web）走的还是原来的分支，一行未动。

**改了哪些文件**

- `packages/app/src/components/ui/tooltip.tsx`（C，`THOR(ux-v2 F-04)`）：新增 `BOTTOM_TOOLTIP_EDGE_PADDING`/`BOTTOM_TOOLTIP_MAX_WIDTH`、`computeBottomTooltipFrame()`（纯函数，把 window 坐标换成下屏坐标并做 12dp 收边）、下屏 portal 分支与 dismiss 层；`maxWidth` 在下屏夹到 280。
- `packages/app/src/components/ui/tooltip.bottom-surface.test.tsx`（新）：4 项。纯函数两项（触发点在下方时浮层在上方且不越界、贴左边时收到 12dp）；组件两项——下屏 host 下**没有** native Modal、浮层框在 `{top:252,left:72}` 且 `maxWidth=280`，换成默认 host 后**有** Modal（这一项同时是反向对照）。

**测试**：上面 4 项通过；原有 `src/components/ui/tooltip.test.tsx` 2 项通过；`context-window-meter.utils.test.ts`、`screens/workspace/scripts/workspace-scripts-button.test.tsx` 通过。

**需真机**：截图 18（浮层在下屏输入区上方、上屏截图里没有浮层）。另外"上下文圈的浮层跟着键盘上移"本卡没做（卡片没要求），如果真机上点完圆圈键盘还开着发现位置对不上，需要再补一版按键盘位移重测。

## F-05 附件"+"：选了卡片第 3 条（下屏隐藏"+"）

**查到的结论（这部分要请设计看）**

1. 下屏的 `overlayCompactLayout` 被 `surface-compact.ts` 固定成 `true`，所以附件菜单**已经是** sheet 表达（`MenuRoot compactMode="sheet"`），不是卡片猜的"走了 Modal 被画到上屏"。
2. 按下"+"**确实**打开了菜单：`useMenuState` 的 `useDismissKeyboardOnOpen(isOpen)` 会把键盘收掉，走查记录里"按下后正文区多出一个滚动到底部的箭头"就是这个后果（键盘收起 → 正文区变高）。也就是说按下去有事件、有状态变化，只是那张 sheet 在**下屏这个 RN root 里没有画出来**。
3. 同一块下屏里，别的 sheet 是画得出来的：模型 / 思考的 `AdaptiveModalSheet`（截图 17）、下屏确认框（P2-07 的 `BottomConfirmDialogHost`）。差别在 `MenuSheetSurface` 这一条路：它用 `enableDynamicSizing` + `BottomSheetScrollView` 呈现，而 `AdaptiveModalSheet` 用固定 `snapPoints` + `enableDynamicSizing={false}`。
4. 没有一个下屏菜单 sheet 被真机验证过：P2-07 的验收清单里"点'+'：附件菜单在下屏弹 sheet"这一条至今是未勾状态；走查 47 张截图里也没有任何下屏菜单截图。

我没有设备、也不允许碰设备，所以第 3 条只能算"最可疑的具体差异"，不是已证实的根因。按卡片第 3 条兜底：**下屏不出现"+"**（不允许"点了没反应"）。

**改法**：`composer/input/input.tsx` 里"+"的可见性改由新纯函数 `resolveShowsAttachButton({ showAttachments, isBottomSurface })` 决定（`showAttachments && !isBottomSurface`），并把这个值同时喂给 `resolveComposerLeadingEdge({ showsAttach })`——上游本来就有"工具行第一个控件不是附件"的分支，所以附件隐藏后模型/思考胶囊成为行首，其 ink 靠 `toolbarContentSlot` 的负外边距仍然落在文字列的轨上，不需要在下屏硬写偏移量。`isBottomSurface` 由 `composer/index.tsx`（本来就有这个值）透传给 `MessageInput`。

**改了哪些文件**

- `packages/app/src/composer/input/bottom-attachments.ts`（新）：`resolveShowsAttachButton` + 为什么隐藏的说明。放在独立模块而不是 `input.tsx`，是为了能在 node 环境下单测（`input.tsx` 一 import 就会拉起 RN/unistyles）。
- `packages/app/src/composer/input/bottom-attachments.test.ts`（新）：3 项（下屏隐藏、上屏/单屏保留、终端这类没有附件的模式本来就不显示）。
- `packages/app/src/composer/input/input.tsx`（C，`THOR(ux-v2 F-05)`）：新增可选 `isBottomSurface`、用纯函数算可见性、`showsAttach` 改用它。
- `packages/app/src/composer/index.tsx`（C）：把 `isBottomSurface` 传给 `MessageInput`。
- `packages/app/src/dual-screen/composer/assembly.test.tsx`：新增一项，真实渲染下屏 composer（真 agent、真 `MessageInput`，占位文字是"回复 Attach"证明不是只读替身），断言 `[data-testid="message-input-attach-button"]` 不存在。**反向验证过**：把 `isBottomSurface` 改回 `false` 这一项就失败。

**测试**：`src/composer/input/bottom-attachments.test.ts` 3 项、`src/dual-screen/composer/assembly.test.tsx` 9 项，全部通过。

**需真机**：截图 19 的验收（"+"不存在、工具行其余控件左移后首个控件的 ink 仍对齐文字列左沿）。ink 对齐是按上游 `toolbar-rails` 的几何推出来的，没有截图证据。

**留给下一波 / 需要裁决的两件事**

- 想真正把"+"还回来，建议先用一次真机确认第 3 条：把 `MenuSheetSurface` 的呈现临时改成固定 `snapPoints`（或换成一个 `AdaptiveModalSheet` 里列 `attachmentMenuItems`），看它在不在下屏出现。这是"下屏能不能开菜单 sheet"的唯一未解问题，也是 **S-05（文件页页头"⋯"菜单）和 S-06（Git 页）** 的前提——它们的验收里都写着"菜单出现在下屏"，而它们用的正是同一条 `MenuSheetSurface`。如果这条不解决，那两张卡做完还会是"点了没反应"。
- 如果裁决"下屏必须有附件入口"，可行做法是把附件项挪成下屏的一个 `AdaptiveModalSheet`（模型 sheet 已证明能画在下屏），代价是 `input.tsx` 里多一条分支和一个新的下屏 sheet 组件。

## 没做的、和卡片有出入的地方

- F-01、F-04、F-05 的验收全部靠真机截图判断，本机只做了 typecheck + 定点 vitest + lint/format，没有编包、没有碰设备。
- 卡片说 F-05 类别 B，实际动了两个上游文件（`composer/input/input.tsx`、`composer/index.tsx`），都是夹在一行判断上、带 `THOR(ux-v2 F-05)` 标记、只在 `isBottomSurface` 时生效。
- F-04 的 `Tooltip` 分支判断用的是"portal host 名不是默认值"，不是 `isBottomSurface` prop：`Tooltip` 被上游大量复用，加 prop 要改所有调用点；host 名是这块屏自己的 provider 给的信号，卡片允许（"或从下屏 provider 读到的同等信号"），`hover-card.tsx` 已经是这个写法。
- F-04 在下屏把 `maxWidth` 夹到 280（卡片要求）。上下文圈的用量浮层原本请求 300dp（`USAGE_POPOVER_WIDTH`），所以下屏会比上屏窄 20dp。
- 尺寸常量没有内联写占位：这三张卡的改动里没有需要尺寸常量的地方（"+"隐藏用的是上游既有几何，浮层用的是 8/12/280 三个卡片给定值），所以没有 `TODO` 留给 T-01 的常量。

## 测试与命令记录

每条命令都在 `packages/app` 下跑（除 `npm run typecheck` 在仓库根）：

| 命令                                                                                                                                        | 结果                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `npm run typecheck`（根，含全 workspace；三次提交的 pre-commit 各跑一遍）                                                                   | 通过                          |
| `npx vitest run src/dual-screen/composer/bottom-composer.test.tsx --bail=1`                                                                 | 5 通过                        |
| `npx vitest run src/screens/workspace/workspace-pane-content.test.tsx --bail=1`                                                             | 4 通过                        |
| `npx vitest run src/components/ui/tooltip.bottom-surface.test.tsx --bail=1`                                                                 | 4 通过                        |
| `npx vitest run src/components/ui/tooltip.test.tsx --bail=1`                                                                                | 2 通过                        |
| `npx vitest run src/components/context-window-meter.utils.test.ts src/screens/workspace/scripts/workspace-scripts-button.test.tsx --bail=1` | 10 通过                       |
| `npx vitest run src/composer/input/bottom-attachments.test.ts src/dual-screen/composer/assembly.test.tsx --bail=1`                          | 12 通过                       |
| `npx oxlint <改过的文件>`、`npx oxfmt --check <改过的文件>`                                                                                 | 0 warning / 0 error，格式干净 |
| `git diff --check`                                                                                                                          | 干净                          |

没跑全量测试，没跑 e2e / maestro。
