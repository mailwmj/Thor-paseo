# GATE-A 修复

## 改动

1. `packages/app/src/dual-screen/composer/bottom-composer.tsx:62` 将唯一 `ConsoleShell` 放到稳定的 `ComposerDock` 内容槽，编辑器仍按 workspace/tab/target 建立 scope 和 key。编辑器的 fullscreen 状态回传给 dock（`:182`）；ready 空档使用同一 shell 和禁用输入框。下屏 tab 仍由 `console-tab-store.ts` 持有。
2. `packages/app/src/panels/agent-tracks.tsx:100` 记录同工作区、跨工作区及 provider 子 agent 的用户操作；`:144` 记录 Changes，`:165` 和 `subagents/parent/pill.tsx:24` 记录返回父 agent。`src/dual-overlays.ts:60` 是上游调用入口。上屏 tab 原有回调仍记录 revision，审批导航不调用这些入口。`approval-takeover-model.ts` 在结束时核对当前目标是否仍是最后一次审批导航的 agent；host 在执行恢复前重新读取上屏状态。若尚未 ready，最多等待 10 秒，超时或目标不匹配则不恢复。等待时若新审批到达，保留原基线和用户选择标记，更新为新审批的导航目标；新的抢占再次清理下屏弹层。关闭开关时 helper 不改 revision。
3. `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx` 只在队列从空进入接管时调用清理。`overlays/approval-preemption.tsx:8` 取消活动和排队的确认、关闭底屏 Gorhom 栈并收起键盘；provider 在 `bottom-screen-providers.tsx:81`，结束后不重开。
4. `subagents/select.ts:191`、`subagents/subagent-list-item.tsx:1` 和 `components/model-browser.tsx:1194` 补共享抽取或接入标记。

## 验证

均从 `packages/app` 执行 `npx vitest run <file> --bail=1`。本轮重跑组装和 model；其他为先前修复的结果：

- `dual-screen/composer/approval-assembly.test.tsx`：9/9。真实 `BottomComposerScreen`、layout store、审批 host、确认 host 和模型控件组装；覆盖同工作区返回、跨工作区 ready 空档、连续审批、track 同/跨工作区选择、确认队列取消、模型 sheet 关闭、新建和关闭上屏标签、未 ready 超时及等待期间新审批到达。记录 host 挂载次数并检查底屏 tab 保留。
- `dual-screen/composer/assembly.test.tsx`：6/6；`bottom-composer.test.tsx`：2/2；`bottom-composer.surface-measure.test.tsx`：2/2。
- `dual-screen/console/console-shell.test.tsx`：11/11；`approval/approval-takeover-model.test.ts`：20/20；`approval-takeover-controller.test.tsx`：9/9；`approval-takeover-integration.test.tsx`：7/7；`approval-takeover-components.test.tsx`：11/11。
- `dual-screen/bottom-screen-overlays.test.tsx`：2/2；`overlays/bottom-confirm-dialog.test.ts`：5/5；`overlays/bottom-confirm-dialog-host.test.tsx`：5/5；`dual-overlays.test.ts`：2/2；`panels/agent-tracks.layout-compact.test.tsx`：3/3。
- 仓库根 `npm run typecheck`、改动文件 `npm run lint -- <files>`、`npm run format:files -- <files>`、`git diff --check` 通过。

组装测试使用路由函数替身模拟上屏切换，原生 Gorhom sheet 栈、浮层、拖拽和 Expo 路由在 jsdom 中使用测试替身；通过包装真实 host 统计挂载。由于 Vitest 无法执行 Metro 的开关开启条件 require，track 测试替换根级 helper 为其开启分支；关闭分支另由 `dual-overlays.test.ts` 验证。`@floating-ui/react-native` 和 `react-native-draggable-flatlist` 直接加载的 React Native Flow 在 Node 中无法解析，因此替换原生边界。测试不证明真实路由提交、系统键盘和原生 sheet 动画时序。

## 真机验证

双屏依次验证 A→B 审批、跨工作区 ready 空档、连续审批后恢复 A，以及接管期间新建或关闭上屏标签、从 track 选同/跨工作区子 agent 后保留用户选择。检查未 ready 时的等待和超时放弃。确认活动及排队请求均取消且旧操作不执行；模型、思考档位、权限、加号、Combobox 和菜单打开时到达审批，确认下屏 sheet 与 IME 收起、审批可操作、结束后不重开。检查 fullscreen、草稿、键盘位移、五个下屏 tab 选择及单屏/开关关闭路径。记录跨 root 请求身份和提交次数；本次未运行设备、Metro、daemon 或 Gradle/APK。
