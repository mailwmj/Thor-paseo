# UX-v2 第一轮 会话 C：R1-06、R1-07

分支 `r1-composer`，基线 `origin/ux-v2`（`b62a40666`），worktree `.thor-tmp/r1-composer`。两张卡按顺序做完，一张卡一个提交：

| 提交        | 卡                           |
| ----------- | ---------------------------- |
| `a9b9e112c` | R1-06                        |
| `2dd80d508` | R1-07                        |
| `69787b36f` | R1-06 补：门控到只在下屏生效 |

按本波约定没有编包、没有碰设备，所以下面标"需真机"的验收项一条都没有真跑，只有代码证据和测试证据。

## R1-06 "没有回复对象"时发送圆禁用

**根因**：下屏空输入区（`bottom-composer.tsx` 的 `EmptyDock`）用只读 composer 显示"没有回复对象"，而这句话是作为 composer 的 `value`（`textSource`）传进去的。于是 `hasLiveText = true`，`primaryActionKind` 解析成 `send`，`resolvePresentationSendDisabled` 只看 `disabled`/`standsIn`，返回 `false`——发送圆画成实心绿、`disabled` 属性也没打开。颜色问题是同一个只读态：`styles.readOnlyText` 用 `foregroundMuted`，可编辑态占位用的是 `surface4`。

**改法**

1. `resolvePresentationSendDisabled` 与 `hasSendableComposerContent` 从 `composer/input/input.tsx` 移到 `composer/input/state.ts`（纯函数、可单测），新增 `readOnly` 入参：只读 composer 一律不显示可按的圆，样式走同一个按钮已有的 `styles.buttonDisabled`（`opacity: 0.5`），`disabled` 属性同时打开，不响应点击。
2. 只读文字的颜色改成占位用的 `surface4`，两个空状态同一个深度。

**改了哪些文件**

- `packages/app/src/composer/input/state.ts`（C，带 `THOR(ux-v2) R1-06`）：接收移过来的两个函数，`readOnly` 短路。
- `packages/app/src/composer/input/input.tsx`（C，带 `THOR(ux-v2) R1-06`）：改为从 `state.ts` 引入，`isPresentedSendDisabled` 传 `readOnly`；`readOnlyText.color` → `surface4`；`MessageInputProps` 新增 `isBottomSurface`。
- `packages/app/src/composer/index.tsx`（C，带 `THOR(ux-v2) R1-06`）：把 `isBottomSurface` 传给 `MessageInput`。
- `packages/app/src/composer/input/state.test.ts`：新增 `describe("presented send")` 两项——空内容时替身圆禁用、只读 composer 即使有文字也禁用。

**`readOnly` 影响面**：`readOnly` 有两个调用方——下屏空输入区（`dual-screen/composer/bottom-composer.tsx`）和新建工作区的终端启动（`screens/new-workspace-screen.tsx` 的 `readOnly={!terminalTakesPrompt}`，在上屏/单屏）。第一版提交只判了 `readOnly`，会连带改掉后者的样子，违反 C 类“只在双屏生效”，所以补了提交 `69787b36f`：`Composer` 把自己已知的 `isBottomSurface` 传给 `MessageInput`，只有下屏的只读 composer 才强制禁用发送圆。上屏那份保持原样。

**测试**：`npx vitest run src/composer/input/state.test.ts --bail=1` → 43 通过；`src/composer/input/state.test.ts src/composer/dock src/dual-screen` → 68 文件 / 588 项全通过。

**偏离卡片**：卡片写"占位文字用和『回复 …』占位同样的颜色（`foregroundMuted`）"。实际代码里可编辑占位是 `ComposerTextInput` 的 `placeholderTextColor: theme.colors.surface4`（`#d4d4d8`），`foregroundMuted` 是 `#71717a`；截图 01 的"回复 beacon: 扇出去重"也比 25a 的"没有回复对象"浅得多。我按验收项"两处深浅一致"选了 `surface4`，并在两处加了互相指向的注释。如果设计师坚持 `foregroundMuted`，改 `styles.readOnlyText` 一行即可。

**需真机**：重拍 25a——发送圆是浅绿（不是实心绿）、"没有回复对象"和 01 的占位同一深度。

## R1-07 输入区贴近屏幕底

**根因**：下屏 dock 的下边距来自 `composer/dock/index.native.tsx` 的 `resolveComposerBottomPlacement({ contentSpacing: SPACING[4] })`（16dp），`restingPadding = max(safeAreaBottom, contentSpacing)`，下屏 `safeAreaBottom` 为 0，所以是 16dp。

**改法**：`ComposerDock` 增加可选 `bottomSpacing`（native 与 web 两份实现都加，默认仍用上游 `SPACING[4]`），下屏传 `THOR_BOTTOM.dockBottomSpacing`（新常量 8）。上屏和桌面不传，行为不变。dock 是 flex 列（内容区在上、输入区在下），所以输入区下移 8dp 后内容区自动多出 8dp。

同一条间距也决定键盘弹起时间隙（`keyboardGap = safeAreaBottom + contentSpacing - restingPadding`）：键盘态从 16dp 变 8dp，与静止态一致。本轮没有卡片为此定尺寸，这里说明以免后续被当成回归。

**改了哪些文件**

- `packages/app/src/dual-screen/shared/thor-ui.ts`（A，带卡片号注释）：新增 `dockBottomSpacing: 8`。
- `packages/app/src/dual-screen/shared/thor-ui.test.ts`：`toEqual` 表加这一项（锁值）。
- `packages/app/src/composer/dock/index.native.tsx`（C，带 `THOR(ux-v2) R1-07`）：可选 `bottomSpacing`。
- `packages/app/src/composer/dock/index.tsx`（C，同上）：`styles.composer` 的 `paddingBottom` 由参数覆盖。
- `packages/app/src/dual-screen/composer/bottom-composer.tsx`（B）：传 `bottomSpacing={THOR_BOTTOM.dockBottomSpacing}`。
- `packages/app/src/dual-screen/composer/bottom-composer.test.tsx`：dock 的 mock 记录 `bottomSpacing`，新增一项断言 agent 态与无收件人态都传 8。

**测试**：`npx vitest run src/dual-screen/composer/bottom-composer.test.tsx src/dual-screen/shared/thor-ui.test.ts --bail=1` → 10 通过；受这次改动波及的整片 `src/composer/dock src/dual-screen/composer src/dual-screen/shared` → 19 文件 / 99 项全通过。

**合并提示**：R1-08（会话 D）要改同一个 `thor-ui.ts` 和 `thor-ui.test.ts` 的常量表（`rowHeight`、`rowHeightTwoLine`、`reminderRowHeight`、`thorBottomType.glance`）。冲突只在那两处字面量，合并时保留 `dockBottomSpacing: 8`。

**需真机**：重拍 01、13——输入框外框下沿在 y≈1062px，上沿在 y≈821px（原来 803px）。

## 检查

两张卡各跑过一遍 `npm run typecheck`（全 workspace，含 pre-commit hook 里的第二遍）→ 无报错；`npx oxlint` 与 `npx oxfmt --check` 对改动文件干净；`git diff --check` 干净。未跑全量测试，未编包，未碰设备。

`src/composer` 目录下的 `*.browser.test.tsx` 在本机跑不了（Playwright 浏览器未安装），与本次改动无关；所以测试只跑了非浏览器的那部分目录。
