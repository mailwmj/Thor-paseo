# P2-01：下屏的窗口、浮层和键盘能力裁决

> 作者：总设计师。依据：`docs/thor/design/P2-reuse-map.md` 第 3.2、3.3 节和第 7 节的 P2-01 行；设计稿 `docs/thor/design/P2-UX.md`。
> 这是一张**诊断和裁决卡**：用 Paseo 的**真实组件**（不是 PoC 文字）在下屏 RN root 里测试，回答"哪些能直接复用、哪些需要补一座最小的桥"。后面搬家卡（P2-04 到 P2-12）的做法都取决于它。
> 级别：完整（架构决策）。合并之前，由 Terra 做一次只读审查。

## 基线和分支

- 集成分支 `thor`（来自 `p1-tools`，包含双屏 PoC、F1 的输入修复和快速迭代工具）。从 `origin/thor` 新建 `p2-01-overlays`，开工时先 `git merge origin/main` 拿到最新的文档。
- 编译和调试：只改 JS 时用 `scripts/thor/dev-loop.ps1`（Metro 热更新）；改了 Kotlin 用 `scripts/thor/build-fast.ps1`；最终证据用 `scripts/thor/build-poc.ps1`。adb 一律用 `scripts/thor/adb.ps1`。

## 做法

在下屏 root 里加一个**临时的"浮层实验页"**（受 `EXPO_PUBLIC_THOR_POC` 控制，放在 `packages/app/src/dual-screen/` 下，P2-02 会把它删掉），里面的每个按钮都触发一个**真实的** Paseo 组件或调用。下面每一项都要实测，结果填进能力矩阵。

| #   | 测试对象                     | 用哪个真实组件或调用（具体路径见复用地图）                                                                                                                                                                                                                                            |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Portal 浮层                  | `components/ui/floating-panel-portal.tsx`，下屏用**独立的 host 名**和自己的 PortalProvider；同时验证复用地图 3.2 提到的模块级 `portalHostElements` Map：两个 root 都注册后，会不会互相覆盖                                                                                            |
| O2  | Bottom Sheet                 | `components/ui/isolated-bottom-sheet-modal`，选一个真实的 sheet，比如 composer 的模型选择器 sheet；测两种装配：(a) 沿用上屏同一个 modal 队列，在下屏放 SheetHostScope 或 host；(b) 每个窗口各一个栈                                                                                   |
| O3  | RN Modal                     | `components/ui/modal.tsx`：打开后出现在哪块屏                                                                                                                                                                                                                                         |
| O4  | Alert                        | `utils/confirm-dialog.ts`（原生端用 `Alert.alert`）：出现在哪块屏                                                                                                                                                                                                                     |
| O5  | 系统选择器                   | composer 附件菜单里的"添加文件"和"添加图片"（DocumentPicker、ImagePicker）：选择器出现在哪块屏，返回后焦点在哪                                                                                                                                                                        |
| O6  | 键盘测量                     | 在下屏 root 挂 KeyboardShiftProvider，以及使用它的真实组件（优先用 ComposerDock）：下屏键盘弹出时，下屏的 shift 值对不对；**上屏**的对话 timeline 视口和终端的行列数**不能变**                                                                                                        |
| O7  | 断点和尺寸                   | 下屏 root 里 `useIsCompactFormFactor()`、`Dimensions.get("window")`、`useWindowDimensions()` 分别返回什么，与下屏实际的 538×468dp 是否一致；上屏是否保持原样                                                                                                                          |
| O8  | 拼音组词浮层（原 F1b 的 R6） | 先在下屏用 `am start --display <下屏 id>` 打开系统设置的搜索框，用拼音输入，截图看浮层位置；再在我们的下屏输入框里用拼音输入，截图对比。系统设置也在最左边：记为 Gboard 或系统的问题。系统设置正常：查我们的输入框报告给输入法的光标位置（CursorAnchorInfo / `requestCursorUpdates`） |

每一项都要记录：**出现在哪块屏**（截图加上 `dumpsys window windows` 中对应窗口的 displayId）、**能不能触摸操作**、**输入法弹在哪**（有输入框时）、**手柄的 A 和 B 键**是否作用于它、**关闭之后焦点回到哪**。

## 裁决规则

- 能直接工作的：记为"直接复用"。
- 不能工作的：先查原因，再提出**最小**的桥接方案。比如：
  - Modal 或 Alert 弹到了上屏：能不能用一个"当前交互窗口"的 owner，把调用从下屏转到下屏的 Presentation context？能不能换成已有的 Portal 或 Sheet 实现？
  - 键盘测量错误：在 Thor 窗口边界适配键盘数据，**不要**复制 dock 的布局算法。
- **两个方案都可行时，选对上游改动最少的那个。**
- **禁止**自建第三种通用弹层引擎；**禁止**为了让测试通过而全局修改断点或调用 `setLayoutMode`。
- O2 如果只能"每个窗口一个栈"，这就违反了上游"全应用只有一个 modal 栈"的约定。**先停下来报告**，由总设计师裁决，不要自己决定。
- 桥接代码只在这张卡里做到**能证明可行的最小程度**；正式实现留给后面的搬家卡。

## 验收

结果存进 `thor-results/P2-01/`。证据来自最后一个提交编出来的 APK（写明 sha256 和提交号）。失败尝试的证据放进 `attempts/`。改过的设备设置要恢复。

- [ ] `thor-results/P2-01/MATRIX.md`：O1–O8 每项一行，列出：结果（直接复用 / 需要桥接 / 不可行）、证据文件名、原因、建议的做法、要改的上游文件。
- [ ] 每个"需要桥接"的项，都有一个能工作的最小桥接原型（可以很粗糙），并附证据。
- [ ] O6：下屏键盘弹出时，上屏的 timeline 视口高度和终端的行列数**前后一致**（用日志或截图证明）。
- [ ] O8：两张对比截图，以及结论。
- [ ] typecheck、lint 通过；Kotlin 有改动时，单元测试通过。
- [ ] 需要真人确认的项列在清单里（比如 O5 选择器的实际使用体验）。

## 交付

分支 `p2-01-overlays`，代码和结果分开提交，push。最后回复不超过 15 行：O1–O8 每项一句话的结论；需要总设计师裁决的问题（尤其是 O2）；对后面搬家卡的影响。
