# Thor 双屏产品规格（现行）

本文写的是 `main` 上现在的行为和必须保持的约定。路径相对 `packages/app/src/dual-screen/`（另有说明的除外）。历史任务卡、审查和设计稿已删除，需要追溯时用 `git log --all -- docs/thor/specs/<卡号>*` 查原文。

## 1. 设备事实（T0 真机，固件 V02.09.001，Android 13）

- 上屏 displayId 0，1920×1080，369dpi（832×468dp）。下屏 displayId 4，名为 `Screen-2`，`FLAG_PRESENTATION`，1240×1080，369dpi（538×468dp）。
- 关下屏时 display 不会被移除，`Display.State` 仍是 ON。唯一信号是厂商设置 `Settings.System.dual_screen_display_mode`（关=1、开=0）；`settings put system dual_screen_display_mode 1|0` 可以开关下屏，测试后必须恢复原值。读取集中在原生模块，标 `THOR(vendor-dual-screen-mode)`；设置项不存在时退回 `Display.State`。
- 键盘在输入框所在的屏幕弹出。实体键的焦点跟最后触摸的屏幕走。手柄名 `Odin Controller`。Thor 是任天堂式布局（X 上、Y 左、A 右、B 下），键位按机身印字，keycode 与印字一致。
- 原版 Paseo 在 Thor 上的问题：横屏 Gboard 全屏输入挡住对话；下屏闲置；十字键和摇杆无效；B 退回桌面。

## 2. 技术主线

- 下屏是同一 ReactHost 上 `createSurface` 出的第二个 RN Surface，放在 `Presentation` 窗口（`ty=PRESENTATION`）里。两屏共享 zustand store 和 DaemonClient。原生：`modules/paseo-dual-display` 的 `BottomPresentation.kt`、`BottomScreenHost.kt`。
- **下屏从创建起就可获得焦点（方案 A）**，`setCancelable(false)`。不要回到"平时 NOT_FOCUSABLE、输入时重建窗口"的方案：它在独立验收中 ANR。
- 选屏：在 `DISPLAY_CATEGORY_PRESENTATION` 里选非 `DEFAULT_DISPLAY` 的内置屏，不写死 id 4（`DisplayTopology.kt`）。
- 双屏状态：唯一的 `isDualActive` = 下屏可见 && display ON && 前台。原生只发一种带递增序号的完整快照事件（`onDualSnapshot`）。应用进后台时下屏跟随隐藏，回前台恢复，标签和草稿不丢。
- **单屏回退**：下屏关闭或不存在时行为与上游一致；单屏时不拦截手柄键。
- 开关：`EXPO_PUBLIC_THOR_DUAL=1`（`src/dual-build-flag.ts`）。上游文件只能静态 import `src/` 根的薄接入文件（`dual-build-flag.ts`、`dual-build-mount.tsx`、`dual-overlays.ts`、`dual-top-clean.ts`），它们在开关关闭时不求值 `src/dual-screen/`（只用条件 `require`）。

### 跨屏共享

- 下屏 Provider 树：`bottom-screen-providers.tsx`。不挂 ExpoRoot、Expo Router、`HostRuntimeBootstrapProvider`、`HostSessionManager`、`SessionProvider`、第二个 layout-mode 发布者、`KeyboardProvider`（下屏键盘高度用 `useBottomImeInset()`）。
- dispatcher、Command Center registry、composer 编辑会话、AddHost 流程是两屏共享的同一实例（`shared/instances.ts`）。草稿、附件、待处理权限、Git 运行状态本来就在全局 store 里，不提升、不复制。
- `ComposerEditingSession` 只有一个 editor 槽：双屏时只有下屏一个编辑器，单屏时回到上屏。
- 上屏当前可见工作区由上屏发布、下屏订阅（`shared/visible-workspace.ts`）。

### 浮层

- RN `Modal` 和 `Alert` 会弹到上屏，下屏禁用；系统选择器只能在上屏。
- 下屏弹层一律走 sheet，不看宽度（`overlays/surface-compact.ts`，固定 `overlayCompactLayout`）。
- 双屏下每个窗口一个 gorhom modal 栈（上游是全应用一个栈，见 `docs/floating-panels.md`），标 `THOR(per-window-sheet-stack)`。手柄 A/B/Back 先交下屏栈，其次上屏栈。
- 下屏 Portal 用独立 host 名 `BOTTOM_PORTAL_HOST`，菜单、tooltip、组合框必须落在下屏。
- 下屏 `Dimensions` 报的是上屏尺寸，用下屏 surface 尺寸。

## 3. 上屏

- 桌面版风格的工作区：标签栏 + 当前标签内容（对话、终端、MD/HTML 预览、浏览器、新 agent 草稿）。双屏时隐藏侧边栏和 Explorer（`src/dual-top-clean.ts`），文件目标一律放进主区域。
- 标签条右端显示"项目 · 分支"（`top/workspace-identity.tsx`）。草稿标签实时镜像下屏正在输入的第一条指令（`top/draft-mirror.tsx`）。
- 浏览器标签复用上游 `src/desktop/browser/pane/`（WebView），打开 Thor 能直接访问的地址（Tailscale 或局域网）。

## 4. 下屏

### 标签

`console/console-tab-store.ts` 的 `CONSOLE_TAB_IDS`：`input`（输入，默认）、`projects`（项目）、`status`（状态）、`usage`（用量）、`more`（更多），右端 "+" 新建 agent（`console/console-tabbar.tsx`）。

| 标签       | 内容                                                                                                   | 文件                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `input`    | 需要处理的 agent 提醒（提问 > 审批 > 失败 > 完成待查看），点击在下屏打开对话                           | `console/reminders-model.ts`、`console/home-reminder-row.tsx`                |
| `projects` | 项目 → workspace → agent                                                                               | `console/console-workspaces-tab.tsx`、`workspaces-model.ts`                  |
| `status`   | 按状态分组：置顶、失败、运行中、完成                                                                   | `console/tabs/status-tab.tsx`、`status-model.ts`                             |
| `usage`    | 上游用量界面                                                                                           | `console/tabs/usage-tab.tsx`                                                 |
| `more`     | 子页 `files`、`git`、`hosts`、`history`、`search`、`schedules`、`settings`，复用上游界面并去掉路由依赖 | `console/tabs/more-tab.tsx`、`files-page.tsx`、`console/console-git-tab.tsx` |

- 提醒的筛选和排序只有一个来源：`selectConsoleReminders()`；L1/R1 的顺序与它一致。
- 输入区上方的改动统计胶囊直达"更多 → Git"。Git 提交前确认"仓库 · 分支 → 远端"、改动数和自动生成的提交信息；提交后不显示提交号（commit 接口不返回 sha）。
- 新建 workspace：`console/new-workspace-page.tsx`、`composer/new-workspace-composer.tsx`。新建 agent（"+" 或 Start）在上屏开草稿标签：`console/open-new-agent-draft.ts`。

### 对话页

- 在提醒、项目、状态里选 agent，下屏打开它的对话，上屏不动。唯一入口 `openBottomConversation()`（`console/conversation/open-conversation.ts`），记录进入来源，B 返回来源页和原焦点。
- 页头"↑ 上屏打开"才切上屏（`console/conversation/open-on-top.ts`）。如果该 agent 就是上屏当前标签，不在下屏打开。
- 只渲染最近几条，工具调用默认折叠（`console/conversation/bottom-conversation.tsx`）。

### 审批和问答

- 请求到达时下屏打开请求方的对话并显示审批卡，上屏不动（`console/approval/`）。提交入口只有下屏一个（唯一提交 owner）；上屏同一 agent 的审批卡只读。
- 审批优先级最高：接管时关闭下屏所有 sheet、收起键盘，未处理的确认当取消。
- 卡片在场时输入区收成单行，焦点关在卡片里。

### 输入区

- 下屏常驻上游原版 composer（`composer/bottom-composer.tsx`），弹层在下屏。
- **输入目标跟随上屏当前标签**：agent 标签发给该 agent；终端标签输入到终端；草稿标签作为新 agent 的第一条指令；预览和浏览器标签发给打开它的 agent，占位"回复 <agent>"。**例外**：下屏对话页打开时发给对话页的 agent。
- 每个 agent 各自的草稿和附件。
- 静止时收成一行；更多子页不显示输入区（按 Y 弹出）。
- 终端标签下第二行换成上游 2×6 终端特殊键（`composer/terminal-composer.tsx`）。

## 5. 实体键

路由：原生 `GamepadKeyRouter.kt` / `GamepadKeys.kt` / `GamepadStick.kt` / `GamepadHat.kt` → JS `keys/key-table.ts`（`THOR_KEY_TABLE`、各 `*Intent`）→ `keys/apply-intent.ts`。两个窗口的键都进同一路由。

### 默认键位

| 键         | 作用                                                                               |
| ---------- | ---------------------------------------------------------------------------------- |
| L1 / R1    | 上 / 下一个需要处理的 agent 对话（与 `selectConsoleReminders()` 同序，空则无动作） |
| L2 / R2    | 上 / 下一个 workspace                                                              |
| 十字键     | 移动下屏焦点环（列表内 ←/→ 切下屏标签）；键盘弹起时不动                            |
| A / 长按 A | 激活焦点目标 / 打开该行的 ⋮ 菜单（`keys/a-long-press.ts`）                         |
| B          | 逐层返回：键盘 → 弹层 → 浏览器历史 → 对话页 → 更多子页；**不退出应用**             |
| X          | 送到上屏：焦点行的"上屏打开"，或对话页的 agent                                     |
| Y          | 短按聚焦输入框；按住说话，松开停止（`keys/y-long-press.ts`），结果不自动发送       |
| Select     | 上屏切回上一个标签（`keys/top-tab-history.ts`）                                    |
| Start      | 新 agent 草稿                                                                      |
| L3         | 终端标签下切换直通                                                                 |
| R3         | 下屏回到 `input`                                                                   |
| 左摇杆     | ↑↓ 滚上屏（推得越多越快）；←→ 拨一下切一个上屏标签                                 |
| 右摇杆     | ↑↓ 滚下屏当前页（有菜单或 sheet 时滚它们）；←→ 拨一下切一个下屏标签                |

- **卡片在场**：A 允许、B 拒绝、L1/R1 可以浏览其他待处理对话；其他键不动（`approvalIntent`）。
- **弹层在场**：只有 B（先收键盘，再关弹层）。
- **终端直通**（L3 开启）：A=Enter、B=Esc、X=Tab、Y=Ctrl+C、十字键=方向键；L1/R1、L2/R2、R3、Select、Start 照常（`terminalInputFor`）。下屏特殊键栏保持可用，用 `accent` 标示直通。
- **右摇杆与焦点**：焦点永远不离开屏幕。滚动时焦点环不隐藏；当前停止点要离开视口时，焦点移到离开那一侧第一个完整可见的停止点；视口内没有停止点时隐藏焦点环，A 不做任何事。摇杆停下后 ↑/↓ 从高亮行继续。一次拨动从整根右摇杆离开死区开始，到 x、y 都回到死区结束；只有拨动开始时该方向已到尽头、此次拨动没有产生滚动，焦点才沿该方向移动一格，按住不连移。先滚动再到尽头时，须回到死区后重新拨动。键盘弹起时不移动焦点；菜单内部按同一规则导航，其他焦点陷阱期间冻结下屏焦点更新（用户 11-21 定）。
- **摇杆规则**：两根摇杆分开发布（原生带 `stick: "left" | "right"`，左 `AXIS_X/Y`，右 `AXIS_Z/RZ`）。拨动阈值集中在一处常量，横向 ≥ 2 倍纵向才算拨动，回到死区才能再拨，滚动中不认拨动。扳机只认 `repeatCount === 0`。HAT 与真 DPAD 键按 `deviceId` 去重。
- **列表内 ←/→**（P2-41）：焦点在下屏列表内容里时，十字键 ←/→ 也切换下屏标签。已访问的标签页保持挂载，隐藏页不注册焦点、不挂滚动接管。

### 键位设置与规则

键位模型与持久化位于 `keys/pad-bindings.ts`、`keys/pad-binding-store.ts`，设置界面位于双屏模式 `设置 → 手柄`（仅双屏模式显示）。按键提示组件（`shared/key-hint.tsx`）与按住说话浮层的松开提示读取当前物理键位实时渲染。

- **支持修改**：
  - **A/B 交换（`swapAB`）**：整体互换物理 A 与物理 B 的逻辑身份。
  - **普通动作键位重绑**：`send-to-top`、`focus-input`、`push-to-talk`、`reminder-previous`、`reminder-next`、`workspace-previous`、`workspace-next`、`previous-top-tab`、`new-agent`、`bottom-tab-input`、`toggle-terminal-pass-through` 共 11 个动作，可绑到可分配键（`x`、`y`、`l1`、`r1`、`l2`、`r2`、`l3`、`r3`、`select`、`start`）；设置页按 A 进入捕获（5 秒超时或按 B 取消），支持单行恢复默认与底部“全部恢复默认”。
- **固定不可改**：
  - **A / B / 十字键**：不可分配为动作目标；A/B 仅受 `swapAB` 开关互换逻辑身份，十字键固定负责焦点与列表内切标签。
  - **触发手势与动作集合**：仅 `push-to-talk` 固定为 `hold`（按住）手势，其余 10 个动作固定为 `press`（短按）手势；不新增动作，不开放长按时长与摇杆数值参数。
  - **左右摇杆与特殊场景固定键**：左右摇杆轴与拨动行为固定；弹层在场时固定仅 B 生效（先收键盘再关弹层）；终端直通中 X=`Tab`、Y=`Ctrl+C`、A=`Enter`、B=`Esc`、十字键=方向键保持固定（A/B 随 `swapAB` 互换）。
- **规则 1–7**：
  1. **冲突处理**：同一（物理键，手势）组合只能绑定一个动作。新绑定占用其他动作的键位时，两者互换；若发起重绑的动作原为未绑定，则被占用者变为未绑定。
  2. **`toggle-terminal-pass-through` 约束**：必须始终有绑定，且只能绑在终端直通中没有终端含义的键（`l1`、`r1`、`l2`、`r2`、`l3`、`r3`、`select`、`start`）。任何使其未绑定或移至 `x`、`y`（包括通过互换间接触发）的操作均拒绝，行内抖动提示（不弹框）。
  3. **A / B / 十字键与 `swapAB`**：A、B、十字键不可分配。`swapAB=true` 时，物理 A 与物理 B 的逻辑身份整体互换：确认/返回链、审批允许/拒绝、A 长按行 ⋮ 菜单及终端 Enter/Esc 同步互换。
  4. **按住说话（`push-to-talk`）**：若某个物理键绑有 `hold` 动作，则该键的 `press` 动作改为松手时（350ms 内）触发；没有 `hold` 绑定的物理键按下即触发 `press`。浮层、焦点陷阱或终端直通状态下不触发说话。
  5. **审批卡在场**：只有 `reminder-previous` 与 `reminder-next` 当前绑定的物理键可用于切换待处理对话（默认对应 L1 / R1），A 允许、B 拒绝（随 `swapAB`）。如果该键同时绑定了按住说话（`push-to-talk`），按提醒处理：按下立即触发提醒且不启动说话；其他键保持现状，默认 Y 在审批卡在场时仍可按住说话（规则 4 的审批例外）。
  6. **终端直通**：X/Y 仍发 `Tab` 与 `Ctrl+C`，A/B 与十字键仍是终端控制键；其余可配置键按绑定执行普通动作。
  7. **本机持久化**：通过 zustand `persist` + `createValidatedPersistStorage` + zod 存于本机 `thor-pad-bindings`（不按主机区分）；持久化校验失败时回退为默认键位；hydrate 完成前不响应手柄。
- **手柄页独占手柄**：`设置 → 手柄` 页处于焦点时打开全局焦点陷阱（`dual-screen/settings/gamepad-focus.tsx`），十字键、A、B 只在该页内移动和操作，下屏导航（包括列表内 ←/→ 切标签）暂停；离开该页立即恢复。这是有意的行为（用户 11-20 定）。

## 6. 语音（Ling）

- 唯一的应用内语音识别路径是 Ling，没有系统 `SpeechRecognizer`（`SpeechRecognitionSupport.kt` 只剩错误码常量）。微信输入法自带的语音识别是设备输入法，照常可用；**微信输入法必须保留为默认输入法**，不接受"换 Gboard"作为方案。
- 原生：`LingSpeechRecognition.kt`（`AudioRecord` 16 kHz 单声道）→ `LingSegmenter.kt` / `LingSegmentCoordinator.kt` 按停顿或最长时长切段 → `LingAacEncoder.kt`（不支持时回退 `LingAudio.kt` 的 WAV）→ 请求 Ling `Ming-3.0-audio-flash` → `LingResponseParser.kt` 解析 SSE → `onSpeechPartial` / `onSpeechResult`。key 由 `LingKeyStore.kt` 存在 AndroidKeyStore（AES-GCM）。
- JS：`speech/speech-session.ts`（会话）、`speech/speech-insertion.ts`（插入当前输入框光标处）、`speech/bottom-voice-overlay.tsx`（下屏录音卡片）。识别结果进草稿，不自动发送；按下开始时收起软键盘，结束后不自动重开。
- key 设置：`设置 → 主机 → <主机> → 语音`，`src/screens/settings/voice/voice-page.tsx`（`LingDictationSettings`）。
- 诊断开关（系统属性）：`debug.paseo.ling.dump`、`debug.paseo.ling.gain`、`debug.paseo.ling.legacyseg`。
- Ling 接口能力和延迟实测见 [voice-ux-research.md](voice-ux-research.md)。

## 7. 后台和通知

- 前台服务 `KeepAliveService.kt` 在后台保持与 daemon 的连接（`keep-alive.ts`），代价是常驻一条通知。
- 本地通知：完成、需要审批、出错（`notifications/`），点通知打开对应 agent（`notifications/tap-open.ts`、`src/dual-build-mount.tsx`）。自编译的 `sh.paseo.debug` 没有 FCM，不依赖上游推送。
