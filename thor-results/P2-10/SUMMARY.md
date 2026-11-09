# P2-10 终端：下屏输入直通上屏终端

2026-11-09。分支 `p2-10-terminal`（基线 `origin/thor` `696909eb1`）。分支在 worktree `.thor-tmp/p2-10` 里做，`node_modules` 用 junction 指向主工作区，未入库。未编包、未碰设备。

## 1. 现状审计

### 上屏终端怎么接收输入

- `packages/app/src/components/terminal-pane.tsx` 是上屏终端面板，它持有 daemon client 和 `TerminalStreamController`。
  - 原生终端视图/xterm 的按键走 `handleTerminalKey` / `handleTerminalData`（`terminal-pane.tsx:790-855`），最终都调用 `client.sendTerminalInput(terminalId, { type: "input", data })`（`terminal-pane.tsx:695`、`706`）。
  - 2×6 虚拟键栏的按键走 `sendTerminalKey`（`terminal-pane.tsx:748`），编码用 `encodeTerminalKeyInput`（`packages/protocol/src/terminal-key-input.ts`），编码依赖终端当前的输入模式（application cursor keys / kitty / win32），这个模式由 `TerminalInputModeTracker` 从输出流里学出来，存在 `inputModeRef`（`terminal-pane.tsx:381`、`1016`）。
  - 断开或尚未 attach 时，输入进 `pendingTerminalInputRef` 队列，attach 后补发（`terminal-pane.tsx:674-746`）。
  - 行列数只由 `sendTerminalResize`（`terminal-pane.tsx:930`）发送，触发源只有上屏终端自己的 emulator 布局变化（`handleTerminalResize`）。
- 键栏的数据（行、按钮、控制 id）在 `packages/app/src/terminal/runtime/terminal-virtual-keyboard.ts`，按键定义在 `terminal/runtime/terminal-key-dispatch.ts`。

### 下屏 composer 遇到终端标签时原来怎样

- `resolveBottomComposerTarget`（`packages/app/src/workspace-tabs/bottom-composer-target.ts`）只认 agent、draft、绑定了 agent 的预览；终端标签返回 `null`。
- `BottomComposerScreen` 因此渲染 `EmptyDock` → `DisabledComposer`（`bottom-composer.tsx:180`），即一个 `readOnly` 的原版 composer（`testID="bottom-composer-disabled"`）：终端标签下下屏不能输入任何东西。
- 下屏也没有特殊键栏；`P2-UX` §5 流程 5 整条没实现。

### P1.6 之后手柄/物理键到 JS 的现状

- 原生 `PaseoDualDisplay` 的 `GamepadKeyRouter` 包了上下两个窗口的 callback，逐键 `sendEvent("onGamepadKey", {keyCode, keyName, action, repeatCount, window, deviceName, synthetic})`（`modules/paseo-dual-display/.../PaseoDualDisplayModule.kt:470-488`）。
- JS 侧 `subscribeGamepadKey`（`packages/app/src/dual-screen/native.android.ts:59`）**在本卡之前没有任何调用方**。也就是说键到了 JS，但没人消费。
- 物理键盘字符键由 `paseo-hardware-keyboard` 上报，焦点在下屏输入框时字符直接进输入框（走 RN 的 TextInput）。

### 缺什么（本卡要补的）

1. 终端标签的下屏目标（`BottomComposerTarget` 增加 terminal 分支）。
2. 下屏 → 上屏终端的输入通道（复用上屏 pane 的编码、输入模式和队列，而不是另写一套）。
3. 下屏的特殊键栏（Esc、Tab、Ctrl 粘滞、方向键、`|` `~` `/` `-`）。
4. `onGamepadKey` 的消费者（终端目标时直通）。
5. 保证下屏布局变化不触发上屏终端 resize。

## 2. 改动列表

新增：

- `packages/app/src/terminal/runtime/terminal-surface-input.ts`（新，Thor）：按 `serverId + terminalId` 注册的输入通道，只暴露 `register` / `sendKey` / `sendText`。**没有 resize 通道**，下屏在类型和实现上都无法改变上屏终端的行列数。上一个注册者卸载后自动摘除（owner symbol，同 `composer/top-surface-actions.ts` 的写法）。
- `packages/app/src/dual-screen/composer/terminal-input-model.ts`（新，Thor）：2×6 键栏数据（Esc Tab Ctrl ↑ ↓ Enter / ← → `|` `~` `/` `-`）、粘滞 Ctrl 的纯函数（`pressTerminalKeyBarControl`、`pressStickyCtrl`）、手柄键映射（`resolveGamepadTerminalInput`）。
- `packages/app/src/dual-screen/composer/terminal-composer.tsx`（新，Thor）：键栏 UI + 原版 `Composer`（`inputMode="terminal"`）组成的下屏终端输入区；行文本、键栏和手柄都发往 `terminalSurfaceInput`。

修改：

- `packages/app/src/components/terminal-pane.tsx`（上游，薄接入）：一行 import 加一个 `useEffect`，把 `sendTerminalKey` 和 `handleTerminalData` 注册成该终端的 sink（`// THOR(terminal-pass-through)`）。复用这两个既有路径，所以输入模式、Ctrl+C 的 file-paste 取消、未 attach 队列都和上屏自己的按键一致。
- `packages/app/src/workspace-tabs/bottom-composer-target.ts`（上游）：`BottomComposerTarget` 增加 `{ kind: "terminal"; tabId; terminalId }`，`resolveBottomComposerTarget` 对终端标签返回它（原来返回 `null`）。
- `packages/app/src/dual-screen/composer/bottom-composer.tsx`（Thor 文件）：终端目标走 `TerminalComposer`；`commandTab`、`targetKey`、`PaneContextValue.target` 认识终端分支。判断拆成 if-else（`resolveFallbackTabTarget`），因为 lint 不允许嵌套三元。
- 测试文件更新：`dual-screen/composer/target.test.ts`（终端目标由 `null` 变成终端自己）、`dual-screen/composer/assembly.test.tsx`（终端目标原来断言"只读替身"，现在断言键栏 + 可编辑输入区）。

### 行为细节

- **行发送不经过 agent**：`Composer` 传的是 `onSubmitMessage`，不走 `sendAgentMessage`；回车时先 `sendText(整行)` 再发 `Enter` 键（`\r`，且在 win32/kitty 模式下由协议编码器决定具体序列）。空行不发。
- **占位文字**：不传 `placeholder`，`Composer` 用自己的 `composer.placeholders.terminal`（"Prompt"），没有新增文案。
- **Ctrl 粘滞**：按一次 Ctrl 后，**下一个键**（键栏上的键，或者输入框里打的下一个字符）变成控制组合；打一个字符时该字符不再进入行文本。粘贴/多字符变化会消费掉 Ctrl 而不发送组合，避免误发。
- **手柄直通**：终端目标时 `BUTTON_A`=Enter、`BUTTON_B`=Esc、`BUTTON_X`=Tab、`BUTTON_Y`=Ctrl+C、四向 DPAD=方向键，只取 `window === "bottom"` 的 down 事件。**取舍**：P2-UX §3 里这套映射挂在 L3 直通模式开关后面，本卡没要求 L3（卡里也没有），所以现在只要上屏停在终端标签，下屏手柄键就直通终端——这期间下屏 console 的 A/B/十字导航在下屏上不再生效，离开终端标签即恢复。L3 开关和"按住 B 强制退出"留给后续卡片。
- **物理键盘**：字符按键在下屏输入框里正常输入，回车发送整行（就是"直通"的字符通路）；物理 Esc/方向键仍由上游的硬件键盘快捷键系统处理，本卡没有把它们也塞进这条通道，理由是不接管上游快捷键、也避免和输入框重复投递。真机行为记在下面待确认项里。
- **行列数不变**：下屏只通过 `terminalSurfaceInput` 的 `sendKey` / `sendText` 与上屏交互；键盘弹出、`surfaceHeight` 变化、compact 切换都只影响下屏自己的布局。上屏终端只在它自己的 emulator 布局变化时 `resize`，这条路径没有改动。

### 规范核对

- 没有新增上游对 `@/dual-screen` 的静态 import（`terminal-pane.tsx` 只 import `@/terminal/runtime/terminal-surface-input`）。
- 上游改动都带 `// THOR(terminal-pass-through)`。
- 带平台后缀的文件没有按基名导入同族文件（`subscribeGamepadKey` 从 `@/dual-screen/native` 导入）。
- 没有对 unistyles 的 `StyleSheet` 常量做展开或读取。
- 开关关闭时（单屏）`BottomComposerScreen` 直接 `return null`，行为与上游一致；终端输入区只在双屏、上屏当前标签是终端时出现。
- UI 没有解释性文字：键栏只有按键自身的标签，粘滞 Ctrl 只用 `accessibilityState.selected`（复用原版 `Button` 的选中态样式）。

## 3. 测试

全部在 `packages/app` 下逐文件跑（`npx vitest run <file>`）。

| 文件                                                               | 用例 | 结果 |
| ------------------------------------------------------------------ | ---- | ---- |
| `src/dual-screen/composer/terminal-input-model.test.ts`（新）      | 7    | PASS |
| `src/dual-screen/composer/terminal-composer.test.tsx`（新）        | 6    | PASS |
| `src/dual-screen/composer/bottom-composer-terminal.test.tsx`（新） | 2    | PASS |
| `src/dual-screen/composer/target.test.ts`（改）                    | 10   | PASS |
| `src/dual-screen/composer/assembly.test.tsx`（改）                 | 8    | PASS |
| `src/dual-screen`（整目录回归）                                    | 302  | PASS |
| `src/workspace-tabs`                                               | 82   | PASS |

卡上要求的五条测试对应关系：

1. **终端目标下回车发送整行**：`terminal-composer.test.tsx` "submits the whole line to the terminal instead of an agent"——断言 sink 依次收到 `sendText("git status")` 和 `Enter` 键，拼起来是 `"git status\r"`；`bottom-composer-terminal.test.tsx` 从 `BottomComposerScreen` 入口再断言一次（`["\t", "make test", "\r"]`）。
2. **Ctrl+C 发 `\x03`**：`terminal-input-model.test.ts` "holds ctrl for exactly one following key"（`encodeTerminalKeyInput` 结果为 `"\x03"`）和 "turns an armed ctrl plus a typed character into a chord"；`terminal-composer.test.tsx` 从 UI 走一遍（点 Ctrl，再输入 `"c"`，sink 收到 ctrl+c，行文本保持空）。
3. **方向键发对应转义序列**：`terminal-input-model.test.ts` "sends the terminal's own sequences for every key it shows"（Esc `\x1b`、Tab `\t`、Enter `\r`、↑ `\x1b[A`、↓ `\x1b[B`、→ `\x1b[C`、← `\x1b[D`、`|` `~` `/` `-` 原样）。
4. **离开终端标签后特殊键栏消失、输入恢复发给 agent**：`bottom-composer-terminal.test.tsx` "gives a terminal tab its own keys and line, and an agent tab gets both back"——切到 agent 标签后 `terminal-special-keys` 消失、终端 sink 在切换后不再收到任何东西、agent 编辑器重新挂载。
5. **下屏布局变化不调用终端 resize**：`terminal-composer.test.tsx` "keeps the upper terminal's size: a lower-screen layout change sends nothing"（改 `compact`/`surfaceHeight` 后 sink 零调用，并断言通道只有 `register`/`sendKey`/`sendText`）；`bottom-composer-terminal.test.tsx` 再从屏幕入口改 IME inset 断言零调用。

另外覆盖：手柄映射与过滤（上屏窗口、up 事件、非直通键忽略）、pane 卸载后停止投递（`stops sending once the terminal's pane is gone`）。

## 4. typecheck / lint / format

- `packages/app: npx tsgo --noEmit` — 无输出，PASS。
- `oxlint`（本卡改动的 11 个文件 + `src/dual-screen/composer/` 目录）— 0 warnings 0 errors。
- `oxfmt --check`（同上 11 个文件）— All matched files use the correct format。
- `git diff --check` — 干净（仅有工作区 CRLF 提示，来自 Windows 换行，不是空白错误）。

## 5. 需要真机确认的点

1. 终端标签下点特殊键时，软键盘不收起（真机焦点/输入法行为；jsdom 无法验证）。
2. 粘滞 Ctrl 的打字路径：点 Ctrl 后在 Gboard 上打 `c`，终端应当收到 `\x03` 且输入框不留下 `c`（受控输入框的回落时序，需要在真机看是否有闪烁）。
3. 手柄直通的取舍是否可接受：上屏停在终端标签时，下屏 A/B/十字不再驱动 console。若要按 P2-UX 走 L3 开关，需要后续卡片。
4. 物理键盘：字符进输入框、回车发送；物理 Esc/方向键目前仍走上游快捷键系统（不会进终端）。
5. 键栏高度：用的是原版 `Button size="md"`（触摸态 44dp，满足 D6 的 40dp），两行加输入框在键盘弹出后占下屏多少高度，需要在真机上看一眼是否挤压对话区。
6. 上屏终端行列数：需要在真机上对比"键盘弹出前后"的上屏 `stty size`，确认没有变化。
