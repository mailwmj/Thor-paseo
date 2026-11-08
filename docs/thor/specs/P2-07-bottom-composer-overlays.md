# P2-07：输入区的弹层在下屏

> 作者：总设计师。状态：定稿（2026-11-09），等 P2-06 核对并合进 `thor` 后开工。
> 依据：`thor-results/P2-01/MATRIX.md`（O1、O2、O4、O5、O7）和 `docs/thor/reviews/P2-01-review.md`（"阻断 1"：确认框原型的接口不对）；PLAN.md 决策记录里 11-08 的"每窗口一个 sheet 栈"；`docs/floating-panels.md`、`docs/menus.md`；P2-02 的 `useBottomSurfaceMetrics()`；P2-06 的下屏 composer。
> 级别：轻量 + Terra 核对。只改 JS，公司做；真机验证并入下一批。

## 目标

下屏 composer 第二行的控件（"+" 附件、模型和思考档位、权限模式等原版有的选择器）在下屏弹出、在下屏可触摸和关闭；下屏需要确认时，用下屏自己的确认框，不弹到上屏。

## 范围

### A. 选择器在下屏弹出

- 下屏 provider 树里已经有本屏的 `BottomSheetModalProvider` 和独立的 portal host（`thor-bottom-floating-panels`）。选择器继续用原版组件（`IsolatedBottomSheetModal`、Combobox、菜单），**不复制、不新做弹层**；需要的话用 `SheetHostScope` 把 host 指到下屏。
- 紧凑或宽屏的判断：下屏用 `useBottomSurfaceMetrics()`（538dp），通过组件已有的 `isCompactLayout` / 容器宽度入口传入（P2-01 的 O7、O2："compact 判定读的是上屏断点，sheet 走了桌面分支"）。**不改全局断点，不调用 `setLayoutMode`**。如果 `components/adaptive-modal-sheet.tsx` 等没有这样的入口，只加一个可选参数，上游调用点不变。
- 从下屏打开的 sheet 只进下屏的栈，永远不跨窗口（PLAN 的 O2 裁决第 2 条）。

### B. 下屏确认框

- 提供和 `utils/confirm-dialog.ts` 的 `confirmDialog` **语义一致**的下屏版本：同样的参数，返回 `Promise<boolean>`；重复关闭只结算一次；组件卸载时以 `false` 结算；同时发起两个确认时排队（或者照 `confirmDialog` 现有的行为，先读它的实现再定）。
- 下屏代码调用的是这个版本；上屏和单屏仍用原来的 `confirmDialog`。选择在调用处由"调用代码在哪块屏"决定，不用全局开关。
- 外观用原版确认对话框的组件和 token。

### C. 系统选择器返回后补焦点（O5）

DocumentPicker 和 ImagePicker 是系统界面，只能开在上屏（接受）。返回后，如果选择器是从下屏输入框打开的，把焦点和键盘还给下屏输入框。

### 不做

- RN `Modal` 和 `Alert.alert` 在下屏一律不用（P2-01：会弹到上屏）。如果发现原版选择器内部用了它们，停下报告，不要自己换实现。
- 手柄 A/B/Back 对 sheet 的作用（P2-13）。

## 步骤

1. 读依据；列出 composer 第二行每个控件打开的是什么弹层（文件:行号）。
2. 先写测试：下屏打开的 sheet 用下屏的 host 和栈；compact 判定用下屏尺寸；下屏确认框的结算语义（确定、取消、重复关闭、卸载、并发）；从下屏打开系统选择器、返回后焦点回到下屏输入框（可以 mock 选择器）。
3. 实现 A → C。上游文件只做薄接入，加 `// THOR(bottom-overlays): …` 注释。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-07/SUMMARY.md`：

- [ ] composer 第二行每个控件的弹层和它在下屏的处理方式（表格）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 上游文件改动和"上游调用点不变"的依据。
- [ ] 真机验证清单：下屏点模型、思考档位、权限模式、"+"，弹层都在下屏、可触摸、可关闭、样式是紧凑版；上屏不变；附件选完回到下屏输入框，键盘恢复；需要确认的操作在下屏弹确认框。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。只有改全局断点或复制弹层组件才能做到时，先停下报告。

## 交付

分支 `p2-07-bottom-overlays`，小步提交，push。最后回复不超过 8 行。
