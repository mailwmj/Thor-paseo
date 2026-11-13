# P2-07 输入区的弹层在下屏

代码基线是合并 `origin/main`（`29ed6fd55`）后的 P2-06 分支；下面的文件:行号按“下屏弹层一律 sheet”的裁决提交核对。没有改 `src/dual-screen/composer/` 的发送与编辑归属、`packages/app/modules/`、`dual-screen-store.ts`、`src/dual-screen/shared/`，没有改全局断点，也没有调用 `setLayoutMode`。

## 第二行控件的弹层和处理方式

双层模式下 `Composer` / `MessageInput` 已经带着下屏尺寸（P2-06 的 `compactLayout`、`surfaceHeight`）。这一卡只把“这块 surface 是紧凑的”继续传进原版弹层，不新建弹层引擎，也不复制组件。

| 控件                             | 原版弹层                                                                                                                | 下屏处理                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “+” 附件菜单                     | `DropdownMenu compactMode="sheet"`（[input.tsx](../../packages/app/src/composer/input/input.tsx:340)）                  | `MenuRoot` 有可选 `isCompactLayout`（[menu-context.ts](../../packages/app/src/components/ui/menu/menu-context.ts:104)、[menu-root.tsx](../../packages/app/src/components/ui/menu/menu-root.tsx:38)）；输入框把 P2-06 的 `compactLayout` 传进去（[input.tsx](../../packages/app/src/composer/input/input.tsx:2231)）。菜单在下屏的 `SheetHostScope`/stack 里开 sheet                                                                                                                                                                                                                                                                      |
| 附件菜单里的图片、文件           | 系统 `ImagePicker` / `DocumentPicker`                                                                                   | 只能开在上屏，接受；返回后把焦点和键盘还给下屏输入框（见 O5 一节）。菜单项在 [composer/index.tsx](../../packages/app/src/composer/index.tsx:2233)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 附件菜单里的 Issue/PR            | 搜索用 `Combobox`（[composer/index.tsx](../../packages/app/src/composer/index.tsx:2557)）                               | 下屏传 `isCompactLayout`（`:2576`），走 compact sheet（[combobox.tsx](../../packages/app/src/components/ui/combobox.tsx:1335)），不进入桌面分支的 RN `Modal`                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 插件附件来源                     | 来源菜单项打开 `Combobox`（[picker.tsx](../../packages/app/src/plugins/attachments/picker.tsx:183)）                    | `usePluginAttachmentPicker` 增加可选 `overlayCompactLayout`（`:46`），由 composer 从 `resolveOverlayCompactLayout` 取值传入（[composer/index.tsx](../../packages/app/src/composer/index.tsx:1435)）；下屏固定走 compact sheet，不落到宽屏 `Modal`                                                                                                                                                                                                                                                                                                                                                                                        |
| 模型 + 思考档位                  | 折叠后的 `CompactModelSheet`（`AdaptiveModalSheet` + `ModelBrowser`）                                                   | 紧凑分支传 `isCompact`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1320)）；两个 sheet 显式带 `isCompactLayout`（[model-sheet.tsx](../../packages/app/src/composer/agent-controls/model-sheet.tsx:338)、`:387`）。`ModelBrowser` 的列表按调用方算好的 `scrolling` 分支（[model-browser.tsx](../../packages/app/src/components/model-browser.tsx:1197)）                                                                                                                                                                                                                                                        |
| 思考档位（展开项）               | `Combobox`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1275)）                                | 带 `isCompactLayout` 走 compact sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 权限模式                         | `AgentModeControl` → `Combobox`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1281)）           | sheet 分支传入 surface 断点，走 compact sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| provider features 选择器         | `SheetFeatureItem` 的 `Combobox`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1525)、`:1562`） | 同上                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 子 agent / 任务 / 后台任务 track | 每个胶囊一个 `MenuRoot compactMode="sheet"`（[tracks.tsx](../../packages/app/src/composer/tracks.tsx:120)）             | `ComposerTrackPill` 增加可选 `overlayCompactLayout`（`:90`）。下屏由 `bottom-composer.tsx` 的 `OVERLAY_COMPACT_LAYOUT` 固定传 true（[bottom-composer.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.tsx:51)），经 `AgentTracks`（[agent-tracks.tsx](../../packages/app/src/panels/agent-tracks.tsx:56)）传到子 agent（[track.tsx](../../packages/app/src/subagents/track.tsx:122)）、任务（[task-list/index.tsx](../../packages/app/src/composer/task-list/index.tsx:43)）和后台任务（[background-work/index.tsx](../../packages/app/src/background-work/index.tsx:44)），面板在本窗口开 sheet；上屏不传，仍是 popover |
| 插件 composer 胶囊               | 插件按钮的 `MenuRoot compactMode="sheet"`（[view.tsx](../../packages/app/src/plugins/buttons/view.tsx:340)）            | 同一根轨道，同一份值：`PluginComposerPills` 把 `overlayCompactLayout` 交给按钮（`:606`），胶囊菜单在下屏开 sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 改动统计                         | 打开工作区 changes 标签，不是弹层                                                                                       | 不变                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

下屏有两个值，名字分开：`compact` / `isCompactLayout` 是 composer 自身布局（继续用 `useBottomSurfaceMetrics` 的真实宽度），`overlayCompactLayout` 是交给弹层的值，在下屏固定为 true（[surface-compact.ts](../../packages/app/src/dual-screen/overlays/surface-compact.ts:14)）。理由见“已裁决”一节。

上游文件不直接 import `src/dual-screen/`：`composer/index.tsx` 与 `panels/agent-tracks.tsx` 只 import 根目录的 [dual-overlays.ts](../../packages/app/src/dual-overlays.ts:19)。开关关闭时该文件用条件 `require` 换成无副作用版本（`resolveOverlayCompactLayout` 返回 `undefined`、`runWithPickerFocus` 直接跑 `run`、`confirmBottomDialog` 为 `undefined`，调用方回退到 `confirmDialog`），和 `dual-top-clean.ts` / `dual-build-mount.tsx` 同一写法；类型一律用 `typeof import(...)`，构建时抹掉。

三个原版原语各有一个可选参数，上游调用点不传时行为与原来一致：

- `AdaptiveModalSheet`：`isCompactLayout`（[adaptive-modal-sheet.tsx](../../packages/app/src/components/adaptive-modal-sheet.tsx:568)，判定在 `:663`）。
- `Combobox`：`isCompactLayout`（[combobox.tsx](../../packages/app/src/components/ui/combobox.tsx:141)）。
- `MenuRoot` / `useMenuState`：`isCompactLayout`（[menu-context.ts](../../packages/app/src/components/ui/menu/menu-context.ts:104)）。

下屏 provider 树在原来的 `BottomSheetModalProvider` 和 `thor-bottom-floating-panels` portal host 里面再包一层 `SheetHostScope`，并把确认框宿主挂在这里（[bottom-screen-providers.tsx](../../packages/app/src/dual-screen/bottom-screen-providers.tsx:79)）。下屏打开的 sheet 因此只进下屏的 host 和栈；上屏 provider 树没有改动。

## 核对报告 1–6 的处理

1. **插件附件选择器（阻断）**：`usePluginAttachmentPicker` 的可选 `overlayCompactLayout`（[picker.tsx](../../packages/app/src/plugins/attachments/picker.tsx:46)）接到 `Combobox` 的 `isCompactLayout`（`:183`）；composer 传 `resolveOverlayCompactLayout(isBottomSurface)`（[composer/index.tsx](../../packages/app/src/composer/index.tsx:1435)），下屏固定 true。其他调用点不传，仍按窗口断点。测试：`src/plugins/attachments/picker-compact-layout.test.tsx`（3 项，打开来源菜单后 compact 走 sheet、宽屏仍走 popover、省略时回退窗口）。
2. **子 agent / 任务 track（阻断）**：`AgentTracks` 新增可选 `overlayCompactLayout`（[agent-tracks.tsx](../../packages/app/src/panels/agent-tracks.tsx:56)），由下屏 composer 传固定 true（[bottom-composer.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.tsx:317)，常量在 `:51`）；它依次传给任务（`:146`）、子 agent / 后台任务（`:143`、`:157`）和插件胶囊（`:164`），再由 `ComposerTrackPill` 交给 `MenuRoot`（[tracks.tsx](../../packages/app/src/composer/tracks.tsx:120)）。上屏和单屏不传。测试：`src/composer/task-list/compact-layout.test.tsx`（3 项，真实任务胶囊到 `MenuRoot`：compact 开 sheet、宽屏开 popover、省略回退窗口）、`src/panels/track-compact-layout.test.tsx`（2 项，子 agent 与后台任务轨道把 surface 量交给自己的胶囊）、`src/dual-screen/composer/bottom-composer.surface-measure.test.tsx`（2 项，538dp 布局与弹层都紧凑；620dp 布局走宽屏分支、弹层仍是 sheet）。
3. **并发确认（阻断）**：宿主改成按请求呈现（[bottom-confirm-dialog-host.tsx](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.tsx:45)）。`presented` 记住正在显示或正在退场的那个请求，队列由 `settleBottomConfirm` 推进（[bottom-confirm-dialog.ts](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:62)）。关闭时先把 `visible` 置 false（`:63-67`），sheet 带着自己的内容退场，只有 `onDismiss`（`:101`，即 dismiss 完成）才清空 `presented`（`:73`）并让下一条挂载（`:50-53`）；每条请求一个 sheet 实例（`:97`），所以迟到回调只可能命中它自己的请求。选这一种而不是只换 key：`visibility-tracker.ts:129-136` 在 dismiss 后停在 `dismissing`，必须先看到 `visible: false` 才会回到 `closed` 再 present，单纯换 key 会让旧 sheet 在退场动画里被直接卸载。测试：`src/dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`（5 项，用真实的 `useIsolatedBottomSheetVisibility`/tracker 和模拟 gorhom 回调：按钮结算、按钮后等 dismiss 完成才出下一条、backdrop/下滑/Back 走同一序列、迟到回调不结算也不隐藏下一条、宿主卸载全部结算 false）。
4. **系统选择器返回补焦点（重要）**：native 先 `blur()` 再 `focus()`（[picker-focus.ts](../../packages/app/src/dual-screen/overlays/picker-focus.ts:39)），因为 `TextInputState.focusTextInput` 在 RN 仍记录该输入框为 focused 时直接返回、不发原生 focus 命令（`react-native/Libraries/Components/TextInput/TextInputState.js:88-95`）。选择成功、取消、抛异常三条返回统一走 `runWithPickerFocus` 的 `finally`（`:60`），两个调用点分别接在 [composer/index.tsx](../../packages/app/src/composer/index.tsx:1798) 和 `:1885`。测试：`src/dual-screen/overlays/picker-focus.test.ts`（11 项：blur 在 focus 之前、无 blur 时仍 focus、上屏不动、web 重试；图片与文件两种返回形态各有成功、取消、异常）。
5. **测试覆盖（重要）**：见下面“测试”。新增的 7 个文件覆盖了插件来源、两条 track、surface 量到控件、下屏 sheet 的 host 与栈、两种 picker 的三种返回和并发确认的真实生命周期；省略参数与单屏/开关关闭的回退由每个 compact 覆盖测试的第三项固定。
6. **上游标记（建议）**：`// THOR(bottom-overlays): …` 已补在薄接入处：`adaptive-modal-sheet.tsx:662`、`combobox.tsx:1334`、`menu-context.ts:119`、`input.tsx:339`、`input.tsx:2237`、`tracks.tsx:119`、`task-list/index.tsx:42`、`subagents/track.tsx:121`、`background-work/index.tsx:43`、`agent-tracks.tsx:23`、`bottom-composer.tsx:316`、`plugins/attachments/picker.tsx:182`、`plugins/buttons/view.tsx:339`、`composer/index.tsx:1338`、两个 subagent hook（`use-archive-subagent.ts:19`、`use-detach-subagent.ts:20`）。测试和语言资源没有加。

## 下屏确认框

`utils/confirm-dialog.ts` 原样不动（它的 `Alert.alert` 在 Android 上开在上屏，O4）。下屏版本是 [bottom-confirm-dialog.ts](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:48)：

- 参数与 `confirmDialog` 相同（`ConfirmDialogInput`），返回 `Promise<boolean>`；确定 `true`，取消/手势关闭/宿主卸载 `false`。
- 同一个请求重复关闭只结算一次（[settleBottomConfirm](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:62) 以 active id 判定）。
- 同时发起两个确认时排队，先结算的让下一个成为 active；呈现交给宿主，一次只画一个 sheet。
- 宿主卸载时队列一起以 `false` 结算（[resetBottomConfirmDialogs](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:72)）。
- 外观复用原版 `AdaptiveModalSheet` + `Button`，默认按钮文案走 i18n（`common.actions.confirm`，九个 locale 都补了这一项）。下屏不用 RN `Modal` 和 `Alert.alert`。

调用处由“代码在哪块屏”决定：下屏的 `AgentTracks` 把 `confirmBottomDialog` 交给 archive/detach 两个 hook（[agent-tracks.tsx](../../packages/app/src/panels/agent-tracks.tsx:83)），两个 hook 各有一个可选 `confirm` 参数，默认仍是 `confirmDialog`。上屏和单屏调用点没有改动。

## O5：系统选择器返回后补焦点

图片和文件选择返回后，下屏调用 [restoreBottomSurfaceInputFocus](../../packages/app/src/dual-screen/overlays/picker-focus.ts:31)：native 先 blur 再 focus，web 沿用 `focusWithRetries`。两条 pick 路径经 `runWithPickerFocus` 统一在 `finally` 里补焦点，所以取消和抛异常也会调用。只在 `isBottomSurface` 时生效，上屏行为不变。

## 测试

新增 / 改写 10 个文件，35 项；连同已有的确认框语义和 `AdaptiveModalSheet` / 菜单 / `Combobox` 三个 compact 覆盖文件，共 14 个文件、49 项，全部单独在 `packages/app` 下运行通过（`npx vitest run <文件> --bail=1`，输出先写 `/tmp/p2-07-fix-*.log`）：

- 并发确认宿主的真实生命周期（[bottom-confirm-dialog-host.test.tsx](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.test.tsx)），5 项。
- 下屏确认框结算语义（[bottom-confirm-dialog.test.ts](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.test.ts)），5 项。
- 两种 picker 的成功、取消、异常与 blur→focus（[picker-focus.test.ts](../../packages/app/src/dual-screen/overlays/picker-focus.test.ts)），11 项。
- 下屏 provider 树挂自己的 sheet 栈、sheet host scope、portal host 和确认框宿主；从下屏轨道打开的 sheet 落在下屏 host 和栈，上屏 host 没有收到（[bottom-screen-overlays.test.tsx](../../packages/app/src/dual-screen/bottom-screen-overlays.test.tsx)），2 项。
- surface 量到轨道与 composer，含 620dp 一例（[bottom-composer.surface-measure.test.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.surface-measure.test.tsx)），2 项。
- 下屏弹层值固定为 true、上屏回退窗口断点（[surface-compact.test.ts](../../packages/app/src/dual-screen/overlays/surface-compact.test.ts)），2 项。
- 轨道布局值：538dp 下屏 + 宽屏窗口时插件胶囊按 compact 布局，上屏/单屏回退窗口断点（[agent-tracks.layout-compact.test.tsx](../../packages/app/src/panels/agent-tracks.layout-compact.test.tsx)），3 项。
- 开关关闭时不求值 `src/dual-screen/`：`@/dual-overlays` 回退、`@/composer` 与 `@/panels/agent-tracks` 可导入，并断言拿到的是“dual-screen 模块被求值”这个特定错误（[dual-overlays.test.ts](../../packages/app/src/dual-overlays.test.ts)），2 项。
- 任务胶囊到 `MenuRoot` 的 sheet/popover 分支（[compact-layout.test.tsx](../../packages/app/src/composer/task-list/compact-layout.test.tsx)），3 项。
- 子 agent 与后台任务轨道把量交给胶囊（[track-compact-layout.test.tsx](../../packages/app/src/panels/track-compact-layout.test.tsx)），2 项。
- 插件附件来源到 `Combobox` 的 sheet/popover 分支（[picker-compact-layout.test.tsx](../../packages/app/src/plugins/attachments/picker-compact-layout.test.tsx)），3 项。

回归（每个文件单独跑）：`bottom-confirm-dialog.test.ts`、`adaptive-modal-sheet.test.tsx`、`adaptive-modal-sheet.compact-override.test.tsx`、`menu-compact-override.test.tsx`、`combobox-compact-override.test.tsx`、`menu-context.test.tsx`、`menu-root.test.tsx`、`archive-subagent.test.ts`、`detach-subagent.test.ts`、`bottom-composer.test.tsx`、`plugins/buttons/model.test.ts`、`background-work/host.test.ts` 全部通过。没有跑整个测试套件。

## 上游文件改动

| 文件（相对 `packages/app`）                                                           | 新增 / 删除 | 作用                                      |
| ------------------------------------------------------------------------------------- | ----------: | ----------------------------------------- |
| `src/components/adaptive-modal-sheet.tsx`                                             |      10 / 1 | 可选 surface 断点                         |
| `src/components/model-browser.tsx`                                                    |       4 / 2 | sheet 列表按调用方的 `scrolling`          |
| `src/components/ui/combobox.tsx`                                                      |      14 / 1 | 可选 surface 断点                         |
| `src/components/ui/menu/menu-context.ts`                                              |       6 / 1 | 可选 surface 断点                         |
| `src/components/ui/menu/menu-root.tsx`                                                |       4 / 1 | 同上，透传                                |
| `src/composer/agent-controls/index.tsx`                                               |      13 / 1 | 紧凑分支透传                              |
| `src/composer/agent-controls/mode-control.tsx`                                        |       9 / 1 | 透传给 `Combobox`                         |
| `src/composer/agent-controls/model-sheet.tsx`                                         |       7 / 1 | 折叠 sheet 用 surface 断点                |
| `src/composer/index.tsx`                                                              |      17 / 7 | 插件来源、Issue/PR 覆盖、选择器返回补焦点 |
| `src/composer/input/input.tsx`                                                        |       7 / 1 | 附件菜单覆盖                              |
| `src/composer/task-list/index.tsx`                                                    |      12 / 2 | 可选 surface 断点                         |
| `src/composer/tracks.tsx`                                                             |       9 / 1 | 可选 surface 断点                         |
| `src/background-work/index.tsx`                                                       |       4 / 0 | 可选 surface 断点                         |
| `src/dual-screen/bottom-screen-providers.tsx`                                         |       9 / 1 | `SheetHostScope` + 确认框宿主             |
| `src/dual-screen/composer/bottom-composer.tsx`                                        |       2 / 0 | 把 surface 量交给轨道                     |
| `src/dual-screen/overlays/bottom-confirm-dialog.ts`、`bottom-confirm-dialog-host.tsx` |     221 / 0 | 下屏确认框与按请求呈现                    |
| `src/dual-screen/overlays/picker-focus.ts`                                            |      69 / 0 | 选择器返回补焦点                          |
| `src/i18n/resources/*.ts`                                                             |    各 1 / 0 | `common.actions.confirm`                  |
| `src/panels/agent-tracks.tsx`                                                         |      19 / 4 | surface 量与本屏确认交给轨道              |
| `src/plugins/attachments/picker.tsx`                                                  |       8 / 0 | 可选 surface 断点                         |
| `src/plugins/buttons/view.tsx`                                                        |      23 / 3 | 插件胶囊菜单用 surface 断点               |
| `src/subagents/track.tsx`                                                             |       5 / 0 | 可选 surface 断点                         |
| `src/subagents/use-archive-subagent.ts`                                               |      10 / 4 | 可选 `confirm`                            |
| `src/subagents/use-detach-subagent.ts`                                                |      10 / 4 | 可选 `confirm`                            |
| `test-stubs/react-native-unistyles.ts`                                                |       1 / 0 | 测试主题 zinc                             |

“上游调用点不变”的依据：所有新参数都是可选的，默认表达式在省略时就是原来的 `useIsCompactFormFactor()`；只有下屏调用点（P2-06 传入的 `compactLayout` / `isBottomSurface`）显式传值。`git diff` 里没有 `src/dual-screen/dual-screen-store.ts`、`src/dual-screen/shared/`、`packages/app/modules/`。

## 检查

- `npm run typecheck` 通过；全部改过文件 `npm run lint -- <路径>` 0 warning / 0 error，`npm run format:files` 写入后 `format:check:files` 通过，`git diff --check` 通过。
- 没有启动 Metro、模拟器或 dev daemon，没有运行 Gradle / APK 编译。

## 已裁决：下屏弹层一律 sheet，不看宽度

下屏落到 RN `Modal` 是正确性问题（弹到上屏，P2-01 O3 还有崩溃风险），不是布局选择；P2-02 实测开盖瞬间下屏密度会跳变，按 320 算宽度就是 620dp，≥600 的窗口真实存在。因此下屏只保留两个值：

- `compact` / `isCompactLayout`：composer 自身布局，继续用 `useBottomSurfaceMetrics` 的真实宽度（[bottom-composer.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.tsx:96)）。
- `overlayCompactLayout`：交给弹层的值，由 [resolveOverlayCompactLayout](../../packages/app/src/dual-screen/overlays/surface-compact.ts:14) 在下屏固定为 true，上屏和单屏返回 `undefined`（仍按窗口断点）。它经 `Composer` 传给插件来源、消息输入框的附件菜单、Issue/PR 搜索、模型 / 思考 / 权限 / feature 选择器（[composer/index.tsx](../../packages/app/src/composer/index.tsx:1340)），经 `bottom-composer.tsx` 传给 track 轨道（`:51`）；确认框宿主本来就固定 `isCompactLayout`（[bottom-confirm-dialog-host.tsx](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.tsx:99)）。

上游的接线也守住了工程约束：`git diff origin/thor..HEAD -- packages/app/src | grep '^+.*from "@/dual-screen'` 只在 `src/dual-screen/` 内部的文件里出现，上游只 import `@/dual-overlays`。

轨道还有第三个值：`AgentTracks` 的 `compactLayout` 是**布局**（插件胶囊的密度、changes 视图），下屏由 composer 传真实宽度（[bottom-composer.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.tsx:328)），因为 `AgentTracks` 在另一个窗口里，`useIsCompactFormFactor()` 读到的是上屏断点。测试见下：538dp 且窗口为宽屏时胶囊仍按 compact 布局（[agent-tracks.layout-compact.test.tsx](../../packages/app/src/panels/agent-tracks.layout-compact.test.tsx)），620dp 时布局走宽屏、弹层仍走 sheet。

## 家里真机验收

- [ ] 双屏下屏点模型和思考档位：“模型”sheet 在下屏弹出，模型浏览页也叠在下屏，可触摸、可关闭，列表是紧凑列表而不是桌面列表。
- [ ] 点权限模式：在下屏弹紧凑 sheet，选择后关闭；上屏不出现弹层。
- [ ] 点“+”：附件菜单在下屏弹 sheet；选“图片”/“文件”时系统选择器出现在上屏（接受），返回后下屏输入框重新获得焦点、键盘恢复，可以直接继续打字。三种返回都看：选中文件、在选择器里取消、以及选择器报错后再点输入框。
- [ ] 点附件菜单里的 Issue/PR：下屏弹搜索 sheet，能输入、能选。
- [ ] 安装一个提供附件来源的插件，在下屏“+”里选它的来源：搜索 sheet 在下屏弹出，不在上屏。
- [ ] 下屏点任务、子 agent、后台任务胶囊：面板都在下屏弹 sheet；上屏对应胶囊仍是 popover。
- [ ] 在下屏子代理胶囊上 archive/detach：确认框在下屏弹出，确定执行、取消无副作用；快速连续触发两个（例如先把两个确认排队，再用下滑、backdrop、Back 各关一个），每关掉一个都能看到下一个，而且下一个不会出现在已经消失的 sheet 里。
- [ ] 打开下屏 sheet 时点“+”或权限模式，确认新开内容只进下屏；关闭后回到下屏输入区，上屏会话没有变化。
- [ ] 把下屏窗口做宽（平板横屏 / 分屏 ≥600dp）：composer 用宽屏布局，但模型、思考档位、权限模式、“+”、插件来源、Issue/PR、任务与子 agent 胶囊仍在**下屏**弹 sheet，上屏不出现 `Modal`。
- [ ] 单屏 / 双屏开关关闭时，模型、思考档位、权限模式、“+”、任务与子 agent 胶囊仍是原版弹出形态。

JS 测试只证明 provider 归属、判定、队列和 Promise 语义，以及焦点调用的顺序；不能证明 Android Presentation 的实际绘制、触摸、键盘恢复动画和真实 Gorhom 栈行为，需要上面真机清单。
