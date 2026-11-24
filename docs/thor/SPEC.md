# Thor 双屏产品规格（现行）

本文写的是 `main` 上现在的行为和必须保持的约定。路径相对 `packages/app/src/dual-screen/`，原生文件相对 `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/`（另有说明的除外）。历史任务卡和设计稿已删除，需要追溯时用 `git log --all -- 'docs/thor/specs/<卡号>*'` 查原文。

## 1. 设备事实（T0 真机，固件 V02.09.001，Android 13）

- 上屏 displayId 0，1920×1080，369dpi（832×468dp）。下屏 displayId 4，名为 `Screen-2`，`FLAG_PRESENTATION`，1240×1080，物理 320dpi；下屏 RN surface 固定按宿主 density（369dpi，538×468dp）渲染，与 RN 进程级文字测量一致（`BottomScreenHost.kt` `createPinnedDensityContext`，P2-59）。
- 关下屏时 display 不会被移除，`Display.State` 仍是 ON。唯一信号是厂商设置 `Settings.System.dual_screen_display_mode`（关=1、开=0），常量 `BOTTOM_PANEL_MODE_KEY`（`DisplayTopology.kt`），由 `PaseoDualDisplayModule.kt` 读取；设置项不存在时退回 `Display.State`。`settings put system dual_screen_display_mode 1|0` 可以开关下屏，测试后必须恢复原值。
- 键盘在输入框所在的屏幕弹出。实体键的焦点跟最后触摸的屏幕走。手柄名 `Odin Controller`。Thor 是任天堂式布局（X 上、Y 左、A 右、B 下），键位按机身印字，keycode 与印字一致。
- 原版 Paseo 在 Thor 上的问题：横屏 Gboard 全屏输入挡住对话；下屏闲置；十字键和摇杆无效；B 退回桌面。

## 2. 技术主线

- 下屏是同一 ReactHost 上 `createSurface` 出的第二个 RN Surface，放在 `Presentation` 窗口（`ty=PRESENTATION`）里（`BottomPresentation.kt`、`BottomScreenHost.kt`）。两屏共享 zustand store 和 DaemonClient。
- **下屏从创建起就可获得焦点（方案 A）**，`setCancelable(false)`。不要回到"平时 NOT_FOCUSABLE、输入时重建窗口"的方案：它在独立验收中 ANR。
- 选屏：在 `DISPLAY_CATEGORY_PRESENTATION` 里选非 `DEFAULT_DISPLAY` 的内置屏，不写死 id 4（`DisplayTopology.kt` 分配角色）。
- 双屏状态：唯一的判断 = 下屏可见 && display ON && 前台，JS 侧 `useDualActive()`（`dual-screen-store.ts`），上游文件经 `src/dual-top-clean.ts` 的 `useIsThorDualActive` / `getIsThorDualActive` 读取。原生只发一种带递增序号的完整快照事件 `onDualSnapshot`。应用进后台时下屏跟随隐藏，回前台恢复，标签和草稿不丢。
- **单屏回退**：下屏关闭或不存在时行为与上游一致；单屏时不拦截手柄键。
- 开关：`EXPO_PUBLIC_THOR_DUAL=1`（`src/dual-build-flag.ts`）。上游文件只能静态 import `src/` 根的薄接入文件（见 [README.md](README.md)），它们在开关关闭时不求值 `src/dual-screen/`（只用条件 `require`）。

### 跨屏共享

- 下屏 Provider 树：`bottom-screen-providers.tsx`。不挂 ExpoRoot、Expo Router、`HostRuntimeBootstrapProvider`、`HostSessionManager`、`SessionProvider`、第二个 layout-mode 发布者、`KeyboardProvider`（下屏键盘高度用 `dual-screen-store.ts` 的 `useBottomImeInset()`）。
- dispatcher、Command Center registry、session、AddHost 流程是两屏共享的同一实例（`shared/instances.ts`）。草稿、附件、待处理权限、Git 运行状态本来就在全局 store 里，不提升、不复制。
- `ComposerEditingSession` 只有一个 editor 槽：双屏时只有下屏一个编辑器，单屏时回到上屏。
- 上屏当前可见工作区由上屏发布、下屏订阅（`shared/visible-workspace.ts`）。

### 浮层

- RN `Modal` 和 `Alert` 会弹到上屏，下屏禁用；系统选择器只能在上屏。
- 下屏弹层一律走 sheet，不看宽度：`overlays/surface-compact.ts` 的 `resolveOverlayCompactLayout` 对下屏恒为 true，经 `overlayCompactLayout` prop 传给上游组件。
- 双屏下每个窗口一个 gorhom modal 栈（上游是全应用一个栈，见 `docs/floating-panels.md`），标 `THOR(per-window-sheet-stack)`。手柄 A/B/Back 先交下屏栈，其次上屏栈。
- 下屏 Portal 用独立 host `BOTTOM_PORTAL_HOST`（`bottom-screen-providers.tsx`），菜单、tooltip、组合框必须落在下屏。
- 下屏 `Dimensions` 报的是上屏尺寸，用下屏 surface 尺寸。

## 3. 上屏

- 桌面版风格的工作区：标签栏 + 当前标签内容（对话、终端、MD/HTML 预览、浏览器、新 agent 草稿）。双屏时隐藏侧边栏和 Explorer（`src/dual-top-clean.ts`），文件目标一律放进主区域。
- 标签条右端显示"项目 · 分支"（`top/workspace-identity.tsx`）。草稿标签实时镜像下屏正在输入的第一条指令（`top/draft-mirror.tsx`）。双屏时屏幕常亮（`top/screen-awake.ts`）。
- 浏览器标签复用上游 `src/desktop/browser/pane/`（WebView），打开 Thor 能直接访问的地址（Tailscale 或局域网）。

## 4. 下屏

### 标签

`console/console-tab-store.ts` 的 `CONSOLE_TAB_IDS`：`input`（输入，默认）、`projects`、`status`、`usage`、`more`，右端 "+" 新建 agent（`console/console-tabbar.tsx`）。

| 标签       | 内容                                                                                                                                                                | 文件                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `input`    | 需要处理的 agent 提醒：需要输入（提问、审批）> 失败 > 需要查看（如完成待查看），同级按时间倒序；点击在下屏打开对话                                                  | `console/reminders-model.ts`、`console/home-reminder-row.tsx`                             |
| `projects` | 项目 → workspace → agent                                                                                                                                            | `console/console-workspaces-tab.tsx`、`console/workspaces-model.ts`                       |
| `status`   | 置顶行，再按侧边栏的状态分组（分组和行都来自侧边栏 view-model）                                                                                                     | `console/tabs/status-tab.tsx`、`console/status-model.ts`                                  |
| `usage`    | 上游用量界面                                                                                                                                                        | `console/tabs/usage-tab.tsx`                                                              |
| `more`     | 下屏子页 `files`、`git`、`hosts`、`history`、`schedules`（复用上游界面并去掉路由依赖）；`search`、`settings` 在上屏打开；"打开网址"在下屏输入地址后开上屏浏览器标签 | `console/tabs/more-tab.tsx`、`console/tabs/files-page.tsx`、`console/console-git-tab.tsx` |

- 提醒的筛选和排序只有一个来源：`selectConsoleReminders()`；L1/R1 的顺序与它一致。
- 输入区上方的改动统计胶囊直达"更多 → Git"。Git 提交前确认"仓库 · 分支 → 远端"、改动数和自动生成的提交信息（`console/console-git-model.ts`）；提交后不显示提交号（commit 接口不返回 sha）。
- 新建 workspace：`console/new-workspace-page.tsx`、`composer/new-workspace-composer.tsx`。新建 agent（"+" 或 Start）在上屏开草稿标签：`console/open-new-agent-draft.ts`。

### 对话页

- 在提醒、项目、状态里选 agent，下屏打开它的对话，上屏不动。唯一入口 `openBottomConversation()`（`console/conversation/open-conversation.ts`），记录进入来源，B 返回来源页和原焦点。
- 页头"↑ 上屏打开"才切上屏（`console/conversation/open-on-top.ts`）。如果该 agent 就是上屏当前标签，不在下屏打开。
- 只渲染最近几条，工具调用默认折叠（`console/conversation/bottom-conversation.tsx`）。

### 审批和问答

- 请求到达时下屏打开请求方的对话并显示审批卡，上屏不动（`console/approval/`）。提交入口只有下屏一个；上屏同一 agent 的审批卡只读。
- 审批优先级最高：接管时关闭下屏所有 sheet、收起键盘，未处理的确认当取消。
- 卡片在场时输入区收成单行，焦点关在卡片里。

### 输入区

- 下屏常驻上游原版 composer（`composer/bottom-composer.tsx`），弹层在下屏。
- **输入目标跟随上屏当前标签**：agent 标签发给该 agent；终端标签输入到终端；草稿标签作为新 agent 的第一条指令；预览和浏览器标签发给打开它的 agent，占位"回复 <agent>"。**例外**：下屏对话页打开时发给对话页的 agent。
- 每个 agent 各自的草稿和附件。
- 静止时收成一行；更多子页不显示输入区（按 Y 弹出）。
- 终端标签下第二行换成 Thor 的 2×6 终端键栏（`composer/terminal-composer.tsx`，键表 `composer/terminal-input-model.ts`）。

## 5. 实体键

路由：原生 `GamepadKeyRouter.kt` / `GamepadKeys.kt` / `GamepadStick.kt` / `GamepadHat.kt` → JS `keys/thor-key-host.tsx`、`keys/thor-stick-host.tsx` → `keys/key-table.ts`（`THOR_KEY_TABLE`、`resolveThorKeyIntent`）→ `keys/apply-intent.ts`。两个窗口的键都进同一路由。

### 默认键位

| 键         | 作用                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| L1 / R1    | 上 / 下一个需要处理的 agent 对话（与 `selectConsoleReminders()` 同序，空则无动作）                                                  |
| L2 / R2    | 上 / 下一个 workspace                                                                                                               |
| 十字键     | 移动下屏焦点环（列表内 ←/→ 切下屏标签）；键盘弹起时不动                                                                             |
| A / 长按 A | 激活焦点目标 / 打开该行的 ⋮ 菜单（`keys/a-long-press.ts`）                                                                          |
| B          | 逐层返回：键盘 → 弹层 → 浏览器历史 → 对话页 → 更多子页；**不退出应用**                                                              |
| X          | 送到上屏：焦点行的"上屏打开"，或对话页的 agent                                                                                      |
| Y          | 短按聚焦输入框（下屏"没有回复对象"时不聚焦，输入框行内抖一下，P2-60）；按住说话，松开停止（`keys/y-long-press.ts`），结果不自动发送 |
| Select     | 上屏切回上一个标签（`keys/top-tab-history.ts`）                                                                                     |
| Start      | 新 agent 草稿                                                                                                                       |
| L3         | 终端标签下切换直通                                                                                                                  |
| R3         | 下屏回到 `input`                                                                                                                    |
| 左摇杆     | ↑↓ 滚上屏（推得越多越快）；←→ 拨一下切一个上屏标签                                                                                  |
| 右摇杆     | ↑↓ 滚下屏当前页（有菜单或 sheet 时滚它们）；←→ 拨一下切一个下屏标签                                                                 |

- **卡片在场**：A 允许、B 拒绝、L1/R1 可以浏览其他待处理对话；其他键不动（`key-table.ts` 的 `approvalIntent`）。
- **弹层在场**：只有 B（先收键盘，再关弹层）。
- **终端直通**（L3 开启）：A=Enter、B=Esc、X=Tab、Y=Ctrl+C、十字键=方向键；L1/R1、L2/R2、R3、Select、Start 照常（`terminalInputFor`）。下屏终端键栏保持可用，用 `accent` 标示直通。
- **右摇杆与焦点**：焦点永远不离开屏幕。滚动时焦点环不隐藏；当前停止点要离开视口时，焦点移到离开那一侧第一个完整可见的停止点；视口内没有停止点时隐藏焦点环，A 不做任何事。摇杆停下后 ↑/↓ 从高亮行继续。一次拨动从整根右摇杆离开死区开始，到 x、y 都回到死区结束；只有拨动开始时该方向已到尽头、此次拨动没有产生滚动，焦点才沿该方向移动一格，按住不连移。键盘弹起时不移动焦点；菜单内部按同一规则导航，其他焦点陷阱期间冻结下屏焦点更新（P2-46）。
- **摇杆规则**：两根摇杆分开发布（原生带 `stick: "left" | "right"`，左 `AXIS_X/Y`，右 `AXIS_Z/RZ`）。拨动阈值集中在 `keys/stick-deflection.ts`，横向 ≥ 2 倍纵向才算拨动，回到死区才能再拨，滚动中不认拨动。扳机只认 `repeatCount === 0`。HAT 与真 DPAD 键按 `deviceId` 去重（`GamepadHat.kt`）。
- **列表内 ←/→**（P2-41）：焦点在下屏列表内容里时，十字键 ←/→ 也切换下屏标签。已访问的标签页保持挂载，隐藏页不注册焦点、不挂滚动接管。

### 键位设置（P2-42）

模型 `keys/pad-bindings.ts`，持久化 `keys/pad-binding-store.ts`（本机 `thor-pad-bindings`，不按主机区分；校验失败回默认值；hydrate 完成前不响应手柄）。设置页 `src/screens/settings/gamepad/gamepad-page.tsx`，入口 `设置 → 手柄`，只在双屏时显示。按键提示 `shared/key-hint.tsx` 和按住说话浮层按当前物理键实时渲染。

- **可改**：A/B 交换（`swapAB`，确认/返回链、审批允许/拒绝、A 长按菜单、终端 Enter/Esc 一起互换）；11 个动作（`send-to-top`、`focus-input`、`push-to-talk`、`reminder-previous`、`reminder-next`、`workspace-previous`、`workspace-next`、`previous-top-tab`、`new-agent`、`bottom-tab-input`、`toggle-terminal-pass-through`）重绑到 `x y l1 r1 l2 r2 l3 r3 select start`。按 A 进入捕获，5 秒超时或 B 取消；单行和全部恢复默认。
- **固定**：A、B、十字键不可分配；`push-to-talk` 是 `hold` 手势，其余是 `press`；不新增动作，不开放时长和摇杆参数；摇杆行为、弹层在场只认 B、终端直通里 X/Y/A/B/十字键的终端含义都不变。
- **规则**：
  1. 同一（物理键，手势）只绑一个动作。新绑定占用别的动作时两者互换；发起者原本未绑定，被占者变成未绑定。
  2. `toggle-terminal-pass-through` 必须有绑定，且只能在 `l1 r1 l2 r2 l3 r3 select start` 上；会让它未绑定或挪到 `x`/`y` 的操作（含互换）拒绝，行内抖动提示，不弹框。
  3. 某键绑有 `hold` 动作时，该键的 `press` 动作改为 350ms 内松手时触发；没有 `hold` 的键按下即触发。浮层、焦点陷阱、终端直通中不触发说话。
  4. 审批卡在场时，只有 `reminder-previous` / `reminder-next` 绑定的键可切待处理对话；该键同时绑了按住说话时按提醒处理。默认 Y 在审批卡在场时仍可按住说话。
- **手柄页独占手柄**：设置页处于焦点时打开焦点陷阱（`settings/gamepad-focus.tsx`），十字键、A、B 只在该页内移动和操作，下屏导航暂停；离开立即恢复（用户 11-20 定）。

## 6. 语音（Ling）

- 唯一的应用内语音识别路径是 Ling，没有系统 `SpeechRecognizer`（`SpeechRecognitionSupport.kt` 只剩错误码常量）。微信输入法自带的语音识别是设备输入法，照常可用；**微信输入法必须保留为默认输入法**，不接受"换 Gboard"作为方案。
- 原生：`LingSpeechRecognition.kt`（`AudioRecord` 16 kHz 单声道，预热到 Ling 的连接，最多 3 个并发请求）→ `LingSegmenter.kt` / `LingSegmentCoordinator.kt` 切段（约 300 ms 预录，0.6 s 停顿或最长 2.5 s 截段，固定门限约 -50 dBFS）→ `LingAacEncoder.kt`（不支持时回退 `LingAudio.kt` 的 WAV）→ 请求 `Ming-3.0-audio-flash` → `LingResponseParser.kt` 解析 SSE → `onSpeechPartial` / `onSpeechResult`。key 由 `LingKeyStore.kt` 存在 AndroidKeyStore（AES-GCM）。
- JS：`speech/speech-session.ts`（会话）、`speech/speech-insertion.ts`（插入当前输入框光标处）、`speech/bottom-voice-overlay.tsx`（下屏录音卡片）、`speech/use-system-speech.ts`（输入框麦克风接到 Ling 会话，名字沿用 P2-16）。识别结果进草稿，不自动发送；按下开始时收起软键盘，结束后不自动重开。
- key 设置：`设置 → 主机 → <主机> → 语音`，`src/screens/settings/voice/voice-page.tsx`（`LingDictationSettings`）。
- 漏识别修复（自适应门限、增益、松手补录）还在 P2-38 分支上，见 `specs/`。Ling 接口能力见 [voice-ux-research.md](voice-ux-research.md)。

## 7. 后台和通知

- 前台服务 `KeepAliveService.kt` 在后台保持与 daemon 的连接（`keep-alive.ts`），代价是常驻一条通知。
- 本地通知：完成、需要审批、出错（`notifications/`），点通知打开对应 agent（`notifications/tap-open.ts`、`src/dual-build-mount.tsx`）。自编译包没有 FCM，不依赖上游推送。
