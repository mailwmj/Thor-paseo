# UX-v2 第二轮真机会话 R：`r2-device`（R2-02、R2-01）

分支 `r2-device`，基线 `origin/ux-v2`（`bcd453e95`）。在主工作区做，独占设备。两张卡按顺序的提交（R2-01 拆成三个提交）：

| 提交        | 卡    | 内容                                                     |
| ----------- | ----- | -------------------------------------------------------- |
| `669cd8979` | R2-02 | 下屏菜单按 surface 标记选 sheet，不再比对 portal 宿主名  |
| `2e77bf094` | R2-01 | 重建后各测量值不沿用上一个窗口（inset 钳位、不继承缓存） |
| `a1dc5a0e8` | R2-01 | 收起键盘后不保留 keyboardReserve（真机复现的下移根因）   |
| `690ea3265` | R2-01 | 下屏输入区容量上限取满容量（同上的一条触发链）           |

包：`build-fast.ps1`，`artifacts/paseo-dogfood-arm64.apk` sha256
`de29802b379160b7c41d17d9ee596cf26c482badd3453ba51ff5966f37018f1c`（`690ea3265` 的工作区内容），
收尾时已装回设备。没有动 `artifacts/thor-v0.2.0.apk`，没有重启 daemon / 改 daemon 配置 / 跑 CLI onboarding，
没有碰 `.thor-tmp/` 下另外三个会话的目录。

## 0. 检查

- `npm run typecheck`（仓库根，pre-commit 那条）：通过（四次提交都过钩子）。
- 改动文件 `npx oxlint` / `npx oxfmt --check`：0 warnings / 0 errors，格式正确。
- `git diff --check`：干净。
- 跑过的测试（`--project=unit`，全部通过）：
  - `src/composer src/dual-screen src/keyboard/shift`：102 文件 / 864 条（改完 R2-01 后）。
  - `src/components/ui/menu` + `src/dual-screen/bottom-screen-providers.test.tsx`：7 文件 / 30 条。
  - 单点：`composer/dock/internal/capacity.test.ts`（24 条）、`keyboard/shift/internal/policy.test.ts`、
    `dual-screen/composer/surface.test.ts`、`components/ui/menu/menu-bottom-surface.test.tsx`（5 条）。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright chromium）。

## 1. R2-02 上屏新标签菜单和命令面板

### 1.1 真机复现结论：**在 `bcd453e95` 上没有回退**

按卡片的复现步骤在真机上试，三条路径都正常（截图在 `evidence/`）：

| 路径                                                | 结果                                                                | 证据                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 上屏标签条 "+"                                      | 弹出锚定弹出层（Agent / Terminal / Diff / SSH 浏览器 / 文件传输 …） | `31-top-new-tab-menu-top.png`                                            |
| 从 "+" 菜单点 Terminal                              | 新 Terminal 标签开出来并可用                                        | `22-top-terminal-open-top.png`                                           |
| 命令面板（Ctrl+K）搜 "terminal" → 点"新建 Terminal" | 新 Terminal 标签开出来（4 个标签）                                  | `34-palette-terminal-filter-top.png`、`34b-palette-new-terminal-top.png` |

"新建 Terminal" 是 `visibility: "query"` 的条目，**只有输入查询后才会出现**（`workspace-contributions.ts:552`），
空查询时列表里没有它——round-2 报告里"点了没反应"的那次点击，可能就落在这一条上：它当时在列表底部之外，
而面板列表需要滚动才看得到（`diag/13-command-center-open-top.png` → `diag/14-palette-scroll-top.png`）。

**没有按卡片做 `cd93f6b88`（R1-05 之前）的对照包**，理由：判断条件在代码上是 `portalHostName === BOTTOM_SURFACE_PORTAL_HOST`
（`components/ui/menu/menu-context.ts`），上屏的树里没有任何 provider 会取这个名字——`app/_layout` 注册的是默认名，
`screens/workspace` 注册的是 `workspace-floating-panels:<server>:<workspace>`。所以判定"回退由 R1-05 带来"在代码上不成立，
对照包也只会得到"两边都能开"。真机三次（重装前 / 重装后 / 最终包）都能开，与此一致。

### 1.2 仍然修了判断条件（卡片要的那一处）

R1-05 用"宿主名等于下屏宿主"当 surface 标记，是巧合成立：上下屏**各自都有** floating-panel 宿主（F-04 之后上屏也有），
而且 `screens/workspace` 会把它改名为 `workspace-floating-panels:<server>:<workspace>`——所以同一个 workspace 树
在下屏里反而不满足这个条件，会被当成上屏。改动：

- `components/ui/floating-panel-portal.tsx`：新增 `useFloatingPanelLowerSurface()`，由
  `FloatingPanelPortalHostNameProvider` 的 `lowerSurface` 属性提供（只加一个 context，不新增嵌套层级）。
- `dual-screen/bottom-screen-providers.tsx`：下屏根传 `lowerSurface`。
- `components/ui/menu/menu-context.ts`：`bottomSurface = !isWeb && lowerSurface`，不再比对宿主名。
- 单测 `menu-bottom-surface.test.tsx`（5 条）：同一个 `MenuRoot` 在下屏（含改名后的宿主）是 sheet、在上屏
  （含 `workspace-floating-panels:…` 宿主）是弹出层。

真机回归：下屏"更多 → 文件 → ⋯"仍是下屏 sheet，上屏没有遮罩（`32-bottom-menu-sheet-bottom.png`、
`32-bottom-menu-sheet-top.png`）。

## 2. R2-01 关下屏再开后输入区位置复原

### 2.1 下移的来源（真机复现 + 日志，不是猜测）

`dual_screen_display_mode` 来回切在真机上走的是 `suspend`/`resume`（`BottomScreenHost.kt`，generation 不变），
**单靠这个切换不会复现**：不带下屏键盘的 3 次循环，输入区外框一直是 821→1060px（边框行），工具行完整。

真正的复现步骤（100% 稳定）：

1. 下屏输入区点一下，把下屏键盘叫起来（Gboard 覆盖下屏 261dp）。
2. 收起键盘（BACK）或关一次 Thor 面板（关面板会把键盘一起收掉）。

之后输入区外框上沿从 821px 变成 **893px**（+72px ≈ +31dp），下沿跑出屏幕、工具行被切掉一半，直到杀掉应用才恢复
（`evidence/diag/74-diag-after-cycle-bottom.png`、`76-replay-after-cycle-bottom.png` 是两次独立复现）。
和 round-2 报告的 822→890、下移约 29dp 是同一个现象（数值差别来自当时页面上的轨道栏内容不同）。

日志（临时插桩，已全部删除）给出的链条：

- 下屏 surface 468.3dp 高，下屏键盘 261.5dp → `shift = 261.46dp`。
- 上游 `updateComposerCapacity`：键盘收起后**保留**上一次的 `keyboardReserve`（上屏要的语义：对话不要涨进键盘将来
  占的位置），于是 `capacity = 468.3 − 261.5 − 5 = 201.8dp`。
- 输入区 slot 的上限 = `capacity × 60%`（紧凑布局）= **121dp**，而输入区组本身（轨道栏 40 + 输入框 152dp）是 192dp。
- slot 比内容矮 → 输入框溢出 slot、整体被推到 slot 下方并让屏幕底裁掉；`measuredHeight`/`capacity` 都还在旧值上，
  之后没有新的 layout 事件把它拉回来，所以只能重启应用。

和卡片假设不同的地方：**不是 surface 被重建后沿用旧 generation 的值**（重建反而没有这个问题——用 `wm density`
强制重建两次、generation 1→3→5，输入区都还在 821→1060px），而是**同一个窗口里键盘收起后沿用键盘期的容量**。

### 2.2 改了什么

1. `dual-screen/composer/keyboard-shift.tsx`：bottom inset 钳到 ≥ 0（负 inset 不存在，但旧窗口会报），并在
   surface generation 变化时无条件重写 `shift`/`layoutShift`/`bottomInset` 三个共享值（数值相同也重写，旧窗口写的
   东西不跨 surface 存活）。
2. `composer/dock/internal/capacity.ts`：
   - `keyboardGap` 钳到 ≥ 0；
   - `updateComposerCapacity` 的缓存带上 `generation`：generation 变了就不再继承上一个窗口的 viewport 高度和 reserve；
   - 新增 `retainKeyboardReserve`（默认 `true` = 上游行为），下屏传 `false`：reserve 跟着键盘走。
3. `keyboard/shift/internal/policy.ts`：`resolveKeyboardLift` 永不返回负值（往下的位移在物理上没有来源）。
4. `composer/dock/index.native.tsx` / `index.tsx`：`ComposerDock` 新增 `surfaceGeneration` 和 `retainKeyboardReserve`，
   透传到 `ComposerViewport` 的几何对象。
5. `dual-screen/composer/bottom-composer.tsx`：下屏传 `surfaceGeneration`、`retainKeyboardReserve={false}`、
   `capacityFraction={1}`（下屏输入区高度由自己决定，60% 折算只会在键盘高度变化时把 slot 压到输入区以下）。

单测（8 条新增）：同尺寸不同 inset 只用新值、负 inset 不能把输入区推下去、负 gap 不会变成向下位移、
重建后不继承 viewport/键盘 reserve、同一窗口内关键盘仍保留 reserve、下屏不保留。

### 2.3 真机验收

| 验收项                                      | 实测                                                                                                | 结论 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---- |
| 关、开下屏后输入区外框 822→1061px（±3）     | 外框边框行 **821 → 1059**（外沿 822→1060），3 次连续循环都一样（`30-bottom-reattached-bottom.png`） | 通过 |
| 工具行完整                                  | 加号 / 模型 / 麦克风 / 发送圆全部可见，单行占位"回复 hi"一行                                        | 通过 |
| 切到"更多"再拍一张，同样位置                | 821 → 1059（`30b-bottom-more-bottom.png`）                                                          | 通过 |
| 连续关、开 3 次，结果一致                   | 3 次都是 821 → 1059（且这 3 次之前特意先开、关了一次下屏键盘）                                      | 通过 |
| 复现步骤（开下屏键盘 → 收起）后不再下移     | 收起键盘后仍回到 821 → 1059                                                                         | 通过 |
| 强制重建 surface（`wm density 400` → 复原） | generation 1→3→5，输入区位置不变                                                                    | 通过 |

## 3. R2-02 里顺带补拍的 R1-12（卡片要求）

| 状态                  | 实测                                                                                 | 结论                         |
| --------------------- | ------------------------------------------------------------------------------------ | ---------------------------- |
| 终端直通打开（`20`）  | 键区按钮上沿 **y=743px**（≥ 734），输入框一行 52dp，键区 2×36dp + 6dp                | 通过                         |
| 终端直通关闭（`20b`） | 恢复普通输入区，外框 821→1060，工具行完整                                            | 通过                         |
| 终端直通 `echo thor`  | 下屏单行编辑器里敲 `echo` 回车，上屏终端执行并回显 `ECHO 处于打开状态。`（cmd 内建） | 通过（只发出 `echo` 一个词） |

## 4. 偏离卡片的地方和理由

1. **R2-02 没有为 `cd93f6b88` 编对照包**，理由见 1.1：判断条件在代码上不可能命中上屏，真机也复现不出回退。
2. **R2-01 的根因不是"surface 重建后沿用旧值"**，而是"同一窗口里键盘收起后沿用键盘期的容量"（2.1）。卡片要求的
   "generation 变化时重新取值"我照样做了（`2e77bf094`），但真正复现出来的那条链是 `a1dc5a0e8` + `690ea3265`。
3. **新增 `retainKeyboardReserve` / `capacityFraction=1` 两个上游开关**（类别 C）：都默认保持上游行为，只有下屏传值；
   没有它们，下屏在键盘收起后的容量就不可控。

## 5. 没做的 / 发现但没修

- **R2-02 的对照包**（见 4.1）。
- **收尾观察（不在本会话卡片范围，未修）**：
  - 关掉最后一个 Terminal 标签后，下屏输入区仍停在"终端键区 + 输入命令"状态，直到切换一次上屏标签才恢复
    （`diag/20b-after-wake-bottom.png`）。属于下屏 composer 目标的粘滞，不是本轮两张卡的问题。
  - 下屏页面有改动统计胶囊时，胶囊仍压在内容上（`30-bottom-reattached-bottom.png` 里"+461.1k -1.4k"压住列表尾部）——
    那是 R2-04（会话 S）的卡。
  - 下屏键盘会把下屏内容顶得很高（`diag/78-ime-open-bottom.png`）：键盘 261dp 占了下屏 56%，属于产品选择，未改。

## 6. 隐私处理

- 截图里用灰块盖掉的：上屏右上角的真实工作区标题、终端提示行里的仓库绝对路径、下屏"输入"页三条提醒的 Agent 标题和
  "项目 · 状态 · 相对时间"次文字（含机器名和真实项目名）。
- 造的数据：`.thor-tmp/ux-data/` 下重建了 `harbor-web`、`harbor-web-feature`（`feature/pier-hooks`）、`ledger-core`、
  `beacon-api` 四个 git 仓库（`ledger-core` 有 2 个改动文件），用来给下屏页面提供内容；不入库。
- 本目录不含 IP、网络配置、用户名、仓库以外的路径、环境变量值和设备序列号。

## 7. 设备设置

改了并已复原：`screen_off_timeout` 60000（临时 1800000）、`show_ime_with_hard_keyboard` 1（临时 0，为了让注入的文字
直接落进输入框）、`dual_screen_display_mode` 0（复现用 1）、`wm density`（临时 400，已 `reset`）。
输入法始终是原来的 Gboard；`adb reverse` 为空；设备上装着最终 release 包（sha256 `de29802b…`）。
