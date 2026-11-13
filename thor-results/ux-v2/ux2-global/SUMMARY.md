# UX-v2 会话 1：`ux2-global`（T-01 … T-05）

分支 `ux2-global`，基线 `origin/ux-v2`（`3ee1b88e1`）。五个提交，一张卡一个：

| 提交        | 卡   |
| ----------- | ---- |
| `6e7de999e` | T-01 |
| `83027f1c9` | T-02 |
| `0e5f7c11e` | T-03 |
| `0be2fed45` | T-04 |
| `ac328eed2` | T-05 |

没有编包、没有碰设备、没有动 daemon。下面所有"通过"都有本机命令输出为证；所有界面尺寸/位置的验收都要靠真机截图，见第 3 节。

## 1. 各卡做了什么

### T-01 下屏界面常量（A）

新建 `packages/app/src/dual-screen/shared/thor-ui.ts`：

- `THOR_BOTTOM`：卡片表格里的 14 个常量（`as const`）。
- `thorBottomType = { primary: "lg", secondary: "base", label: "sm" }`，键名就是 `theme.fontSize` 的键。

单测 `thor-ui.test.ts`：断言 14 个数值、三条派生关系（标签栏 = 分段 + 8、操作条 = 按钮 + 16、轨道栏 = 胶囊 32 + 8），以及字号角色的键在 `FONT_SIZE` 里真实存在、主/次比上游大一级。没有改 `theme.ts`，没有新增颜色。

### T-02 下屏骨架（B，含两处上游加法改动）

- **标签栏** `console/console-tabbar.tsx`：容器高 `THOR_BOTTOM.tabBarHeight`（52dp，1px 下边线画在盒子内，所以边线正好落在 52dp = 120px）；左右 `gutter`。"+" 传 `round`，仍是 44dp 的 `ToolbarButton`。分段 44dp：`SegmentedControl` 只有 `sm`/`md` 两档、`md` 的分段是 40dp，所以把容器高设成 44 并 `alignItems: "stretch"` 把分段撑到 44，**没有**改上游控件的字号或内边距。
- **计数徽标**：`ConsoleTabBar` 新增 `alertTone`，由 `consoleAlertTone(reminders)` 判定（`reminders-model.ts` 新增的纯函数）—— 有 `needs_input`/`failed` 才 `warning`，只有"待查看"时 `muted`。
- **统一页头** `console/console-page-header.tsx`（新）：高 `pageHeaderHeight` 48dp + 1px 下边线，44dp 返回键（`ArrowLeft`、`iconSize.lg`、`foregroundMuted`），标题 `fontSize.lg`/`medium`/`foreground` 一行省略，可选 `trailing` 插槽。`tabs/more-tab.tsx` 的 `MorePage` 改用它（原来的 43dp、无分隔线页头删掉）。
- **轨道栏按需** `composer/track-rail.ts`（新，`useTrackRail`）：没有胶囊时高度 0，有胶囊时 `THOR_BOTTOM.trackRailHeightFilled`（40dp）。有没有胶囊**由渲染结果报告**，不是猜的：`ComposerTrackBar` 的胶囊行 `onLayout` 测到高度，0 就收起。

  上游为此加了两处**可选**回调（加法改动，都带 `THOR(ux-v2)` 注释，不传就是上游行为）：
  - `composer/tracks.tsx`：`ComposerTrackBar.onContentLayout?`
  - `panels/agent-tracks.tsx`：`AgentTracks.onTrackContentLayout?`（转发给上面那个）

### T-03 输入区稳定（B + C：`composer/input/input.tsx`）

- **占位一行**：`composer/reply-placeholder.ts`（新）里的 `truncateReplyTitle`，在 `bottom-composer.tsx` 传 `placeholder` 处截断：agent 标题前 24 个字符，超出加 `…`，按码点计数（不切代理对）。上游 `TextInput` 一行没动。
- **四种状态同高**：动手前先量了 `origin/ux-map` 的截图——截图 01（agent 态）外框 912→1080px = 72.8dp，截图 03（无收件人）806→1080px ≈ 103dp，差的正好是 `MIN_INPUT_HEIGHT`（30dp）。根因在上游：原生多行输入框空内容时文字行在可收缩的 `textInputScrollWrapper` 里测得 0 高，于是 agent 态只剩 上 12 + 工具行 44 + 下 4；只读态的文字有 `minHeight` 撑着，所以两者差 30dp。修法：给 `textInputScrollWrapper` 补 `minHeight: MIN_INPUT_HEIGHT`（`composer/input/input.tsx`，卡片点名允许改的那个文件，标 `THOR(ux-v2)`）。四种状态现在走同一套结构，高度一致。
- **无收件人**：`EmptyDock` 不再传空字符串，而是把 `t("composer.bottom.noTarget")` 作为只读面的文字（`foregroundMuted`、无斜体、不降透明度），结构/高度与 agent 态一致，发送圆仍 `opacity[50]` 禁用。新键 `composer.bottom.noTarget` 在 9 个语言资源里都补了（`en` `No reply target`、`zh-CN` `没有回复对象`，其余 7 种按语言翻译；`i18n/resources.test.ts` 要求各语言键同步）。

### T-04 手柄焦点光标（B，含一处上游加法改动）

新目录 `packages/app/src/dual-screen/focus/`：

- `focus-geometry.ts`：方向选择的纯几何——候选中心必须在按键那一侧，代价 = 主方向距离 + 2 × 侧向偏移，取最小，平手取先注册的。
- `focus-store.ts`：单例光标（`thorFocus`）。注册/注销、按方向移动、A 激活、触摸隐藏（记住位置）、页面切换后落到新页面首个焦点、`enterTrap`（卡片独占）、跨带跳转（内容最上面 ↑ → 标签栏当前分段；标签栏 ↓ → 页面首个焦点或卡片）。"应当显示"和"已经测到矩形"分开记，元素装好量到尺寸后才画环。
- `thor-focus-scope.tsx`：`ThorFocusScope`（`root` / `group="tabbar"|"content"` / `trap` / `initialFocusId`）、`useThorFocusable`（拿 ref + onLayout + focused）、`useThorFocusRegistration`（不带 view 的注册，给上游自己画子元素的宿主用）、`ThorFocusRing`。
- **焦点环**：画在 root scope 顶层的覆盖层里，按元素实测坐标定位（`measureInWindow`，下屏窗口坐标即 surface 坐标）；2dp `foreground` 描边、距元素 2dp、圆角 = 元素圆角 + 4；元素的 `interactionHighlight` 也画在同一层（见第 4 节）。父级 `overflow: hidden` 切不到它。首次出现淡入 80ms，`useReducedMotion()` 为真时不淡入。移动本身不做动画。
- **按键表** `keys/key-table.ts`：`ThorKeyContext` 增加 `focusVisible`；空闲下屏且键盘没弹起时十字键返回 `{kind:"focus-move",direction}`，A 在有焦点时返回 `{kind:"focus-activate"}`（没有焦点仍是 `none`）。键盘弹起 / 卡片 / 弹层 / 终端直通（开）四条路径一个字没改，原有 64 种上下文组合的断言仍通过。
- 接线：`keys/apply-intent.ts`（两个新 intent → 两个新 handler）、`keys/thor-key-host.tsx`（调 `thorFocus.move/activate`，读 `focusVisible`）。
- 示范接入（卡片只要求这两处）：`console/console-tabbar.tsx` 的 5 个分段（`←`/`→` 移动即切标签，`onFocus` 触发切换）、`console/home-reminder-row.tsx` 的提醒行（A 打开）。`console/console-shell.tsx` 把下屏包成 root scope + `tabbar` 带 + `content` 带，并声明输入页首个焦点 = 第一条提醒；触摸隐藏挂在 root scope 的 `onStartShouldSetResponderCapture`（capture 阶段，不抢触摸）。
- 上游加法改动：`components/ui/segmented-control.tsx` 增加可选 `onSegmentRect`（标 `THOR(ux-v2)`），让分段把自己的真实矩形报出来；不传等于上游行为。

### T-05 键位徽标（B）

新建 `shared/key-hint.tsx`：18dp 圆、1.5dp 描边、中间一个字母（`fontSize.sm` + `fontWeight.medium`），`tone: "default" | "onAccent"`（`foregroundMuted` / `accentForeground`），直接放进 `Button` 的 `leftIcon`（它接受 `ReactElement`）。F-02、S-07 的按钮直接用即可。

## 2. 验证

每张卡提交时 lefthook 的 pre-commit 都跑了 `oxlint` + `oxfmt --check` + 全仓 `npm run typecheck`（`tsgo --noEmit`，全部 workspace），全绿——见每个提交的输出。

改动文件的单测（`npx vitest run <file> --bail=1`）：

| 测试文件                                           | 结果      |
| -------------------------------------------------- | --------- |
| `dual-screen/shared/thor-ui.test.ts`               | 3 passed  |
| `dual-screen/shared/key-hint.test.tsx`             | 3 passed  |
| `dual-screen/composer/track-rail.test.ts`          | 4 passed  |
| `dual-screen/composer/reply-placeholder.test.ts`   | 4 passed  |
| `dual-screen/console/console-page-header.test.tsx` | 4 passed  |
| `dual-screen/console/reminders-model.test.ts`      | 14 passed |
| `dual-screen/focus/focus-geometry.test.ts`         | 7 passed  |
| `dual-screen/focus/focus-store.test.ts`            | 12 passed |
| `dual-screen/focus/thor-focus-scope.test.tsx`      | 5 passed  |
| `i18n/resources.test.ts`                           | 40 passed |

回归（改到它们的地方）：`npx vitest run src/dual-screen/` → **60 files / 460 tests passed**；`src/composer/` 的相关单测（`draft/workspace-tab`、`input/state`、`input/toolbar-rails`、`agent-controls/control`）→ 51 passed。`src/composer/**/*.browser.test.tsx` 没跑（本机没有 Playwright 浏览器，是既有环境限制，不是本次改动引起）。

`git diff --check` 每次提交前都干净。

## 3. 只能靠真机截图确认的验收项

T-01、"没有截图变化"——需要确认标签栏以外没有任何像素变化。

T-02：

- 截图 01 标签栏下边线 y≈120px（原来 130px）。
- 截图 01 第三条提醒下沿到输入框上沿的空带 ≤ 12dp。
- 截图 06 页头下边线 y≈231px、有 1px 线、返回箭头与"文件"同水平线。
- 有改动统计胶囊时胶囊与列表不重叠、列表最后一行在胶囊上方干净截断。

T-03：

- 截图 01、14 占位只有一行。
- 截图 03（上屏聚焦 Diff）与 01 的输入框外框上沿同 y（差 ≤ 3px）。
- 截图 03 输入框里出现"没有回复对象"。

T-04（新编号 25a/25b/25c）：环的粗细（约 5px）、位置、↑ 进分段、→ 两次切到"状态"、触摸后消失、A 打开提醒。

T-05：F-02、S-07 截图里按钮文字左边的圆形字母；主操作按钮上是白色（这两张卡不在本分支，只能等合并后拍）。

## 4. 偏离卡片的地方和理由

1. **T-02 动了两处上游（卡是 B 类）**：`composer/tracks.tsx` 与 `panels/agent-tracks.tsx` 各加一个可选回调。轨道栏是绝对定位的浮层，主机看不到里面的胶囊行，"由渲染结果报告"只能从里面报出来；两处改动都是加法、默认不生效。
2. **T-02 标签栏用显式高度而不是 `paddingVertical: spacing[1]`**：卡片要"总高 52（含 1px 下边线）"，把边框算进 52 才能让边线落在 120px；用上下各 4 的内边距会变成 53dp（122px，仍在 ±3px 内，但不如直接对）。分段 44 靠撑高容器实现（控件没有 44 档），没动字号和内边距。
3. **T-02 "+" 的 ink 距右边**：按卡片保留了标签栏 12dp 的左右内边距，圆按钮的 + 在 44dp 命中区里居中，所以字形 ink 距屏幕右边 24dp 而不是 12dp。若卡片原意是"字形距边 12dp"，需要把按钮右移出内边距，验收里没有这一项，没做。
4. **T-03 的绝对高度是 ~102dp，不是卡片写的 ~90dp**：卡片的算式（上 12 + 文字 30 + 工具行 44 + 下 4）漏了文字行与工具行之间 `gap: spacing[3]`（12dp）。上游 compact composer 的自然高度就是 102dp，四种状态现在都是这个高度（截图 03 的无收件人态本来就是这个值）。验收只要求 03 与 01 同高，这一点成立；如果设计上真要 90dp，需要改上游的 gap 或字号，本卡没做。
5. **T-03 改了 `composer/input/input.tsx`**（C 类）：卡片允许"必要时"。只加了一行 `minHeight`，没有改上游的输入行为。
6. **T-04 焦点环的元素底色画在覆盖层里**，不是给元素本身加样式：效果一样（`interactionHighlight` 是半透明叠加），但不必让每个接入的组件自己会画；`useThorFocusable` 仍返回 `focused` 供需要的组件使用。
7. **T-04 的 `scrollIntoView` 只留了钩子，没有页面在用**：卡片把它列进移动规则，但输入页的 3 条提醒永远完整可见，真正需要滚动的是上游列表（文件树、Git、历史），那些是 S-12 的接入范围。接入页面时把 `scrollIntoView` 传进来即可，`focus-store` 已经会在焦点落到该元素时调用。
8. **T-04 卡片在场时十字键仍返回 `none`**：卡片/弹层/审批态"按键行为一律不变"是卡片的硬要求，所以 `approvalVisible` 时十字键不会移动焦点。trap 能力（`enterTrap` + `trapId` 过滤 + 跨带跳转在 trap 内关闭）已经做好并有单测，等 F-02/F-03（问答/审批卡）和 S-12 决定卡内移动时把这条路径打开。
9. **T-04 页面首个焦点**：只有输入页用 `initialFocusId` 显式声明（第一条提醒），其余页面回退到"该带第一个注册的元素"——那些页面的焦点接入本来就在 S-12。
10. **T-05 的间距是 `Button` 自带的 8dp**，卡片写 6dp：`Button` 的 gap 没有参数，要 6dp 得改上游。差 2dp，验收不看间距，没改。
11. **测试替身有扩充**：`packages/app/test-stubs/react-native-unistyles.ts` 的测试主题补了 `fontSize.lg/xl/2xl`、`iconSize.lg`、`colors.interactionHighlight`。原来只有 `sm/base/xs`，而"下屏升一级"要 `lg`，缺了会静默变成 `undefined`。只是加法，不影响已有断言。
12. **`useThorFocusable` 在 scope 之外注册为空操作**（不抛错）：`ConsoleTabBar` 在既有测试里被单独渲染过，抛错会连坐；真正的接入点都在 `ConsoleShell` 的 scope 里。

## 5. 需要别人决定的事

- 第 4 节第 4 条：输入区外框是 102dp（上游自然高度）还是卡片写的 90dp。如果是 90dp，需要一张卡去改上游的文字行/间距。
- 第 4 节第 2 条：标签栏"总高 52 含 1px 边线"和"上下内边距 spacing[1]"在 44dp 分段下不能同时严格成立（差 1dp），现在选的是前者。
- 第 4 节第 8 条：问答卡/审批卡在场时，十字键要不要移动卡片内的焦点（会改 `approvalIntent`，属于 F-02/F-03 + S-12 的决定）。
