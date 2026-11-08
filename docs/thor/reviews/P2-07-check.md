# P2-07 核对

结论：合并前必须修改。优先级：①堵住下屏进入 RN Modal 的插件附件和 track 路径；②修复并发确认的 sheet 生命周期；③补齐焦点与真实调用链测试。静态检查不能代替双屏真机验证。

基线：HEAD bccf7e693；`git merge-base --is-ancestor origin/p2-06-bottom-composer HEAD` 成功，范围为该基线到 HEAD 的 `packages` diff。未修改仓库文件。

## 问题（按优先级）

1. **阻断：插件附件选择器进入 RN Modal。** 任务卡原文“RN `Modal` 和 `Alert.alert` 在下屏一律不用”。`composer/index.tsx:1414-1421,2229,2574` 把插件来源放进“+”并渲染 picker；`plugins/attachments/picker.tsx:146-153,160-176` 的 `Combobox` 没传 `isCompactLayout`。上屏宽时 `combobox.tsx:1334,1595` 判定 wide，落到 `:1282` 的 native Modal。选择插件附件时弹到上屏，且有 P2-01 O3 的崩溃风险。修法：从发起 composer 将下屏 surface compact 可选值传至插件 picker 和 Combobox；保持其他调用点原行为，加端到端组件测试。按卡要求对发现的 Modal 路径先报告，不自行换引擎。

2. **阻断：下屏子 agent / 任务 track 进入 RN Modal。** `dual-screen/composer/bottom-composer.tsx:303` 渲染 `AgentTracks`，`panels/agent-tracks.tsx:131,136` 选择下屏子 agent track 并渲染任务；`subagents/track.tsx:77-78,112` 和 `composer/task-list/index.tsx:30` 使用 `ComposerTrackPill`。`composer/tracks.tsx:112` 原文 `<MenuRoot compactMode="sheet">` 未传下屏 compact；上屏宽时 `menu-context.ts:119` 选 popover，`menu-surface.tsx:152-155` → `menu-overlay.tsx:449` 使用 RN Modal。子 agent archive/detach 的下屏确认入口也因此先穿过上屏 Modal。修法：沿下屏 track 调用链传可选 surface compact 给 MenuRoot，保留上屏默认，并测 task 和 subagent 两种打开路径。

3. **阻断：并发确认在手势关闭后无法展示下一项。** 卡要求“同时发起两个确认时排队”。`bottom-confirm-dialog.ts:62-68` 立即把 queued[0] 变 active；`bottom-confirm-dialog-host.tsx:40-46` 对不同请求复用同一个 `visible` 恒 true 的 `AdaptiveModalSheet`。从 backdrop/下滑/Back 关闭第一项时，`isolated-bottom-sheet-modal/visibility-tracker.ts:129-136` 先进入 dismissing 再通知 onClose；active 更新后 visible 从未变 false，`index.tsx:163-165` 的同步 effect 不会重跑，下一项仍在已关闭的 sheet 中。修法：按请求身份管理关闭及下一项呈现，等待 dismiss 完成后重新 present；防止旧 dismiss 回调结算新请求。加真实 visibility tracker 的并发测试，覆盖按钮、backdrop、手势和迟到回调。现有 `bottom-confirm-dialog.test.ts:48-78` 只调用队列函数，host 测试 mock 了 sheet，不能发现此问题。

4. **重要：O5 恢复键盘不能由现有代码证明。** `picker-focus.ts:25-27` 原文 `messageInputRef.current?.focus()`；`composer/input/input.tsx:1501-1502` 转发到 RN TextInput，`node_modules/react-native/Libraries/Components/TextInput/TextInputState.js:75,88-95` 对仍被 RN 记录为 focused 的输入框直接 no-op。P2-01 MATRIX O5 记录系统选择器返回时没有 input blur，故存在不发原生 focus 命令、IME 仍在上屏的路径；`menu-context.ts:123` 打开菜单时会请求 dismiss 键盘，因此实际附件路径是否先清掉 RN 焦点需真机验证，不能仅凭该 no-op 断言必然失败。`composer/index.tsx:1780-1787,1866-1869` 在正常返回（包括取消）后调用，但异常路径不调用。修法：设计并验证可在 RN 仍认为输入框已聚焦时重新取得下屏 IME 的方式，并在选择成功和取消时用 Android 双屏设备记录焦点、IME display 和键盘；保持上屏不变。当前 `picker-focus.test.ts:20-40` 只断言 mock focus 被调用，没有打开 picker 或验证键盘。

5. **重要：测试覆盖未证明关键验收。** 卡步骤 2 原文“下屏打开的 sheet 用下屏的 host 和栈”“从下屏打开系统选择器、返回后焦点回到下屏输入框”。`bottom-screen-overlays.test.tsx:28-49,69-81` mock 了 provider 和 SheetHostScope，只检查节点存在，没有打开 sheet 或验证 host/栈隔离；focus 测试没有调用 DocumentPicker/ImagePicker 或测试取消；三个 compact 测试直接传 true，而非覆盖 `useBottomSurfaceMetrics` 到控件的完整链路。也无插件、track、开关关闭或单屏调用路径的回归测试。修法：补实际调用链的组件/集成测试，断言下屏 sheet 所属栈和 host、上下屏不串、surface 尺寸控制选择器、两类 picker 的成功和取消，以及开关关闭/单屏行为。

6. **建议：上游接入标注不完整。** 卡步骤 3 原文“上游文件只做薄接入，加 `// THOR(bottom-overlays): …` 注释”。例如 `adaptive-modal-sheet.tsx:568,662`、`combobox.tsx:141,1334`、`menu-context.ts:110-119`、`composer/input/input.tsx:339` 和两个 subagent hook 缺此标注；`model-browser.tsx:1194-1197` 有说明但不是规定标记。修法：在相关薄接入处补规定标记与原因，避免把测试及语言资源机械标记。

## 控件路径核对

| 控件                  | 弹层及位置                                                                                           | 下屏处理                                                                        | 结论                       |
| --------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------- |
| “+”菜单               | `composer/input/input.tsx:339,356` → `menu-surface.tsx:152` → sheet                                  | `compactLayout` 在 `input.tsx:2230` 传入；538dp 时走 `IsolatedBottomSheetModal` | 静态符合；触摸、关闭待真机 |
| 图片 / 文件           | `composer/index.tsx:2200-2204,2231-2235` → 系统 picker                                               | 接受上屏系统界面；返回 focus，取消亦进入调用                                    | 键盘恢复不确定，见问题 4   |
| Issue / PR            | `composer/index.tsx:2553,2572` → `combobox.tsx:1595,985`                                             | 下屏 compact 走 sheet                                                           | 静态符合                   |
| 插件附件来源          | `plugins/attachments/picker.tsx:146-153,160` → `combobox.tsx:1282`                                   | 未传 compact，宽上屏走 RN Modal                                                 | 错，见问题 1               |
| 模型 / 模型浏览       | `agent-controls/index.tsx:821,857,1299` → `model-sheet.tsx:331,379` → `adaptive-modal-sheet.tsx:749` | surface compact 透传，原版 sheet；列表按 scrolling 判定                         | 静态符合，嵌套栈待真机     |
| 思考档位              | `agent-controls/index.tsx:1264,1275` → `combobox.tsx:985`                                            | compact 透传，push sheet                                                        | 静态符合                   |
| 权限模式              | `agent-controls/index.tsx:1281` → `mode-control.tsx:225,236` → Combobox sheet                        | compact 透传                                                                    | 静态符合                   |
| provider feature 选项 | `agent-controls/index.tsx:1284,1515,1553` → Combobox sheet                                           | compact 透传                                                                    | 静态符合                   |
| 子 agent / 任务 track | `subagents/track.tsx:112` / `task-list/index.tsx:30` → `tracks.tsx:112` → `menu-overlay.tsx:449`     | 未传 compact，宽上屏走 RN Modal                                                 | 错，见问题 2               |
| changes 统计          | 打开 changes 标签                                                                                    | 非弹层                                                                          | 不涉及                     |

## 复用、尺寸、确认框与规范

`bottom-screen-providers.tsx:66-84` 自有 PortalProvider、BottomSheetModalProvider、`thor-bottom-floating-panels` 和 SheetHostScope；`host-scope.tsx:42,69-84` 继承该 provider 的栈操作并用独立 host、容器测量。静态上 sheet 在下屏栈，但 `SheetHostScope` 的 `sheet-host-${useId()}` 与 floating host 不是同一个 host；实际栈隔离和触摸仍需双屏真机。未看到复制选择器引擎。

`bottom-composer.tsx:52,80,89` 使用 `useBottomSurfaceMetrics` 推导 compact；未在本 diff 发现全局断点修改或 `setLayoutMode`。调用点 grep 完整输出保存在 `/tmp/thor-checks/p2-07-calls.txt`；主要透传位置为 `composer/index.tsx:2504,2553`、`agent-controls/index.tsx:857,1264,1281,1515,1553`、`model-sheet.tsx:331,379`、`input.tsx:339`。其他原 `AdaptiveModalSheet` / `Combobox` / `MenuRoot` 调用省略可选参数时回退窗口断点；静态不等于开关关闭回归已测。`model-browser.tsx:1190-1197` 修改共享分支，两个实际 `ModelBrowser` 调用方 `model-sheet.tsx:348,394` 和 `combined-model-selector.tsx:201` 均传由 native/compact 算出的 scrolling，当前调用链等价。

确认接口复用 `ConfirmDialogInput`，队列 id 防止直接重复结算，卸载时 active 和 queued 均 false；上下屏由 `agent-tracks.tsx:77-79` 的 surface 参数选择。UI 用现有 `AdaptiveModalSheet`、`Button` 和 theme token，但 `utils/confirm-dialog.ts:29` 的原生实现是系统 Alert，并不存在一个被复用的原版确认框组件；此处是新组合，是否满足“外观用原版确认对话框组件”需设计确认。新样式使用 token，无新增 `useUnistyles()` 或尺寸常量；新增九种语言的 confirm 文案，无说明段落。

## 检查

`npm run typecheck` 一次通过；34 个改动文件 `npm run lint -- ...` 0 warnings / 0 errors；`git diff --check` 通过。按仓库根目录直接运行 7 个指定 `npx vitest`：2 文件通过、5 文件导入阶段失败（3 个 `Unexpected token 'typeof'`，2 个 `window.matchMedia is not a function`），根目录未加载 app 的 vitest 配置。随后在 `packages/app` 工作区对同 7 个文件各运行一次指定命令，7 文件全部通过（20 项）；日志 `/tmp/thor-checks/p2-07-app-*.log`。这些通过不消除上面的覆盖缺口。未运行 format 写入、全套测试、Gradle/APK，未启动 Metro、模拟器或 daemon。

## SUMMARY 引用抽查

以下以 HEAD 为准，核对 `thor-results/P2-07/SUMMARY.md`：

- `input.tsx:339` 附件菜单：正确；`:2230` compact 传入：正确。
- `menu-context.ts:106`：是参数列表位置；实际 compact 计算在 `:119`，引用不完整。
- `composer/index.tsx:2553,2572` Issue/PR picker 和 override：正确。
- `model-sheet.tsx:338,387` 两个 sheet override：正确。
- `agent-controls/index.tsx:1275,1281,1525,1562` 对应思考、模式、feature 透传：正确。
- `bottom-confirm-dialog.ts:48,62,72` 接口、结算、卸载清理：正确；其并发 UI 行为仍有问题 3。
- `picker-focus.ts:17`、`composer/index.tsx:1786,1868` 调用：正确；“键盘还给下屏”的结论缺真机证据。
- SUMMARY 表遗漏插件附件来源和子 agent / 任务 track 的 Modal 路径，见问题 1、2；仅列出的控件不能证明下屏一律无 Modal。
