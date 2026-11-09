必须修改：宿主重挂载已修复，六个指定场景有有效组装覆盖；但“用户主动导航后不恢复”仍漏掉上屏新建/关闭标签等可操作入口，开关关闭的新增薄接口也不符合空操作契约。

核对分支 `gate-a-fix`，HEAD / `origin/gate-a-fix` 均为 `ac4fc25c4c043ff8503fc82026df5aa7c663a3c7`。开始先执行 `git fetch origin`，范围为 `git diff origin/thor..origin/gate-a-fix -- packages`。必读审查和修复卡取自 fetch 后的 `origin/main`；先独立阅读代码得出以下结论，最后对照 `thor-results/GATE-A-fix/SUMMARY.md`。本轮只读，未修改仓库文件、提交或 push。

## 发现

### 重要 1｜revision 仍未覆盖可操作的上屏用户导航

- `packages/app/src/screens/workspace/workspace-screen.tsx:1907` 原文：`createWorkspaceTab(persistenceKey, { kind: "new_tab" }, paneLocalPlacement(input?.paneId));`。它直接走 `:1150` 的 `openTab({ workspaceKey, target, intent: "new", ... })`，不经过已经记录 revision 的 `navigateToTabId` / `selectTabInPane`。`:3637`、`:3761` 的标签栏 `onCreateNewTab` 和 `:2630` 的键盘操作仍可调用它。紧凑标签切换器也在 `:3483` 暴露 `onCreateDraftTab={handleCreateDraftTab}`，`:1869` → `:1580` 直接打开并聚焦 draft，同样不记录。
- `workspace-screen.tsx:3176` 原文：`focusWorkspacePane(persistenceKey, paneId);`；`:2106` 原文：`closeWorkspaceTabWithCleanup({ tabId: input.tabId, target: input.target });`。用户点另一 pane 的内容，或关闭当前标签导致另一个标签获焦，也没有记录；关闭/批量关闭、split/move 的焦点变化不能靠那两个“选择已有标签”的回调覆盖。上屏仍保留标签 chrome（`:3711` 明确下屏 fullscreen 不隐藏上屏 chrome）。
- `workspace-screen.tsx:1767` 原文：`openPreferredWorkspaceTarget({`；`:3039` 原文：`openPreferredWorkspacePreview({`。上屏聊天文件的 preferred/side 打开，以及内容的 preferred-target 打开会直接改变目标，未经过 revision。普通 `onOpenTab`（`:3034`）和普通文件打开（`:1751`）经过 `navigateToTabId`，这两条已有保护，不能推及 preferred 分支。
- 这些上屏入口不是本轮新增代码；它们仍未满足修复卡“任何在接管期间可操作的用户导航都记录 revision”的验收要求。
- 复现路径：上屏 A，B 进入审批 → 用户通过上屏入口新建 draft/new tab，目标已变 → B 审批结束。`approval-takeover-model.ts:162` 只检查 revision，`:105` 仍允许 `restoreTop`，会把用户的新目标换回 A。它不会通过比较当前目标补救：`observeNavigation` 的目标匹配只更新 `sawExpectedTop`。
- 具体改法：在实际的用户操作边界补一次 revision，覆盖上述新建、已确认执行的关闭、用户 pane focus/split/move、preferred/side 打开及用户快捷键；上游继续经根级薄接口接入并标注 THOR。不要无条件塞进底层 `openTab` / `focusTab` / `navigateToAgent`，否则会把审批程序导航和恢复也计为用户动作。补真实用户入口的回归断言，要求审批结束仍保留用户目标。
- 临时副本另做 store/host 复现探针：执行与 `handleCreateNewTab` 相同的 `openTab(... intent: "new")`，确认新 tab 已获焦且 revision 未变，再清空 pending；“不得恢复”断言失败，观察到 `navigateToWorkspace({serverId:"host",workspaceId:"one"})`。这是真实 layout + host 的复现，未挂载上屏按钮；按钮到该 store action 的连接来自以上静态调用链。日志 `/tmp/thor-checks/gate-a-fix-check-new-tab-probe.log`。

### 建议 1｜新增根级 helper 缺少开关关闭的空操作分支

- `packages/app/src/dual-overlays.ts:60-61` 原文：`export function recordBottomUserNavigation(): void { useApprovalTakeoverSelection.getState().recordUserNavigation(); }`。没有读取 `THOR_DUAL_ENABLED`；与文件头“Everything here is a no-op with the switch off”及修复卡的契约不一致。
- 临时副本设 `EXPO_PUBLIC_THOR_DUAL=0` 后直接调用此接口，revision 实测 `0 → 1`；空操作断言失败。日志 `/tmp/thor-checks/gate-a-fix-check-disabled-probe.log`。现有 `dual-overlays.test.ts` 没有检查这个新增导出。
- 具体改法：在 helper 内 `if (!THOR_DUAL_ENABLED) return;`，或导出条件选择的 no-op；补关闭开关调用不改 revision 的断言。当前生产调用方都带 `isBottomSurface`，常规单屏不走这些调用，因此没有证据把它升级成已发生的单屏用户导航回归；但不能声称该接口关闭时为空操作。

## 五项核对

### 1. 宿主生命周期：本次所列切换通过；surface 卸载的基线不保留

`bottom-composer.tsx:108-113` 的树固定为 `BottomKeyboardShiftProvider → ComposerDock → [ConsoleShell, content]`，唯一 shell 在 `:110`；key 仍在编辑器的 `FocusedDock`（`:84`），不再包 shell。`console-shell.tsx:85` 唯一渲染 `ApprovalTakeoverHost`。`BottomScreenRoot` 只渲染一个 `BottomComposerScreen`，生产下屏路径没有第二棵 shell。

- 上屏换 tab/target、跨 workspace、ready=false 的 `EmptyDock` 都只换 `content`。组装测试真实跑过同工作区及跨工作区 ready 空档，host 始终 mounts=1、unmounts=0。
- fullscreen 是外层 dock 的 prop（`:109`）；子编辑器从自己的 session 读取 fullscreen 并在 `:181-184` 回传。同一 dock 分支只换样式/布局，shell 和 host 不因 fullscreen 值重建。FocusedDock 卸载时回传 false，新 session 再回传自身值，不把旧 tab 的 fullscreen 永久带给新 tab；native 最终布局/短帧表现仍需设备证据。
- 下屏五标签选择保存在模块级 `useConsoleTabStore`，不是 shell 局部 state。测试将其设成 files，经过跨工作区与连续审批后仍为 files。按此实现，shell/surface 重建也不会自动 reset 这个 store。
- 关闭下屏后：`useDualActive()` 为 false，`:78` 返回 null，shell/host 卸载；`approval-takeover-host.tsx:122-126` 清除全局只读 identity。局部 `stateRef` 中的队列/原上屏恢复基线/用户移动标记随之丢失，不会偷偷恢复 A。待处理权限仍在共享 session store，重开后重新排队，以重开时的上屏目标重新捕获基线。底屏 tab、草稿和共享 editing sessions 保留；未提交的问答内容由原问题草稿缓存负责，不属于 takeover ref。这个状态去向符合核对卡允许 surface 卸载重建的边界，不能描述成“关下屏后仍恢复最初 A”。另外 foreground/displayOn/visible 变 false 也使 active=false，即使原生 surfaceMounted 仍为 true；前后台期间的恢复策略需要产品/真机验收，当前没有持久化接管基线。

编辑器没有随 shell 提升：`WorkspaceComposerEditingSessionsProvider` / `ComposerEditingScope` 仍围绕编辑器，workspaceKey、tabId、targetKey 和原 key 一致；`useAgentInputDraft` 仍按 server+agent 存取共享 draft，A→B→A 取回 A。草稿 tab 使用 draftId。预览绑定仍由 `resolveBottomComposerTarget` 从 tab state 取收件 agent，`:90-92` 单独定位 commandTab，`:193-195` 给 `PaneProvider` 的 target/state 仍为该 agent 的 tab；发送 props 仍用 `target.agentId`。dock 本身不读取这些编辑 scope/pane context。`BottomKeyboardShiftProvider` 仍位于 dock 上方，native dock 继续读同一键盘 shift；本次移动未形成第二个键盘 owner。未发现上述身份/布局的新增静态错误。

### 2. 用户导航 revision：未全部通过

下表是本轮追踪到的内置入口；“计入”指显式 revision，不把程序引起的 store 更新猜成用户操作。

| 接管期间的入口                                              | revision                                                   | 判断                                                                                                                                                                                                |
| ----------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 下屏 track 的同 workspace managed 子 agent                  | `agent-tracks.tsx:100`，一次                               | 已补；真实 row 回调测试覆盖                                                                                                                                                                         |
| 下屏 track 的跨 workspace / 跨 host managed 子 agent        | `:120`，一次                                               | 已补；测试覆盖跨 workspace，跨 host 共用该分支                                                                                                                                                      |
| 下屏 track 的 provider 子 agent                             | `:130` → `openSubagentTarget` → `:100`                     | 已补；静态调用链，未单独做 provider row 设备验收                                                                                                                                                    |
| 下屏 Changes                                                | `:144`                                                     | 已补；仅实际 workspace 存在时记录                                                                                                                                                                   |
| 下屏返回父 agent pill                                       | `:165` → `parent/pill.tsx:46`，先 record 后 open           | 已补；可跨 workspace                                                                                                                                                                                |
| 上屏点击已有标签、紧凑 switcher 选择、上一/下一标签快捷键   | `workspace-screen.tsx:1656`                                | 已有保护                                                                                                                                                                                            |
| 上屏 pane 标签选择                                          | `:1665`                                                    | 已有保护                                                                                                                                                                                            |
| 上屏普通 openTab/普通聊天文件打开                           | `:3034` / `:1751` → `navigateToTabId`                      | 已有保护                                                                                                                                                                                            |
| 上屏新建 draft/new tab/terminal、launcher replace/create    | `:1867-1945` 直接写 layout/启动终端                        | 未计入；见重要 1                                                                                                                                                                                    |
| 上屏关闭当前标签/批量关闭造成新目标                         | `:2134` 及 close 分支                                      | 未计入；见重要 1，用户取消确认时不应记录实际导航                                                                                                                                                    |
| 上屏点别的 pane 内容、split/move 造成焦点变化               | `:3172` 等                                                 | 没有统一用户记录；见重要 1                                                                                                                                                                          |
| 上屏 preferred/side 文件与内容预览，Command Center 打开面板 | `:1767`、`:1795`、`:3039`、`:2501-2543`                    | 直接打开的分支未计入；见重要 1                                                                                                                                                                      |
| 下屏五标签栏 home/workspaces/files/new_agent/git            | `console-tabbar.tsx` 只调用 setActiveTab                   | 不改变上屏，无需计上屏 revision；model `:164` 单独保留用户下屏选择                                                                                                                                  |
| home 提醒、workspaces 的 workspace/agent/子 agent 内容行    | 没有计入                                                   | 当前整块 contentArea 被审批卡覆盖，触屏不可达；切下屏标签不移走 host/覆盖层，不把这些行误列成已开放的漏洞                                                                                           |
| 下屏任务列表/后台工作 track                                 | 只展开/停止/重试，无内置上屏导航                           | 无需计入                                                                                                                                                                                            |
| 下屏 detach 成功后打开 agent                                | `subagents/use-detach-subagent.ts:59` 直接 navigateToAgent | 未计入；首次抢占前尚未确认的操作会取消，但接管中仍可重新打开确认并执行 detach。应在用户 detach 的导航边界保护恢复，不要改所有程序导航                                                               |
| 插件 composer pill 的自定义 action                          | 取决于插件                                                 | 不确定。`plugins/actions.ts` 暴露 openWorkspacePanel/openAgentPanel，track 不统一记用户导航；若已安装插件会改上屏目标，应在用户 action 边界覆盖。需带实际插件的验收记录，不能断言已穷举任意插件行为 |

新增的上游导航调用都从 `@/dual-overlays` 导入，parent pill 只收可选回调；没有新建上游对 dual-screen 的直接静态依赖。开关关闭 helper 不是空操作，见建议 1。

审批自己的 `applyApprovalTakeoverEffects`（model `:246-263`）直接执行 `navigateToAgent` / `navigateToWorkspace` / `restoreApprovalTab`；恢复通过 layout store 的 `focusTab`，都不经过以上用户回调，没有计入 revision。这是应当保留的分离。

### 3. 弹层抢占：静态通过，原生时序不确定

`approval-takeover-host.tsx:101` 原文 `if (!stateRef.current.currentKey && state.currentKey)`；清理仅在无当前审批→有当前审批时执行。非空队列增加第二项、第一项完成后切第二项均不再执行；队列真正清空后再次到达才重新清理。

`approval-preemption.tsx:11-13` 依次 `resetBottomConfirmDialogs(); dismissAll(); Keyboard.dismiss();`：

- reset 先把 active 和 queued 全部移出快照，再把原请求逐个 resolve(false)。`settleBottomConfirm` 仅接收当前 active 的匹配 id；旧 sheet 的迟到 confirm 回调只能携带旧 id，不能把旧 Promise 翻成 true，也不能确认新请求。archive/detach 调用方在 `!confirmed` 时直接返回。新的组装测试同时排两个请求，取消后 action 未执行；并不是只 dismiss 画面、留下 Promise 悬挂。
- `ApprovalPreemptionProvider` 在下屏自己的 `BottomSheetModalProvider` 内（`bottom-screen-providers.tsx:75-84`）。`SheetHostScope` 转发同一棵树的队列，并不换成上屏队列；没有跨 root provider/全局 dismissAll。因此关闭的是下屏所有 Gorhom modal，不会调用上屏 dismissAll。模型、思考、模式、加号、Combobox、菜单的下屏 compact 路径都落到该栈；其 onDismiss 通过共享 visibility tracker 调用 owner onClose，不会在审批结束重开。
- 第一次 preempt 发生在 host effect，尚未挂载本次 `CurrentApproval`：stateRef/identity 随后才发布并重渲染。后续输入、revision、tab 变化不满足进入条件，所以不会持续 blur 问答输入。第二项到达时不清理合理：它属于同一轮接管，第一张问答卡可能正在输入，不能因为排队到达又收键盘。若用户接管中主动重开 picker，它会按用户新操作打开；该实现没有持续禁止弹层，这与“接管开始时清理”的裁决一致。
- 不确定：真实 Gorhom dismiss 的动画/portal teardown 是否及时解除遮挡，IME hide 与问答 input focus 的异步竞态，以及两个 RN root 下是否有 native focus 异常。jsdom 替身同步执行 dismiss/onDismiss，不能证明这些。需要真机先开每类 sheet+键盘→到达问答审批→立即输入→第二个审批到达，录下键盘和焦点，另在上屏留一 sheet 证明它仍存在。首次清理触发的旧回调安全性可由 id 和 Promise 语义静态确认，但原生视觉/焦点结论不作为已实测通过。

### 4. 测试有效性：六个指定场景有覆盖，反向验证通过

`approval-assembly.test.tsx` 4 个测试声明，其中 track 用 `it.each` 跑两例，共 5 项：

| 修复卡第 5 项                | 覆盖位置        | 实际断言                                                                                         |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------------ |
| ① A→B→审批完回 A，单 host    | `:374-433`      | 同 workspace 实际 focus B/恢复 A，mounts=1、unmounts=0                                           |
| ② 跨 workspace + ready 空档  | `:307-366`      | 真实 visible store ready=false，禁用 composer 出现；ready=true 后仍同 host，恢复原 workspace/tab |
| ③ 连续两个审批               | 同上 `:343-365` | 添加第二 pending、逐个移除；全部完才恢复，dismissAll 只一次                                      |
| ④ track 同/跨 workspace      | `:441-495` 两例 | 真实 header/row 点击，revision+1，结束不请求恢复原 workspace                                     |
| ⑤ 确认框被取消、旧操作不执行 | `:409-432`      | 同时 active+queued，两 Promise 取消，action 不执行，confirm 消失                                 |
| ⑥ 模型 sheet 关闭且不重开    | `:497-526`      | 点击真实模型控件开 sheet，到达审批后消失，结束仍消失                                             |

使用真实 BottomComposerScreen、ConsoleShell、layout/session/visible stores、takeover model/host、确认队列和模型控件。`:178-191` 的 host 替身只包生命周期计数，返回真实 `<actual.ApprovalTakeoverHost {...props}/>`，没有换掉被测算法。Gorhom/Portal、原生布局/动画/图标/Expo 边界为替身；导航函数也被替换成 store/visible 更新，因此不证明真实 Expo 路由提交和恢复目的地最终上屏。审批“处理”通过 pending map 移除模拟，不是测试点击卡片提交 RPC；共享 controller/integration 的已有提交测试另有职责。

反向验证在 `/tmp/thor-checks/gate-a-fix-negative` 的实际源文件副本进行，其他 workspace/deps 只读链接。仅将副本 `bottom-composer.tsx` 换为 `origin/thor` 的旧实现（shell 回到 key 重建的 FocusedDock 及 EmptyDock），按 app 目录逐文件命令运行同一个 assembly 测试。首例在 `:334` 失败：`expected vi.fn() to be called 1 times, but got 2 times`，exit 1。不是导入失败。说明该测试确实能抓宿主重建。随后将副本源文件恢复为 HEAD；原工作区从未改动。

边界：未覆盖重要 1 的上屏新建/关闭/pane/preferred 导航，也未检查建议 1 的新增关闭开关导出。覆盖修复卡列出的六场景，不等于覆盖“所有用户导航”。测试也不能证明真机 IME、native modal 队列独立性、布局高度和请求 RPC 次数。

### 5. 规范：薄接入、标记和新增静态导入通过；空操作契约有缺口

- `components/model-browser.tsx:1194`、`subagents/select.ts:191`、`subagents/subagent-list-item.tsx:1` 已补 THOR 标记。agent-tracks 新增调用和 parent pill 的回调边界也有标记。
- 五个指定上游文件只有注释、可选回调和少量导航接入；没有引入第二套审批控制器。parent pill 未传回调仍调用原 parent.open；AgentTracks 的新行为均在 isBottomSurface 下触发。
- 按逐文件 diff 扫描：非 `src/dual-screen/`、非测试文件，新增 `from "@/dual-screen` 数量为 **0**。此次新增调用均走 `src/dual-overlays.ts`。前轮已列出的原有 require 边界问题未作为本次新增问题重复报告。
- 原版单屏调用路径静态未见新增可见行为差异；关闭开关 helper 本身仍写全局 store，不能认定完全符合空操作契约，见建议 1。

## 执行证据与未执行项

本轮执行：

- `cd packages/app && npx vitest run src/dual-screen/composer/approval-assembly.test.tsx --bail=1`：5/5，exit 0。日志 `gate-a-fix-check-assembly.log`。
- 临时副本同一命令、旧宿主布局：首例因重复导航失败，exit 1。日志 `gate-a-fix-check-negative.log`；之后已还原副本宿主源文件。
- 临时副本新增关闭开关 probe：预期空操作断言失败，exit 1；原 suite 两项由 `-t` 过滤，没有运行。日志 `gate-a-fix-check-disabled-probe.log`。
- 临时副本新增 new-tab probe：不得恢复断言失败，实际收到一次导航回 host/one，exit 1；原五项由 `-t` 过滤，没有运行。日志 `gate-a-fix-check-new-tab-probe.log`。用于补充重要 1 的静态调用链，非真实上屏组件测试。
- 根目录 `npm run typecheck`：exit 0，日志 `gate-a-fix-check-typecheck.log`。
- 对本次全部 14 个 packages 改动文件执行 `npm run lint -- <files>`、`npm run format:check:files -- <files>`：均 exit 0。为遵守只读边界使用格式检查，没有运行会写文件的格式化。日志 `gate-a-fix-check-lint.log`、`gate-a-fix-check-format.log`。
- `git diff --check origin/thor..origin/gate-a-fix` 通过；14 文件逐个字节检查，无 CRLF。新增上游静态 dual-screen import 数量 0。

实现者 SUMMARY 报告的其余逐文件测试已绿（assembly 6、bottom-composer 2、surface-measure 2、shell 11、model 18、controller 9、integration 7、components 11、bottom-overlays 2、confirm 5、confirm-host 5、dual-overlays 2、track compact 3）。依项目“不要重复运行其他 agent 已报告 green 的 suite”约定，本轮不再重复；这些计数是引用实现者报告，不冒充本轮执行结果。

没有运行 Gradle/APK、Metro、模拟器、daemon、全量测试或真机。需真机证据：A→B/跨 workspace/ready 空档/连续审批的导航与身份日志；问答输入过程中第二请求到达的键盘/焦点视频；每类下屏 sheet 抢占与上屏栈保留；fullscreen、A→B→A 草稿/预览收件人、关闭/重开和前后台切换；跨 root 提交 RPC 次数。静态和 jsdom 结论不替代这些设备验收。

交付前再次执行 `git status --porcelain=v1`，输出为空；`git diff --exit-code` 和 `git diff --cached --exit-code` 均为 exit 0，分支仍为 gate-a-fix。临时副本的宿主源文件与两份 probe 测试也已恢复到 HEAD；probe 差异另存 `/tmp/thor-checks/gate-a-fix-review-probes.patch`，日志保留供复核。
