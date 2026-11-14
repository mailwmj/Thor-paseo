# P2-37 · 下屏单语音入口（Ling + AudioLines）

分支 `p2-37-single-voice-entry`（基于 `origin/main` `ad59e889f`），代码提交 `8f3f432b0`、`95606cc77`。

## 改动与开关门控（`// THOR(voice-entry)`）

- `packages/app/src/composer/index.tsx`：`offersVoiceMode` 接收 `isBottomSurface`，`THOR_DUAL_ENABLED && input.isBottomSurface` 为真返回 `false` 使 `voiceModeContent` 为 `null`（单行/多行均隐藏实时语音圆盘）。`THOR_DUAL_ENABLED` 关闭或非下屏时走原判断，行为不变。
- `packages/app/src/composer/input/input.tsx`：`VoiceButtonIcon` + `resolveVoiceIconKind` 在 `THOR_DUAL_ENABLED && isBottomSurface && !isRealtimeVoice`（Ling 路径）空闲与录音中均渲染 `AudioLines`，`isProcessing` 仍转圈；非下屏、实时通话及开关关闭时保持 `Mic`/`MicOff`。

## 测试（packages/app vitest 单文件）

- `src/composer/voice-entry.test.tsx`（5 passed）：
  - `offersVoiceMode > suppresses the voice mode disc on the bottom surface when THOR_DUAL_ENABLED is on`
  - `offersVoiceMode > keeps offering the voice mode disc off the bottom surface when THOR_DUAL_ENABLED is on`
  - `offersVoiceMode > preserves upstream behavior on the bottom surface when THOR_DUAL_ENABLED is off`
  - `primary action slot with offersVoiceMode > renders a disabled Send button instead of the realtime voice disc on the bottom surface when input is empty and agent is idle`
  - `primary action slot with offersVoiceMode > renders the realtime voice disc off the bottom surface when input is empty and agent is idle`
- `src/composer/input/voice-button-icon.test.tsx`（4 passed）：
  - `VoiceButtonIcon > renders AudioLines in idle and recording states on the bottom-surface Ling path when THOR_DUAL_ENABLED is on`
  - `VoiceButtonIcon > keeps the spinner while processing and keeps Mic/MicOff for realtime voice on the bottom surface`
  - `VoiceButtonIcon > keeps Mic and MicOff off the bottom surface when THOR_DUAL_ENABLED is on`
  - `VoiceButtonIcon > preserves Mic on the bottom surface when THOR_DUAL_ENABLED is off`
- `src/dual-overlays.test.ts`（4 passed）：开关关闭不引入 `dual-screen/`。

## 收尾检查与步骤 3 现状观察

- `npm run typecheck`、`npm run lint`、`npm run format:files`、`git diff --check` 全绿。
- 步骤 3 现状（未改布局）：空输入且 agent 未运行时 `voiceModeContent` 为 `null`，`resolvePrimaryActionKind` 返回 `"none"`，`resolvePrimaryActionPresentation` 通过 `sendStandsIn` 将主按钮槽转为禁用 Send（单行静止 dock 与多行工具栏均在 `AudioLines` 右侧显示灰置 Send 圆盘）以防打字跳行；建议真机补拍单行空输入、多行展开与录音态截图后再评估是否需要视觉微调。
