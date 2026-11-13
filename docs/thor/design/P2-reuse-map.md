# P2 复用地图

分析日期：2026-11-08。基线：main 9ca161c4990fac20ab66efde6495b314066fe02b；PoC：origin/p1-f1 29dfd51a503bc53e02d512188bf86192dd87b7da。本文只分析，不代表实现或真机验证。行号均针对这两个快照；注明“PoC”的引用用 git show origin/p1-f1:<路径> 读取。

采用 P2-UX v1：上屏保留宽屏工作区，下屏放操作。依据 docs/thor/design/P2-UX.md:38「沿用 Paseo 现有的宽屏工作区」、:45「发给上屏当前标签对应的 agent；当前标签是终端时，发给终端」；docs/thor/PLAN.md:13「本项目是改造 Paseo Android，不是重做」。PLAN 的早期信息架构、焦点方案与 v1 不一致时，以 v1 和后续已验证决定为准：PLAN.md:92「下屏 Presentation 从创建起就可获得焦点」，PoC 的 BottomPresentation.kt:11 也写着 “focusable from creation”。不能重新采用 PLAN.md:67 的 NOT_FOCUSABLE/输入时切换方案。

**结论：25 个交付项中，直接复用 5、搬到下屏 13、以跨屏连线为主 3、新做 4。**分类按总表主工作计数，互斥；“搬家”仍包括少量参数化和回调改造，不表示原组件零修改。新增双屏 shell 属于已有 PoC 产品化，不再单列一项功能。建议拆 19 张卡，先解决窗口与状态归属，再搬业务组件。

## 1. 总表

表中路径以 A = packages/app/src 为前缀；每个 A/... 均是该目录下的真实路径。上游改动栏是建议范围，不是已改文件；“无”表示组件本体不必改，仍须在 Thor shell 挂载。Android 显示情况按源代码布局分支推断，未在本机运行：832dp 大于 600dp 宽屏阈值，但保留侧栏后中心区若不足 500dp，标题区会退成 compact header（见 §5）。

| 设计稿中的项                         | 现有组件文件、组件名；832×468dp Android 当前情况                                                                                                                                                                                                                                                                                                 | 复用方式 | 依赖和风险                                                                                                                                  | 要改的上游文件（建议）                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1 上屏工作区标签栏                  | A/screens/workspace/workspace-desktop-tabs-row.tsx:1014 WorkspaceDesktopTabsRow；A/screens/workspace/workspace-screen.tsx:3657 调用。宽屏单 pane 分支已有，受中心宽度限制                                                                                                                                                                        | 直接用   | layout store、tab presentation、NewTabLauncher、快捷键、菜单；保留上屏宿主                                                                  | A/app/\_layout.tsx、A/screens/workspace/workspace-screen.tsx（Thor chrome 薄挂接）                                                                       |
| U2 上屏 agent 会话                   | A/panels/agent-panel.tsx:340 AgentConversationPanel；A/agent-stream/view.tsx 的 AgentStreamView。已有，选中 agent 时显示                                                                                                                                                                                                                         | 直接用   | Pane/Focus、runtime、session、draft、RetainedPanel；应移出输入与待审批交互，不重做 timeline                                                 | A/panels/agent-panel.tsx、A/agent-stream/view.tsx（显示与操作分离接口）                                                                                  |
| U3 上屏终端                          | A/panels/terminal-panel.tsx:80 TerminalPanel → A/components/terminal-pane.tsx:260 TerminalPane。已有                                                                                                                                                                                                                                             | 直接用   | Pane/Focus、runtime、Query、键盘、emulator/stream；只保留输出端与尺寸所有权                                                                 | A/components/terminal-pane.tsx；必要时 A/terminal/native-renderer/terminal-input.native.tsx                                                              |
| U4 上屏 MD/HTML 文件预览             | A/panels/file-panel.tsx:31 FilePanel → A/file-pane/pane.tsx FilePane → A/file-panels/builtin.tsx:19 MarkdownPanel、:24 HtmlPanel。已有，打开对应文件时显示                                                                                                                                                                                       | 直接用   | Pane、文件读取/观察、文件 panel registry；HTML 是单文档隔离预览，不是网站浏览器                                                             | 本体无；A/screens/workspace/workspace-screen.tsx 只接跨屏打开                                                                                            |
| U5 上屏“+”新建标签                   | A/screens/workspace/workspace-desktop-tabs-row.tsx 的 WorkspaceDesktopTabsRow；A/screens/workspace/workspace-new-tab-menu.tsx WorkspaceNewTabMenuContent；A/workspace-tabs/launcher/index.tsx:70 NewTabLauncherProvider。已有                                                                                                                    | 直接用   | launcher、terminal profiles、插件 catalog、Router（仍在上屏）；浏览器入口 Electron 限制另见 N1                                              | A/screens/workspace/workspace-screen.tsx（浏览器能力开关；常规 + 不重做）                                                                                |
| L1 下屏工作区与 agent 列表、状态分组 | A/components/left-sidebar.tsx:148 LeftSidebar；A/components/sidebar-workspace-list.tsx:1967 SidebarWorkspaceList；A/components/sidebar/sidebar-status-list.tsx:133 SidebarStatusWorkspaceList；A/components/agent-list.tsx:342 AgentList。导航宽屏可 dock/overlay，Android 默认关闭左 dock；agent 历史列表在 sessions，不是当前 sidebar 的嵌套树 | 搬到下屏 | SidebarModel、session/runtime、排序/过滤 store、Router hooks、菜单；“项目→工作区→agent”需组合现有列表，不能声称 sidebar 已有完整三级树      | A/components/sidebar-workspace-list.tsx、A/components/sidebar/sidebar-status-list.tsx（活动工作区参数）；按需抽出 A/components/left-sidebar.tsx 的内容区 |
| L2 下屏文件树                        | A/components/file-explorer-pane.tsx:414 FileExplorerPane；A/panels/files-panel.tsx:21 FilesPanel。Explorer 开启、选 Files 时已有                                                                                                                                                                                                                 | 搬到下屏 | session.fileExplorer、panel-store 展开态、Query、Toast、Retained 活动信号；优先直接挂 FileExplorerPane，不复制 Explorer 外壳                | 本体通常无；下屏传 onOpenFile；若复用 FilesPanel 则补 PaneProvider                                                                                       |
| L3 下屏新建 agent                    | A/composer/draft/workspace-tab.tsx:275 WorkspaceDraftComposer；A/panels/draft-panel.tsx 的注册。已有 draft tab 流程                                                                                                                                                                                                                              | 搬到下屏 | draft/create-flow/workspace-draft-submission、编辑会话、CommandCenter、Query；provider/模型/首条消息全部复用                                | A/panels/agent-panel.tsx（DraftComposerSection 对接）；A/screens/workspace/workspace-screen.tsx（新建/retarget 薄桥）                                    |
| L4 下屏 Git 改动文件名与数量         | A/git/diff-pane.tsx:1479 ChangesSurface、:1374 ChangedFilesTree。原生 ChangesPanel 默认 combined，会显示 diff                                                                                                                                                                                                                                    | 搬到下屏 | Query、git policy/action store、Toast、workspace focus；要显式选 tree presentation，不能把原生 ChangesPanel 原样搬入                        | A/git/use-actions.tsx（去掉下屏路由读取依赖）；A/git/diff-pane.tsx 仅在需要传确认回调时改                                                                |
| L5 下屏 Git commit                   | A/git/workspace-actions.tsx:10 WorkspaceActions → A/git/actions-split-button.tsx GitActionsSplitButton；A/git/use-actions.tsx:482 handleCommit。Git 工作区已有                                                                                                                                                                                   | 搬到下屏 | useGitActions 读取 Router；已有自动消息、addAll 提交；设计要求新增“执行前确认”，不能复用后直接执行                                          | A/git/use-actions.tsx；确认接口尽量放 Thor 调用层                                                                                                        |
| L6 下屏 Git push                     | 同上，A/git/use-actions.tsx:504 handlePush。已有                                                                                                                                                                                                                                                                                                 | 搬到下屏 | 复用 policy 的可用性和 store pending；确认弹层的屏幕归属待 F3                                                                               | 同 L5                                                                                                                                                    |
| L7 下屏 Git pull                     | 同上，A/git/use-actions.tsx:493 handlePull。已有                                                                                                                                                                                                                                                                                                 | 搬到下屏 | 保留 dirty/remote 等既有策略，不自行 shell 执行 Git；同样加确认                                                                             | 同 L5                                                                                                                                                    |
| L8 下屏改动统计胶囊                  | A/composer/diff-stat-pill.tsx:39 WorkspaceDiffStatPill、:14 ComposerDiffStatPill。原会话 tracks 有改动时已有                                                                                                                                                                                                                                     | 搬到下屏 | useVisibleWorkspaceDiffStat→session workspace；仅零改动时隐藏；onPress 改成下屏 Git 入口                                                    | 本体无；原 A/panels/agent-tracks.tsx 的上屏归属按需调整                                                                                                  |
| L9 下屏 composer 输入、发送、停止    | A/composer/index.tsx:1220 Composer；A/composer/input/input.tsx MessageInput；A/panels/agent-panel.tsx:1567 ActiveAgentComposer。已有，当前嵌在会话底部                                                                                                                                                                                           | 需要连线 | agentId/serverId/workspaceId/cwd 是调用方 props；draft/textSource、editingSession；不能再创建第二套发送逻辑                                 | A/panels/agent-panel.tsx（导出/抽出已有输入适配段）；A/composer/index.tsx（活动输入作用域）；A/composer/editing-session/index.tsx                        |
| L10 下屏附件                         | A/composer/index.tsx:2170 attachmentMenuItems、:2474 StableMessageInput；A/hooks/use-file-picker.ts:97 useFilePicker。已有                                                                                                                                                                                                                       | 搬到下屏 | draft 附件与 workspace-attachments-store；Combobox、Portal、AttachmentLightbox、DocumentPicker/图片系统选择器；系统窗口不保证在下屏         | 随 L9 搬整个 Composer；本体尽量无；窗口验证失败才改共享 picker/overlay                                                                                   |
| L11 下屏模型与思考档位               | A/composer/agent-controls/index.tsx:1585 AgentControls、:1859 DraftAgentControls；A/composer/agent-controls/model-sheet.tsx:327 AdaptiveModalSheet。已有，provider 支持时显示                                                                                                                                                                    | 搬到下屏 | session、providers snapshot、form preferences；CommandCenter registry 必需；CompactModelSheet/Combobox/Sheet；样式断点不天然按 RN root 隔离 | A/composer/agent-controls/index.tsx、model-sheet.tsx 仅补尺寸/导航回调等必要接口；A/command-center/provider.tsx                                          |
| L12 下屏权限模式                     | A/composer/agent-controls/mode-control.tsx AgentModeControl、useLiveAgentModeControl。已有，按 provider capabilities 显示                                                                                                                                                                                                                        | 搬到下屏 | ComposerKeyboardScope、ComposerControlLayout、dispatcher、providers/preferences、Toast、Combobox；权限模式不是审批请求                      | 随 L11；不另写模式切换 RPC                                                                                                                               |
| L13 下屏终端 2×6 特殊键栏与文字输入  | A/components/terminal-pane.tsx:1116 renderVirtualKeyboardControl（局部实现）；A/terminal/runtime/terminal-virtual-keyboard.ts:25 TERMINAL_VIRTUAL_KEYBOARD_ROWS。原生宽屏也已有栏；≥660dp 时可能为 1×12                                                                                                                                          | 需要连线 | modifiers/inputMode/粘贴/队列都在 TerminalPane；按键后 requestTerminalFocus 会把焦点拉回上屏                                                | A/components/terminal-pane.tsx；A/terminal/native-renderer/terminal-input.native.tsx 按实时 IME 拆出需要适配；保留现有编码器                             |
| L14 下屏 PermissionRequestCard       | A/agent-stream/view.tsx:1495 PermissionRequestCard，未导出。已有待请求时显示                                                                                                                                                                                                                                                                     | 需要连线 | Query mutation、permission/client props；pendingPermissions 在 session store；抽离并让 A/B 调同一响应路径，保证一个可操作实例               | A/agent-stream/view.tsx；抽离到共享组件/permission action hook 的新文件（上游目录）                                                                      |
| L15 下屏 QuestionFormCard            | A/components/question-form-card.tsx:356 QuestionFormCard。已有，通过 PermissionRequestCard 的 question 分支                                                                                                                                                                                                                                      | 搬到下屏 | permission、onRespond、isResponding、responseError；本地选项/文本/页码；Markdown/EditingTextInput；不能 A 一键空答案批准                    | 原组件只加手柄激活接口（必要时）；复用 L14 controller                                                                                                    |
| L16 下屏 PlanCard                    | A/components/plan-card.tsx:25 PlanCard；A/agent-stream/view.tsx:1682 注入 footer。已有 proposed/pending/resolved 展示                                                                                                                                                                                                                            | 搬到下屏 | 只有展示 props、本地展开态、Markdown；批准/拒绝属于 footer/controller，不在 PlanCard                                                        | 本体无；复用 L14 footer 与动作                                                                                                                           |
| N1 Android 浏览器标签                | A/desktop/browser/panel.tsx:57 BrowserPanel、A/desktop/browser/pane/index.tsx:15 BrowserPane（原生占位）。类型、注册、store 已有，Android 没有可用浏览器                                                                                                                                                                                         | 新做     | 复用 browser kind/manifest/store；新增 Android WebView 面板；网站网络由 Thor 直达；不能放宽 HTML 文件预览策略                               | A/desktop/browser/pane/index.android.tsx（新增平台实现）；A/screens/workspace/workspace-screen.tsx；按需 browser store，不改协议                         |
| N2 按住说话                          | A/hooks/use-dictation.ts:17 useDictation 是现有音频流听写，不是 Android SpeechRecognizer。Android 系统识别桥未找到                                                                                                                                                                                                                               | 新做     | 新原生桥＋X 长按/松开；结果写当前草稿；不自动发送；目标切换/迟到回调要绑定录音开始的目标                                                    | 新 Thor 原生模块和 TS hook；A/composer/index.tsx、A/composer/input/input.tsx 只加按钮/文本替换入口；app.config.js 按需挂插件                             |
| N3 后台通知                          | A/contexts/session-context.tsx:491 已收 attention；A/utils/os-notifications.ts:145 原生直接返回 false。没有现成前台服务＋本地通知实现                                                                                                                                                                                                            | 新做     | 复用现有 DaemonClient/feeds 和 notification-open；后台 JS 持续执行、error 覆盖、推送重复、服务生命周期需验证                                | A/contexts/session-context.tsx、A/notification-open/source.native.ts（按展示策略需要）、app.config.js；新增 Thor service/module、通知协调器              |
| N4 手柄焦点导航（含 L1/R1、Select）  | PoC 的 A/dual-screen/native.android.ts:35 subscribeGamepadKey；上游 A/keyboard/keyboard-action-dispatcher.ts:78 有相对标签动作。只有键源/通用动作，没有控制台焦点导航和 MRU 动作                                                                                                                                                                 | 新做     | L1/R1 等复用 dispatcher；十字键/A/B/滚动/MRU 新做小控制层；overlay 和 IME 优先级必须一致                                                    | A/keyboard/keyboard-action-dispatcher-context.tsx（共享实例）；必要时 dispatcher.ts 新 MRU action；组件暴露既有回调/滚动句柄；原生 PoC 路由按需扩展      |

## 2. 依赖与挂载位置

### 2.1 先区分共享对象与 React 树

同 JS runtime 共享模块对象，不共享 React Context 的祖先关系。PoC 的 packages/app/src/dual-screen/bottom-screen-root.tsx:11 明确写着 “must not use Expo Router” 和 “must not mount HostRuntimeBootstrapProvider a second time”；PoC packages/app/index.ts:25 是独立的 “AppRegistry.registerComponent(\"PaseoBottomScreen\", () => BottomScreenRoot)”。PoC BottomScreenHost.kt:44 用 “reactHost.createSurface(host.context, BOTTOM_SURFACE_NAME, initialProps(display))”，是同一 ReactHost 的另一棵树。

现有连接只保留上屏一份：packages/app/src/app/\_layout.tsx:285 调 startHostRuntimeBootstrap；:661 挂 HostSessionManager；:177 的 ManagedDaemonSession 挂 SessionProvider。后者订阅会话 feed、音频、客户端活动与 push（packages/app/src/contexts/session-context.tsx:248「Client activity tracking」、:254 startPushNotifications、:478 notifications: true）。**下屏不要再挂 SessionProvider 或 HostSessionManager；它们不是给 UI 提供 client 的空 Context。**UI 已通过 useHostRuntimeClient(serverId) 和 useSessionStore 访问共享连接（例如 packages/app/src/composer/index.tsx:1291、:1308）。

上游 Provider 的实装位置与下屏处理：

| 依赖                  | 当前挂载/原文证据                                                                                                                                                                                                              | 下屏处理                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| QueryClient           | packages/app/src/root-app.tsx:29 “QueryClientProvider client={queryClient}”                                                                                                                                                    | 再提供同一个 packages/app/src/data/query-client.ts 导出的实例；不能 new QueryClient，否则 mutation/query/cache 分裂                                              |
| i18n                  | packages/app/src/root-app.tsx:30 I18nProvider；packages/app/src/i18n/provider.tsx:29 “I18nextProvider i18n={i18n}”                                                                                                             | 同一 i18n 实例的 provider 可复用                                                                                                                                 |
| Safe area、手势、图标 | packages/app/src/root-app.tsx:31 SafeAreaProvider；packages/app/src/app/\_layout.tsx:976 GestureHandlerRootView、:978 LucideProvider                                                                                           | 下屏各自挂，SafeArea 必须测下屏，不能使用上屏 initial metrics                                                                                                    |
| 键盘位移              | packages/app/src/app/\_layout.tsx:963 KeyboardProvider、:964 KeyboardShiftProvider；packages/app/src/keyboard/shift/internal/context.ts:50 “must be used inside KeyboardShiftProvider”                                         | 需要下屏窗口对应的 provider/适配；不能先假设再挂 KeyboardProvider 就解决 Presentation 的 IME（§3.3）                                                             |
| Toast 与浮层          | packages/app/src/app/\_layout.tsx:947 ToastProvider → :948 PortalProvider → :949 BottomSheetModalProvider                                                                                                                      | 下屏本地视觉宿主；任何共享业务 context 都须在其外或显式 contextBridge；两屏队列策略见 §3.2                                                                       |
| 编辑会话              | packages/app/src/app/\_layout.tsx:595 ComposerEditingSessionsProvider；workspace-screen.tsx:814 WorkspaceComposerEditingSessionsProvider；workspace-pane-content.tsx:1/返回段 ComposerEditingScope                             | 同一个编辑会话集合，通过两个 root 的 Provider 提供同一对象；workspace/tab/target key 一致，清理只由一个 owner 执行                                               |
| 快捷键、命令中心      | packages/app/src/app/\_layout.tsx:960 KeyboardActionDispatcherProvider、:596 CommandCenterProvider                                                                                                                             | 两者当前都在 Provider 内 new registry；改成可注入共享实例，见 §3.1；不复制键源监听器                                                                             |
| SidebarModel          | packages/app/src/app/\_layout.tsx:620 SidebarModelProvider，包含 WorkspaceShortcutTargetsSubscriber                                                                                                                            | 可在下屏重建派生 model，底层 store 不搬；上屏快捷键 target 发布只留一个 owner，手柄活跃时也不能停需求                                                            |
| Pane / PaneFocus      | packages/app/src/screens/workspace/workspace-pane-content.tsx:63 组 paneContextValue；packages/app/src/panels/pane-context.tsx:73、:79 均 invariant required                                                                   | 挂整个 panel 时补齐；挂 FileExplorerPane/Composer/PlanCard 这类明确 props 的内容组件时，不必假装它是另一个上屏 panel                                             |
| 工作区局部环境        | packages/app/src/screens/workspace/workspace-screen.tsx:791 WorkspaceFocusProvider、:792 DiffDocumentWorkspaceCacheProvider、:793 SheetPaneHostProvider；:3897 AssistantFileLinkResolverProvider、:3898 ForgeShorthandProvider | 工作区菜单的焦点恢复、Markdown 文件链接/forge 引用需要相同身份；调用现有 SheetPane 页才需要 SheetPaneHost；只显示文件名不需要 diff cache。依赖按实际复用层级补齐 |
| 活动与保留            | packages/app/src/screens/workspace/workspace-panel-host.tsx:54 RetainedPanel active={visible}；:114 cap: 3                                                                                                                     | 上屏保留原 panel host；下屏各入口给真实活动信号，隐藏时停止请求/动画，不用另一个完整 WorkspaceScreen                                                             |
| Voice                 | packages/app/src/contexts/voice-context.tsx:58 useVoiceOptional、:71 无 runtime 返回 null；:115 VoiceProvider 内自建 engine/runtime                                                                                            | Thor 系统识别不依赖它，不在下屏启动第二个音频引擎；若保留上游实时 Voice，则桥接同一 runtime，而非再挂有副作用的 VoiceProvider                                    |
| Appearance            | packages/app/src/appearance/provider.tsx:70 applyTheme、:71 applyAppearance 操作共享 UnistylesRuntime                                                                                                                          | 全局应用外观仍由上屏 owner 执行；下屏用同一已初始化样式。不要把整个 ProvidersWrapper 搬过去                                                                      |

### 2.2 各组件的实际耦合

**标签、会话、预览留上屏。**标签栏靠 workspace-screen 传入 tabs/导航/关闭/创建回调（packages/app/src/screens/workspace/workspace-screen.tsx:3661 “tabs={desktopTabRowItems}”、:3665 onNavigateTab、:3676 onCreateNewTab）。AgentConversationPanel 从 PaneContext 解出 serverId/workspaceId/target（packages/app/src/panels/agent-panel.tsx:341），文件与终端分别也如此（packages/app/src/panels/file-panel.tsx:33；packages/app/src/panels/terminal-panel.tsx:81）。它们不是依赖 route params 的 screen；真正路由依赖在 WorkspaceScreen（:41 useIsFocused、:44 useRouter）及 host route 边界。保留这层可避免重建路由、retention、数据加载。

MD/HTML 沿用 file panel 注册选择，而不是自行下载后渲染：packages/app/src/file-panels/builtin.tsx:20 “TextFilePanel {...props} preview={MarkdownPreview}”、:25 “preview={HtmlPreview}”、:77 “builtin:markdown”、:78 “builtin:html”。FileHtmlPreview 已依赖 react-native-webview（packages/app/src/file-panels/html-preview.tsx:3），无需新增 WebView 依赖。

**侧边栏并非无路由组件。**LeftSidebar 本身还消费 MobilePanels/WindowLayout、host picker、AddHost、SidebarModel、Usage 和菜单（packages/app/src/components/left-sidebar.tsx:34、:72、:85）。直接把整个 drawer 壳搬到下屏，会在第二屏再执行抽屉几何/关闭导航。应复用内容列表与行组件。SidebarWorkspaceList 在 :1967 读取 usePathname，在 :2202 读取 useActiveWorkspaceSelection；SidebarStatusWorkspaceList 在 packages/app/src/components/sidebar/sidebar-status-list.tsx:150/:368/:569 也读取活动路由。需把活动选择与选中判断以 props 注入到可复用内容层。

状态不重写：packages/app/src/utils/sidebar-agent-state.ts:36 的 STATUS_BUCKET_ORDER 原文为 “needs_input, failed, attention, running, done”；packages/app/src/hooks/sidebar-status-view-model.ts:46 按该顺序建组。SidebarModelProvider 在 packages/app/src/components/sidebar/sidebar-model.tsx:61 用 “active !== false || keyboardNavigationActive” 决定数据需求。工作区列表、agent 列表的层级应组合：AgentList 原本用于 sessions（packages/app/src/screens/sessions-screen.tsx:211），其 props 是 agents/selectedAgentId/onAgentSelect（packages/app/src/components/agent-list.tsx:28），按日期分组（:43 DATE_SECTION_ORDER），不能直接说它已经是按状态的工作区内 agent 树。建议保留工作区 sidebar，选工作区后复用 AgentList 行/状态标识；只参数化分组与过滤，不创建另一套 agent 数据模型。要同时显示子 agent 时沿用 SubagentsTrack 的行展示/selector，不能把 provider_subagent 当成可发送消息的普通 agent（packages/app/src/subagents/track.tsx:42/43 分开两种回调）。

**文件树可以从内容层直接挂。**FileExplorerPane 用显式 serverId/workspaceId/workspaceRoot 与回调；内部 packages/app/src/components/file-explorer-pane.tsx:435 读取 session.fileExplorer，:449 调 useFileExplorerActions，:454 useToast。展开状态在 panel-store（packages/app/src/stores/panel-store/index.ts:60 expandedPathsByWorkspace）；文件浏览数据 key 已按 workspace 分区（packages/app/src/hooks/use-file-explorer-actions.ts:40、:43 “workspace:<id>”）。无需把 Explorer 的 split/overlay shell 搬过去。若选 FilesPanel，需给 PaneContext.openPreferredTarget（packages/app/src/panels/files-panel.tsx:28），由桥接层把它解释为上屏打开。

**Composer 与 controls 是一组。**Composer 本体不读 route params，目标来自 props（packages/app/src/panels/agent-panel.tsx:1667–1691）；其必需输入还包含 textSource/onChangeText/textReplacement/attachments/cwd/clearDraft（packages/app/src/composer/index.tsx:953–963）。模型/模式依赖 providers snapshot 与 form preferences，既有 state/setter 保留（packages/app/src/composer/agent-controls/index.tsx:37–46；mode-control.tsx:20–24）；内部 ComposerKeyboardScope/ComposerControlLayout 必须继续包住 controls。CommandCenter 即使 enabled=false 也会先读 registry：packages/app/src/command-center/provider.tsx:41 “const registry = useCommandCenterRegistry()”，:27 缺 provider 会 throw；不能省掉。模型设置等导航使用模块级 router（agent-controls/index.tsx:12），下屏可发上屏导航意图，但不能依赖本地 Router Context。

附件随 Composer 搬。DocumentPicker 实际调用是 packages/app/src/hooks/use-file-picker.ts:81 “DocumentPicker.getDocumentAsync”，不是 Portal；系统选择器、相机/图片权限窗口的位置不能由 RN Provider 决定。普通附件选择、模型和权限模式用 Combobox/Sheet，预览附件用 AttachmentLightbox；这些是 F3 必测入口，不能仅测一个静态 Modal 后宣布全部可用。

**Git UI 有隐藏的 Router 依赖。**WorkspaceActions 虽只接受 serverId/cwd（packages/app/src/git/workspace-actions.tsx:5），useGitActions 却在 packages/app/src/git/use-actions.tsx:322 无条件调用 useActiveWorkspaceSelection。该 hook 在 packages/app/src/stores/navigation-active-workspace-store/index.ts:80、:84 读取 useLocalSearchParams/usePathname，还写记忆工作区。只补 Query/Toast 不够。应把 hook 的非路由主体抽成接受 activeWorkspaceSelection 的 controller，原入口保留路由 wrapper，下屏传上屏发布的 selection；不要用下屏假 route，也不要加一个全局路由 hook 兜底。

ChangesPanel 默认不符合“只看文件名”：packages/app/src/panels/changes/presentation.ts:8 “input.isCompact || input.isNative || input.inlineDiff ? combined : tree”。应复用 ChangesSurface 的显式 presentation="tree"；packages/app/src/git/diff-pane.tsx:1371 的 tree 分支渲染 ChangedFilesTree。其数据/toolbar 仍经过 useGitActions，所以仍需上述 controller 边界。若要关掉点击展开 diff，只传文件预览或选择回调，不新做 changed-files 组件。

commit/push/pull 的既有执行入口分别是 packages/app/src/git/use-actions.tsx:483 “runCommit({ serverId, cwd })”、:505 “runPush({ serverId, cwd })”、:494 “runPull({ serverId, cwd })”，没有执行前确认。packages/app/src/git/actions-store.ts:192 用 “client.checkoutCommit(cwd, { addAll: true })”；服务器 packages/server/src/server/session/checkout/checkout-session.ts:749–751 对空 message 调 “generateCommitMessage(cwd)”。所以自动生成提交消息是可直接复用的后端能力，新增的只是下屏确认交互及目标捕获。胶囊则是 packages/app/src/composer/diff-stat-pill.tsx:48 “useVisibleWorkspaceDiffStat(serverId, workspaceId)”、:56 “onPress={onPress}”，无须复制统计或走 diff 加载。

**审批卡不用 Router，也不必先做 Modal。**PermissionRequestCard 接收 permission/client，内部 useMutation（packages/app/src/agent-stream/view.tsx:1495、:1562）；QuestionFormCard 接收 permission/onRespond/isResponding/responseError（packages/app/src/components/question-form-card.tsx:34）；PlanCard 只接 text/outcome/footer 等（packages/app/src/components/plan-card.tsx:12）。基础卡片可直接占下屏内容区。Markdown 的路径/图片/forge 链接若需与会话同义，就补局部工作区环境；不能因为基础卡片本身无 Context，误以为 Markdown 所有子功能也都不需要环境。

## 3. 搬到下屏的做法

### 3.1 最小 Provider 树与状态归属

建议在 Thor 目录新增 BottomScreenProviders 和控制台内容，复用 PoC 的 BottomScreenRoot 入口。树的候选顺序如下；这是一份待 F3 验证的装配方案，不是“加上即能运行”的承诺。

```
GestureHandlerRootView
  QueryClientProvider（同一个 queryClient）
    I18nProvider / SafeAreaProvider（下屏实测）
      LucideProvider
        KeyboardActionDispatcherProvider（同一个 dispatcher）
          CommandCenterProvider（同一个 registry）
            ComposerEditingSessionsProvider（同一个 sessions）
              下屏 KeyboardProvider / KeyboardShiftProvider（窗口适配）
                ToastProvider
                  PortalProvider（下屏本地）
                    BottomSheetModalProvider（下屏宿主策略见 §3.2）
                      工作区局部 Provider（按使用的内容层补）
                        控制台入口 / 文件树 / Git / 审批 / ComposerDock
                        FloatingPanelPortalHost（thor-bottom 唯一名字）
```

不挂 ExpoRoot、RootStack、HostRuntimeBootstrapProvider、HostSessionManager、SessionProvider、第二个 WorkspaceLayoutModePublisher。布局 mode 的单一发布者证据是 packages/app/src/workspace-tabs/layout-mode-publisher.tsx:10 “Published ... before the routes”，:18 setLayoutMode；下屏若发布 compact，会把上屏新文件/子 agent 打开为 sheet。也不直接复制 MobilePanelsProvider：它维护同一 panel-store 的 motion（packages/app/src/mobile-panels/provider.tsx:32、:75），下屏固定控制台不应驱动上屏 drawer；如复用某段组件深层确实需要它的 gesture hooks，应抽薄适配/共享现有 runtime，不能让第二套动画 owner 抢同一 selection。

需要跨 root 的状态分四组，**不是把所有 Context 都改成 Zustand**：

| 状态                                           | 既有证据                                                                                                                                                                                                                                                       | 建议最小变化                                                                                                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 当前上屏 workspace、是否可交互                 | packages/app/src/stores/navigation-active-workspace-store/index.ts:79 的活动选择来自 Router；:96 useLastWorkspaceSelection 是记忆值                                                                                                                            | 在上屏已匹配且 isRouteFocused 的 workspace 边界发布当前 selection/ready，清理时按 owner token 释放；下屏只订阅。记忆选择不等于当前可见工作区，不用它直接给 composer 发消息    |
| 当前 tab / agent / terminal                    | workspace-layout-store.ts:146 layoutByWorkspace；focused pane/tab 经 findPaneById 选择（现有 composer/focused-chat-target.ts:50–55）                                                                                                                           | 继续从 layout store 派生，别复制 activeAgentId；只在 Thor store 保留双屏可用性、控制台入口、键盘/导航焦点、必要 MRU                                                           |
| 编辑会话、命令 registry、dispatcher            | editing-session/index.tsx:157 “useState(() => new ComposerEditingSessions())”；keyboard-action-dispatcher-context.tsx:12 createKeyboardActionDispatcher；command-center/provider.tsx:16 createCommandCenterRegistry                                            | 暴露外部实例注入或建立模块级共享 owner，两个 Provider 提供同一个对象。已有外部 store/订阅能力够用，不要改写成新的业务 store；编辑 sessions.retain 清理仍由上屏全 tab 集合控制 |
| 草稿/附件/创建/pending permission/Git 运行状态 | composer/draft/input-draft.ts:25 useDraftStore、:151 saveDraftInput；composer/index.tsx:155 useWorkspaceAttachmentsForScopes；workspace-tab.tsx:21 useWorkspaceDraftSubmissionStore；agent-panel.tsx:1408 pendingPermissions；git/actions-store.ts:67 setState | 原 store 已跨 root，不提升、不复制。输入光标/焦点、下屏 Question 页码等单 owner 状态继续本地，除非真机回退要求保留才提升                                                      |

特别注意：ComposerEditingSession 内仅有一个 editor 槽（packages/app/src/composer/editing-session/index.tsx:33、:42 “this.editor = editor”）。同一会话不能同时挂上、下屏两个活跃编辑器。双屏时只留下屏编辑，单屏时恢复上屏；草稿和会话对象持续存在。retention 清理不能拿“下屏当前一个 tab”当完整 tabIds，避免删掉其他 tab 的编辑状态（同文件 :122 retain）。

### 3.2 Portal、Sheet、Modal 不能混为一谈

下屏本地 PortalHost 是可行方向，但未获得真机 F3 结果，结论为**不确定**。docs/floating-panels.md:60 指出 Modal 会开新 Android window；:68 的 Portal 是同窗口搬元素；:129 写明 “not a React portal” 且 Context 在 host 位置解析。下屏应把 Query/i18n/共享 dispatcher 等放在 PortalProvider 外；工作区局部内容用已有 contextBridge。packages/app/src/components/ui/isolated-bottom-sheet-modal/index.tsx:63 明确要求 contextBridge；不是给调用点外面再套 Provider 就够。

Portal host 必须命名到屏幕。packages/app/src/components/ui/floating-panel-portal.tsx:23 的 portalHostElements 是模块级 Map，:67 “set(name, host)”；两 root 若都用默认 content-floating-panels，会覆盖测量对象，即使 PortalProvider 的 React 树各自隔离也一样。下屏用独立名，挂满屏的 host 并按 hostRect 计算，不使用上屏坐标。

**Sheet 队列存在新架构边界。**上游规定一套 app-wide modal stack（docs/floating-panels.md:366 “with no exceptions”；docs/explorer-sidebar.md:37「one app-wide stack」所在段），SheetHostScope 只移动 host、不新建队列（packages/app/src/components/ui/isolated-bottom-sheet-modal/host-scope.tsx:26、:70 “...parent, hostName, containerLayoutState”）。但它不能自动跨独立 RN root 继承 parent。

建议 F3 对两种装配做最小实验后定一个：优先沿用同一 modal queue、在下屏放独立 SheetHostScope/host；若现有 Gorhom 的内部 provider/refs 不能跨 root 可靠转发，则双屏模式允许每窗口一个 stack，并由 Thor 的全局 overlay owner 保证一次只有一个交互窗口、A/B 只交给该 stack。这是对上游“一栈”契约的明确例外，需在实现前由总设计师裁决，不能默默复制 BottomSheetModalProvider 后说已复用成功。禁止自建第三种通用弹层引擎。此处不确定来自独立 root/窗口，不是业务组件本身。

RN Modal/Alert 的显示屏幕**不能由 Portal 修好**。共享 Modal 包装器只是返回 NativeModal（packages/app/src/components/ui/modal.tsx:12）；confirmDialog 的原生实现用 Alert.alert（packages/app/src/utils/confirm-dialog.ts:29）。没有找到指定 Presentation/window 的接口。因此模型 Sheet、Combobox 菜单、附件 lightbox、Git confirm、系统文件 picker，要分别记录真实 display、触摸、IME、A/B、关闭后焦点。失败时只为实际失败的原生窗口补接入，不把所有组件重做。

### 3.3 几何与键盘是前置实验

上屏 832dp、下屏 538dp 的物理事实来自 docs/thor/PLAN.md:55；但 useIsCompactFormFactor 读 UnistylesRuntime 的 breakpoint（packages/app/src/constants/layout.ts:51–53），不是每个 RN root 的 onLayout。SheetHostScope 又用 Dimensions.get("window").height/StatusBar.currentHeight（host-scope.tsx:53–59）。所以“538dp 一定得到 compact sheet、832dp 一定不变”目前**不确定**。优先在 Thor surface 传实测容器尺寸，复用已有组件的 isCompactLayout/容器宽度入口（ComposerProps，packages/app/src/composer/index.tsx:981），确有缺口才为相关 overlay 增加 surface 几何参数；不要全局改断点或在下屏调用 setLayoutMode。

键盘也不能共享上屏偏移。KeyboardShiftProvider 的输入是 useReanimatedKeyboardAnimation 和 useGenericKeyboardHandler（packages/app/src/keyboard/shift/internal/provider.ts:27、:47）；ComposerDock 根据 shift/layoutShift 算空间（packages/app/src/composer/dock/index.native.tsx:48–55）。PoC 只证明 EditingTextInput 的 IME 和发送焦点，并未证明 keyboard-controller 在 Presentation 里正确测量。应验证下屏键盘只挤下屏，上屏终端 rows/cols 与 timeline viewport 不随下屏 IME 缩小。成功后才用 ComposerDock 原实现；失败则在 Thor 窗口边界适配键盘数据，不复制 dock 布局算法。

## 4. 跨屏连线

### 4.1 下屏 composer 的目标

现在的路径是 WorkspaceScreen → WorkspacePaneContent → PaneProvider → AgentConversationPanel → 内部会话组件 → ActiveAgentComposer → Composer。关键证据：

- packages/app/src/screens/workspace/workspace-pane-content.tsx:63–78 把 serverId/workspaceId/tabId/target 和 open/retarget 回调装进 PaneContext。
- packages/app/src/panels/agent-panel.tsx:1597 “const paneContext = usePaneContext()”、:1599 解出 workspaceId/tabId；:1668–1670 明确传 agentId/serverId/workspaceId，:1680 传 cwd，:1673 传 agentInputDraft.textSource。
- packages/app/src/composer/index.tsx:1291 用 serverId 找 client；:1308 用 serverId/agentId 选择状态。它不会自己选择“当前 agent”。

做法：上屏只发布可见 workspace 边界，下屏据 layoutByWorkspace[workspaceKey] → focusedPaneId → focusedTabId → target 派生目标。agent 目标复用现有 ActiveAgentComposer 的装配，提成可导出共享内容段；draft 目标用 WorkspaceDraftComposer；terminal 用终端输入端。file/browser/new_tab/provider_subagent 没有普通 agent 输入目标，不能沿用上一次 agent 继续发。设计稿对 file/browser 时常驻框的具体语义未定：建议保留框位置但禁用发送，写明当前没有 agent 目标；需总设计师在原型里确定，不能偷偷发给后台会话。

不要用 resolveFocusedChatTarget 当 composer 目标选择器。packages/app/src/composer/focused-chat-target.ts:37 的原文是 “The chat a file should attach to”；:60–77 会回溯 parent 或找其他可见 chat。适用于“附件加到聊天”，不符合“当前标签对应 agent”的严格目标语义。

输入草稿用原 buildDraftStoreKey/serverId/agentId/draftId 与 useAgentInputDraft。切 A→B→A 应还原 A 草稿与附件；发送异步期间即使切标签，也只向提交时捕获的 agent 发一次。上屏的 AgentCommandsProvider 可继续供 timeline 的命令链接用，但传入同一个 editingSession：packages/app/src/agent-commands/index.tsx:88 “editingSession.insertCommand(token)”。下屏也用同一 session，因此点击上屏命令链接可把字插入下屏，而不是丢给一个无编辑器的 session。

拆分应停在输入内容段，不能在下屏再挂一个 AgentConversationPanel。上屏原 AgentPanel 的数据加载、timeline/attention owner 保留；下屏只装配 draft 和 Composer。现有 packages/app/src/panels/agent-panel.tsx:1094 “showsComposer = draft !== null || paneHost !== sheet”、:1267 “enabled: showsComposer && hasActiveComposer && !draft” 同时控制命令 Provider，:1380 起的 hasActiveComposer 又影响 stream 底部避让。因此不能把 showsComposer 整体改为 false 就算搬完：需区分“编辑器画在哪块屏”与“该 agent 是否有可用输入能力”，上屏保留命令链接/attention 意图，下屏承接实际输入；只清理由上屏本地输入造成的留白。

共享 editingSession 还有 fullscreen 耦合：packages/app/src/composer/editing-session/index.tsx:71 setFullscreen 会通知同一会话所有监听者，agent-panel.tsx:1097 读取 useComposerFullscreen，workspace-screen.tsx:3630 读取 useComposerTabFullscreen。双屏时下屏放大输入不应放大/遮空上屏会话或隐藏上屏标签。保留编辑会话身份，同时在上屏渲染 fullscreen/dock/chrome 的使用点按实际输入所在 surface 限定；不要为解决这个局部呈现差异复制草稿和 session。

Composer 的活动状态也需改薄接口：packages/app/src/composer/index.tsx:1227–1232 用全局 mobilePanel 判断“被抽屉覆盖”。Thor 控制台入口不等于该 drawer；下屏本地入口不能调用 showMobileFileExplorer 来切自身页面。使下屏 composer 的 active/focus 依据 Thor 的可见性、审批/overlay/IME owner；仍用现有 send/cancel/queue/actions。停止调用原 cancelComposerAgent（composer/index.tsx:90 引入），不新建停止 RPC。

### 4.2 下屏终端特殊键与文字

现有特殊键栏没有跨组件事件总线。TerminalPane 的 renderVirtualKeyboardControl 将按钮 onSend 指向局部 sendVirtualKey（packages/app/src/components/terminal-pane.tsx:1126）；后者用局部 modifiers 调 sendTerminalKey，再 clearPendingModifiers、requestTerminalFocus、requestTerminalReflow（:1064–1075）。最终 dispatchTerminalInputEntry 用 inputModeRef 编码并调用 client.sendTerminalInput（:694–708）。emulator 的 onInput/onTerminalKey/onInputModeChange 也回到同一 owner（:1197、:1200、:1202）。

建议抽出已有键栏为受控 TerminalVirtualKeyboard，参数为 rows/modifiers/onSend/onToggle/onPaste/onKeyboardToggle；复用现有按钮与 terminal-virtual-keyboard.ts 的行定义，538dp 自然落 2×6（:84–96，660 单行、300 以下三列）。上屏 TerminalPane 保留唯一 emulator、stream、inputMode、队列、size owner，按 serverId/terminalId 注册一个可撤销的输入控制句柄。下屏把 key/data/paste 命令送该句柄，注册清理比较 owner，旧 tab 卸载不能删新 owner。

不要让下屏直接随意构造 ANSI 并调 client，绕过 inputMode/粘贴和原队列；也不要在下屏挂第二个 TerminalPane，那会重复 attach/resize。输入控制句柄只携带跨 root 真正需要的命令，不把全部 PaneContext、native refs 塞进业务 store。

还要把键栏的“发键”和“聚焦终端”分开：原 sendVirtualKey 必然 requestTerminalFocus；Thor 发键不能弹上屏键盘。收起键盘/显示键盘必须控制下屏输入端。当前 TerminalPane 没有聊天 Composer，它的原生实时输入来自 terminal/native-renderer/terminal-input.native.tsx；需复用其输入/组合键处理或做最薄的下屏输入适配。普通 Composer 的 inputMode="terminal"（packages/app/src/composer/index.tsx:983–988）只说明外观/发送模式支持，不能据此保证逐字 IME、退格、回车和 shell 光标编辑已经接好。

验收应含 vim/方向键的应用模式、Ctrl+C、Ctrl/Alt/Shift 单次消费、粘贴、中文组词、终端断开/退出、切 tab 后不串输入。L3 直通模式按设计稿 P2-UX.md:48 仍是提议，可在键路由复用相同控制句柄，定稿前不作为已授权默认交互。

### 4.3 下屏选文件/agent/工作区 → 上屏标签

标签真相就在 workspace-layout-store，**不需再做双屏 tab store**：

- packages/app/src/stores/workspace-layout-store.ts:146 layoutByWorkspace；:160 openTab；:180 focusTab；:216 focusPane；:136 pendingOpenByWorkspace。
- :101–110 OpenWorkspaceTabInput 已接受 workspaceKey/target/intent/placement/parentTabId/state。
- packages/app/src/workspace-tabs/navigation.ts:5 revealWorkspaceTab 先 getTabDestination，:12 focusTab，再 reveal 对应 panel。
- packages/app/src/stores/navigation-active-workspace-store/index.ts:68 navigateToWorkspace 是模块级函数，不要求调用组件挂 Router；其 deps 在 :39–51 复用 reveal、open/defer、记忆和上屏 route navigation。

同工作区：openTab({workspaceKey, target, intent:"reveal", placement:主 pane}) 后 revealWorkspaceTab；已有 tab 可直接 focus/reveal。跨工作区：navigateToWorkspace({serverId,workspaceId,target})；选 agent 优先用 navigateToAgent（AgentList 已在 packages/app/src/components/agent-list.tsx:377 调用），它沿用 agent 当前工作区解析。下屏不自行拼 router.push URL。

文件树现成 onOpenFile 是路径回调（packages/app/src/panels/files-panel.tsx:28 “openPreferredTarget({kind: file, path}, explorerFiles)”），可直接替换为上屏打开目标。Thor 模式上屏隐藏 Explorer 时，必须把目标放入 main，不能 dedupe 到一个隐藏 Explorer pane。现有显式 placement.mode="pane" 会绕过 compact sheet（workspace-layout-store.ts:1110–1113）；隐式 focused/prefer 则遵从既有位置，可能仍留隐藏 dock。只对本次显式打开执行所需 move，不批量删除用户已有 Explorer tabs。

上屏仍拥有 pending open 消费、恢复与路由。docs/expo-router.md:71「Pass only serverId and workspaceId ... target」、:122「records a pending open ... once after hydration」。下屏无 Router 不等于绕过上屏 route readiness。启动/离线/无工作区时禁用依赖 workspace 的操作，并显示既有 loading/offline 状态，不把记忆值视为 ready。

### 4.4 手柄复用键盘动作的边界

L1/R1 可以直接派发语义动作，不能伪造 Alt+Shift+[ / ] 的键事件：

```
dispatcher.dispatch({
  id: "workspace.tab.navigate-relative",
  scope: "workspace",
  delta: -1 // R1 为 +1
})
```

键盘 binding 是 packages/app/src/keyboard/keyboard-shortcuts.ts:720/732 的 “workspace.tab.navigate.relative”；路由翻成 dispatcher 的连字符 ID（packages/app/src/keyboard/route-shortcut.ts:111–117）。WorkspaceScreen 已处理并循环取下一项（:2585–2592）；handler 只在当前 route 启用（:2763、:2782）。双屏必须让下屏 composer 和上屏 workspace handler 在同一个 dispatcher 上，不然“下屏按键成功收到、上屏无响应”。

Select **不能直接复用现成 MRU 快捷键**。dispatcher.ts:6–58 的动作集没有返回上次 tab，workspace-screen.tsx:2578–2595 只实现 index/relative；对 workspace-layout 与 keyboard 的检索也未找到 tab MRU。现有 useMountedTabSet 的保留集合不是访问历史。建议 Thor store 维护每 workspace 的 previous/current tab 两项即可满足“上一个用过”，覆盖关闭/retarget/切工作区；用现有 focusTab/revealWorkspaceTab 执行。不先实现完整 Alt+Tab 列表。若希望键盘共用，再加一个语义 action，不能让 Select 冒充 previous-position。

L2/R2：既有工作区相对导航在 route-shortcut.ts:134–155，用 getRelativeSidebarShortcutTarget 后返回 navigate-workspace，**不在 KeyboardActionDispatcher 的 workspace.tab 动作中**。复用 sidebar 已过滤的 shortcutModel 和同一个 helper，再 navigateToWorkspace；主屏隐藏 sidebar 后仍发布 target，不能只看 hardwareKeyboardPresent 才激活数据需求（docs/keyboard-shortcuts.md:13 起说明 hidden panel 仍需 filtered model）。

Start 可派 workspace.agent.new（workspace-screen.tsx:2561）；X 单按可派 message-input.focus；Y 停止可派 agent.interrupt。A/B 必须调用顶层 overlay/审批/当前行的原动作；问答表单先选择/填答案，不能 A=通用 allow。docs/keyboard-shortcuts.md:50 起要求最高 overlay 优先；原 dispatcher 只看 enabled/priority/isActive（keyboard-action-dispatcher.ts:152–165），直接 dispatch 不自动获得键源管线的全部 overlay/IME 过滤，所以手柄适配要先做归属仲裁。

### 4.5 审批抢占与同一响应路径

请求数据不从上屏卡片 ref 搬运。packages/app/src/panels/agent-panel.tsx:1408 读取 “state.sessions[serverId]?.pendingPermissions”，:1413 起按 agent 筛选；下屏可订阅同一 store，选择一条待处理请求，并用其 serverId/agentId 调 navigateToAgent，让上屏切到对应会话。队列顺序、抢占后是否自动返回原 tab 尚无现成 Thor 产品策略；建议当前审批未处理时不被后来的普通请求反复顶替，保留明确请求 key，不提升整套 timeline。

复用 PermissionRequestCard 的 mutation/controller：packages/app/src/agent-stream/view.tsx:1571 “client.respondToPermissionAndWait”，:1594–1596 提交 permission.agentId/request.id/response；:1607–1610 的允许响应含 “selectedActionId: action.id”。手柄 A/B 应激活当前选择的真实 action，不硬编码 accept/reject，更不能抛掉 provider 返回的多种 action。mutation/isResponding/respondingActionId 留在唯一可操作 owner；上屏展示请求详情与结果，下屏操作，不同时挂两份可提交实例。仅导出函数而同时渲染两份并不能共享其 useState/useMutation。

QuestionFormCard 的本地答案在 packages/app/src/components/question-form-card.tsx:370–374（selections/otherTexts/activeQuestionIndex）；只搬一份可保留本地状态，无须上 store。若抢占容器切请求会卸载卡片，则先按 request key 保留它或保存答案，明确后再选择最小方案。其 responseError 已是 props（:38），现有错误/重试 UI 应保持。PlanCard 的 :17 footer 是 ReactNode，真正允许/拒绝 footer 来自 agent-stream/view.tsx:1646–1687；保留这条路径即可，不能把 PlanCard 自己当审批 API。

## 5. 上屏怎样去掉侧边栏和 Explorer

已有开关足够支撑隐藏，但不应覆盖用户单屏偏好：

- 左侧 dock：packages/app/src/stores/panel-store/index.ts:82–84 open/close/toggleDesktopAgentList；:101 “DEFAULT_DESKTOP_OPEN = isWeb”，Android 原生默认不 dock，但用户可打开，折叠后仍有 overlay/手势。
- 两侧 focus mode：同文件 :140 toggleFocusMode；packages/app/src/app/\_layout.tsx:418 计算 isWorkspaceFocusModeEnabled，:463 禁 desktop sidebar mount；workspace-screen.tsx:3322 “isFocusModeEnabled && !isMobile”、:3734 “isOpen={isExplorerSidebarShowing && !desktopFocusModeEnabled}”。tabs 仍显示，还会有退出 focus mode 按钮（workspace-desktop-tabs-row.tsx:1426 visible={focusModeEnabled}）。
- Explorer：packages/app/src/workspace-tabs/explorer-sidebar.ts 拥有 show/hide/toggle；layout store 有 hideExplorerSidebar（workspace-layout-store.ts:175）。docs/explorer-sidebar.md 的规则是隐藏 dock 保留布局中的 pane 和内容，不删 tab。

**建议复用 focus mode 的呈现分支，增加 Thor 双屏覆盖值，而不是进入时 toggleFocusMode、退出再 toggle。**在 app/\_layout.tsx 的 chrome 计算与 workspace-screen.tsx 的 Explorer/头部渲染中，以“上屏 route 可见且下屏 Surface 已挂载、display ON”为条件，计算 effectiveHideSidebars。双屏时把左 sidebar presentation 置 hidden，并关闭上屏打开侧栏的入口/手势；ExplorerFrame isOpen 为 false，保留 tab store。右屏不是上屏的 explorer drawer，不改全局 mobilePanel target 来显示下屏文件页。

单纯调用 closeDesktopAgentList 只收起左 dock，不能禁滑出；单纯 focusMode 则会显示“退出专注”按钮，且没有自动双屏回退。这些均需薄接入处理。不要持久化 Thor 造成的 focus/隐藏状态，display OFF、Surface unmounted 或后台销毁时删除覆盖，即恢复用户原偏好（P2-UX.md:81「行为和上游完全一致」）。

832dp 的正确复用是**原生 single-pane 宽屏**，不是 SplitContainer：packages/app/src/constants/layout.ts:59 “return isWeb”；workspace-tabs/layout-mode-publisher.tsx:7 原生得到 single-pane。现有宽屏 fallback 在 workspace-screen.tsx:3651 用 AdaptiveWorkspaceChrome，后者 :21 以容器宽度选 chrome；workspace-tab-layout.ts:3–4 的 compact header 阈值是 500。清掉两侧后上屏可用宽度充足，保留标签行；仍要核对屏幕 safe area 和实际中心宽度，不强开 web splits。

最少上游入口是 A/app/\_layout.tsx、A/screens/workspace/workspace-screen.tsx 与 A/workspace-tabs/explorer-sidebar.ts（Explorer 开启与切换收口守卫）。另加 A/panels/agent-panel.tsx 的输入显示/定位接口、A/components/terminal-pane.tsx 的下屏控制接口，这是内容搬迁所需，不应改 Expo route 拓扑。关闭侧边栏后 SidebarModel 可移到下屏，但 workspace keyboard shortcut target 的数据 owner 要保留（§2.2、§4.4）。

## 6. 确实需要新做的四部分

### 6.1 Android 原生浏览器标签

**复用现成 browser panel 类型，不新增第二种 thor_browser。**packages/app/src/workspace-tabs/model.ts:41 已有 browser/browserId；panels/register-panels.ts:31 已 registerPanel(browserPanelRegistration)；panel-manifest.ts:85–91 已支持 browser，supportedHosts=[main]、showCloseButton=true、singleton=false、compactSheet=null、resourceKey=browserId。manifest 无需再扩一种 kind/字段；这些约束正好满足上屏多浏览器标签、不落 Explorer/Sheet。registry.ts 的 definePanel 将 manifest 和 component 合并，也不需要新注册机制。

缺口是 Android implementation 与 launcher gates。packages/app/src/desktop/browser/pane/index.tsx:29 只显示 “workspace.browser.unavailable.title”；BrowserPanel 已把 browserId/serverId/workspaceId/cwd/isInteractive/onFocusPane 传给 BrowserPane（panel.tsx:63–69）。新增 index.android.tsx 用已有 react-native-webview，读/写 useBrowserStore 的 URL/title/loading/navigation，复用 createWorkspaceBrowser({initialUrl})（desktop/browser/store/index.ts:97）。地址栏、后退/前进/刷新和状态用现成 UI primitive，别移植 Electron webviewTag/resident-webviews。

需改 workspace-screen.tsx:1835 的 “!getIsElectron()” 和 :3303 “showCreateBrowserTab = getIsElectron()”，仅为具备 Android 浏览器能力的 Thor 模式启用。其余 desktop new-tab requests/automation 不跟着放开。文件 HTML 预览的安全策略维持原语义：html-preview.tsx:7–11 原文 “Only the document ... navigations ... refused ... Storage and cache stay off”；网站 WebView 有意允许网络与站点会话，不能用解除该限制实现浏览器。

不改 daemon/协议/ssh-browser，不自动把 daemon 的 127.0.0.1 当成 Thor 地址；P2-UX.md:92 要求 “Thor 能直接访问的地址”。Tailscale、SaaS 登录、站点 cookies、HTTP 开发服务器、弹窗/下载、新窗口策略需要真机与实际网站验收；既有依赖存在不等于这些行为已经实现。URL 输入若放下屏，经 browserId 对应 store/控制句柄导航上屏 WebView；留在上屏则属于网页输入焦点，仍需检查上屏 IME，不混用 agent composer。

### 6.2 Android SpeechRecognizer 按住说话

现有听写依赖 useDictationAudioSource/DictationStreamSender（packages/app/src/hooks/use-dictation.ts:4–5），MessageInput 在 composer/input/input.tsx:54 导入 useDictation。仓库检索没有 SpeechRecognizer 桥。按住 X 的系统识别需新增原生模块，放 Thor 隔离目录，用与 dual-display 相同的 Expo module 方式接 JS；职责是 start/stop/cancel、结果/错误事件与释放，UI 复用现有 composer。

识别结果走现有 draft.editText/textReplacement 或 editingSession 的文本替换，不发 agent 消息；composer/input/state.ts:75–77 已有 “!ctx.autoSend → replaceText(nextValue)” 的语义可借用。开始识别时捕获 workspace/tab/agent 或 terminal 的身份；切 tab、display 关闭、应用失活时取消或把结果写回开始的草稿，不能写到新目标。短按 X 只聚焦，长按到阈值才启动，松开结束，沿用 PoC down/up/synthetic/repeat 的键流，不能用 repeat 当多次 start。

预计上游只需 Composer/MessageInput 增加替换原听写入口的可选控件/回调，不重做附件/发送行；app.config.js/Thor config plugin 按原生模块需要声明识别相关配置。现有 app.config.js 有 RECORD_AUDIO 字符串（:19/29），但存在变体阻止权限的配置，不能凭字符串断言最终 APK 已授权。Google 识别服务是否存在、语言/离线能力、是否与 Gboard 实际选择同一 provider 均**不确定**，不能把设计稿“同一个引擎”当设备保证。P2-UX.md:49 标注待确认；建议实现卡先覆盖填字不发送的保守流程，最终由设计定稿。

### 6.3 前台服务与本地通知

通知发送和点击复用不同层，不能只加一个 UI 订阅：

1. **已有事件源**：SessionProvider 的 feeds 注册 notifications:true，接 agent_attention_required（packages/app/src/contexts/session-context.tsx:478、:491），pending permissions 也在同一 session feed。继续共用已有 runtime/DaemonClient，不能在 Service 再写 Noise/relay 客户端。
2. **已有缺口**：notifyAgentAttention 在 :266–267 对 reason=error 直接 return；sendOsNotification 在 packages/app/src/utils/os-notifications.ts:145–147 对 isNative 返回 false。故 UI 可收到事件不等于 Android 会发本地通知。现有 push 由 startPushNotifications 发起（session-context.tsx:254）；debug 变体是否实际有 FCM 凭据本次没有验证，按设计采用本地方案，但不能写成“已经证实没有 FCM”。
3. **后台生存边界**：packages/app/src/runtime/host-runtime.ts:2753 原文 “for as long as the OS lets us execute”；后台只 flush cache（:2755），并不主动断所有连接。前台 Service 要让同一 ReactHost/订阅在 Activity 不前台时仍有生命周期 owner；光显示常驻通知不证明 JS timer/socket 持续。不能更改 AppState 为假 active，否则 presence/通知抑制错误。以后台、息屏、断网重连和 Activity 重建实测为准；强杀后的恢复能力未验证，不能保证常驻永不丢事件。
4. **本地投递**：新增 Thor 本地通知协调器接原 attention 归一化事件、覆盖 finished/permission/error，复用 payload 的 serverId/agentId；按 host+agent+事件身份去重，避免与远端 push 重复。需要定义 Thor 模式 push 与本地通知哪个负责，不能两边盲发。本地发布可用已有 expo-notifications 依赖或 Service 原生通知 API，取决于后台 JS 验证，不新增平行通知路由。
5. **点击**：packages/app/src/notification-open/source.native.ts:4 从 response.request.identifier/content.data 转 tap；:23 监听；:29 读 launch tap；:33 acknowledge。docs/notifications.md:3 规定 notification-open 拥有去重/启动就绪/确认，:9 规定 agent payload 按当前 workspace 解析。继续经这个入口 → navigateToAgent → 上屏 workspace，不能在下屏再挂 NotificationOpenRouter。当前 handler :14–18 禁 banner/sound，若 Thor 本地提醒需要不同策略，仅按标记分支调整并保留普通 push 行为。

新增模块/Service/config plugin 放 Thor 目录。上游薄接入建议在 app/\_layout.tsx 的唯一 runtime owner 挂 service lifecycle，session-context.tsx 的归一化 attention 处接本地事件，必要时 source.native.ts 加本地通知展示区分。不修改 protocol。本地进程后台保活与 OS 展示是两张可独立验收的卡（§7）。

### 6.4 手柄焦点导航

键源复用 PoC。PoC GamepadKeyRouter.kt:21 observe(window,screen)，:73 keySequence.route，:76 consume；native.ts:18–25 含 down/up/repeatCount/window/synthetic。两个窗口已有汇总路由，不能再在上下 root 各订阅一次后各自触发业务操作。注册一个 Thor controller，按语义把事件交给 overlay、审批、文本输入、列表、终端直通或普通 workspace action。

需要新做的是控制台“当前入口/行/操作”的焦点状态和可见反馈，复用 Pressable/onPress、列表滚动和现成表单选择逻辑。最小结构是 Thor store 的入口与选中 key、每个视图用已有行回调完成 activate；不要为了四个入口写跨全应用的焦点框架。切入口、切工作区、列表更新时选中 key 要有确定归属；A 在 QuestionFormCard 上选项/下一题/提交应复用原按钮逻辑，B 先归 IME/浮层，再归表单/页面，不能全局拒绝所有 permission。

右摇杆滚动上屏需要显式输出控制句柄。AgentStreamView 已有 AgentStreamViewHandle（agent-panel.tsx:24 引入），终端有 emulatorRef（terminal-pane.tsx:371）；并未验证这些句柄已有统一“按摇杆增量滚动”方法。文件预览的 ScrollView、WebView 也各有不同能力。因此先复用各自可用滚动 API，缺少时各加薄 handle；这部分标为**不确定，待实现卡逐面板确认**，不能伪装成已有键盘快捷键。PoC JS GamepadKeyEvent 只含按键，没有摇杆轴事件（native.ts:18–25），右摇杆还需原生 motion/axis 事件接入和节流，可能改 GamepadKeyRouter 或增加同模块 listener。

上游改动以 dispatcher 注入、原组件激活/滚动回调为限；不把手柄按键散落到所有业务组件。Select MRU 与 L3 直通按 §4.4/§4.2；审批 A/B 必须复用 L14 同一 controller。

## 7. 建议的第 2 阶段任务拆分

> 2026-11-08 设计定稿后，正式的卡片清单改由 `docs/thor/PLAN.md` 的"第 2 阶段卡片"维护；下表保留为每张卡的复用依据。

以下是建议卡，不是当前已派发任务。依赖指交付完成；无依赖关系的卡也不能在同一工作目录并行写。docs/thor/agents/DISPATCH.md:18 要求一个目录同时一个写入者；:61 要求“一张卡对应一个能独立验收的小结果”。模型依据 :25 前端 agy、:26 原生/复杂逻辑 Sol 6.1 xhigh、:27 编译真机 DeepSeek Flash max（执行推理档按 :35 用 high）、:28 事实核查 Haiku、:30 独立审查 Terra。这里按角色建议，不暗示这些模型已在本会话可用。

F1/F2/F3 是上一阶段成果的输入，当前只读取到 F1 分支；F2/F3 最终通过情况不确定，不能把 F1 整支直接视为产品底座通过。卡 01 要先确认最终来源并吸收已完成的 F2/F3 结果，避免重做。

| 卡                           | 独立可验收的结果                                                                                                                                                   | 前置依赖                                     | 建议执行模型与位置                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------- |
| P2-01 窗口/浮层能力裁决      | 两 root 实测尺寸、断点、keyboard-controller、Portal、模型 Sheet、Modal、Alert、DocumentPicker 的 display/触摸/IME；明确一栈/两窗口策略与最少改动，记录失败原始证据 | P1 F1/F2 最终代码；F3 已有结果可直接复用补缺 | Sol 6.1 xhigh 做诊断/必要桥；家里 DeepSeek 做真机；Haiku 核对代码证据         |
| P2-02 正式双屏状态与单屏回退 | 去 PoC 演示 UI；只一个 runtime，Surface mounted+display ON 才进入双屏；OFF/缺失/重建后恢复上游；当前 workspace/ready 唯一发布                                      | 01、F2 生命周期通过                          | Sol 6.1 xhigh，Thor 原生/状态；真机家里                                       |
| P2-03 跨 root 编辑与动作身份 | 两 root 同一 dispatcher/command registry/editing sessions；上屏命令链接插入下屏测试编辑器；注销不误删新 owner；无业务连接重复                                      | 02                                           | Sol 6.1 xhigh；上游只给 provider 加实例注入                                   |
| P2-04 上屏工作区净化         | 832dp 保留 tab/+、agent/terminal/file panel；隐藏两侧与开侧栏入口/手势；单屏偏好不变；没有 web SplitContainer                                                      | 02                                           | agy 前端；Terra 关注 retention/回退（不要求单独完整验收）                     |
| P2-05 下屏工作区/agent 选择  | 复用 sidebar 项目/状态分组与 AgentList 内容；下屏不用路由 hooks；选工作区/agent 上屏正确切换；hidden sidebar 仍能提供快捷键 target                                 | 02、03                                       | agy；路由剥离/selector 有复杂逻辑时 Sol                                       |
| P2-06 下屏聊天输入链         | 只一个活跃 Composer；发送/停止/队列与既有语义相同；A/B 两 agent 草稿附件独立；切标签不串消息；file/browser 无误发送                                                | 03、04                                       | agy 装配；Sol 审输入目标/异步归属                                             |
| P2-07 下屏输入控件/浮层      | 原附件、模型/思考、权限模式、改动胶囊在下屏可触可选；IME 后两行保留，其他入口收起；原生系统 picker 返回后焦点正确                                                  | 01、06                                       | agy；家里 DeepSeek 按原产物验证                                               |
| P2-08 下屏新建 agent         | Start/入口复用 WorkspaceDraftComposer；选 provider/模型/首条消息；成功 retarget 上屏 draft tab，失败草稿保留，不创建第二 agent                                     | 03、06、07                                   | agy；复杂 create-flow 改动交 Sol                                              |
| P2-09 下屏文件 → 上屏预览    | 原文件树显示；MD/HTML 上屏 main 去重打开；不落隐藏 Explorer/下屏 sheet；现有文件安全和编辑行为保持                                                                 | 04、05、01                                   | agy                                                                           |
| P2-10 终端输入与 2×6 键栏    | 下屏实时输入/特殊键/粘贴只驱动当前上屏终端；上屏不弹 IME、不缩 rows/cols；中文组合、Ctrl、应用方向模式可用                                                         | 01、03、04                                   | Sol 6.1 xhigh 拆控制句柄；agy 只负责原键栏搬迁                                |
| P2-11 Git 控制台             | 复用 tree 文件名/数量、自动 commit、push/pull、胶囊；确认出现在下屏，取消零写操作，pending/失败正确；不增加 diff 页面                                              | 01、05、07；Git controller 去路由依赖        | agy；Sol 处理 controller 归属与确认调用                                       |
| P2-12 审批抢占               | 抽出原 PermissionRequestCard/controller；下屏抢占、上屏对应会话；普通多动作/Question/Plan 都复用；一次响应、失败可见，切换不丢问答                                 | 03、05、06                                   | agy；Sol 负责 mutation/请求唯一归属；Terra 审 A/B 与重复提交                  |
| P2-13 手柄基本动作/MRU       | L1/R1 标签、L2/R2 工作区、Select 两项历史、Start/X/Y 语义路由；overlay 优先，同一次 down/up 只激活一次                                                             | 03、05、06、08                               | Sol 6.1 xhigh                                                                 |
| P2-14 手柄列表焦点/上屏滚动  | 四入口/列表/文件树/Question 可不触屏操作；B 先 IME/overlay；右摇杆各已支持面板滚动；直通模式仅按定稿决定启用                                                       | 09、10、11、12、13；L3 设计决定              | Sol 原生轴事件/路由，agy 焦点反馈与既有组件动作接入                           |
| P2-15 Android 浏览器 tab     | 复用 browser target/store/manifest；原生 WebView 打开 Thor 可访问 URL，有地址/加载/返回刷新；与文件 HTML 预览隔离；Select/L1/R1 可切                               | 04、03；网络地址准备                         | agy 前端实现；Sol 审平台边界与导航；真网站家里验收                            |
| P2-16 系统按住说话           | X 短按聚焦、长按识别、松开填字不发送；取消/权限拒绝/切 tab/下屏关闭无迟到串写                                                                                      | 06、13；语音设计定稿                         | Sol 6.1 xhigh 原生，agy composer 入口                                         |
| P2-17 后台连接服务           | 常驻 Service 和唯一 ReactHost/连接生命周期闭合；后台/息屏/断网重连证据显示持续收到会话事件；不伪造 active presence、不重建协议                                     | 02；服务实现方案独立评估                     | Sol 6.1 xhigh；家里 DeepSeek 真机                                             |
| P2-18 本地通知闭环           | 完成/审批/error 各一条；push 不重复；温/冷点击、Activity 重建/旧 tap 不重放，进入 agent 当前工作区                                                                 | 17、05、12；复用原 notification-open         | Sol 6.1 xhigh；agy 只做必要提醒控件                                           |
| P2-19 阶段关口               | 用最终提交/APK 走设计稿关键流程、跨 workspace、多 agent、浮层、IME、息屏/关下屏恢复；独立验收与审查证据足以裁决                                                    | 01–18；待定项已定稿或明确从本次交付排除      | 家里新会话 DeepSeek Flash 做独立验收；公司新会话 Terra 只读审查；总设计师裁决 |

建议顺序：01→02→03，04/05 随后；06→07→08 与 09/10/11 按依赖推进；12→13→14；15/16/17→18 可在隔离工作区推进，最后 19。每张实现卡的本机检查限 typecheck/lint 和被改的单文件测试；**任何 Gradle/APK 编译只能在家里做**。这不是要求本次只读报告运行这些命令。阶段完整验收/独立审查一次，遵循 DISPATCH.md:67–72；生命周期、IME、输入并发卡按风险单独审查，别把每个搬家卡都变成完整验收关口。

## 8. 风险、待定与本次检查

最大的三项风险：

1. **窗口隔离未证实。**Portal 命名、Sheet queue、Modal/Alert/系统 picker 的显示屏、全局断点和 keyboard-controller 可能不同步。代码已有具体单窗口假设（§3.2/3.3），F3 必须用真组件而非只测 PoC 文本。
2. **操作目标/owner 分裂。**路由 hooks、双编辑器、不同 dispatcher、终端焦点回拉、重复审批 mutation 会导致“看 A、发 B”或一次按键多次执行。用原 store/唯一 controller 和显式目标闭合（§4），不靠复制整棵 WorkspaceScreen。
3. **后台生存不是前台服务图标。**现有 runtime 仅承诺 OS 允许时执行，原生通知发送为空实现且忽略 error；需验证同一 JS/连接在息屏下持续工作，再声称通知可靠（§6.3）。

仍需设计裁决：file/browser 标签时底部输入框语义；问答表单 A/B 的具体步骤；L3 直通；按住说话提交策略；Sheet 独立窗口栈的例外。P2-UX.md:101–104 仍把 Tailscale 写成待定，但 :38/:51/:92 已选 P2 直连地址；本报告按 v1 主流程执行，实际连通性留浏览器验收，不把 P3 代理提前。

本次执行了 docs/源码检索、带行号读取、PoC git show、HEAD/工作区状态核对，并检查引用路径、功能分类/卡片数量及新增文档空白格式。未运行应用、测试、npm install、Gradle 或 APK 编译；未执行 typecheck/lint，本文没有源码改动。832dp 显示状态是代码推断，系统窗口归属/后台可靠性均未真机验证。只新建本文，不改受跟踪文件、不切分支、不提交。
