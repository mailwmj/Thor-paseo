必须修改；修复顺序：①跨标签重试的旧 Composer 闭包 → ②补真实生命周期回归测试 → ③接入 i18n → ④移除轨道硬编码并补足重试触摸区域。阻断 0 条，重要 4 条，建议 1 条。

# P2-06 独立代码核对

审查日期：2026-11-09。分支 `p2-06-bottom-composer`，HEAD `609804fa4`。范围严格使用 `git diff origin/thor...HEAD -- packages`，共 30 个文件。`git merge-base --is-ancestor origin/thor HEAD` 退出 0，merge-base 为 `925f42cbe445279418f482c18a069b3d82312639`。审查开始与结束的 `git status --short` 均为空。

先读任务卡、复用地图 §3.1/4.1、UX §3/3a、P2-03 fullscreen 表和设计/编码/Unistyles 规范，形成源码结论后才读实现者 SUMMARY。没有修改仓库文件、提交或 push；没有 Gradle/APK 编译，没有启动 Metro、模拟器或 daemon。指定模板 `docs/thor/reviews/P2-05-check.md` 在当前 worktree 不存在，搜索也未找到；采用同目录 P2-02 审查的结论、分级问题、核对依据和不确定项结构，并补上本次要求的检查表。

以下 `A/` 表示 `packages/app/src/`；行号均指本次 HEAD。

## 重要

### 1. 重试闭包属于已卸载的 Composer，不能同步返回后的当前编辑器

**位置与原文：** `A/composer/index.tsx:1722–1725`：`report(result, () => { ... void sendMessageWithContent(outgoingMessage, outgoingAttachments, true); })`；`A/dual-screen/composer/feedback.ts:31`：`entries.set(key, { status, ticket, retry })`。`A/dual-screen/composer/bottom-composer.tsx:70` 按 tab/target 设置 key，`:350` 直接执行保存的 `feedback.retry`。

**触发：** A 发送失败，原文与附件恢复；切 B，再回 A，当前 Composer 已是新实例；点击失败反馈重试。保存的回调仍调用旧实例的 `sendMessageWithContent`，其中 `replaceUserInput` 的 `messageInputRef` 已被卸载清空，走 `A/composer/index.tsx:1439` 的 `onChangeText(text)` 分支，只改原 draft store。

**影响依据：** 当前编辑器是自身维护 live buffer 的非受控输入，`A/composer/input/input.tsx:1379` 初始化 `valueRef`，`:1539–1555` 依赖 `textReplacement.key` 才应用外部替换。旧 hook 的 `editText` 不会更新新 hook 的 replacement。故重试开始时存储被清空，屏幕上的失败原文仍可保留；成功后新编辑器仍可能显示可发送原文，失败的替换/错误及 processing 状态也写回旧实例。网络仍发给 A，但 UI 与草稿不再同步，不能据此保证安全重试和避免重复发送。这是跨组件闭包及输入契约推导，未执行端到端 UI 复现。

**具体改法：** 不将组件生命周期内的发送闭包长期保存在反馈 store。保存原目标、失败 payload 和 ticket，由当前挂载的同目标 Composer 注册/执行重试入口，继续调用原发送路径，并通过当前输入 ref 或其正式替换入口同步文本、附件和 pending/error。未挂载目标不能调用另一个目标的当前 handler。补 A 失败→B→A→点击重试的真实编辑器测试，断言请求目标为 A、重试仅增加一次调用、屏幕文本和附件清空、成功后不再留有可重复发送的原文；失败则当前编辑器恢复内容并显示可操作错误。

### 2. 卡片要求的关键装配测试未真正覆盖调用链

**位置与原文：** `A/dual-screen/composer/bottom-composer.test.tsx:78–90` 用 mock 的 `editingSession.attachEditor` 和 `state.finish = onSendStart()` 代替真实编辑器及发送；`:166–169` 直接从 sessions 取对象调用 `insertCommand`。`A/dual-screen/composer/assembly.test.tsx:202–219` 手动传 `hideComposer`，子项是 `<input data-testid="upper-editor" />`。`A/dual-screen/composer/surface.test.ts:6–9` 只断言布尔 helper。

**缺口：**

- `actions.test.ts:422` 的新增用例仅调用 transport helper，随后给局部字符串重新赋值；可以证明 helper 参数被捕获，不能证明真实 Composer 切 tab、卸载后仍只投递一次。
- 命令测试没有点击上屏 AgentCommandsProvider 的实际命令链接；若上屏 provider 被禁用、传错 session，仍会通过。
- 上下屏从未同时装配并切换真实 dual store；未证明上屏 AgentPanel 使用正确 prop、同一 session 仅一个真实 editor，或下屏关闭后上屏 editor 能实际编辑。
- fullscreen 测试没有操作共享 session，再观察真实上屏 timeline 和 workspace chrome；删除任一个真实读点的隔离代码，helper 测试仍绿。
- 新增测试没有在开关关闭的导入路径下验证 `src/dual-screen/` 不被求值，也没有对本次改过的 store/手势默认路径作回归断言。

**具体改法：** 在现有装配套件补这些行为，不新增专属测试框架。共享真实 sessions/layout/draft 和上下屏宿主，通过实际入口触发命令、异步发送、失败重试、fullscreen 与 dual true→false→true；仅替换不可在 JS 环境执行的平台边界。请求边界使用可暂停结果的最小替身，并对目标、次数、可见文本/附件、editor 数量断言。开关关闭用隔离模块导入并让任何 dual-screen 模块求值即失败；对有/无 drawer runtime 分支补行为断言。真实跨 RN root 的提交先后和物理窗口焦点仍须设备验收，JS 测试不能替代。

### 3. 新文案全部绕过 i18n

**位置与原文：** `A/dual-screen/composer/bottom-composer.tsx:328`：``placeholder={`回复 ${agent.title || t("agentList.fallbackTitle")}`}``；`:345`：`{ sending: "发送中", sent: "已送达 ✓", failed: "失败，点击重试" }`。`A/composer/draft/workspace-tab.tsx:280–281`：`{ placeholder: "新 agent 的第一条指令…", submitLabel: "启动" }`。

**影响：** 切换语言后仍固定显示中文，agent 名称也无法按语言插值顺序呈现，违反核对项 7。现有 `t()` 仅翻译 fallback agent 名，未翻译这些新句子。

**具体改法：** 按现有 locale 结构增加 composer 文案键，回复用带 `agent` 参数的翻译；草稿 placeholder/启动以及三态反馈均从 `t()` 取。将 bottomDraftLabels 的翻译放回已有 `useTranslation()` 的组件上下文。测试断言翻译结果或键对应的行为，不以写死中文作为唯一契约。

### 4. 新增轨道高度及重试点击区未复用现有几何契约

**位置与原文：** `A/dual-screen/composer/bottom-composer.tsx:361`：`trackRail: { height: 36, flexShrink: 0 }`；`:347–352` 的重试 `PressHighlight` 仅包文本，没有高度、padding 或 hitSlop。对照 `A/composer/tracks.tsx:377–387`，原轨道是绝对定位并有底部 clearance；`A/composer/pill-styles.ts:8` 的胶囊最小高度为 32。

**影响：** 新增 36dp 固定轨道未使用已有几何常量，32dp 胶囊加 8/10dp clearance 需要至少 40/42dp，轨道内容会向自身预留区外延伸。重试点击区只有文本行高，未满足 UX D6 的至少 40dp 命中区。实际是否遮挡相邻内容、在 Thor 字号下有多严重，**不确定**，需截图与触摸测试；硬编码和未提供命中区可静态确认。

**具体改法：** 用现有 pill 最小高度及 clearance 函数计算轨道预留，或沿用现有 rail 宿主，不再引入另一个固定高度；重试使用合适的已有控件/触摸尺寸 token，保持文字外观但提供至少 40dp 命中区。不要修改原版 composer 内部布局或复制 dock 算法。

## 建议

### 1. SUMMARY 的引用缺少可逐项核对的行号

**位置与原文：** `thor-results/P2-06/SUMMARY.md:7` 的“实现见 [目标和绑定]…”及后续链接均只链接文件，没有 `文件:行号`。原文没有六处带行号引用，不能声称已核验六处原始行号。

**具体改法：** 为关键接入点补最终 HEAD 的行号，尤其是目标、绑定写入、editor 切换、IME、上屏 fullscreen、发送反馈，并将测试实际边界写清。下面已独立定位至少八处对应源码作替代抽查。

## 逐项核对结果

### 1. 输入目标派生

源码方向符合任务卡：`BottomComposerScreen:50–63` 从 `useVisibleWorkspace()` 的 ready selection 取 workspace layout，再取 focused pane/tab；`bottom-composer-target.ts:42–53` 只识别该 tab，不使用 `resolveFocusedChatTarget`。agent→该 agent；draft→原 DraftComposerSection/WorkspaceDraftComposer；file/browser→tab.state 中 `__thorBottomComposer.agentId`；terminal/未绑定→null。`bottom-composer.tsx:275–299` 对缺失或 archived agent 渲染禁用空 composer，`:105–121` 为 readOnly、空 placeholder、不可点击。

`workspace-layout-store.ts:1111–1115` 在打开改变焦点前捕获 agent；`:1198–1210` 只给新 tab 绑定，reveal 已有预览保留原绑定；`:1620–1643` 覆盖 launcher replace；`:1669–1693` 在面板状态更新时保留绑定。封套保留任意 JSON，由 `workspace-pane-content.tsx:71` 解包给面板。真实 store 的 target 测试覆盖 A 打开预览→B→reveal 预览仍为 A。未发现随最近访问漂移的代码。

### 2. 异步归属及草稿

`bottom-composer.tsx:283` 使用原 `buildDraftStoreKey({serverId, agentId})`/`useAgentInputDraft`，没有另起草稿存储；新增 hook 测试确实断言 A→B→A 的文本及附件。普通发送在调用时读取 agentIdRef，并同步将该值传进 `dispatchComposerAgentMessage`，随后才 await 附件/请求；tab/target key 切换会卸载旧组件，不会把旧 ref 更新为 B。静态路径支持原始发送归 A，transport helper 测试也支持这一点。完整 UI 切换的只发一次证据不足，见重要 2；重试不满足当前 editor 归属，见重要 1。

### 3. 唯一 editor、上屏留白和命令

`agent-panel.tsx:1340–1345` 的 hideComposer 分支只渲染内容和 overlay，既不渲染 composer，也不挂 ComposerDock；`:1224/1229` 清除 stream 的输入避让并移走 AgentTracks。`:1096` 的 showsComposer 和 `:1294` 的命令 provider enabled 保留输入能力语义。下屏通过同 workspace/tab/target/purpose 取得共享 editing session；上屏 AgentCommandsProvider 仍向该 session `insertCommand`。无第二个 AgentConversationPanel、SessionProvider、runtime bootstrap 或 session retention owner。

单屏时下屏 `bottom-composer.tsx:64` 返回 null，上屏 hideComposer=false 恢复原路径。源码条件正确，但两个真实 RN root 交接时是否每帧只有一个 editor、关下屏后是否能输入，**不确定**，见设备清单及重要 2。

### P2-03 fullscreen 读点逐一复核

| P2-03 表中的读点                                | 当前判断                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| workspace-screen 的 tab fullscreen              | `workspace-screen.tsx:3707–3709` 以 `resolveTopComposerFullscreen(..., isThorDualActive)` 限制，上屏 chrome 不应响应下屏 fullscreen。 |
| agent-panel 的 ChatSurface/dock                 | `agent-panel.tsx:1102` 过滤 fullscreen，`:1340` 双屏直接去掉上屏 dock。                                                               |
| draft/workspace-tab 的 import pill              | 实际 WorkspaceDraftComposer 只在下屏挂载；读取共享 fullscreen 并隐藏本屏 import pill，符合本屏表现。单屏回原宿主。                    |
| composer/index 的伸展、queue/error/autocomplete | 属于唯一实际 composer；双屏只在下屏求值这些呈现，没有在上屏再挂该组件。                                                               |
| composer/input/input 的 presentation/height     | 属于实际 editor；下屏通过 compactLayout/surfaceHeight 覆盖窗口尺寸。                                                                  |
| composer/input/presentation                     | 跟随下屏的同一 session，仅影响实际输入呈现。                                                                                          |
| composer/dock/native 与 fullscreen body/footer  | 上屏双屏分支不挂 dock；下屏使用原实现及本屏 KeyboardShiftContext。                                                                    |
| new-workspace-screen:1604–1605                  | 独立新建页的 chat/terminal 本地会话，不是 workspace tab 的共享输入 scope；未接入本卡下屏目标，未改动，仍留 P2-08 核验。               |

未发现遗漏的上屏共享 fullscreen 消费点；真实上屏尺寸、标签栏和滚动锚点是否保持，需要设备证据。

### 4. 键盘与紧凑判断

`keyboard-shift.tsx:9–24` 从 `useBottomImeInset()` 取得本屏 IME，以 `max(0, ime-safeBottom)` 提供 shift/layoutShift/bottomInset，ComposerDock/KeyboardTranslateView/fullscreen body/footer 继续消费原契约。没有复制 dock 容量算法或外包 paddingBottom 硬抬，没有改断点或调用 setLayoutMode。下屏 metrics.widthDp<600 和 heightDp 经 dock、Composer、MessageInput 的可选入口传入。`composer/index.tsx:1233` 在 isBottomSurface 时不因全局 mobilePanel 覆盖而失活。

**不确定：** bridge 的 shared values 由 JS effect 更新，isMoving 固定 false；当前无 keyboard bridge 专项测试，不能证明实际 IME 动画、safe area 或关闭键盘边界完全正确。需用原始本屏 IME 数值、上下屏布局截图和开关过程验证。没有据此指称必须复制或改变现有 dock 算法。

### 5. 上游逐文件必要性、开关关闭与单屏

表中数字为本次 `origin/thor...HEAD` 的新增/删除行数；所有 16 个非 dual-screen 实现文件均已逐一阅读 diff 及相关调用方。

| 上游实现文件（A/ 下）                        |   + / - | 必要性及默认路径                                                                                                                                                                                                                        |
| -------------------------------------------- | ------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| composer/dock/index.native.tsx               |  10 / 2 | 必要：可选 compactLayout 只覆写容量判断；不传仍读原 hook，算法未复制。                                                                                                                                                                  |
| composer/dock/index.tsx                      |   5 / 1 | 必要：对齐 web prop 契约，默认值仍由原 hook 决定。                                                                                                                                                                                      |
| composer/draft/workspace-tab.tsx             |  18 / 1 | 必要：传尺寸/反馈；bottom 文案接法须按重要 3 修改，默认 false 无新文案。                                                                                                                                                                |
| composer/index.tsx                           |  27 / 3 | 必要：本屏 active/尺寸和原发送结果观察；onSendStart 缺省不执行回调。重试闭包需修。                                                                                                                                                      |
| composer/input/input.tsx                     |  19 / 2 | 必要：尺寸入口；缺省仍用原窗口和原 compact。                                                                                                                                                                                            |
| composer/top-surface-actions.ts              |  30 / 0 | 有明确跨 root 用途：把 focus/submit/sent 交回原 timeline/attention owner；注册有 owner token，单屏无注册。                                                                                                                              |
| dual-top-clean.ts                            |   5 / 0 | 必要：上屏 fullscreen 门控，dual=false 仍返回原值。                                                                                                                                                                                     |
| mobile-panels/gestures.ts                    |   9 / 9 | 必要：ComposerTrackBar 依赖此 hook，下屏没有 drawer provider；有 runtime 时保留两条 blocksExternalGesture 和 disallowInterruption。新 memo 依赖整个 runtime，而原来仅两个 ref，可能多重建 gesture，建议修复者留意但本轮未证明行为回归。 |
| mobile-panels/provider.tsx                   |   5 / 0 | 必要：仅新增 optional context 读取，不创建第二个 motion owner；原 required hook 保留。                                                                                                                                                  |
| panels/agent-panel.tsx                       |  74 / 8 | 核心必要接入：导出原内容段、按 surface 取掉 editor/dock/留白，保留 timeline/command/attention；dual=false 走原 FileDropZone/ComposerDock。                                                                                              |
| panels/agent-tracks.tsx                      |  11 / 3 | 必要：原轨道承接 trailing feedback，bottom 时选择无上屏 sheet-page 依赖版本；默认仍 SubagentsTrack。                                                                                                                                    |
| screens/workspace/workspace-pane-content.tsx |   3 / 1 | 必要：预览 binding envelope 不泄露给面板。无 envelope 时返回原 state；解包本身未按开关分支，仍需对开关关闭/历史绑定数据明确回归覆盖。                                                                                                   |
| screens/workspace/workspace-screen.tsx       |   6 / 1 | 必要：唯一上屏 tab fullscreen 消费点的薄门控，无路由或活动 workspace 选择改动。                                                                                                                                                         |
| stores/workspace-layout-store.ts             | 63 / 10 | 必要但涉及真实持久化边界：open/replace/setTabState 三处维护绑定，非纯渲染改动；新绑定只在 dualActive 时创建，更新既有绑定以 build flag 为门控。应补单屏/关闭开关覆盖。                                                                  |
| subagents/track.tsx                          |  19 / 5 | 必要：拆掉下屏缺失的上屏 SheetPane 依赖；原入口照常取得 sheetPanePage，未复制业务列表。下屏浮层行为留 P2-07。                                                                                                                           |
| workspace-tabs/bottom-composer-target.ts     |  96 / 0 | 必要：严格 focused 目标和持久 binding 语义不同于附件 selector；运行时只引入 layout actions，无 dual-screen import。                                                                                                                     |

上述接入均有 `THOR(bottom-composer)` 说明；workspace-tab 的新中文 helper 缺自己的标记且把文案逻辑置于上游，宜随 i18n 修正。三个改过的上游测试文件（actions、input-draft.live、workspace-pane-content）见下方测试矩阵。

开关隔离的静态证据：新上游运行时 import 指向 dual-top-clean、top-surface-actions 或 workspace-tabs/bottom-composer-target；后两者不引入 dual-screen 模块，前者已有 `THOR_DUAL_ENABLED` 条件 require，false 时不加载该目录。未看到本次新增的无条件 dual-screen 求值入口。**测试证据不足：** 本卡没有关闭开关导入测试，不能把有条件 require 的阅读结果写成已执行的隔离测试通过。普通无 envelope 输入、缺省 props 和单屏分支静态保留；不宣称全平台行为已验证。

Thor 目录内另有 bottom-screen-root 的宿主替换和 console-shell 的可选预留空区（默认 true），都属必要接线；合并并行 P2-05 时应保留其控制台内容，仅由真实 ComposerDock 取消重复预留。

### 6. 发送反馈及重试路径

没有新建发送网络请求或取消 RPC。ActiveAgentComposer→Composer→submitAgentInput→dispatchComposerAgentMessage 路径复用，停止仍走 cancelComposerAgent。反馈只在原 submit callback 开始时创建 ticket，根据 submitted/failed 更新；成功 2500ms 后清除，较旧 ticket 不覆盖较新状态。草稿 retarget 保持同 tabId 的反馈。失败回调确实再次走原发送函数，但不能因此认为跨挂载重试正确，见重要 1。

队列路径返回 queued 时不生成发送反馈；保留原队列语义，任务卡没有另定义“已入队”的反馈，本轮不擅自要求新状态。

### 7. 外观与规范

Composer 和输入内部样式没有被重画，新增的颜色/字号使用 theme token，diff 未增加 useUnistyles()、硬编码颜色或新描边；仍渲染原 AgentTracks 和改动统计胶囊。新文案与轨道/重试区域违反规范，见重要 3/4。原版外观是否像素一致、胶囊在 fullscreen/IME 下是否可见，**不确定**，本轮无真机截图。

### 8–9. 测试质量与实际检查

根目录执行一次 `npm run typecheck`：退出 0，全部 workspace 通过，无跨包类型错误，因此未执行 build:client。该脚本自身会运行 protocol validators 生成和 plugin example install；完成后仓库无 diff。本轮没有额外构建。

`npm run lint -- <30 个改动文件>`：退出 0，0 warnings / 0 errors。额外只读运行 `npm run format:check:files -- <30 个改动文件>`：退出 0。未运行会写文件的 formatter。

以下每个文件在 packages/app 下单独执行 `npx vitest run <文件> --bail=1 > /tmp/thor-checks/p2-06-<名>.log 2>&1`，全部逐个读回日志。没有运行整个 workspace 测试。

| 测试文件（A/ 下）                                 | 结果  | 能证明什么 / 不能证明什么                                                            |
| ------------------------------------------------- | ----- | ------------------------------------------------------------------------------------ |
| composer/actions.test.ts                          | 47/47 | helper 收到捕获的 agentId 且仅发送一次；不证明 UI 切标签。                           |
| composer/draft/input-draft.live.test.tsx          | 8/8   | 真实 draft store/hook 的 A→B→A 文本、附件恢复；没有真实编辑器。                      |
| dual-screen/composer/assembly.test.tsx            | 3/3   | 真实下屏 Composer 在 provider 树挂载、terminal 只读；上屏恢复仅测 ChatSurface 子项。 |
| dual-screen/composer/bottom-composer.test.tsx     | 2/2   | 聚焦装配和共享 session/反馈接线；输入和发送核心被 mock。                             |
| dual-screen/composer/feedback.test.ts             | 2/2   | ticket 隔离与 retry 回调被调用；不测试真正提交。                                     |
| dual-screen/composer/surface.test.ts              | 1/1   | fullscreen 布尔 policy；不测试真实消费者。                                           |
| dual-screen/composer/target.test.ts               | 10/10 | 五类目标、真实 store 新绑定及 reveal 稳定、面板状态保持。                            |
| dual-screen/composer/top-actions.test.ts          | 1/1   | owner token 和按 agent 分发；不测试上屏组件 effect。                                 |
| screens/workspace/workspace-pane-content.test.tsx | 4/4   | 面板解包及现有 pane identity 行为。                                                  |

合计 **9 文件、78 项通过**。日志有现有 Node punycode/ES module 弃用提示，没有失败。typecheck/lint/format 日志分别为 `p2-06-typecheck.log`、`p2-06-lint.log`、`p2-06-format-check.log`；退出状态表为 `p2-06-tests-status.log`。

### 10. 最后抽查 SUMMARY

原文均未提供行号，以下为审查者定位的当前行号，共 9 处；验证的是文件链接和相关陈述，不冒充原文行号核验。

| SUMMARY 链接/陈述 | 实际定位与结果                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 目标和绑定        | `A/workspace-tabs/bottom-composer-target.ts:42/61/71/81`：目标解析、捕获、保持、解包确实存在。                                                   |
| 布局 store        | `A/stores/workspace-layout-store.ts:1111/1198/1630/1689`：对应 open、reveal、replace、状态保持。                                                 |
| 面板状态接入      | `A/screens/workspace/workspace-pane-content.tsx:71`：实际调用 unwrapPreviewState。                                                               |
| 下屏装配          | `A/dual-screen/composer/bottom-composer.tsx:50/68/70/283`：可见 workspace、共享 scope、key、原 draft hook 属实；完整异步 UI 正确性不能由此得出。 |
| 上屏 surface      | `A/panels/agent-panel.tsx:1224/1229/1340`：去输入避让/轨道和 composer/dock，属实。                                                               |
| 上屏事件接线      | `A/composer/top-surface-actions.ts:10–18`：有 register/owner 清理，属实。                                                                        |
| 键盘适配          | `A/dual-screen/composer/keyboard-shift.tsx:9–24`：确实填入现有 context，属实；不代表实机动画通过。                                               |
| 原提交路径        | `A/composer/index.tsx:1698/1720–1725`：反馈观察原路径属实，跨挂载重试结论需按重要 1 限定。                                                       |
| 反馈状态          | `A/dual-screen/composer/feedback.ts:23/29/34`：ticket 与延迟清除属实。                                                                           |

SUMMARY 所列各源码增删数字与本次范围逐项比对一致；其“10 个测试、84 项”含未在本次 diff 中改动的 submit.test.ts 6 项，本轮按授权范围只跑 9 个改动文件，因此独立证据为 78 项，不沿用作者的 84 项。SUMMARY 明确承认未做真机/真实双 root，该限制属实。

## 不确定及所需设备证据

不确定项均已在读实现、查调用契约、查测试三条路径后保留，没有跳过或以 mock 通过替代：

1. **跨 root 唯一 editor 和单屏恢复：** 两个真实 RN root 同时运行，记录 dual true→false→true 的编辑器注册/注销和可编辑数量；按命令关闭下屏后在上屏输入并发送，覆盖 P2-02 V8。
2. **IME/上屏稳定：** 下屏 Gboard 弹起、收起、候选栏变化、不同 safe area 时输入框贴键盘；同期上屏 timeline viewport、滚动锚点和标签栏尺寸不变。需上下屏前后截图/视频及 IME/metrics 数值，验证 bridge effect 的边界而非仅看函数。
3. **fullscreen：** 在下屏真实 editor 进入/退出 fullscreen，操作前后上屏会话、标签栏保持；同时检查统计胶囊/反馈和触摸区域。
4. **异步与恢复：** A 发送中切 B，确认只到 A 一次；失败后 B→A 点击反馈重试，逐项记录当前编辑器内容、附件、错误和请求次数，修重要 1 后再验。
5. **预览与规范：** 文件和浏览器打开时绑定 A，切 B 后返回、更新预览面板 state，再发送仍到 A；删除绑定 agent 后禁用空占位。检查原版样式、长标题、本地化和至少 40dp 重试命中区。

上述设备证据按卡片约定交给家里下一批执行；本机没有尝试构建或启动设备。当前必须先修复重要项，再补受影响的单文件测试和设备验收。
