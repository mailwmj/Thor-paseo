# P2-02：正式双屏状态和单屏回退

> 作者：总设计师。状态：**草稿**，等 P2-01 的结论和 Terra 审查后定稿（见末尾"待 P2-01 补充"）。
> 依据：`docs/thor/design/P2-reuse-map.md` 第 3.1 节和第 7 节的 P2-02 行；`docs/thor/reviews/P1-code-review.md` 的 B1、I2–I6；`docs/thor/reviews/P1.6-F1-code-review.md` 的 I5；`thor-results/P1.6-F1/SUMMARY.md` 第 8 节第 4 条（`thor` 分支）。
> 级别：轻量 + Terra 审查（原生生命周期属于高风险代码）。独立验收留到 P2-19 阶段关口。

## 目标

把 PoC 变成正式的双屏底座：只有在"下屏 Surface 已挂载、下屏 display 为 ON、应用在前台"时才进入双屏；其余任何情况下，行为和上游 Paseo 完全一致。下屏暂时只显示一个空的控制台外壳，内容由 P2-05 以后的卡填入。

## 范围

### A. 开关隔离（P1 审查 B1）

- 用一个正式的编译开关取代 `EXPO_PUBLIC_THOR_POC`。开关关闭时，**不求值** `src/dual-screen/` 下的任何模块，不注册下屏组件，原生模块不注册 Activity 回调、不安装按键拦截。
- 现状：`packages/app/index.ts` 无条件 import `./src/dual-screen/poc`；`src/app/_layout.tsx` 无条件挂 `ThorPocHost`；`native.android.ts` 顶层 `requireNativeModule`；`PaseoDualDisplayModule.kt` 的 `onActivityResumed` 不检查 enabled 就 `keyRouter.observe`。
- 开关打开、但没有下屏或下屏 OFF 时，同样不拦截按键（"非双屏即原版"）。

### B. 原生生命周期

| # | 问题 | 来源 | 要求 |
|---|---|---|---|
| L1 | 模块销毁不在主线程 | P1 审查 I2 | `OnDestroy` → `disable()` → 注销回调，全部走 `onMain` |
| L2 | 旧 Activity 销毁时跳过 `keyRouter.release`，旧窗口被强引用 | P1 审查 I3、F1 审查 I5 | 每个 Activity 销毁时都释放它**自己的**窗口；只有"清理当前宿主和当前引用"才按当前 Activity 身份判断；只观察本应用的主 Activity |
| L3 | 被其他 wrapper 包住后，撤不掉自己的 callback，旧的 emit 可能继续吞键 | P1 审查 I4 | `RoutedWindowCallback` 加失效标记：release 后一律透传，不再 emit |
| L4 | 延迟任务没有失效条件 | P1 审查 I5（具体路径已在 P1.5 删除） | 现存的一次性 `decorView.post` 等延迟任务，在退出双屏、窗口销毁时取消，或执行前重新检查条件 |
| L5 | 显示器角色变化后保留旧的挂载目标 | P1 审查 I6 | `mount` 比较 displayId、尺寸和 density，不一致就卸载后重挂 |
| L6 | 应用退到后台后，下屏仍显示 | F1 结果第 8 节第 4 条 | **裁决（用户 11-08 同意）：下屏跟随 Activity**。Activity `onStop` 时隐藏下屏（把下屏还给系统），`onStart` 时恢复，状态（当前标签、草稿）不丢。后台保持连接是 P2-17 的事，不靠下屏窗口 |

### C. JS 双屏状态

- 把 `poc-store.ts` 改成正式的 `dual-screen-store`：唯一的 `isDualActive` = Surface 已挂载 && display ON && 前台。其他代码只读这个值，不自己拼条件。
- 状态来源只有原生事件；JS 不猜。display OFF、Surface 卸载、Activity 重建、进程被杀后冷启动，都要回到正确的值。
- 单屏回退：`isDualActive` 为 false 时，上屏的所有布局和交互与上游一致。不持久化任何由双屏造成的状态（P2-04 的侧栏隐藏也依赖这一点）。

### D. 当前工作区的唯一发布者（复用地图 3.1 第一行）

- 在上屏已匹配、并且 `isRouteFocused` 的工作区边界，发布"当前工作区 selection + ready"，清理时按 owner token 释放；下屏只订阅。
- 记忆的选择（`useLastWorkspaceSelection`）不等于当前可见的工作区，不能当作 ready。
- 下屏不发布 layout mode（复用地图 3.1：下屏若发布 compact，会把上屏的新文件打开成 sheet）。

### E. 去掉 PoC 演示界面

- 删掉 `poc-badge.tsx`、`poc-host.tsx` 的诊断页，以及 P2-01 的浮层实验页。下屏显示空的控制台外壳（背景加上安全区），不放说明文字。
- 保留诊断所需的 logcat 日志（`PaseoDual` 标签），去掉界面上的诊断文字。

### 不做

- 下屏的任何业务内容（工作区列表、输入区、文件、Git）：P2-05 以后。
- 跨 root 的 dispatcher、命令注册表和编辑会话：P2-03。
- 上屏侧栏隐藏：P2-04。后台连接服务：P2-17。

## 验收（草稿）

结果存进 `thor-results/P2-02/`，证据来自最后一个提交编出来的 APK（写明 sha256 和提交号），失败尝试放进 `attempts/`。

| # | 内容 | 证据 |
|---|---|---|
| V1 | 开关关闭的构建：没有 Thor 相关日志；B 键行为和上游一致；`dumpsys window` 里没有下屏窗口 | 日志、dumpsys |
| V2 | 开关打开：冷启动进入双屏，`isDualActive=true`；关下屏 → false，上屏回到上游布局；再开下屏 → true | 日志加两屏截图 |
| V3 | 合盖再打开、HOME 后回来：下屏随 Activity 隐藏和恢复（L6），不残留 | 截图、dumpsys |
| V4 | 进程被杀后冷启动：状态正确，下屏只有一个 Surface | 日志 |
| V5 | 连续 10 次 HOME 和回来：router 观察的窗口数量不增长（L2） | 日志里打印 `observed.size` |
| V6 | 切换工作区：下屏订阅到的当前工作区和上屏一致；离开工作区路由时 ready 变成 false | 日志 |
| V7 | Kotlin 单元测试覆盖 L2、L3、L5；typecheck、lint 通过 | 测试输出 |

## 待 P2-01 补充

- 下屏 root 的尺寸和断点（O7）：决定下屏是否需要自己的尺寸来源，以及怎样避免影响全局断点。
- Portal 和 Sheet 的宿主策略（O1、O2）：决定控制台外壳里要预先放哪些 host。
- 键盘测量（O6）：是否需要在下屏外壳里放窗口适配的 KeyboardProvider。
- 执行者：倾向于由家里的 DeepSeek max 实现和自验（改 Kotlin 后 `build-fast.ps1` 约 50 秒），完成后由公司的 Terra 审查。定稿时确认。
