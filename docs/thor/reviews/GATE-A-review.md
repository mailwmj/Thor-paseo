必须先修：审批跨标签接管时会重建控制器，丢失接管前的恢复基线。

审查 HEAD `8950c34d8b13ab7aaf7cc9607be4e6ca72f53421`，与 fetch 后 `origin/thor` 一致；范围 `925f42cbe..8950c34d8 -- packages`。以下是静态代码结论，未在真机执行。

## 发现

### 阻断 1｜审批自动切标签会卸载自己的恢复状态

- `packages/app/src/dual-screen/composer/bottom-composer.tsx:82` 原文：`key={`${workspaceKey}:${tab.tabId}:${JSON.stringify(tab.target)}`}`；`:202` 原文：`<ConsoleShell showReservedInputArea={false} />`。空目标分支 `:99`、`:150` 也有另一棵 shell。
- `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:90` 原文：`const stateRef = useRef(createApprovalTakeoverState());`；`:109` 执行 `navigateToAgent`。`approval-takeover-model.ts:105` 原文：`if (!baseline.userMovedTop && baseline.topSelection)` 才恢复保存的上屏。
- 上屏在 A、B 请求审批时，host 保存 A 后触发导航到 B；workspace/tab/target 一变，key 变化导致整个 FocusedDock 和内部 ConsoleShell 卸载，新 host 使用新 ref，以 B（或导航中间快照）重新建基线。审批结束恢复到新基线而不是 A。队列和用户切换标记也随之丢失。跨工作区 ready 暂空更会切换到 EmptyDock。此结论来自实际组件树和 React key 生命周期；尚未在设备重现。
- 改法：把唯一 ConsoleShell/ApprovalTakeoverHost 放到稳定的底屏宿主中，移到随目标变化而重新挂载的编辑器及其 provider/key 之外，保留原有布局；或把 takeover 状态提升到生命周期同样稳定的 owner。补真实 `BottomComposerScreen` + layout + host 的测试：A → B 的审批导航、跨工作区 ready 间隙、连续审批后结束均回 A，且只有一个 host。现有 integration 在 `approval-takeover-integration.test.tsx:168` 直接渲染 ConsoleShell，`:53` mock 导航，不能触发此卸载。

### 重要 1｜用户从输入区子 agent 入口导航不计入恢复保护

- `packages/app/src/panels/agent-tracks.tsx:99` 原文：`openPreferredWorkspaceTarget({`；`:118` 原文：`navigateToAgent({ serverId: targetServerId, agentId: subagentId });`。这两个可从常驻下屏 track 的子 agent 列表触发。
- `packages/app/src/dual-screen/console/approval/approval-takeover-model.ts:162` 原文：`if ((input.userNavigationRevision ?? 0) !== baseline.userNavigationRevision)`；全仓生产代码仅 `screens/workspace/workspace-screen.tsx:1656,1665` 两个上屏 tab 回调增加 revision。用户通过上述子 agent 操作改变上屏目标并不增加 revision；当前 host 重建问题修复后，审批完成会覆盖用户选择，违反“用户自己切过就不恢复”。现在重建本身也掩盖此缺口。
- 改法：在实际用户导航入口统一记录 revision，覆盖 track 的同/跨工作区及 provider 子 agent，以及其他可用的用户导航入口；程序性审批导航不能记录。用真实回调测试审批中选择子 agent 后结束不恢复，覆盖同工作区和跨工作区。

### 重要 2｜确认 sheet 未参与审批抢占

- `packages/app/src/dual-screen/bottom-screen-providers.tsx:96` 原文：`<BottomConfirmDialogHost />`，它是 screen content 的兄弟；`overlays/bottom-confirm-dialog-host.tsx:51` 只依据 `active` 与 `presented` 显示，`:94` 使用 `AdaptiveModalSheet`。`console/console-shell.tsx:84` 的审批只覆盖 contentArea，没有关闭或暂停此 sheet。
- 在子 agent 归档/分离确认框打开时新审批到达，确认框仍在独立 portal sheet 栈，审批卡在它后面，上屏请求却已切换到只读的下屏 owner。用户必须先处理或关闭旧确认才能看到审批；旧确认仍可执行原操作。普通模型等 sheet 也没有与接管统一协调，目标切换引起卸载时的具体视觉/焦点结果需真机确认。
- 改法：定义抢占优先级并在接管开始时关闭或暂停下屏 sheet；对确认请求明确取消并 settle false，避免旧操作悬挂或误提交；处理结束后的恢复遵循明确策略。补“确认打开 → 审批到达 → 处理 → 无旧确认误执行”和 picker sheet/键盘场景的集成测试。

### 建议 1｜上游薄接入的标记不完整

- `packages/app/src/subagents/select.ts:185` 原文：`export function mergeSubagentRows(`；`subagents/subagent-list-item.tsx:1` 起是提取出的整文件。这些 Thor 引入的共享抽取没有 `THOR(...)` 标记；`components/model-browser.tsx` 等改动也有同类缺口，不符合计划中便于上游合并的标记约束。改法：在引入的抽取或接入边界补简短 `THOR(...)`，不必把纯搬迁逐行标记。

## 集成与状态

下屏目标、工作区高亮和接管观察均以 `visible-workspace` 和 `workspace-layout-store` 为基础；预览绑定保存在 tab state，非独立收件人副本。但审批的恢复基线是 host 局部 ref，生命周期不稳定，见阻断 1。上屏与下屏请求使用同一 request owner 和身份，selector 过滤 archived/background，未发现新增第二条提交 RPC；此前审查已处理的 owner 失效问题不重复报告。shell 将审批覆盖在内容区，输入区仍可操作；确认栈冲突见重要 2。子 agent 和 agent tracks 复用共享行与操作，用户导航记录缺口见重要 1。

性能：`reminders-model.ts:213` 和 `workspaces-model.ts:351` 按 server 选 agents/workspaces map，`approval-takeover-selector.ts:11` 以扁平字段配合 shallow；`session-store.ts:967` 的普通流 tail 更新只替换流字段，故不会仅因流分片改变这些 map 而重算整个提醒/工作区模型。selector 和 arrival-order 订阅仍会在 store 通知时运行和遍历 server；agent map 自身变化会重算列表，未做性能实测。BottomComposerScreen 订阅完整当前 layout，layout 任意变更会重新计算目标；不能由静态检查断言帧耗时。

规范：新增审批界面使用 theme token 和 i18n，扫描相关目录未见 `useUnistyles()`；下屏旧 shell `home-reminder-row.tsx:74` 的 `borderWidth: 1`、`:82` 的 `width: 16` 属范围起点前已有代码，不重复报。跨 root 提交、系统 IME、sheet 的实际遮挡和焦点、关闭/重开下屏及前后台效果不确定；需要真机双屏视频或截图、pending/identity/导航日志及 RPC 次数。此处不将组件测试当真机验收。

## 上游文件逐项判断

下表路径相对 `packages/app/`。通过表示静态检查未发现该文件独立的开关关闭行为回归；不表示已逐帧验证，也不豁免以上跨文件问题。提取/共享文件的注释缺口见建议 1。纯测试文件和翻译资源单列。

- `src/agent-stream/approval-takeover-selection.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/agent-stream/pending-permission-cards.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/agent-stream/permission-request-card.tsx`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/agent-stream/permission-request-controller.ts`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/agent-stream/view.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/background-work/index.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/components/adaptive-modal-sheet.compact-override.test.tsx`：测试/桩；不参与生产运行。
- `src/components/adaptive-modal-sheet.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/components/model-browser.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/components/question-form-card-draft-cache.ts`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/components/question-form-card.tsx`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/components/ui/combobox-compact-override.test.tsx`：测试/桩；不参与生产运行。
- `src/components/ui/combobox.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/components/ui/menu/menu-compact-override.test.tsx`：测试/桩；不参与生产运行。
- `src/components/ui/menu/menu-context.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/components/ui/menu/menu-root.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/actions.test.ts`：测试/桩；不参与生产运行。
- `src/composer/agent-controls/index.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/agent-controls/mode-control.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/agent-controls/model-sheet.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/dock/index.native.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/dock/index.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/draft/input-draft.live.test.tsx`：测试/桩；不参与生产运行。
- `src/composer/draft/workspace-tab.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/index.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/input/input.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/submit.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/task-list/compact-layout.test.tsx`：测试/桩；不参与生产运行。
- `src/composer/task-list/index.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/top-surface-actions.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/composer/tracks.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/dual-overlays.test.ts`：测试/桩；不参与生产运行。
- `src/dual-overlays.ts`：根级条件 require；关闭时不执行双屏模块。
- `src/dual-top-clean.ts`：根级条件 require；关闭时不执行双屏模块。
- `src/i18n/resources/ar.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/en.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/es.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/fr.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/ja.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/ko.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/pt-BR.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/ru.ts`：新增翻译键；不加载双屏模块。
- `src/i18n/resources/zh-CN.ts`：新增翻译键；不加载双屏模块。
- `src/mobile-panels/gestures.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/mobile-panels/provider.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/panels/agent-panel.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/panels/agent-tracks.layout-compact.test.tsx`：测试/桩；不参与生产运行。
- `src/panels/agent-tracks.tsx`：薄接入下屏参数；用户导航记录缺口见重要 1。
- `src/panels/track-compact-layout.test.tsx`：测试/桩；不参与生产运行。
- `src/plugins/attachments/picker-compact-layout.test.tsx`：测试/桩；不参与生产运行。
- `src/plugins/attachments/picker.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/plugins/buttons/view.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/screens/workspace/workspace-pane-content.test.tsx`：测试/桩；不参与生产运行。
- `src/screens/workspace/workspace-pane-content.tsx`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/screens/workspace/workspace-screen.tsx`：上屏接入及用户导航记录；覆盖范围见重要 1。
- `src/stores/workspace-layout-store.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/subagents/select.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/subagents/subagent-list-item.tsx`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/subagents/track.tsx`：共享提取/复用，改动较大；单屏静态路径未发现独立回归。
- `src/subagents/use-archive-subagent.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/subagents/use-detach-subagent.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `src/workspace-tabs/bottom-composer-target.ts`：静态检查未发现独立开关关闭回归；接入或共享逻辑。
- `test-stubs/react-native-unistyles.ts`：测试/桩；不参与生产运行。

## 隔离边界补充

开关关闭时，已检查的条件 require 均有开关保护；`dual-overlays.test.ts` 实测关闭分支。但“只能通过 src 根级条件 require 文件”的结构约束尚未完全满足：`packages/app/src/screens/workspace/workspace-screen.tsx:1364` 原文 `require("@/dual-screen/shared/visible-workspace")`；`packages/app/src/app/_layout.tsx:175` 原文 `require("@/dual-screen/shared/instances")`。两处在 `925f42cbe` 已存在，不是本次新增的运行回归，列为**建议**：迁到 `src/` 根级条件接入文件，调用方只引用薄接口，并保留关闭分支测试。前者属于本次改动的上游文件，后者作为既有依赖边界一并列出。

## 实际检查

依用户指示从 `origin` fetch 并 detached checkout，HEAD 与 origin/thor 一致；结束时 `git status --short` 为空。所列文档以 `origin/main` 对照最新版本（关口清单新增 A13），没有把旧报告已解决问题再次当作新发现。

在 `packages/app` 逐文件执行指定 vitest 命令，读取日志：assembly 6/6，shell 11/11，approval integration 7/7，dual-overlays 2/2，均 exit 0。日志为 `/tmp/thor-checks/gate-a-{assembly,shell,approval,overlays}.log`。先执行 app typecheck，再从仓库根执行 `npm run typecheck`，均 exit 0，根日志 `/tmp/thor-checks/gate-a-root-typecheck.log`。测试有依赖弃用警告。未运行全量测试、lint、设备、daemon、Metro 或任何 Gradle/APK；本次没有仓库代码修改。现有测试无真实目标切换导致 shell 重挂载、确认框与审批并存的组装覆盖，不能推翻上述静态发现。
