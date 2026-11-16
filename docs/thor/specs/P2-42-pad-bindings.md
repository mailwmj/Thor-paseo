# P2-42 手柄键位设置

> 用户 2026-11-16 定：做第一层（A/B 交换）和第二层（普通状态下的动作重绑），按住说话可以挪到别的键；不新增动作；数值参数（长按时长、摇杆）不做。
> 拆两张卡：P2-42a 逻辑层（Codex Sol high），P2-42b 设置页和按键提示（agy Hydrogen）。42b 基于 42a 的分支开工。

## 1. 模型

```ts
// keys/pad-bindings.ts
type AssignableKey = "x" | "y" | "l1" | "r1" | "l2" | "r2" | "l3" | "r3" | "select" | "start";
type PadActionId =
  | "send-to-top"
  | "focus-input"
  | "push-to-talk"
  | "reminder-previous"
  | "reminder-next"
  | "workspace-previous"
  | "workspace-next"
  | "previous-top-tab"
  | "new-agent"
  | "bottom-tab-input"
  | "toggle-terminal-pass-through";
type Gesture = "press" | "hold"; // 每个动作的手势固定：push-to-talk = hold，其余 = press
interface PadBindings {
  version: 1;
  swapAB: boolean; // 第一层
  actions: Record<PadActionId, AssignableKey | null>; // 第二层；存的是物理键
}
```

默认值等于现在的 SPEC 键位：send-to-top=x，focus-input=y，push-to-talk=y（hold），reminder-previous/next=l1/r1，workspace-previous/next=l2/r2，previous-top-tab=select，new-agent=start，bottom-tab-input=r3，toggle-terminal-pass-through=l3。

### 规则

1. **冲突**：同一个（键，手势）只能有一个动作。新绑定占用了别人的位置时，和原占用者交换；原动作原来没有绑定，就变成未绑定。
2. **`toggle-terminal-pass-through` 必须有绑定**，只能放在终端直通里没有终端含义的键上：l1 r1 l2 r2 l3 r3 select start。任何会让它变成未绑定、或者把它挪到 x/y 的操作（包括交换）都要拒绝。
3. **A、B、十字键不可分配。** `swapAB=true` 时，物理 A 和物理 B 的逻辑身份整体互换：确认/返回链、审批允许/拒绝、A 长按行菜单、终端 Enter/Esc 都跟着换。
4. **按住说话**：键上有 hold 绑定时，这个键的 press 动作改为松手时（350ms 内）触发，即现在 Y 的 tap 行为。没有 hold 绑定的键，按下就触发。浮层、陷阱、终端直通状态下不说话，规则和现在的 Y 相同。
5. **审批卡在场时**，只有 reminder-previous/next 绑定的键可用，对应现在的"只有 L1/R1 可用"。如果该键同时绑定按住说话，按提醒处理，按下立即触发且不启动说话；其他键保持现状，默认 Y 在审批时仍可按住说话。
6. **终端直通**：x/y 仍发 Tab 和 Ctrl+C，A/B 和十字键仍是终端键；其余键按绑定执行普通动作，对应现在的"保持原职"。
7. **持久化**：用 zustand `persist` + `createValidatedPersistStorage` + zod，照 `dual-screen/console/browser-recent-store.ts` 写。存储名 `thor-pad-bindings`。校验失败就回到默认值。这是本机设置，不按主机区分。hydrate 完成前不响应手柄。

## 2. P2-42a 逻辑层（Codex Sol high）

- 新建 `keys/pad-bindings.ts`：上述类型、`DEFAULT_PAD_BINDINGS`，以及纯函数：
  - `assignPadAction(bindings, action, key | null) → { ok: true, bindings } | { ok: false, reason }`，实现规则 1、2。
  - `resetPadAction`、`resetAllPadBindings`、`logicalKeyFor(bindings, physicalKeyId)`（处理 swapAB）。
  - `padActionAt(bindings, key, gesture)`，以及按动作查键、给提示用的 `physicalKeyForAction`、`physicalKeyForLogical`。
- 新建 `keys/pad-binding-store.ts`：持久化 store，加选择器 hook。
- `keys/key-table.ts`：
  - `resolveThorKeyIntent(press, bindings = DEFAULT_PAD_BINDINGS)`。物理键先经 `logicalKeyFor` 处理。
  - `FREE_SCREEN_INTENTS` 改成"动作 → intent"表，经 `padActionAt` 查找。
  - `approvalIntent` 和 `terminalIntent` 改用绑定后的键（规则 5、6）。
  - 不传 bindings 时，行为和现在完全一致：现有 `key-table.test.ts` 全部不改就能通过。
- `keys/y-long-press.ts`：从"Y"泛化为"`push-to-talk` 绑定的那个键"，在按下时读绑定。A 长按的检测器只改用 `logicalKeyFor`。
- `keys/thor-key-host.tsx`：从 store 读绑定，并传给 resolver 和检测器。
- **捕获 API**：`beginPadCapture(onKey: (key: AssignableKey) => void, onCancel) → stop()`。捕获期间 host 不解析任何动作。物理按下可分配键时回调 `onKey`。逻辑 B 触发 `onCancel`。A 和十字键忽略。
- **测试**：每条规则至少一个用例，并覆盖：
  - swapAB 后审批卡、终端、返回链跟着换；
  - 把 push-to-talk 挪到 R1 后，R1 长按说话、短按仍是 reminder-next，Y 短按立即聚焦输入框；
  - 持久化遇到坏数据时回到默认值；
  - 捕获期间不触发任何动作。
- **不做**：设置页、提示、文档、原生层。

## 3. P2-42b 设置页和按键提示（agy Hydrogen）

- `utils/host-routes.ts` 的 `SETTINGS_SECTION_SLUGS` 加 `gamepad`。`screens/settings-screen.tsx` 的 `SIDEBAR_SECTION_ITEMS` 加入口，只在双屏模式显示，加 `// THOR(pad-bindings)` 标记。
- 新建 `screens/settings/gamepad/gamepad-page.tsx`，列表复用现有设置行组件，界面不加说明文字：
  - 第一行：A/B 交换开关。
  - 每个动作一行，右侧显示当前物理键，未绑定显示"—"。按 A 进入捕获，调用 `beginPadCapture`，5 秒超时取消。
  - 被拒绝时（规则 2）行内抖动一下，不弹框。
  - 每行支持恢复默认，底部"全部恢复默认"。
- `shared/key-hint.tsx`：调用方继续传逻辑字母（A/B/X/Y 或动作），组件经 `physicalKeyForLogical` / `physicalKeyForAction` 显示物理键。用 `rg -n "KeyHint" packages/app/src` 列出全部调用点逐个核对。
- 文案走 i18n。`docs/thor/SPEC.md` 的按键表改称"默认键位"，加一节写可改、固定和规则 1–7。
- 交付前，在真机热更新下截设置页一张图（家里 DeepSeek 负责）。
