# P2-07 输入区的弹层在下屏

代码基线是合并 `origin/main`（`29ed6fd55`）后的 P2-06 分支；下面的文件:行号按代码提交 `07b1aa332` 核对（之后的提交只新增本报告）。没有改 `src/dual-screen/composer/`（P2-06 目标派生、发送归属、单一编辑器），没有改 `packages/app/modules/`、`dual-screen-store.ts`、`src/dual-screen/shared/`，没有改全局断点，也没有调用 `setLayoutMode`。

## 第二行控件的弹层和处理方式

双层模式下 `Composer` / `MessageInput` 已经带着下屏尺寸（P2-06 的 `compactLayout`、`surfaceHeight`）。这一卡只把“这块 surface 是紧凑的”继续传进原版弹层，不新建弹层引擎，也不复制组件。

| 控件                     | 原版弹层                                                                                                                                                     | 下屏处理                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “+” 附件菜单             | `DropdownMenu compactMode="sheet"`（[input.tsx](../../packages/app/src/composer/input/input.tsx:317)，菜单在 `:339`）                                        | `MenuRoot` 增加可选 `isCompactLayout`（[menu-context.ts](../../packages/app/src/components/ui/menu/menu-context.ts:106)、[menu-root.tsx](../../packages/app/src/components/ui/menu/menu-root.tsx:46)）；输入框把 P2-06 的 `compactLayout` 传进去（[input.tsx](../../packages/app/src/composer/input/input.tsx:2230)）。菜单在下屏的 `SheetHostScope`/stack 里开 sheet，内容可触摸                                                                                                             |
| 附件菜单里的图片、文件   | 系统 `ImagePicker` / `DocumentPicker`                                                                                                                        | 只能开在上屏，接受；返回后把焦点和键盘还给下屏输入框（见 O5 一节）。菜单项仍在 [composer/index.tsx](../../packages/app/src/composer/index.tsx:2196)                                                                                                                                                                                                                                                                                                                                           |
| 附件菜单里的 Issue/PR    | 搜索用 `Combobox`（[composer/index.tsx](../../packages/app/src/composer/index.tsx:2553)）                                                                    | 下屏传 `isCompactLayout`（`:2572`），`Combobox` 走 compact sheet（[combobox.tsx](../../packages/app/src/components/ui/combobox.tsx:1334)），不进入桌面分支的 RN `Modal`                                                                                                                                                                                                                                                                                                                       |
| 模型 + 思考档位          | 折叠后的 `CompactModelSheet`（`AdaptiveModalSheet` + `ModelBrowser`，[model-sheet.tsx](../../packages/app/src/composer/agent-controls/model-sheet.tsx:161)） | `ControlledAgentControls` 的紧凑分支把 `isCompact` 传进 `CompactModelSheet`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1320)）；两个 sheet（模型、模型浏览）显式带 `isCompactLayout`（[model-sheet.tsx](../../packages/app/src/composer/agent-controls/model-sheet.tsx:338)、`:387`）。`ModelBrowser` 的列表原本再读窗口断点，现在按调用方已经算好的 `scrolling === "sheet"` 分支（[model-browser.tsx](../../packages/app/src/components/model-browser.tsx:1197)） |
| 思考档位（展开项）       | `Combobox`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1275)）                                                                     | 带 `isCompactLayout` 走 compact sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 权限模式                 | `AgentModeControl` → `Combobox`（[mode-control.tsx](../../packages/app/src/composer/agent-controls/mode-control.tsx:236)）                                   | sheet 分支传入 surface 断点（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1281)），走 compact sheet                                                                                                                                                                                                                                                                                                                                                                   |
| provider features 选择器 | `SheetFeatureItem` 的 `Combobox`（[index.tsx](../../packages/app/src/composer/agent-controls/index.tsx:1525)、`:1562`）                                      | 同上，带 `isCompactLayout`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 改动统计                 | 打开工作区 changes 标签，不是弹层                                                                                                                            | 不变                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

三个原版原语各加了一个可选参数，上游调用点不传时行为与原来一致：

- `AdaptiveModalSheet`：`isCompactLayout`（[adaptive-modal-sheet.tsx](../../packages/app/src/components/adaptive-modal-sheet.tsx:568)、判定在 `:662`）。
- `Combobox`：`isCompactLayout`（[combobox.tsx](../../packages/app/src/components/ui/combobox.tsx:141)）。
- `MenuRoot` / `useMenuState`：`isCompactLayout`（[menu-context.ts](../../packages/app/src/components/ui/menu/menu-context.ts:113)）。

下屏 provider 树现在在原来的 `BottomSheetModalProvider` 和 `thor-bottom-floating-panels` portal host 里面再包一层 `SheetHostScope`，并把确认框宿主挂在这里（[bottom-screen-providers.tsx](../../packages/app/src/dual-screen/bottom-screen-providers.tsx:79)）。下屏打开的 sheet 因此只进下屏的 host 和栈；上屏 provider 树没有改动。

## 下屏确认框

`utils/confirm-dialog.ts` 原样不动（它的 `Alert.alert` 在 Android 上开在上屏，O4）。下屏版本是 [bottom-confirm-dialog.ts](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:48)：

- 参数与 `confirmDialog` 相同（`ConfirmDialogInput`），返回 `Promise<boolean>`；确定 `true`，取消/手势关闭/宿主卸载 `false`。
- 同一个请求重复关闭只结算一次（[settleBottomConfirm](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:62) 以 active id 判定）。
- 同时发起两个确认时排队，先结算的让下一个成为 active；宿主卸载时队列一起以 `false` 结算（[resetBottomConfirmDialogs](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.ts:72)）。
- 外观复用原版 `AdaptiveModalSheet` + `Button`，默认按钮文案走 i18n（`common.actions.confirm`，九个 locale 都补了这一项），见 [bottom-confirm-dialog-host.tsx](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.tsx:18)。下屏不用 RN `Modal` 和 `Alert.alert`。

调用处由“代码在哪块屏”决定：下屏的 `AgentTracks` 把 `confirmBottomDialog` 交给 archive/detach 两个 hook（[agent-tracks.tsx](../../packages/app/src/panels/agent-tracks.tsx:77)），两个 hook 各加了一个可选 `confirm` 参数，默认仍是 `confirmDialog`（[use-archive-subagent.ts](../../packages/app/src/subagents/use-archive-subagent.ts:19)、[use-detach-subagent.ts](../../packages/app/src/subagents/use-detach-subagent.ts:20)）。上屏和单屏调用点没有改动。

## O5：系统选择器返回后补焦点

图片和文件选择返回后，下屏调用 [restoreBottomSurfaceInputFocus](../../packages/app/src/dual-screen/overlays/picker-focus.ts:17)：原生直接 `focus()`，web 沿用 `focusWithRetries`。接线在原来的两个 pick 回调里（[composer/index.tsx](../../packages/app/src/composer/index.tsx:1786)、`:1868`），只在 `isBottomSurface` 时生效，上屏行为不变。

## 测试

新增 7 个文件，20 项，全部通过（每个文件单独 `npx vitest run <文件> --bail=1`，输出先写 `/tmp`）：

- 下屏确认框结算：确定、取消、重复关闭、并发排队、卸载（[bottom-confirm-dialog.test.ts](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog.test.ts)），5 项。
- 确认框宿主的按钮和卸载（[bottom-confirm-dialog-host.test.tsx](../../packages/app/src/dual-screen/overlays/bottom-confirm-dialog-host.test.tsx)），2 项。
- 选择器返回后焦点回到下屏输入框、上屏不动、web 重试（[picker-focus.test.ts](../../packages/app/src/dual-screen/overlays/picker-focus.test.ts)），3 项。
- `AdaptiveModalSheet` 按 surface 判定紧凑 / 宽屏，省略时回退窗口（[adaptive-modal-sheet.compact-override.test.tsx](../../packages/app/src/components/adaptive-modal-sheet.compact-override.test.tsx)），3 项。
- 菜单 compact 覆盖（[menu-compact-override.test.tsx](../../packages/app/src/components/ui/menu/menu-compact-override.test.tsx)），3 项。
- `Combobox` compact 覆盖（[combobox-compact-override.test.tsx](../../packages/app/src/components/ui/combobox-compact-override.test.tsx)），3 项。
- 下屏 provider 树挂着自己的 sheet stack、sheet host scope、portal host 和确认框宿主（[bottom-screen-overlays.test.tsx](../../packages/app/src/dual-screen/bottom-screen-overlays.test.tsx)），1 项。

回归（分别跑，共 15 个既有文件、109 项通过）：`adaptive-modal-sheet.test.tsx`、`menu-context.test.tsx`、`menu-root.test.tsx`、`detach-subagent.test.ts`、`archive-subagent.test.ts`、`i18n/resources.test.ts`、`dual-screen/composer/assembly.test.tsx`、`bottom-composer.test.tsx`、`composer/agent-controls/model-sheet-flow.test.ts`、`input-draft.live.test.tsx`、`toolbar-rails.test.ts`、`mode.test.ts`、`control.test.tsx`、`layout.test.ts`、`model-loading.test.ts`。没有跑整个测试套件。

测试环境的小改动：测试主题补了 `palette.zinc.600`（[test-stubs/react-native-unistyles.ts](../../packages/app/test-stubs/react-native-unistyles.ts:35)），因为 `Combobox` 的 sheet 手柄颜色读它；只影响测试。

## 上游文件改动

| 文件（相对 `packages/app`）                    | 新增 / 删除 | 作用                                  |
| ---------------------------------------------- | ----------: | ------------------------------------- |
| `src/components/adaptive-modal-sheet.tsx`      |       9 / 1 | 可选 surface 断点                     |
| `src/components/model-browser.tsx`             |       4 / 2 | sheet 列表按调用方的 `scrolling`      |
| `src/components/ui/combobox.tsx`               |      13 / 1 | 可选 surface 断点                     |
| `src/components/ui/menu/menu-context.ts`       |       5 / 1 | 可选 surface 断点                     |
| `src/components/ui/menu/menu-root.tsx`         |       4 / 1 | 同上，透传                            |
| `src/composer/agent-controls/index.tsx`        |      13 / 1 | 紧凑分支透传                          |
| `src/composer/agent-controls/mode-control.tsx` |       9 / 1 | 透传给 `Combobox`                     |
| `src/composer/agent-controls/model-sheet.tsx`  |       7 / 1 | 折叠 sheet 用 surface 断点            |
| `src/composer/index.tsx`                       |      10 / 2 | Issue/PR 选择器覆盖、选择器返回补焦点 |
| `src/composer/input/input.tsx`                 |       5 / 1 | 附件菜单覆盖                          |
| `src/dual-screen/bottom-screen-providers.tsx`  |       9 / 1 | `SheetHostScope` + 确认框宿主         |
| `src/i18n/resources/*.ts`                      |    各 1 / 0 | `common.actions.confirm`              |
| `src/panels/agent-tracks.tsx`                  |       5 / 2 | 下屏确认走本屏版本                    |
| `src/subagents/use-archive-subagent.ts`        |       8 / 4 | 可选 `confirm`                        |
| `src/subagents/use-detach-subagent.ts`         |       8 / 4 | 可选 `confirm`                        |
| `test-stubs/react-native-unistyles.ts`         |       1 / 0 | 测试主题 zinc                         |

“上游调用点不变”的依据：所有新参数都是可选的，且默认表达式在省略时就是原来的 `useIsCompactFormFactor()`；只有下屏调用点（P2-06 传入的 `compactLayout` / `isBottomSurface`）显式传值。`git diff --stat` 里没有 `src/dual-screen/composer/`、`src/dual-screen/dual-screen-store.ts`、`src/dual-screen/shared/`、`packages/app/modules/`。

## 检查

- Node 22.20.0（`.tool-versions`）：`npm run build:client`、`npm run build:server`（先补 `packages/*/node_modules`）和最终 `npm run typecheck` 通过；三个提交的 lefthook 也各跑了一遍 format/lint/typecheck。
- 所有改过文件：`npm run lint -- <路径>` 0 error，`npm run format:check:files -- <路径>` 通过，`git diff --check` 通过。
- 没有启动 Metro、模拟器或 dev daemon，没有运行 Gradle / APK 编译，没有 push 到 upstream。

## 家里真机验收

- [ ] 双屏下屏点模型和思考档位：“模型”sheet 在下屏弹出，模型浏览页也叠在下屏，可触摸、可关闭，列表是紧凑列表而不是桌面列表。
- [ ] 点权限模式：在下屏弹紧凑 sheet，选择后关闭；上屏不出现弹层。
- [ ] 点“+”：附件菜单在下屏弹 sheet；选“图片”/“文件”时系统选择器出现在上屏（接受），返回后下屏输入框重新获得焦点、键盘恢复，可以直接继续打字。
- [ ] 点附件菜单里的 Issue/PR：下屏弹搜索 sheet，能输入、能选。
- [ ] 在下屏子代理胶囊上 archive/detach：确认框在下屏弹出，确定执行、取消无副作用；快速重复触发时一次只显示一个。
- [ ] 打开下屏 sheet 时点“+”或权限模式，确认新开内容只进下屏；关闭后回到下屏输入区，上屏会话没有变化。
- [ ] 单屏 / 双屏开关关闭时，模型、思考档位、权限模式、“+”仍是原版弹出形态。

JS 测试只证明 provider 归属、判定和 Promise 语义；不能证明 Android Presentation 的实际绘制、触摸、键盘恢复动画和真实 Gorhom 栈行为，需要上面真机清单。
