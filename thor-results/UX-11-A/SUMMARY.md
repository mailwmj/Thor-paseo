# UX-11 A：上屏标签定位、上屏底部留白、屏幕常亮

卡片 [`docs/thor/specs/UX-11-user-feedback.md`](../../../docs/thor/specs/UX-11-user-feedback.md)。分支 `ux11-a`（从 `origin/v040-rc` `86327e2bd` 新建），主工作区，真机两屏都在。没重启 daemon、没改 daemon 配置、没跑 CLI onboarding、没删 `.thor-tmp`；设备设置（`smoke.ps1 settings-save/restore`）已恢复原值。

- **A-1 上屏标签定位：已修。** 复现到「内容来了、标签卡在右边缘」，补上标签栏自己滚到选中标签。
- **A-2 上屏底部留白：已修。** 留白来自 turn footer 给输入框让的 32dp；双屏下 16dp，下沿 38.2dp → 22.1dp。
- **A-3 屏幕常亮：已修。** 双屏前台挂 `expo-keep-awake`，退后台/关下屏即释放。

## 1. A-1 标签定位

**复现（origin 代码，真机）。** 上屏在 `Thor-paseo/ux11-a`，下屏「输入 → 上屏打开」一个 `work` 工作区的 agent：上屏切到那个工作区、内容开始加载，标签栏停在 offset 0，目标标签卡在右边缘只剩「P2-1…」（`shots/a1-before-rail.png`）。该工作区标签数超过栏宽，`workspace-tab-layout.ts` 把 chip 压进栏内并关掉滚动（`scrollEnabled={layout.requiresHorizontalScrollFallback}`），但 chip 实际宽度比预算宽（`TAB_CLOSE_BUTTON_RESERVED_WIDTH = 0` 却画了关闭按钮），于是最后一个 chip 被裁掉，也没有别的地方把它滚进来。

**修法。** `dual-screen/top/tab-rail-reveal.ts`：纯函数 `resolveActiveTabScrollOffset` 按 chip 宽度算出选中 chip 完整可见所需的 offset（左右两侧都管、夹到内容末尾），`useTabRailReveal` 在选中项变化时 `scrollTo`。上游只薄接入：`workspace-desktop-tabs-row.tsx` 一次 `useTabRailReveal({ enabled: isThorDualActive, … })`（走 `@/dual-overlays`，单屏构建 no-op），`horizontal-scroll-boundary.tsx` 多返回它本来就测着的 `offset`/`viewportWidth`。真机三次：E3（最右，`shots/a1-after-rail.png` 选中且完整可见）、F3、R（在左边时向左回滚），logcat `PaseoDual: tab rail reveal index=10 offset=922`。

## 2. A-2 底部留白

**量。** 最后一条内容（footer「工作了 5m 18s」）下沿到屏幕下沿 88px = 38.2dp（1920×1080、369dpi → 1dp = 2.306px），`shots/a4-before-tail.png`。双屏下 `hasActiveComposer=false`，`bottomOverlayTailClearance` 与 `BottomOverlayInset` 都已是 0，留白全在 `turn-footer.tsx` 的 `turnFooterSlot`：`paddingBottom = TURN_FOOTER_BOTTOM_SPACING = SPACING[8] = 32dp`（给上屏输入框让位），加 24dp 行内 12dp 字号居中约 6dp。

**修法。** 双屏（`useIsThorDualActive()`）换成 `turnFooterSlotNoComposer`，`paddingBottom` 16dp，取值走纯函数 `resolveTurnFooterBottomSpacing`（单测锁 32/16）。真机同一会话同一位置：51px = 22.1dp（`shots/a4-after-tail.png`），差 16.5dp，与改动量对上。副作用一处：双屏下**下屏**自己的对话页也少 16dp —— 那里输入框不压列表，少的同样是纯留白。

## 3. A-3 屏幕常亮

`dual-screen/top/screen-awake.ts`：`useScreenAwake(active)` 激活时挂 `expo-keep-awake`（tag `thor-dual-top`）、cleanup 释放；`top-host.tsx` 用 `useDualActive()`（下屏可见 + 下屏亮 + 应用前台）驱动。真机：`screen_off_timeout` 改 15000 后放 25 秒，`dumpsys power` 仍 `mWakefulness=Awake`，logcat `PaseoDual: screen awake on tag=thor-dual-top` / `... off tag=thor-dual-top`。退后台第一次用 `input keyevent KEYCODE_HOME` 落在下屏启动器上（应用其实没退），改 `input -d 0 keyevent KEYCODE_HOME` 才真退到后台，随即出现 `screen awake off`。`screen_off_timeout` 已还原 60000。

## 4. 顺带、未做、未验证

- 顺带修 `scripts/thor/adb.ps1` 一行：PATH 里有两个 adb.exe 时 `(Get-Command adb -CommandType Application).Source` 是数组，`smoke.ps1 shots` 直接抛异常、截图拿不到证据；改成取第一个。
- 没动 `navigation.ts:93-99` 的延迟打开分支（工作区未知/布局未水合时延迟且不 reveal）：真机没走到那条路径。
- 没重跑单屏构建；三处改动都在 `THOR_DUAL_ENABLED` / `useIsThorDualActive()` 之后，`tsgo --noEmit` 干净。
- 未验证：A-2 只量了「有 turn footer」这一种形态，无 footer 的最后一条、卡片接管时没再量。

## 5. 验证与交付

`npx vitest run src/dual-screen/top/tab-rail-reveal.test.ts src/dual-screen/top/screen-awake.test.tsx src/agent-stream/turn-footer.test.ts`（10 passed）；`npx tsgo --noEmit`；`npx oxlint` 10 个改动文件 0 警告；`npx oxfmt --check`；`git diff --check`。最终包走 `scripts/thor/build-poc.ps1` 一次：`artifacts/paseo-dogfood-arm64.apk`，sha256 `058c61ae7fd43aad589d5c8988a503c1cf0c4ecda48fbfd130f69871c131310b`（本文件不在包内）。
截图：`shots/a1-before-rail.png`、`shots/a1-after-rail.png`、`shots/a4-before-tail.png`、`shots/a4-after-tail.png`。
