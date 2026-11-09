# GATE-A-fix2 B2：下屏输入区（键盘、权限模式、子 agent 名字）

- 分支：`gate-a-fix2-composer`，基线 `origin/thor` `a3876ef4f`。
- 实现：Sonnet 子 agent，接手前两个 GPT Terra 会话未提交的改动，逐项审视后取舍（见末尾"对前两个会话改动的取舍"）。
- 证据在 `origin/gate-a`：`thor-results/GATE-A/SUMMARY.md`、`evidence/A4-ime-data-r3.txt`、`evidence/run3/A4-ime-bottom.png`、`evidence/run3/A6-*`、`attempts/round2/run2/A3-subagent-tap-bottom.png`、`A4-sent-bottom.png`。
- 本机不能编译，Kotlin 改动标 **需家里编译验证**。

## 1. A4 键盘把输入区顶出屏幕

**根因（由几何推断，没有设备日志直接证明）：位移被算了两次。**
一次是 JS：`BottomKeyboardShiftProvider`（`src/dual-screen/composer/keyboard-shift.tsx:18`）把下屏窗口上报的 IME 高度 261.5dp 全部作为 `shift`，`KeyboardTranslateView`（`src/keyboard/shift/internal/translate.android.tsx:36`）把整个 dock 上移 261.5dp，输入框底边应落在 468.3 − 16 − 261.5 = 190.8dp（键盘上沿 206.8dp 之上）。
另一次是 Android：`BottomPresentation`（`modules/paseo-dual-display/android/.../BottomPresentation.kt`）没设 `softInputMode`，窗口走系统默认的 pan/resize，系统自己又把窗口往上顶。
证据：`A4-ime-bottom.png`（1080px 高，键盘上沿 y≈477）里输入框底边在 y≈30px，正常位置约 1043px，只上移 603px（= 261.5dp，JS 位移）的话应在 ≈440px。多出的约 410px 是第二次位移，其量级正好是"让输入框露出键盘上方"的系统 pan 量。键盘收起后输入框立刻回原位（round2 `A4-after-ime-dismiss-bottom.png`），说明是位移叠加而不是布局被改坏。`evidence/A4-ime-data-r3.txt` 里 IME 高度、surface 高度都正确，所以不是"位移量对容器高度算错"。

**改法**

- `BottomPresentation.kt:21-23`：`window.setSoftInputMode(SOFT_INPUT_ADJUST_NOTHING)`，由 JS dock 独占 IME 位移。**需家里编译验证。**
  - 风险：`ADJUST_NOTHING` 在 API 30 及以上仍会下发 IME inset（`BottomScreenHost.publishImeInsets` 的探针继续有效）；Thor 是 Android 13，应当没问题。若装机后 `ime inset … bottom=` 变成 0（不再上报），回退方案是改 `SOFT_INPUT_ADJUST_RESIZE` 并让 JS 不再位移（需要再改 JS，不要只改 Kotlin）。
- JS 侧把位移计算抽成可测的纯函数 `src/dual-screen/composer/keyboard-lift.ts`（`resolveBottomImeShift`、`resolveBottomComposerGeometry`），`BottomKeyboardShiftProvider` 改用它；位移值不变（仍是 `max(0, ime − safeBottom)`，经由共享的 `resolveKeyboardShift`）。

**测试**（`src/dual-screen/composer/surface.test.ts`，5 个用例通过）

- 给定 surface 468.3dp、IME 261.5dp：位移 261.5，键盘上沿 206.8，输入框底边 190.8 ≤ 键盘上沿且 > 0。
- 多组 surface 高度/IME 高度/安全区底边：输入框底边始终在键盘上沿之上、在 surface 之内；无 IME 时位移为 0。
- 读 `BottomPresentation.kt` 源码断言含 `SOFT_INPUT_ADJUST_NOTHING`（Kotlin 无法在本机编译运行，这条只防止这行被删）。
- 这些测试锁的是 JS 位移；"系统不再二次位移"只能真机验证。

## 2. A6 权限模式点了没反应

**结论：沿调用链没有找到下屏专有的缺陷，A6 的现象很可能是夹具造成的，需要用有权限模式的 agent 复测。**

调用链：`useLiveAgentModeControl`（`src/composer/agent-controls/mode-control.tsx:303`，`availableModes` 为空时返回 `null`）→ `ControlledAgentControls` 的 `modeControl` → 下屏 composer 因测得宽度 537dp < 600 而 `isCompact`，`minimumDensity="compact"`，控件一律折进模型 sheet（`agent-controls/index.tsx:545`）→ `SheetAgentControlsContent` 里的 `AgentModeControl surface="sheet"`，`isCompactLayout` 取 `overlayCompactLayout`（下屏固定为 `true`，`e79800d37`）→ 嵌套 `Combobox` 以 sheet 弹出 → `onSelectMode` → `client.setAgentMode`。

- A6 夹具是两个 pi agent。pi 不提供可选权限模式：`packages/server/src/server/agent/providers/pi/agent.ts:2829` 返回 `modes: []`。
- `run3/A6-model-sheet-bottom.png` 的模型 sheet 里只有"模型"和"Thinking"两行，**根本没有权限模式那一行**，所以没有东西可点。
- 同一条链路里模型（`CompactModelSheet`）、思考（同 sheet 内的 `Combobox`）都能在下屏弹出，权限模式用的是同一个 sheet 宿主和同一个 `Combobox`，没有发现差别。
- 没有改产品代码。上一会话加的两处改动被丢弃：`DesktopAgentControlsContent` 的 `overlayCompactLayout` 透传是死代码（下屏 compact 时永远折叠，走不到），`nestedPresentation="push"` 是空操作（`IsolatedBottomSheetModal` 的 `presentation` 默认就是 `"push"`，`isolated-bottom-sheet-modal/index.tsx`）。

**测试**（`src/dual-screen/composer/assembly.test.tsx` 新增 `permission mode control`，2 个用例通过）

- 在下屏 `BottomScreenProviders` 内，会话里有 `ask/auto` 两个模式的 agent：真实走 `useLiveAgentModeControl` → `AgentModeControl`，点 `mode-control` 打开，选择器拿到 `isCompactLayout=true`（即 sheet），选 `Auto` 后调用 `client.setAgentMode("with-modes","auto")` 并关闭。
- 无模式的 agent（pi 的情形）：不渲染权限模式控件。
- `Combobox` 在该测试文件里被 mock 成"打开即渲染一个选项按钮"，真实 Gorhom sheet 在 jsdom 里不会呈现，所以"sheet 实际画在下屏"仍需真机确认。

## 3. 子 agent 标签下输入框的名字写成父 agent

**根因：** 名字来自上游的父 agent 药丸，不是占位文字。`AgentComposer` 把 `parentAgentId` 传给 `AgentTracks`（`bottom-composer.tsx` 原 `parentAgentId={parentAgentId}`），`AgentTracks`（`src/panels/agent-tracks.tsx:161-167`）渲染 `ParentAgentPill`，显示 "‹ ● GA5 parent"，紧挨着"已送达 ✓"。占位文字 `composer.bottom.reply` 用的是 `agent.title`，也就是收件 agent 自己，证据里它已经是"回复 reply-hi"（`round2/.../A3-subagent-tap-bottom.png`、`A4-sent-bottom.png`），文案不对的只有药丸。

**改法**（`src/dual-screen/composer/bottom-composer.tsx:334-346`，`THOR(bottom-recipient)`）

- 下屏不再把 `parentAgentId` 交给 `AgentTracks`（不画父 agent 药丸）。
- 子 agent 且有送达反馈时，在反馈前显示收件 agent 的名字（"reply-hi 已送达 ✓"）；占位文字与它共用同一个 `recipientName`。
- 取舍：下屏不再有"返回父 agent"药丸，只能靠标签栏回到父 agent（上屏在双屏模式下是否还画这颗药丸，我没有核实）。若要保留这个入口，需要另给它一个不会被当成收件人的位置，请总设计师定。

**测试**（`src/dual-screen/composer/bottom-composer.test.tsx`，2 个用例通过）：子 agent `b`（父为 `a`）下，编辑器占位文字是"回复 B"；`AgentTracks` 收到的 `parentAgentId` 为空；发送成功后轨道里是"B已送达"。

## 测试结果

| 文件                                                | 结果                                                                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/composer/surface.test.ts`          | 5 通过                                                                                                                      |
| `src/dual-screen/composer/bottom-composer.test.tsx` | 2 通过                                                                                                                      |
| `src/dual-screen/composer/assembly.test.tsx`        | 8 通过（含新增 2 个）                                                                                                       |
| `src/dual-screen/bottom-screen-providers.test.tsx`  | 1 失败，**基线就失败**（`useBottomSheetModal` 的测试桩直接抛错，stash 后在 `a3876ef4f` 上同样失败），与本次改动无关，没有修 |

- `cd packages/app && npm run typecheck`：通过。仓库根的 `npm run typecheck` 在 `packages/cli` 失败（缺 `@types/node` 等，这个新建 worktree 没有构建依赖），不是本次改动引起的，没有处理。
- `npm run lint -- <改动文件>`：0 警告 0 错误；`npm run format:files -- <改动文件>`：已格式化；`git diff --check` 干净；无 CRLF；非 `src/dual-screen/`、非测试文件没有新增 `from "@/dual-screen`（本次唯一的上游路径改动是 Thor 自己的 Kotlin 模块 `BottomPresentation.kt`）。
- 没有运行 Gradle、APK、Metro、模拟器、daemon，没有跑全量测试。

## 家里真机清单（需要重新编译 APK）

1. 键盘（A4）：下屏打开一个 agent，点输入框。键盘弹出后输入框整体完整可见、贴在键盘上沿之上（约一个内容间距），标签栏被遮住没关系；上屏会话视口不变。收起键盘输入框回原位，草稿还在。
2. 在 1 的状态下 `adb logcat -s PaseoDual:I | grep "ime inset"` 应仍看到 `bottom=603`（或当时的 IME 像素高度）。若变成 `bottom=0`，说明 `ADJUST_NOTHING` 让探针收不到 IME inset，按上面的回退方案处理，并告诉总设计师。
3. 键盘弹出时，打开模型 sheet、"+" 附件菜单，确认弹层仍在下屏且位置正常。
4. 权限模式（A6）：用 **Claude 或 Codex 的 agent**（有权限模式的，不是 pi）。下屏点模型 sheet，应有第三行权限模式；点它，下屏弹出模式列表，选一项，`paseo agent inspect` 或上屏的状态确认模式已变。同一个 sheet 里再点 Thinking 也正常。pi agent 的 sheet 里没有这一行是预期。
5. 若第 4 步在有模式的 agent 上仍点不动：记录 logcat（`ReactNativeJS`）和截图，那就是我没能在代码里复现的真缺陷。
6. 子 agent 名字（缺陷 4）：让一个 agent 起子 agent，下屏切到子 agent 标签。占位文字是"回复 <子 agent 名>"；发一条消息，"已送达 ✓" 前面是子 agent 名，轨道里没有父 agent 的药丸。
7. 回到顶层 agent 标签：占位文字、"已送达 ✓" 与改动前一致（只有"已送达 ✓"，没有名字）。

## 对前两个会话改动的取舍

| 改动                                                                                            | 处理                                                                 |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `BottomPresentation.kt` 加 `SOFT_INPUT_ADJUST_NOTHING`                                          | 保留（根因修复），补了测试                                           |
| `keyboard-shift.tsx` 改用 `resolveKeyboardShift`                                                | 保留，并抽成 `keyboard-lift.ts` 便于测试；位移值不变                 |
| `surface.test.ts` 的位移用例                                                                    | 重写：原来只是复算 `height − lift`，没有断言输入框可见/在键盘之上    |
| `agent-controls/index.tsx`、`mode-control.tsx` 的 `overlayCompactLayout` / `nestedPresentation` | 丢弃：死代码和空操作，且在上游文件里加了无依据的 THOR 接入           |
| `assembly.test.tsx` 权限模式用例                                                                | 重写为走真实 `useLiveAgentModeControl` 链，并补"无模式 agent 不渲染" |
| `bottom-composer.tsx` 去父药丸 + 显示名字                                                       | 保留思路；名字改成只在有送达反馈时出现，避免和占位文字重复           |
| `bottom-composer.test.tsx`                                                                      | 保留并加固（断言 `AgentTracks` 不再收到父 agent）                    |
