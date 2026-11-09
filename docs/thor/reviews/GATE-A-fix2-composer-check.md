可合并

## 1. 键盘位移

[重要] **静态结论吻合；`ADJUST_NOTHING` 后 IME inset 仍有效这一点不确定，必须做真机闭环。**

- 证据与几何吻合。`origin/gate-a:thor-results/GATE-A/evidence/A4-ime-data-r3.txt` 给出 `surface=537.7x468.3dp`、`ime=261.5dp`；`evidence/run3/A4-ime-bottom.png` 显示键盘上沿约 y=477、上方只剩白底，和“系统 pan/resize + JS 位移”的双重位移推断一致。`logcat-dual-timeline.txt:105-109` 同时记录了 `ime inset ... bottom=603 densityDpi=369`、`bottom metrics hook ... 537.7x468.3dp`、`bottom ime hook 261.5dp`。截图能证明结果，不能单独证明系统 pan 的来源，因此根因仍是几何推断而非直接窗口日志。
- 代码链条正确：`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomPresentation.kt:23` 原文 `setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)`，阻止 Presentation 自行 pan/resize；`packages/app/src/dual-screen/composer/keyboard-shift.tsx:18-19` 原文 `shift.value = resolveBottomImeShift(ime, safeBottom); layoutShift.value = shift.value;`，只让 dock 做一次 JS 位移；`packages/app/src/composer/dock/index.native.tsx:206-211` 把同一 shift 用在 dock 的 `KeyboardTranslateView` 上。
- `packages/app/src/dual-screen/composer/keyboard-lift.ts:12` 经共享 `resolveKeyboardShift` 计算 `max(0, ime-safeBottom)`。对于 468.3/261.5/0 和 `SPACING[4]=16`，`shift=261.5`、`lift=261.5`、键盘顶 `206.8`、composer 底 `190.8`，并留下正容量（约 201.8dp）；输入区完整可见的纯几何条件成立。
- inset 读取路径没有被改断：`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:347-365` 在 Presentation content 下挂零尺寸 probe，原文 `getInsets(WindowInsetsCompat.Type.ime()).bottom`，并 `return insets`，没有消费或替换 inset。静态上 `ADJUST_NOTHING` 只改变窗口响应，不会从该 callback 的 `WindowInsets` 对象中删除 IME 值；但当前机器不能编译/运行 Kotlin，不能把“仍会上报”当成已证实。
- 真机必须看这些行：`PaseoDual: ime inset generation=... bottom=<非0> densityDpi=...`；`ReactNativeJS: PaseoDual: state reason=ime ... surface=... ime=<非0>dp`；`ReactNativeJS: PaseoDual: bottom metrics hook ...`；`ReactNativeJS: PaseoDual: bottom ime hook <同一非0>dp`。收起键盘后再看 `ime inset ... bottom=0` 和 `bottom ime hook 0.0dp`。同时截图确认输入框贴在键盘上沿上方、上屏视口不动。如果 `bottom ime hook` 变为 0，具体回退是重新选择系统 `ADJUST_RESIZE` 并移除 JS lift，或修复 native inset 传递后继续保留单一位移，不能带着 0 inset 合入。
- 测试覆盖纯函数和开关存在性：`packages/app/src/dual-screen/composer/surface.test.ts:18-31,34-66`。已运行：5 tests passed。该测试的源码断言不能替代真机验证；它只保证 `ADJUST_NOTHING` 不被删。

## 2. 权限模式

[建议] **通过，未发现 A6 产品缺陷。**

- `packages/app/src/composer/agent-controls/mode-control.tsx:303` 原文 `if (!slice || availableModes.length === 0) return null;`，所以 server `modes: []` 时控件本来就不渲染；“显示但点不动”不适用于本轮 Pi 夹具。证据 `origin/gate-a:thor-results/GATE-A/evidence/run3/A6-model-sheet-bottom.png` 的模型 sheet 只有“模型”和“Thinking”，没有权限模式行。
- 有模式时新增测试走了真实 `useLiveAgentModeControl` → `AgentModeControl` 链：`packages/app/src/dual-screen/composer/assembly.test.tsx:213-226` 打开下屏 sheet、确认 `isCompactLayout=true`、选择 `auto` 后断言 `setAgentMode("with-modes", "auto")` 且 picker 关闭；`232-237` 断言无模式 agent 没有控件。已运行该文件：8 tests passed。
- 限制是 `Combobox` 在 jsdom 中被替换成单按钮，真实 Gorhom sheet 的 Android 命中区仍需用有模式的 Claude/Codex agent 真机点一次；这不是当前代码静态可判定的缺陷。

## 3. 子 agent 名字

[建议] **通过，未发现名字或父 agent 导航回归。**

- `packages/app/src/dual-screen/composer/bottom-composer.tsx:300-305` 从收件 agent 的 `agents`/`agentDetails` 取 `title`，`323` 设 `recipientName`，`357` 原文 `placeholder={t("composer.bottom.reply", { agent: recipientName })}`；因此占位文字是实际收件 agent，不是父 agent。
- 父 agent pill 仍由 `bottom-composer.tsx:329-337` 传 `parentAgentId` 给 `AgentTracks`；上游 `packages/app/src/panels/agent-tracks.tsx:161-166` 仍渲染 `ParentAgentPill` 并传 `onNavigate`，其原版行为由 `packages/app/src/subagents/parent/pill.tsx` 的 `openParent()` 保持。当前 diff 没有修改这两个上游实现。
- `packages/app/src/dual-screen/composer/bottom-composer.test.tsx:229-237` 同时断言子 agent `b` 的占位文字是 `B`，以及 parent id 仍为 `a`。已运行该文件：2 tests passed。测试 mock 了 pill 本身，但实现 diff 和上游行为均未改变。

## 4. 规范与回归

[建议] **通过。**

- `git diff a3876ef4f..origin/gate-a-fix2-composer --name-only` 的产品改动仅在 `src/dual-screen/**` 与双屏模块的 `BottomPresentation.kt`；没有在普通上游 TS 文件新增 `from "@/dual-screen"` 静态 import。双屏关闭时 `BottomComposerScreen` 仍在 `active=false` 返回 `null`，且 `surface.test.ts:7-12` 保留单屏 fullscreen 行为；`assembly.test.tsx` 也覆盖 dual off 不绑定 preview tabs。开关关闭路径没有新增行为。
- 已运行：`surface.test.ts` 5/5、`bottom-composer.test.tsx` 2/2、`assembly.test.tsx` 8/8。当前核对工作树没有依赖，使用同一目标提交的干净 `gate-a-fix2-composer` checkout 运行，目标 checkout 测试后仍干净。
- 已做反向验证：基线 `a3876ef4f` 的 `BottomPresentation.kt` 不含 `SOFT_INPUT_ADJUST_NOTHING`，所以 `surface.test.ts:58-66` 的源码断言在该回归版本会失败；目标版本通过。`git diff --check` 通过、无 CRLF。

## 最终建议

可以合并；合入前或合入后的 APK 验收必须完成第 1 项的 IME 日志/截图闭环，以及第 2 项用有模式 provider 的真实选择验证。若第 1 项的 `bottom ime hook` 仍为 0，按第 1 项的回退改法处理后重新核对。
