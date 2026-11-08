# P2-02：正式双屏状态和单屏回退

> 作者：总设计师。状态：定稿（2026-11-08）。
> 依据：`docs/thor/design/P2-reuse-map.md` 第 3.1–3.3 节；`thor-results/P2-01/MATRIX.md` 和 `docs/thor/reviews/P2-01-review.md`（Terra）；`docs/thor/reviews/P1-code-review.md` 的 B1、I2–I6；`docs/thor/reviews/P1.6-F1-code-review.md` 的 I5；`thor-results/P1.6-F1/SUMMARY.md` 第 8 节第 4 条。PLAN.md 决策记录里 11-08 的两条（下屏跟随 Activity、每窗口一个 sheet 栈）。
> 级别：轻量 + Terra 审查（原生生命周期属于高风险代码）。独立验收留到 P2-19 阶段关口。
> "当前工作区由上屏唯一发布"（复用地图 3.1 第一行）移到 P2-03。

## 目标

把 PoC 变成正式的双屏底座：只有在"下屏 Surface 已挂载、下屏 display 为 ON、应用在前台"时才进入双屏；其余任何情况下，行为和上游 Paseo 一致。下屏显示一个空的控制台外壳，并提供后面的卡要用的两个原生事实：**下屏自己的尺寸**和**下屏自己的键盘高度**。

## 基线和分支

`origin/thor`（`96d557eae`，已包含 P2-01）。新建 `p2-02-dual-state`，开工时先 `git merge origin/main`。编译和调试用 `scripts/thor/`（只改 JS 用 `dev-loop.ps1`，改了 Kotlin 用 `build-fast.ps1`，最终证据用 `build-poc.ps1`）。

## 范围

### A. 开关隔离（P1 审查 B1）

- 用正式的编译开关 `EXPO_PUBLIC_THOR_DUAL` 取代 `EXPO_PUBLIC_THOR_POC`（`scripts/thor/` 和 BUILD.md 一起改）。开关关闭时：不求值 `src/dual-screen/` 下的任何模块；`_layout.tsx` 不挂任何 Thor 组件；原生模块不注册 Activity 回调、不安装按键拦截。
- 现状（Terra 已核对）：`packages/app/index.ts` 无条件 import `./src/dual-screen/poc`；`_layout.tsx` 无条件挂 `ThorPocHost`；`native.android.ts` 顶层 `requireNativeModule`；`PaseoDualDisplayModule.kt` 的 Activity 生命周期回调和上屏按键路由在开关关闭时仍可能执行。
- 开关打开、但没有下屏或下屏 OFF 时，也不拦截按键。

### B. 原生生命周期

| #   | 问题                                                                                                                          | 来源                                     | 要求                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | 模块销毁不在主线程                                                                                                            | P1 审查 I2                               | `OnDestroy` → `disable()` → 注销回调，全部走 `onMain`                                                                                                                                                                                        |
| L2  | 旧 Activity 销毁时跳过 `keyRouter.release`，旧窗口被强引用                                                                    | P1 审查 I3、F1 审查 I5                   | 每个 Activity 销毁时都释放它**自己的**窗口；只有"清理当前宿主和当前引用"才按当前 Activity 身份判断；只观察本应用的主 Activity                                                                                                                |
| L3  | 被其他 wrapper 包住后，撤不掉自己的 callback，旧的 emit 可能继续吞键                                                          | P1 审查 I4                               | `RoutedWindowCallback` 加失效标记：release 后一律透传，不再 emit                                                                                                                                                                             |
| L4  | 延迟任务没有失效条件                                                                                                          | P1 审查 I5                               | 现存的一次性 `decorView.post` 等延迟任务，在退出双屏、窗口销毁时取消，或执行前重新检查条件                                                                                                                                                   |
| L5  | 显示器角色变化后保留旧的挂载目标                                                                                              | P1 审查 I6                               | `mount` 比较 displayId、尺寸和 density，不一致就卸载后重挂                                                                                                                                                                                   |
| L6  | 应用退到后台后，下屏仍显示                                                                                                    | F1 结果第 8 节第 4 条                    | **用户 11-08 已同意：下屏跟随 Activity**。`onStop` 时隐藏下屏（把下屏还给系统），`onStart` 时恢复；当前标签和草稿不丢                                                                                                                        |
| L7  | RN Modal 打开时点下屏必崩：`findFieldAt` 里 `offsetDescendantRectToMyCoords` 抛 "parameter must be a descendant of this view" | P2-01 MATRIX 第 3 节、Terra 审查"重要 2" | **先定位再修**：失败时在 UI 线程记录 view 类、parent 链、decor 和窗口身份，找到真实原因；再在坐标转换前验证 parent 链确实到达目标 decor（decor 自身单独处理，失效节点跳过）。`rootView` 相同不够：同根的兄弟不是后代。复现步骤用 P2-01 的 O3 |

### C. JS 双屏状态

- 把 `poc-store.ts` 改成正式的 `dual-screen-store`：唯一的 `isDualActive` = Surface 已挂载 && display ON && 前台。其他代码只读这个值，不自己拼条件。
- 状态来源只有原生事件，JS 不猜。display OFF、Surface 卸载、Activity 重建、进程被杀后冷启动，都要回到正确的值。
- `isDualActive` 为 false 时，上屏的布局和交互与上游一致。不持久化任何由双屏造成的状态。

### D. 下屏自己的尺寸和键盘高度（P2-01 的 O6、O7）

P2-01 证明：下屏 root 里 `Dimensions` / `useWindowDimensions` 报的是上屏（833×468dp），`useIsCompactFormFactor()` 读全局 Unistyles；keyboard-controller 只监听 Activity 窗口，下屏的键盘高度传不到（Terra 已对照源码核实）。

- **尺寸**：原生在挂载和 L5 重挂时，把下屏的宽、高（dp）和 density 交给 JS，存进 `dual-screen-store`，提供一个只在下屏 subtree 里用的 hook（比如 `useBottomSurfaceMetrics()`）。**不改全局断点，不在下屏调用 `setLayoutMode`**。消费方（sheet 的 compact 判定、容器宽度）由 P2-07 接入。
- **键盘高度**：把 P2-01 的 IME inset 探针（`BottomScreenHost.kt` 的 probe 和 `ime-bridge.ts`）做成正式实现，补上 Terra 指出的缺口：
  1. JS 可以随时读当前值（快照），不只靠订阅之后的事件；
  2. 下屏窗口卸载或重挂时发布归零，并带上代际号（generation），旧窗口迟到的事件要丢掉；
  3. 换算成 dp 时保留小数。
     在下屏 subtree 里提供 hook（比如 `useBottomImeInset()`）。接入 ComposerDock 和 KeyboardShift 的方式留给 P2-06，这张卡**不改** dock 的布局，也不用 `paddingBottom` 硬抬。
- **下屏 root 不挂 keyboard-controller 的 `KeyboardProvider`**：它测的是 Activity 窗口，对下屏没用，而且会在同一个 Activity root 上再装一个 inset listener，可能影响上屏（Terra 审查建议 4）。

### E. 控制台外壳和 provider 树

- 删掉 `poc-badge.tsx`、`poc-host.tsx` 和 `overlay-lab/` 整个目录。下屏只显示空的控制台外壳：背景加安全区，不放任何说明文字。
- 把 `overlay-lab/providers.tsx` 整理成正式的 `bottom-screen-providers.tsx`，顺序按复用地图 3.1，但**去掉 KeyboardProvider**（见 D）。保留：共享的 `queryClient`、I18n、SafeArea、Lucide、Toast、本屏的 `PortalProvider` + 独立 host 名 `thor-bottom-floating-panels`、本屏的 `BottomSheetModalProvider`（带 `// THOR(per-window-sheet-stack): …` 注释，链接 PLAN.md 的裁决）。不挂 ExpoRoot、HostRuntimeBootstrapProvider、SessionProvider，也不挂第二个 layout mode 发布者。
- 保留 logcat 日志（`PaseoDual` 标签），去掉界面上的诊断文字。

### 不做

- 当前工作区的发布、跨 root 的 dispatcher、命令注册表和编辑会话：P2-03（公司在并行做，会在你合并后往 `bottom-screen-providers.tsx` 里接共享实例；你这边不要预先加）。
- 下屏的业务内容（工作区列表、输入区、文件、Git）：P2-05 以后。下屏确认框的正式接口：P2-07。
- 上屏侧栏隐藏：P2-04。后台连接服务：P2-17。

## 步骤

1. 读：本卡依据里的文件；`packages/app/src/dual-screen/` 和 `packages/app/modules/paseo-dual-display/` 现有代码。
2. A 和 C：开关隔离和 `dual-screen-store`。先写 Kotlin 单元测试和 JS 单元测试，再改实现。
3. B：L1–L6 按表逐条改，每条一个提交。L2、L3、L5 补 Kotlin 单元测试。
4. L7：先加诊断日志复现，记录原因，再修。
5. D 和 E。
6. 用 `build-poc.ps1` 编最终 APK，按"验收"逐项测。

## 自查

- 每步之后：`npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；改过的 JS 单测文件 `npx vitest run <文件> --bail=1`；Kotlin 改动后 `scripts/thor/gradle.ps1 :paseo-dual-display:testDebugUnitTest`。
- 提交前检查行尾：`git diff --cached --name-only -- packages scripts docs | xargs grep -lI $'\r'` 没有输出（`thor-results/` 下的原始输出不用管）。

## 验收

结果存进 `thor-results/P2-02/`，证据来自最后一个提交编出来的 APK（写明 sha256 和提交号），失败尝试放进 `attempts/`。改过的设备设置要恢复原值。稳定的项测 1 轮，标了"3 轮"的测 3 轮。

| #   | 内容                                                                                                                                             | 证据                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| V1  | 开关关闭的构建（用 `EXPO_PUBLIC_THOR_DUAL` 未设置编一个 APK）：logcat 里没有 `PaseoDual`；按 B 的行为和上游一致；`dumpsys window` 里没有下屏窗口 | 日志、dumpsys            |
| V2  | 开关打开：冷启动进入双屏，`isDualActive=true`；关下屏 → false，上屏回到上游布局；再开下屏 → true（3 轮）                                         | 日志、两屏截图           |
| V3  | HOME 后回来、合盖再打开：下屏随 Activity 隐藏和恢复，不残留（L6，3 轮）                                                                          | 截图、dumpsys            |
| V4  | 进程被杀后冷启动：状态正确，下屏只有一个 Surface                                                                                                 | 日志、dumpsys            |
| V5  | 连续 10 次 HOME 和回来：router 观察的窗口数量不增长（L2）                                                                                        | 日志里打印观察集合的大小 |
| V6  | L7：打开一个 RN Modal（可以临时用调试入口触发，验收后删掉）时点下屏 10 次，不崩溃；附定位到的真实原因                                            | logcat、原因说明         |
| V7  | D：下屏 hook 报 538×468dp；下屏键盘弹出时报约 261dp，收起归零；关下屏再开，值不残留、没有旧代际的事件                                            | 日志                     |
| V8  | 单屏回退时上屏的键盘：双屏 → 关下屏 → 在上屏的 composer 里打字，键盘不遮住输入框（确认下屏没有破坏上屏的 keyboard-controller）                   | 截图                     |
| V9  | Kotlin 单元测试覆盖 L2、L3、L5；JS 单元测试覆盖 `isDualActive` 的状态迁移和键盘值的代际丢弃；typecheck、lint 通过                                | 测试输出                 |

## 停止条件

同一项用 3 种不同思路都失败，就停下报告。不准改验收标准，不准跳过检查。L6 的"隐藏下屏"如果在 Thor 上无法做到不重建 Surface 而保留状态，先停下报告，由总设计师裁决。

## 交付

分支 `p2-02-dual-state`，代码和结果分开提交，push。最后回复不超过 15 行：A–E 每节一句话；V1–V9 每项结果；L7 的真实原因；需要总设计师裁决的问题。
