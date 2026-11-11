# P2-32 下屏单行输入框的上下文用量圆环

> 分支 `p2-32-context-meter`（基线 `origin/thor` @ `ad7940c9f`），worktree `.thor-tmp/p2-32`；没碰设备、没跑 adb、没编 APK，没动主工作区、`p2-30-pad-hw`、`.thor-tmp/p2-31`。

**结论**：下屏 dock 空闲收成一行时圆环回到那一行；审批卡/问答卡占页时仍不显示；点开后详情走 `BOTTOM_PORTAL_HOST` 的 tooltip，不经 RN `Modal`。真机未验证（第 4 节）。

## 1. 改法（提交 `ef338423b`）

- `composer/input/presentation.tsx`：单行分支在尾部圆盘前多渲染 `singleLineLeading`（同行同 `gap`），非单行的树未变；`composer/input/input.tsx` 只新增同名 prop 并原样透传。
- `composer/input/single-line.ts`：新增纯函数 `showsContextMeterInDock({ oneLine, requestedByCard })`，只有「收成一行且不是卡片强制」为真。
- `composer/index.tsx`：同一个 `beforeVoiceContent`（复用现有圆环元素，无第二份）在 `oneLineDock` 时传入；卡片强制（`singleLine`）或输入框展开时为 null。
- 上游只做薄接入，新增代码带 `// THOR(p2-32): …`；没有新增 `@/dual-screen` 静态 import。

## 2. 弹出方式：tooltip（`BOTTOM_PORTAL_HOST`），不用紧凑 sheet

- `tooltip.tsx:554-557,682` 已在下屏把浮层渲染进该屏自己的 portal host（F-04 真机验证：`docs/thor/ux-v2/shots-wave1/README.md:88-91`）；本次只在 `context-window-meter.tsx` 加 3 行：`useFloatingPanelLowerSurface()` 为真时跳过 `isCompact` 的 sheet 分支。
- 理由：浮层代码零改动，改动最小；`ContextWindowSheet` 是 gorhom 模态，其紧凑判定与 `useWindowDimensions()` 读的是上屏尺寸，走 sheet 要连带修尺寸与安全区；tooltip 是唯一真机验证过「浮层出现在下屏」的路径。
- 代价：tooltip 的 `AgentUsage` 传 `refreshable={false}`（内容不可按压），拿不到 sheet 的刷新按钮，与原生宽屏同一行为。

## 3. 测试

- `presentation.test.tsx`：单行时 leading 渲染且在尾部圆盘之前；没传时不渲染；非单行时不出现。**修复前失败（基线记录）**：`presentation.test.tsx:84 AssertionError: expected null to be truthy`（单行分支不渲染任何 leading 内容）；`single-line.test.ts` 覆盖 `showsContextMeterInDock` 三分支。
- `components/context-window-meter.bottom-surface.test.tsx`（新增）：下屏环境（lower surface 为真、上屏断点紧凑）点圆环 → 详情在 `thor-bottom-floating-panels` 宿主里，无 `native-modal`、无 sheet；lower surface 为假时仍走 sheet。**修复前失败**：`Unable to find [data-testid="context-window-meter-tooltip"]`，DOM 里是 `data-testid="context-window-sheet"`。
- 跑过：`vitest run --project unit` 上列文件 + `context-window-meter.utils.test.ts` + `tooltip.bottom-surface.test.tsx` + 整个 `src/composer/input`（7 文件 / 72 用例全过）；`npm run typecheck`（app）、`lint`、`format:files` 各一次；`git diff --check` 无输出，改动文件均 LF。浏览器项目（Playwright chromium）本机未装浏览器，未跑。

## 4. 待真机验证（本轮未做）

1. 下屏空闲（未聚焦、无文字、无附件）时，发送/麦克风圆盘左边能看到圆环。
2. 点圆环 → 浮层在下屏输入框上方 8dp：会话上下文（百分比、tokens）+ 会话费用 + 账号用量；上屏截图里没有浮层。
3. 点输入框聚焦、dock 展开成完整工具行后，工具行里的圆环同样在下屏弹出，与 2 一致。
4. 审批卡/问答卡占页时，dock 里只有那一个圆盘，没有圆环（保持 11-10 的精简决定）。
