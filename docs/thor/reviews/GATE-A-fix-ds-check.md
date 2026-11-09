必须修改。标签/工作区/ready 空档导致的宿主重建已修复；用户导航、弹层抢占与保留 surface 的生命周期仍有重要缺口。

核对分支 `gate-a-fix-ds`，HEAD 与 fetch 后 `origin/gate-a-fix-ds` 均为 `141562d1f681a949514a2216a2ab3f5aa5a63469`。
范围严格为 `git diff 8950c34d8..origin/gate-a-fix-ds -- packages`（16 文件）。先读代码并形成结论，最后读取 `thor-results/GATE-A-fix-ds/SUMMARY.md`。任务卡、修复卡与原审查从 `origin/main` 读取；没有查看、diff 或引用另一实现分支、受禁止的复核报告或 thor 基线之后的提交。

下文源码路径相对 `packages/app/`；行号均取被核对 HEAD。

## 发现

### 重要 1：用户导航 revision 仍漏掉上屏可用入口

- `src/screens/workspace/workspace-screen.tsx:1767` 原文：`openPreferredWorkspaceTarget({`。`handleOpenPreferredAssistantFile` 整段没有记录 revision；`:3870` 原文：`handleOpenPreferredAssistantFile({ location, parentTabId: activeTabId });`，是上屏 Markdown 路径点击的实际调用。`:1796` 的 `openWorkspaceTargetBeside` 也绕过已记 revision 的 `navigateToTabId`。
- `src/screens/workspace/workspace-screen.tsx:1907` 原文：`createWorkspaceTab(persistenceKey, { kind: "new_tab" }, paneLocalPlacement(input?.paneId));`；`:1869` 原文：`openWorkspaceDraftTab({ paneId: input?.paneId });`。新增标签/启动目标直接聚焦 layout，同样不走 revision。`:3176` 原文：`focusWorkspacePane(persistenceKey, paneId);`，多 pane 间直接点内容也不记。关闭当前标签的 `:1463` 原文：`closeWorkspaceTab(persistenceKey, normalizedTabId);`，会选择剩余标签而不记。
- `src/dual-screen/console/approval/approval-takeover-model.ts:162` 只用 revision 是否变化设置 `userMovedTop`，不比较任意 top target 变化。A→审批 B→用户打开文件/新标签→队列结束，会依然恢复 A；用户手选的文件或新标签被盖掉。这是本次“所有用户入口都记入 revision”要求的残留，相关上屏代码在本次 diff 中未补齐。
- 具体改法：在实际用户点击/快捷键入口经根级薄接口记录 revision；包括打开 preferred/side 文件、新建/启动标签、关闭或批量关闭导致目标变化、聚焦另一个 pane。校验成功、确定执行导航后记录；不要把底层 `openTab`/`navigateToAgent` 全部统一加记录，因为审批和自动同步也会调用它们。补上屏真实回调的“手选文件/新标签→审批结束不恢复”测试。

### 重要 2：抢占 provider 没有包住 sheet 实际绘制的 portal host

- `src/dual-screen/bottom-screen-providers.tsx:80` 原文：`<SheetHostScope>`；`:83` 原文：`<BottomOverlayPreemptionProvider>`。provider 位于 scope 的 children 内。
- `src/components/ui/isolated-bottom-sheet-modal/host-scope.tsx:77` 原文：`{children}`，`:80` 原文：`<PortalHost name={hostName} />`。host 是 children 的兄弟。真实 Gorhom portal 内容在 host 位置读取 context，因此 sheet 内的内容处在抢占 provider 外。
- `src/components/ui/isolated-bottom-sheet-modal/index.tsx:174` 原文：`return preemption?.register(() => onCloseRef.current());`；`src/components/ui/menu/menu-context.ts:196` 也只在 context 非空时注册。首次从 composer 打开的 sheet 能注册；在 sheet 内容里再开的 sheet/菜单读到 null，不能逐一收到抢占关闭通知。这里只调用注册的 onClose，没有下屏栈级 dismissAll 补足漏项，不能声称下屏所有弹层都已参与抢占。外层关闭后对子层的间接 teardown 时序仍需设备确认。
- 临时探针保留真实 `@gorhom/portal`，仅包装 PortalHost 取得真实 sheet host 名；向该 host 投递一个读取 `useApprovalOverlayPreemption()` 的组件。期望 present，实际 absent，断言失败。日志：`/tmp/thor-checks/GATE-A-fix-ds-portal-probe.log`，探针源码：同目录 `GATE-A-fix-ds-portal-probe.test.tsx`。这是 context 边界的运行证据，不是 Gorhom 动画已验证的证据。
- 具体改法：把 `BottomOverlayPreemptionProvider` 移到 `SheetHostScope` 外，包住 scope 及其实际 host；必要时在隔离 sheet 的 context bridge 中传递同一个注册表。仍只在下屏 provider 树提供，不影响上屏。补真实 portal 的嵌套菜单/sheet 注册与关闭测试；真机验证模型页中再次打开 picker 时全栈关闭。

### 重要 3：保留的 surface 挂起时仍销毁接管基线

- `src/dual-screen/composer/bottom-composer.tsx:80` 原文：`if (!active) return null;`。`active` 来自 `surfaceVisible && displayOn && foreground`，并不等于 surface 已卸载。
- 原生 `modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt:135` 原文：`Hides the window ... while keeping the surface alive.`；`:145` 原文：`host.hide()`。后台挂起保留同一个 ReactSurface，但上述 JS 分支仍卸载整个 BottomDock/ConsoleShell/host，丢失 ref 内的 A 基线。该分支在基线已有，本次“宿主与 surface 同寿命”修复仍未覆盖，不能算成新引入的回归。
- 临时探针：上屏 A→审批 B→`surfaceMounted:true`、foreground/visible false→审批在后台消失→同一 surface 恢复。期望 A，实际 `agent_agent-b`，断言失败。日志：`/tmp/thor-checks/GATE-A-fix-ds-suspend-probe.log`；探针源码：同目录 `GATE-A-fix-ds-suspend-probe.test.tsx`。
- 具体改法：让接管状态的 owner 在保留 surface 挂起期间也常驻；或将其状态提升到不会因 `active=false` 卸载的位置。inactive 期间停止导航与接管显示，恢复 active 后再同步尚未完成的恢复动作。区分挂起与真正关闭/重建 surface；真正卸载允许丢掉该 surface 的基线，但应明确这项语义。

### 重要 4：清理触发条件是当前请求切换，不是空队列进入接管

- `src/dual-screen/overlays/overlay-preemption.tsx:36` 原文：`const started = identity !== null && identity !== previousIdentity.current;`；`:39`、`:40` 分别调用 `resetBottomConfirmDialogs()`、`Keyboard.dismiss()`。host 本身没有在空→非空的模型转移处调用抢占。
- Q1 尚未解决时追加 Q2，identity 不变，确实不会清理；这对 Q1 问答表单是合理的。但 Q1 结束、非空队列推进到 Q2 时，又会清理一次，与本次核对卡“只在队列从空变非空时调用”不符。不能把“追加第二项”与“推进到第二项”混为一谈。
- 临时探针先追加 Q2，断言 Keyboard.dismiss 为 0 次（通过）；移除 Q1、保留 Q2后仍期望 0，实际 1 次，断言失败。日志：`/tmp/thor-checks/GATE-A-fix-ds-preemption-probes.log`；探针源码：同目录 `GATE-A-fix-ds-preemption-probes.test.tsx`。
- 具体改法：用接管 episode 的开始（baseline/current 从空进入非空）触发一次抢占，或至少把此 effect 改为仅 null→非 null，并与 host 的开始转移对齐。不要让每个 current identity 都代表新一轮接管。补“Q1 表单输入时追加 Q2”和“队列推进不重复清理”的断言。
- 静态未发现同一个 current identity 的表单每次输入会被此 effect 打断；不能据一次 dismiss 调用断言真机 Q2 输入已被打断。首张卡首次绘制与失焦的实际先后仍不确定。

### 建议 1：新增的导航入口在开关关闭时并非空操作

- `src/dual-overlays.ts:67` 原文：`Not gated on the switch`；`:71` 原文：`useApprovalTakeoverSelection.getState().recordUserNavigation();`。同/跨工作区子 agent 和父 agent 导航在普通构建也新增一次 store 写入。
- 临时开关关闭探针：`EXPO_PUBLIC_THOR_DUAL=0` 后调用薄接口，revision 从 0 变 1，空操作断言失败。日志：`/tmp/thor-checks/GATE-A-fix-ds-off-probe.log`，源码：同目录 `GATE-A-fix-ds-off-probe.test.ts`。
- 目前未发现用户可见的单屏回归；该 store 在普通构建本就有上屏调用。但此新增接口不满足卡要求的关闭分支空操作，也和本文件开头的契约不一致。具体改法：在根级薄接口用 `THOR_DUAL_ENABLED` 选择真实调用或 noop，补关闭分支断言；不再扩大普通构建的副作用。

## 五项核对结果

### 1. 宿主与编辑器：部分通过

标签、跨工作区与 ready 空档的原阻断已修复：BottomDock 没有 key；ConsoleShell 固定在 `bottom-composer.tsx:147` 的 dock content 槽，FocusedComposer 的 key 只影响 editor。Workspace/Scope provider 类型与位置固定，值变化不等于重挂载。ConsoleShell 内只挂一个 ApprovalTakeoverHost（`console-shell.tsx:85`）；`renderTabContent()` 和 `showReservedInputArea={false}` 保留。fullscreen 在同一 dock 上换布局样式，未切换宿主树。新组装测试实际通过单宿主/跨工作区空档/连续审批的恢复断言。

编辑器：`useAgentInputDraft` 仍按 server+agent 的 draftKey 恢复正文与附件；FocusedComposer 按 workspace+tab+target 重建，editing scope 使用对应 tab 与 targetKey；session 由 sharedRootInstances.sessions 持有。preview 的收件 agent 仍来自 tab state 的 `__thorBottomComposer`，PaneProvider 的 commandTab 由 `findComposerAgentTab` 找到真实 agent tab，不把预览文件当收件 agent。DisabledComposer 自带独立 session，不污染共享占位 scope。键盘 provider 现在随稳定 BottomDock 的父树常驻；fullscreen 从同一共享 sessions 的 tab 状态读取。

既有 assembly 测试通过 A→B→A 的草稿/附件、retry 收件人、fullscreen 回传及 preview/terminal 行为；但它 mock 了 shell，不能证明原审批生命周期问题。原生键盘位移、输入 selection/focus 与 fullscreen 遮挡需设备证据。

真正关闭 surface：host 的 stateRef/队列/恢复基线被销毁，cleanup 置 identity=null；pendingPermissions 仍在共享 session store，新 host 会从当前上屏重新建基线，不能恢复关闭前的 A。console activeTab、draft store、共享 editing sessions 仍在模块/共享实例内，表单草稿另有 request-key cache；没有新增持久化的接管基线。允许真正卸载时重建，但保留 surface 的后台挂起不能按此解释，见重要 3。

### 2. 用户导航：部分通过

| 入口                                                                    | 接管时可用性、是否改变上屏                                                                                     | revision 核对                                                                                                           |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| track 同工作区托管子 agent                                              | composer rail 保留；打开 agent tab                                                                             | 已记，agent-tracks.tsx:101                                                                                              |
| track 跨工作区/跨 host 子 agent                                         | 同上；navigateToAgent                                                                                          | 已记，:121；实际测试覆盖跨工作区，跨 host 仅静态同分支                                                                  |
| track provider 子 agent                                                 | 经 openSubagentTarget 打开 viewer                                                                              | 已记，:101                                                                                                              |
| 返回父 agent pill                                                       | rail 保留；无下屏 SheetPaneExitContext 时 navigateToAgent                                                      | 已记，use-parent-agent.ts:37；上屏 sheet 内若 leaveSheet 已回 opener，则不另导航                                        |
| Changes pill                                                            | 本机 Android 下 supportingViewsBelongInExplorer 为 true；explorer-sidebar 的双屏 gate 直接返回，未改变上屏目标 | 无 revision 合理；不能把可点击但被 gate 的入口误报成漏记。web/split 且旧 explorer open 的分支需与跨平台启用策略一起验证 |
| 上屏已有 tab/标签切换器/上一下一标签快捷键                              | 可用；经 navigateToTabId 或 selectTabInPane                                                                    | 已记，workspace-screen.tsx:1656、1665；这两处在基线已有                                                                 |
| 上屏文件主路径（handleOpenFileFromChat）                                | 可用；最后走 navigateToTabId                                                                                   | 已记                                                                                                                    |
| 上屏 Markdown 文件链接、preferred/side 文件路径                         | 可用；直接 preferred/beside 打开                                                                               | 漏记，重要 1                                                                                                            |
| 上屏新增/启动 draft、new_tab、terminal；关闭当前/批量关标签后的目标选择 | 上屏 tabs/快捷键仍可用；直接 layout 导航                                                                       | 漏记，重要 1；终端 RPC 完成时应沿用户动作记录，避免记后台同步                                                           |
| 上屏多 pane 内容聚焦、拖动到另一 pane 等改变焦点的操作                  | 仅 split 布局可用；Android 非 split 不触发                                                                     | 直接 focus/move 路径未统一记录，重要 1；不可用平台不要求伪记录                                                          |
| 下屏 home/workspaces/files/new_agent/git 五个 tab 按钮                  | tabbar 未覆盖，可用；只改 console activeTab                                                                    | 不改变上屏，无需 revision；模型单独观察 bottomTab，结束尊重用户选择                                                     |
| 下屏 home 提醒行、workspaces 工作区/agent/provider 行                   | 平时能导航；接管时 contentArea 被绝对填充的审批卡覆盖                                                          | 正常触屏无法操作，不要求这些被覆盖行增加 revision；键盘/辅助功能焦点穿透未做设备验证                                    |
| 下屏 files/new_agent/git 内容                                           | 当前为占位 View                                                                                                | 没有额外上屏导航入口                                                                                                    |
| 背景任务/任务列表/模型/权限/“+”附件菜单                                 | 操作任务、输入或参数；不直接切换上屏 tab                                                                       | 无需按目标导航记录；插件自定义动作可能导航，不能把任意第三方 RPC 静态证明为已覆盖                                       |

审批程序导航 `approval-takeover-host.tsx:109` 经 applyApprovalTakeoverEffects 直接调用 navigateToAgent/navigateToWorkspace/restoreApprovalTab；这些底层函数没有增加 revision。恢复原 tab 直接 focusTab。新增上游用户调用均从 `src/dual-overlays.ts` 接入；父 pill 的实际调用在其 hook，pill.tsx 不需要重复加调用。关闭开关并非 noop，见建议 1。

### 3. 弹层抢占：部分通过

确认队列的取消语义正确：reset 先清 active/queued 并 publish，再对所有旧请求 resolve(false)。晚到的 confirm 回调仍带旧 request id，settleBottomConfirm 对非 active id 直接返回；业务动作须等 true 才执行。新增测试覆盖活动与排队两条都取消。另加临时探针，在真正首个新审批前打开两条确认，保留旧 accept DOM 引用并在抢占后点击，得到 [false,false]、旧操作 0 次、无重开（通过，见 preemption-probes 日志中的 1 passed）。

没有调用上屏的 dismissAll，也没有全局共享 modal 栈清理；注册表只在下屏树提供，所以普通上屏 sheet 不参与。问题是下屏 sheet host 没包进同一 provider，见重要 2。调用依赖 host 设置 identity 后的 provider effect，不是导航前同步清理；需要真机验证是否有旧 sheet 盖住新审批卡的一帧。

第二项只是入队时不会清理，合理；推进 current 时会重复清理，违反指定时机，见重要 4。Keyboard.dismiss 对双窗口实际焦点和 IME 的作用、与问答表单首次输入的时序仍不确定；现有 JSDOM 测试只证明调用。

### 4. 测试有效性：核心通过，覆盖边界需补

此分支没有任务卡所称的 `approval-assembly.test.tsx`，对应实现为 `src/dual-screen/composer/bottom-composer-approval.test.tsx`，实际 8 个测试。

| 卡第 5 项场景                              | 对应行   | 判断                                                                                                                                                         |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ① A→审批 B→回 A，单 host                   | 483      | 有效；真实 screen/layout/shell/host，导航替身实际写 layout，能触发重挂载                                                                                     |
| ② 跨 workspace + ready 间隙→回 A           | 505      | 有效；实际出现 disabled composer，shell 仍只挂一次                                                                                                           |
| ③ 连续两审批→回 A                          | 529      | 有效验证连续非空转移；用替换 pending 集合推进，不含真实提交 RPC/重叠队列完整周期                                                                             |
| ④ track 选子 agent 不恢复，同/跨 workspace | 548、573 | 真实行点击与真实 AgentTracks 回调；有效                                                                                                                      |
| ⑤ 已开确认→首审批到达→取消旧操作           | 602      | 有取消断言，但 603 已先开始接管，623 又把当前 key 从 request 换成 first；实际测 current 变更，未测首次接管。审查临时首项探针已补绿；应把正确时序纳入正式测试 |
| ⑥ 已开模型 sheet→首审批到达→关闭           | 668      | 同样先 startTakeover，再换当前 key；证明模型 open state 可被注册的 onClose 关掉，未覆盖真实 portal/native 栈                                                 |
| 补充菜单关闭                               | 639      | 使用真实 useMenuState，但 portal 被透传；只覆盖 popover，与真实嵌套 sheet context 不等价                                                                     |

替身没有替掉 BottomComposerScreen、layout store、真实 ConsoleShell/ApprovalTakeoverHost、takeover model 或控制器；shell 只是外挂 mount 计数器。不过 vi.mock @gorhom/portal 把 Portal 变成 children（99–103），AdaptiveModalSheet 替身 inline 渲染（185–206），会掩盖重要 2；Combobox 整体返回 null（140–145），也不能证明所有 Combobox 抢占。“只 mock 原生边界”不是证明跨 portal context 的充分条件。

反向验证已按要求在临时副本执行：只将 bottom-composer.tsx 换回 `8950c34d8` 的原结构（ConsoleShell 在带 key 的 FocusedDock 内，空档使用 EmptyDock），保留新组装测试。`npx --no-install vitest run src/dual-screen/composer/bottom-composer-approval.test.tsx --bail=1` 首测试在 490 行失败：expected mounts=1，received=2，exit 1。日志 `/tmp/thor-checks/GATE-A-fix-ds-reverse.log`。之后恢复 HEAD 原文件，逐字节比对一致；所有附加探针也仅在临时副本修改并已恢复。

### 5. 规范和单屏：部分通过

指定上游文件的变更是薄接入或标记补齐：model-browser.tsx:1194、agent-tracks.tsx:25/101/121、subagents/select.ts:51/194、subagent-list-item.tsx:1 有 THOR 标记。父 pill 通过 use-parent-agent.ts:7/37 接入并带标记，pill.tsx 无需重复修改。新增共享 registry 与两个原语接入都有 THOR 标记，没有把双屏实现静态 import 到上游。

扫描指定 packages diff，非 dual-screen、非测试新增 `from "@/dual-screen` 为 **0**；diff --check 通过，16 个改动文件没有 CRLF。关闭开关的既有 dual-overlays poison 两项测试通过，不加载双屏目录。上屏 registry 为 null，无 onClose 抢占行为；原语原有 visibility tracker 行为保留。新增 revision 接口普通构建有额外 store 写入，不能严格声称“开关关闭全部为空操作”（建议 1）。未发现其它新增用户可见单屏回归。

## 实际执行的验证与限制

当前工作区起始和结束均干净，无仓库源码修改、提交或 push。未启动 Gradle/APK、Metro、模拟器或 daemon，未运行全量测试。

因当前 checkout 没有完整依赖，使用 `git archive HEAD` 创建 `/tmp/gate-a-fix-ds-check.NQJ3Qa`，仅复用既有 `p2-12-approval-takeover` 的根和 app node_modules（未读取该实现的源码或报告）。所有成功运行及反向/附加探针都在该副本的 packages/app 逐文件运行；成功运行均使用现有 Vitest 4.1.7。首次在原目录 npx 发现找不到本地 Vitest、试图临时安装时已中止；没有将该尝试计为验证成功。

以下原始 HEAD 测试均 exit 0，共 **8 文件、63 测试**：

| 文件（src/ 下）                                                     | 测试数 | 日志（/tmp/thor-checks/ 下）                             |
| ------------------------------------------------------------------- | ------ | -------------------------------------------------------- |
| dual-screen/composer/bottom-composer-approval.test.tsx              | 8      | GATE-A-fix-ds-approval.log                               |
| dual-screen/console/approval/approval-takeover-model.test.ts        | 18     | GATE-A-fix-ds-approval-takeover-model.test.ts.log        |
| dual-screen/console/approval/approval-takeover-controller.test.tsx  | 9      | GATE-A-fix-ds-approval-takeover-controller.test.tsx.log  |
| dual-screen/console/approval/approval-takeover-integration.test.tsx | 7      | GATE-A-fix-ds-approval-takeover-integration.test.tsx.log |
| dual-screen/console/console-shell.test.tsx                          | 11     | GATE-A-fix-ds-console-shell.test.tsx.log                 |
| dual-screen/composer/bottom-composer.test.tsx                       | 2      | GATE-A-fix-ds-bottom-composer.test.tsx.log               |
| dual-screen/composer/assembly.test.tsx                              | 6      | GATE-A-fix-ds-assembly.test.tsx.log                      |
| dual-overlays.test.ts                                               | 2      | GATE-A-fix-ds-dual-overlays.test.ts.log                  |

临时反向验证预期失败 1；附加探针：首审批取消旧确认通过，非空队列推进、真实 portal registry、保留 surface 挂起恢复、关闭开关 noop 四项均按上述缺口失败。失败日志中的 IndexedDB GC 错误来自 JSDOM 无 IndexedDB 的异步清理，实际断言失败点均已在各节给出，不以导入错误代替回归失败。

`npm run lint -- <16 文件>` exit 0（0 warning / 0 error），`npm run format:check:files -- <16 文件>` exit 0；日志分别是 GATE-A-fix-ds-lint.log、GATE-A-fix-ds-format.log。临时文件恢复后做格式检查；未在只读工作区运行写格式命令。

根目录 `npm run typecheck` 已执行，**exit 1，不能宣称全仓通过**。app 阶段未报错；失败见 GATE-A-fix-ds-typecheck.log，包括复用依赖环境中的 ACP API/commander 版本差异及缺少 @cloudflare/workers-types 等。未据此给本次 app 改动定新增类型错误，也未修改类型或声明来消除这些错误。实现者报告声称曾做基线对比和依赖构建；那是其报告，不算本次独立验证证据。

不确定、需真机证据：双窗口 Keyboard.dismiss 的实际失焦/IME、Q1 问答输入中到达 Q2、审批首次绘制与旧 sheet dismiss 动画/嵌套栈的遮挡、上屏 sheet 不受影响、fullscreen 时审批卡是否可达、A→B→A 原生光标/附件/草稿与预览收件、后台挂起/真正关闭重开后的状态。需要双屏录屏与 surface generation/host mount/identity/revision/导航日志；涉及提交时再给 request owner 与 RPC 次数。上述真机行为没有用组件测试冒充验收。

最终复核：原工作区 `git status --porcelain=v1` 为空、`git diff --check` exit 0；HEAD 仍为 `141562d1f`。临时副本 16 个被审查文件均已恢复，与原工作区逐字节相同。
