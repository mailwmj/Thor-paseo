# UX-v2 实施卡片

> 配套 [`README.md`](README.md)。每张卡自带需要的尺寸、token、状态、文案和验收，实现者不看 README 也能做。
> 分支：`ux-v2`（从 `thor-v0.2.0` 拉出）。代码位置以 `thor-v0.2.0` 为准，行号可能有几行出入。

## 0. 通用约定

**尺寸换算**：两块屏都是 369dpi，**1dp = 2.30625px**。下屏 537.6×468.3dp（1240×1080px），上屏应用区 832.5×444.4dp（1920×1025px）。验收里的 px 都按这个换算，误差允许 ±3px。

**类别**（决定合并上游的成本）：

- **A · 常量/主题**：只改 Thor 常量或 token 用法，几乎不增加同步成本。
- **B · Thor 组件**：只改 `packages/app/src/dual-screen/` 下的文件。
- **C · 上游文件**：要改 `dual-screen/` 以外的文件。改动尽量小，加 `// THOR(ux-v2): …` 注释，只在双屏下生效（用 `useIsThorDualActive()` 或已有的 `isBottomSurface` 判断），单屏和桌面的样子不能变。

**Thor 常量**（卡 T-01 建立，之后所有卡都从这里取，不在组件里写死数字）：

| 名称                    | 值  | 名称                 | 值  |
| ----------------------- | --- | -------------------- | --- |
| `tabBarHeight`          | 52  | `actionBarHeight`    | 64  |
| `tabSegmentHeight`      | 44  | `actionButtonHeight` | 48  |
| `pageHeaderHeight`      | 48  | `minTarget`          | 48  |
| `rowHeight`             | 56  | `focusRingWidth`     | 2   |
| `rowHeightTwoLine`      | 64  | `focusRingOffset`    | 2   |
| `tileHeight`            | 64  | `gutter`             | 12  |
| `trackRailHeightFilled` | 40  | `statusDiscSize`     | 28  |

**下屏升一级**：Thor 自有的下屏组件，主文字 `theme.fontSize.lg`，次文字 `theme.fontSize.base`，分组标题和计数 `theme.fontSize.sm` + `fontWeight.medium`；图标 `iconSize.lg`(20) 做行首、`iconSize.md`(16) 做行尾。不新增字号 token。（第一轮验收后已收回，现行规则见 [review-round1.md](review-round1.md) §2 和卡 R1-08。）

**颜色**：只用 `theme.colors` 里已有的 token（见每张卡）。描边只给焦点环；行、入口块、卡片不加 `borderWidth`。错误文字用 `statusDanger`。

**验收截图**：每批做完，家里按 ux-map 的同一编号和同一状态重拍上下屏成对截图（`<编号>-<页面>-<状态>-top/bottom.png`），新增状态用卡里写的编号。每张卡的验收项都能只看截图判断。

**每张卡都要跑**：`npm run typecheck`、`npm run lint -- <改过的文件>`、改过的那个测试文件 `npx vitest run <file> --bail=1`；不跑全量测试。

## 批次 1 · 全局（先做，后面的卡都依赖）

### T-01 Thor 界面常量

- 类别：A
- 依赖：无
- 做什么：新建 `packages/app/src/dual-screen/shared/thor-ui.ts`，导出 `THOR_BOTTOM`（第 0 节表格里的全部常量，`as const`）和一个 `thorBottomType` 说明对象：`{ primary: "lg", secondary: "base", label: "sm" }`（键名对应 `theme.fontSize` 的键，组件里写 `theme.fontSize[thorBottomType.primary]`）。加一个单测断言常量值，防止被随手改。
- 不做：不改 `styles/theme.ts`，不新增颜色。
- 验收：文件存在；测试通过；没有截图变化。

### T-02 下屏骨架：标签栏、页头、轨道栏

- 类别：B
- 依赖：T-01
- 界面：所有下屏页面（截图 01、05、06、07、14）
- 做什么：
  1. **标签栏**（`dual-screen/console/console-tabbar.tsx`）：总高 `tabBarHeight` 52dp，含 1px `border` 下边线；上下内边距 `spacing[1]`，左右 `gutter`；`SegmentedControl` 分段高 44dp（用控件已有的尺寸档，没有 44 档就用最接近的档再用容器高度约束，不要改上游控件的字号或内边距）；"+"是 44dp 圆形 `ToolbarButton`，ink 距右边 12dp。底色保持 `surface1`。
  2. **"输入"计数徽标**：有 `needs_input` 或 `failed` 的提醒时用 `StatusBadge` 的 `warning` 变体，否则 `muted`。数字和现在一样是总数。
  3. **统一页头**：新建 `dual-screen/console/console-page-header.tsx`：高 `pageHeaderHeight` 48dp（含 1px `border` 下边线），左边 44dp 返回键（`ArrowLeft`，`iconSize.lg`，`foregroundMuted`），标题 `fontSize.lg` + `fontWeight.medium` + `foreground` 一行省略，右边一个可选的 `trailing` 插槽（最多一个 44dp 按钮或一个胶囊）。替换 `tabs/more-tab.tsx` 里 `MorePage` 的页头（约 155、312 行）。对话页的页头由卡 S-08 改，这张卡不碰。
  4. **轨道栏按需**（`dual-screen/composer/bottom-composer.tsx` 约 340 行 `trackRail`）：没有胶囊（改动统计、子 agent 轨道）时高度 0；有胶囊时高 `trackRailHeightFilled` 40dp（胶囊 32 + 上下 4）。判断"有没有胶囊"要用渲染结果，不要猜：让轨道内容报告自己是否为空（例如 `onLayout` 测到高度 0 就收起）。
- 验收：
  - 截图 01：标签栏下边线在 y≈120px（原来 130px）；第三条提醒下沿和输入框上边线之间没有空带（≤ 12dp 的正常间距，原来约 112px 空白）。
  - 截图 06：页头下边线在 y≈231px（120 + 111），有一条 1px 线；返回箭头和"文件"同一水平线。
  - 有改动统计胶囊时（照片里的"+421k −1k"），胶囊和列表不重叠，列表最后一行在胶囊上方被干净截断。

### T-03 输入区稳定：同高、占位一行、无收件人占位

- 类别：B（必要时 C：`composer/input/input.tsx`）
- 依赖：T-02
- 界面：下屏输入区（截图 01、03、09、14、照片）
- 做什么：
  1. **占位文字一行**：下屏占位改为 `回复 ` + agent 标题前 24 个字符 + `…`（标题不超过 24 个字符就不加省略号）。在 Thor 生成占位文字的地方截断（搜 `composer.bottom` 的 i18n 键和传 `placeholder` 的位置），不要改上游 `TextInput` 的行为。
  2. **四种收件人状态同高**：agent、草稿、无收件人、发送中，输入区外框高度都等于上游 compact composer 的自然高度（约 90dp：上 12 + 文字 30 + 工具行 44 + 下 4），相互差 ≤ 1dp。无收件人时（`EmptyDock`，`bottom-composer.tsx` 约 203 行）现在是约 102dp 的虚线框，改成和 agent 态同样的结构与高度，保持只读。
  3. **无收件人占位文字**：`没有回复对象`（新 i18n 键 `composer.bottom.noTarget`，中英各一条，英文 `No reply target`）。颜色 `foregroundMuted`，不加斜体、不降透明度。发送圆保持禁用（`opacity[50]`）。
- 不做：不收起工具行（那是待确认卡 R-01）。终端 editor 不在这张卡里。
- 验收：
  - 截图 01、14：占位文字只有一行，"DeepSeek …"工具行上面没有被压住的半行字。
  - 截图 03（上屏聚焦 Diff）与截图 01（上屏聚焦 agent）对比：输入框外框上沿在同一 y（差 ≤ 3px）。
  - 截图 03：输入框里有"没有回复对象"。

### T-04 手柄焦点光标

- 类别：B（`dual-screen/keys/` + 新目录 `dual-screen/focus/`）
- 依赖：T-01
- 背景：P2-UX §4 定了"十字键在下屏的入口和列表之间移动"。现在空闲时十字键交给系统（`keys/key-table.ts` 约 168 行 `freeScreenIntent` 对十字键返回 `null`），系统焦点在 RN 视图上没有可见样式。做一个 Thor 自己的焦点光标。
- 做什么：
  1. **注册**：`ThorFocusScope`（包住下屏内容区）+ `useThorFocusable({ id, onActivate, radius })`，返回一个 ref/`onLayout` 和 `focused` 布尔值。元素布局用相对下屏 surface 的坐标（`measureInWindow` 或在 scope 里累计）。
  2. **按键**：在 `key-table.ts` 里，下屏空闲、键盘没弹起、终端直通关着时，十字键返回新的 `focus-move` 意图（上/下/左/右），A 在有焦点元素时返回 `focus-activate`。其余状态的按键行为一律不变（按键表见 ux-map README 第 4 节）。B 不变。
  3. **移动规则**：取方向上的候选（候选中心在当前元素中心的该方向一侧），按"主方向距离 + 2 × 侧向偏移"取最小。到了内容区最上面再按 ↑，焦点进标签栏的当前分段；在标签栏里 ← → **直接切标签**（焦点跟着走），↓ 回到新标签内容的第一个焦点元素。焦点元素在 `ScrollView` 里时滚到可见，上下各留 16dp。
  4. **出现和消失**：第一次按十字键时出现在当前页的"首个焦点"（由页面声明 `initialFocusId`）；任何触摸开始时隐藏（记住位置），再按十字键从记住的位置继续；切页面时重置到新页面的首个焦点。
  5. **焦点环**：`ThorFocusRing`，绝对定位在元素外面：`borderWidth = focusRingWidth`(2)，颜色 `theme.colors.foreground`，与元素间隔 `focusRingOffset`(2)，圆角 = 元素圆角 + 4；元素本身叠 `interactionHighlight`。不做移动动画；第一次出现淡入 80ms；系统"移除动画"开着时不淡入。焦点环不能被父元素的 `overflow: hidden` 切掉（画在 scope 顶层的覆盖层里，按元素坐标定位）。
  6. **卡片焦点范围**：`ThorFocusScope` 支持嵌套和"独占"（`trap`）。问答卡、审批卡、提交确认在场时，焦点只在卡片内移动。
- 这张卡只接两处做示范：标签栏分段、输入页的提醒行。其余页面由 S-12 接入。
- 验收（新截图编号 25）：
  - `25a-focus-reminder-bottom.png`：输入页按一次 ↓，第一条提醒外面有一圈约 5px 的深色环（浅色主题）。
  - `25b-focus-tabbar-bottom.png`：再按 ↑，环在"输入"分段上；按 → 两次，截图显示"状态"标签内容，环在"状态"分段上。
  - `25c-focus-touch-bottom.png`：手指点一下空白处，环消失。
  - 按 A 打开焦点所在的提醒（对话页出现）。

### T-05 键位徽标 `KeyHint`

- 类别：B
- 依赖：T-01
- 做什么：新建 `dual-screen/shared/key-hint.tsx`：直径 18dp 的圆，1.5dp 描边，中间一个字母（`fontSize.sm`、`fontWeight.medium`），参数 `letter: "A" | "B" | "X" | "Y"` 和 `tone: "default" | "onAccent"`。`default` 用 `foregroundMuted` 描边和字；`onAccent` 用 `accentForeground`。放在按钮文字左边，间距 6dp（用 `Button` 的 `leftIcon`）。不用手柄键的物理颜色（A 是红色，放在"允许"上会被读成危险）。
- 验收：在 F-02、S-07 的截图里看到按钮文字左边的圆形字母，主操作按钮上是白色。

### T-06 中文文案补齐

- 类别：C（只改 `packages/app/src/i18n/resources/` 的资源文件和 Thor 的新键）
- 依赖：无
- 做什么：给下列界面上出现的英文补中文翻译。先在 `i18n/resources/` 里找到对应的键；上游已有中文的不要改；只补缺的。

| 截图 | 现在                               | 中文                                                                                                            |
| ---- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 11   | No active schedules                | 暂无计划                                                                                                        |
| 11   | Schedules run agents on a cadence. | （删除这句，见 S-10）                                                                                           |
| 11   | New schedule                       | 新建计划                                                                                                        |
| 05   | Hosts                              | 主机                                                                                                            |
| 04   | Balance / Granted                  | 余额 / 赠送额度                                                                                                 |
| 17   | Thinking                           | 思考                                                                                                            |
| 20   | Prompt（终端 editor 占位）         | 输入命令                                                                                                        |
| 10   | just now / 15m ago / 20m ago       | 刚刚 / 15 分钟前 / 20 分钟前（相对时间的格式化函数要走 i18n；如果上游用的是第三方库，按库的 locale 机制切中文） |
| 07   | Commit / Push / Pull               | 提交 / 推送 / 拉取                                                                                              |

- 不做：provider 名、模型名、"Git"不翻译。
- 验收：重拍截图 04、05、07、10、11、17、20，界面上（不含 agent 内容、文件名、provider/模型名）没有英文界面词。

## 批次 2 · 功能问题（P0）

### F-01 草稿态输入框完整可见

- 类别：B
- 依赖：无（可以先于批次 1 做）
- 界面：下屏"+"或 Start 之后（截图 13）
- 根因：下屏把 `openImportSheet` 传成空函数 `noop`（`dual-screen/composer/bottom-composer.tsx` 约 262 行），`composer/draft/workspace-tab.tsx` 的 `resolveImportPillPress` 看到有函数就渲染"导入会话"胶囊，多占一行，把输入框推出屏幕；而且这个胶囊点了没有反应。
- 做什么：下屏传 `undefined`，胶囊不渲染。"导入会话"的新位置在上屏草稿标签（卡 U-04），这张卡不做。
- 验收：重拍截图 13：下屏输入框完整可见，模型行和发送圆都在屏幕内；输入框下沿距屏幕底边 ≤ 12dp；没有"导入会话"胶囊。

### F-02 问答卡：问题和选项完整显示

- 类别：B + C（`agent-stream/permission-request-card.tsx` 的 `takeover` 布局，已有 `THOR(approval-takeover)` 标记）
- 依赖：T-05（键位徽标）；焦点接入在 S-12
- 界面：下屏对话页的问答卡（截图 16）
- 根因：`approval-takeover-card.tsx` 把卡片限制在对话页高度的 60%（`APPROVAL_CARD_MAX_HEIGHT_RATIO`），再减 121dp 固定部分（`QUESTION_CARD_CHROME_HEIGHT`），正文和选项只剩约 47dp。
- 做什么：
  1. 问答卡或审批卡在场时，卡片占满对话页页头以下、输入区以上的全部高度（`flex: 1`）；消息列表让位（不渲染或高度 0），卡片消失后恢复并滚到底。删掉 60% 上限和 121 的估算常量，以及依赖它们的测试断言，改成断言"卡片占满页面"。
  2. 卡片结构，自上而下：
     - **分页行**（只有多个问题时）：问题胶囊（现有组件），右侧"1/2"队列徽标（现有 `StatusBadge warning`）。高 48dp，左右 `gutter`。
     - **可滚动正文**（`flex: 1`）：问题正文 `fontSize.content`、`foreground`，完整显示不截断；下面是选项行：每行最小 48dp，左边 20dp 单选圈，选项名 `fontSize.lg`，说明 `fontSize.base` `foregroundMuted` 多行；行与行之间 4dp；最后是"其他…"输入行（现有）。
     - **操作条**（固定在底部）：高 `actionBarHeight` 64dp，上边 1px `border`，左右 `gutter`，两个按钮各占一半、间距 8dp、高 48dp：左"Ⓑ 关闭"（`secondary`），右"Ⓐ 下一步"或最后一题"Ⓐ 提交"（`default`，即 `accent` 填充；没选选项时按 `opacity[50]` 禁用）。键位徽标用 T-05。
  3. 删掉卡片里重复的标题行（"ledger-core · Before you change…"），页头已经有 agent 名；"1/2"挪到分页行。只有一个问题、没有分页行时，"1/2"放在操作条左按钮的左侧。
  4. 卡片底色 `surface0`（和页面一致），不加描边；进场从下方上滑 12dp + 淡入 180ms `ease-out`。
- 验收（重拍 16，新增 `16b-question-card-scrolled-bottom.png`）：
  - 问题正文完整可读，下面至少露出前两个选项行。
  - 卡片上方没有重复的 agent 标题；操作条贴在输入区上方，按钮文字前有 Ⓑ / Ⓐ。
  - 选中一个选项后"下一步"变成不透明的绿色。
  - 16b：正文滚到底能看到"其他…"。

### F-03 审批卡套用同一框架

- 类别：B + C（同 F-02）
- 依赖：F-02
- 界面：下屏对话页的工具权限卡（ux-map 没截到）
- 做什么：权限请求（非问答）用 F-02 的同一框架：
  - 正文：工具名（`fontSize.lg` `medium`，例如"运行命令"），下面是参数预览：等宽字体 `fontSize.code`，`surface2` 底，圆角 `lg`，内边距 12，最多 8 行，超出在框内滚动。
  - 操作条：provider 给几个选项就几个按钮，按 provider 的顺序排；"拒绝"类在最左、带 Ⓑ、`secondary`；第一个"允许"类在最右、带 Ⓐ、`default`；其他选项 `secondary`、无徽标。3 个以上按钮时操作条改为两行（每行最多 2 个），高度按内容增长，不截断文字。
- 验收：家里造一个"每次询问"的权限请求（如果当前 provider 做不到，用组件测试截图代替，并在报告里写明），截 `26-approval-card-bottom.png`：命令预览可读；Ⓑ 拒绝在左、Ⓐ 允许在右且为绿色。

### F-04 上下文浮层画在下屏

- 类别：C（`components/ui/tooltip.tsx`）
- 依赖：无
- 界面：下屏输入区的上下文圈（截图 18）
- 根因：`Tooltip` 在原生上用 RN `Modal`（约 565 行）；下屏打开的 `Modal` 会画在 Activity 所在的上屏（见 `dual-screen/overlays/surface-compact.ts` 文件头注释）。
- 做什么：在下屏（`isBottomSurface`，或从下屏 provider 读到的同等信号）上，`Tooltip` 不用 `Modal`，改用下屏的 Portal 宿主 `BOTTOM_PORTAL_HOST`（`dual-screen/bottom-screen-providers.tsx`；`components/ui/hover-card.tsx` 约 330 行已经这么做，照着写）。浮层锚在触发点正上方，离触发点 8dp，最宽 280dp，超出屏幕左右边时平移到距边 12dp。上屏和单屏行为不变。
- 验收：重拍截图 18：浮层（上下文窗口 / 已使用 / tokens / 会话费用）出现在**下屏**输入区上方；上屏截图里没有浮层。

### F-05 附件"+"要么有反应，要么不出现

- 类别：B（可能 C）
- 依赖：无
- 界面：下屏输入区最左的"+"（截图 19）
- 做什么：
  1. 先查清点"+"后发生了什么（菜单是否走了 `Modal` 被画到上屏又被遮住、是否被 `runWithPickerFocus` 拦下）。把结论写进报告。
  2. 目标：附件菜单出现在**下屏**，样式和截图 17 的模型选择一样（从下屏底部升起的 sheet，按内容收高），选项沿用上游。选了系统选择器（相册、文件）时，系统界面出现在哪块屏都可以接受。
  3. 半天内做不到第 2 步：在下屏隐藏"+"（工具行其余控件左移，首个控件的 ink 仍对齐文字列左沿），并在报告里写明原因。
- 验收：重拍截图 19：要么下屏出现附件 sheet，要么"+"不存在。不允许出现"点了没反应"。

### F-06 历史页两行布局

- 类别：C（`components/agent-list.tsx`，`screens/sessions-screen.tsx`）
- 依赖：T-06（相对时间中文）
- 界面：更多 → 历史（截图 10、23-bottom）
- 根因：`agent-list.tsx` 的元信息列是固定宽 132 / 72 / 120dp（约 671–684 行），537dp 放不下。
- 做什么：给列表加一个布局参数（例如 `layout="stacked"`），只有下屏的历史页传它：每行 64dp，两行：第一行会话标题（`fontSize.lg`，一行省略），第二行"项目 · 分支 · 相对时间"（`fontSize.base`，`foregroundMuted`，一行省略）。只连了一个 host 时不显示 host；多个 host 时 host 放在第二行最前。分组标题（今天、昨天）和搜索框不变。上屏和单屏不传这个参数，样子不变。
- 验收：重拍截图 10：每行两行字，时间完整（例如"15 分钟前"），右侧没有被切掉的字。

## 批次 3 · 下屏逐屏

### S-01 输入页：提醒行

- 类别：B（`dual-screen/console/home-reminder-row.tsx`、`console-shell.tsx`、`reminders-model.ts`）
- 依赖：T-02、T-06
- 界面：下屏"输入"（截图 01）
- 做什么：
  1. **行**：高 `rowHeightTwoLine` 64dp，左右内边距 12，圆角 `lg`，**无描边**，底色透明，按下 `interactionHighlight`；行与行之间 4dp；列表左右 `gutter`、上 8。
  2. **左：状态圆**：直径 `statusDiscSize` 28dp，底色是状态的 tint，中间 18dp 图标是状态色：
     - 提问 `MessageCircleQuestion` / 审批 `ShieldQuestion`：`statusWarning` + `statusWarningTint`
     - 失败 `CircleAlert`：`statusDanger` + `statusDangerTint`
     - 完成待查看 `CircleCheck`：`statusSuccess` + `statusSuccessTint`
  3. **中**：第一行 agent 标题（`fontSize.lg`，`foreground`，一行省略）；第二行"项目 · 状态词 · 相对时间"（`fontSize.base`，一行省略；状态词用状态色，其余 `foregroundMuted`）。状态词：提问"等你回答"、审批"等你审批"、失败"失败"、完成沿用现有"待查看"。新键放 `console.reminder.*`。相对时间用状态最后一次变化的时间。
  4. **右**：`ChevronRight`，`iconSize.md`，`foregroundMuted`。
  5. **排序**：提问和审批 > 失败 > 完成待查看；同类按时间倒序。
  6. **多于 3 条**：第 4 行起不显示，改成一行 48dp 的"还有 N 条"（`fontSize.base`，`foregroundMuted`，左对齐到标题文字），点击切到"状态"标签。替换现在的"+2"胶囊。
- 验收（重拍 01；新增 `01b-reminders-mixed-bottom.png`：至少一条提问 + 一条完成）：
  - 行没有描边；状态圆颜色不同的两行一眼可分（琥珀问号 vs 绿色对勾），提问那行在最上面。
  - 第二行有"· N 分钟前"。
  - 列表底下是"还有 2 条"而不是"+2"。

### S-02 状态页：计数、隐藏空分组

- 类别：B（`dual-screen/console/tabs/status-tab.tsx`）；分组和行组件若来自上游侧边栏则为 C
- 依赖：T-02
- 界面：下屏"状态"（截图 03）
- 做什么：
  1. 分组头 36dp：图标（现有）+ 名称（`fontSize.sm`，`medium`，`foregroundMuted`）+ 空 6dp + 计数（`fontSize.sm`，`foregroundMuted`）。
  2. 计数为 0 的分组整组不显示（包括标题）。
  3. 行：64dp，两行（标题 `fontSize.lg` / "项目 · 相对时间" `fontSize.base` `foregroundMuted`），行首沿用现有 provider 图标 + 状态点。⋮ 菜单保持，命中区 44dp。
  4. 分组之间 12dp；不加分隔线。
- 验收：重拍 03：分组名后面有数字；截图里没有空分组的标题。

### S-03 项目页：不重复标题

- 类别：B（`dual-screen/console/console-workspaces-tab.tsx`）
- 依赖：T-02
- 界面：下屏"项目"（截图 02）
- 做什么：
  1. 项目分组头 32dp：项目身份色块 20dp（沿用上游项目图标）+ 项目名（`fontSize.sm`，`medium`，`foregroundMuted`）+ 空 6dp + agent 数。
  2. 工作区只有一个 agent：只出一行 agent 行，第二行写"分支名 · 相对时间"。
  3. 工作区有多个 agent：先一行工作区行（48dp，标题是分支名 `fontSize.base` `medium`），下面缩进 16dp 的 agent 行。
  4. agent 行 56dp：状态点（现有 6dp 点放在 16dp 槽里）+ 标题 `fontSize.lg` 一行 + 尾部 `StatusBadge`（现有"待查看"等）+ ⋮（44dp 命中区）。agent 行不再有单独的灰底卡片。
  5. 分组之间 16dp。
- 验收：重拍 02：每个 agent 的标题只出现一次；一屏能看到 3 个项目的分组头（用 3 个项目的数据拍）。

### S-04 更多：两列入口块

- 类别：B（`dual-screen/console/tabs/more-tab.tsx`）
- 依赖：T-02、T-06
- 界面：下屏"更多"（截图 05、12-bottom）
- 做什么：
  1. 入口改成两列网格：每块高 `tileHeight` 64dp，列间距和行间距 8dp，外边距 `gutter`（上 12）。块：`surface1` 底，圆角 `xl`(12)，无描边，按下 `interactionHighlight`；块内左右 12，左边 20dp 图标（`foregroundMuted`），间隔 12dp，名称 `fontSize.lg` `foreground`。
  2. 顺序（行优先）：Git、文件 / 历史、搜索 / 计划、主机 / 设置。名称沿用现有 i18n 键（"主机"来自 T-06）。
  3. 打开到上屏的入口（搜索、设置）：块右上角（距上 8、距右 8）放 14dp `ArrowUpRight`，`foregroundMuted`。
  4. 7 块 4 行共 304dp，一屏放下，不滚动。
- 验收：重拍 05：7 个入口一屏全部可见，"设置"在左下角；"搜索"和"设置"块右上角有小箭头；块没有描边。

### S-05 文件页：工具行收进页头

- 类别：B（`dual-screen/console/tabs/files-services.tsx`）；如果工具行是上游 `FileExplorerPane` 自带的，加一个隐藏工具行的参数（C）
- 依赖：T-02
- 界面：更多 → 文件（截图 06、21-bottom）
- 做什么：去掉"名称 ▾ / 新建文件 / 新建文件夹 / 显示隐藏 / 刷新"那一整行（43dp）；页头 `trailing` 放一个 44dp 的 `MoreHorizontal` 按钮，点开 `DropdownMenu`（下屏 Portal），菜单项依次：排序方式（子菜单：名称、修改时间…沿用上游选项）、新建文件、新建文件夹、显示隐藏文件（带勾）、刷新。图标和上游工具行一致。
- 验收：重拍 06：页头下面直接是文件树；页头右边有"⋯"；点开后菜单出现在下屏（新截图 `06b-files-menu-bottom.png`）。

### S-06 Git 页：操作条挪到底部

- 类别：B（`dual-screen/console/console-git-tab.tsx`）；分支行若是上游组件内部的，加参数隐藏（C）
- 依赖：T-02、T-05、T-06
- 界面：更多 → Git（截图 07）
- 做什么：
  1. 页头：标题"Git"，`trailing` 放分支胶囊（现有分支切换器的触发器，32dp 高，"main ▾"，`fontSize.base`）。原来单独一行的分支选择（43dp）去掉。
  2. 顶部的 Commit / Push / Pull 三个按钮去掉，改为内容区底部的操作条：高 64dp，上边 1px `border`，左右 `gutter`，三个按钮等宽、间距 8dp、高 48dp，从左到右：拉取（`secondary`，`ArrowDownToLine`）、推送（`secondary`，`ArrowUpFromLine`）、提交（`default`，`GitCommitHorizontal`）。没有改动时提交禁用（`opacity[50]`）；没有可推送的提交时推送禁用。
  3. 上游的"全部更改 ▾ +27 −1 / 刷新 / ⋯"行和文件列表不动。
- 验收：重拍 07：页头右边是"main ▾"；页面顶部没有大按钮；输入区上方是"拉取 推送 提交"三个按钮，提交是绿色、在最右。

### S-07 提交确认：按内容收高

- 类别：B（`dual-screen/overlays/bottom-confirm-dialog-host.tsx`、`bottom-confirm-dialog.ts`）
- 依赖：T-05、S-06
- 界面：Git 页点提交（截图 08）
- 做什么：
  1. sheet 高度按内容（约 220dp），不再固定占下屏 2/3。结构：拖拽条（沿用）→ 标题行 48dp："提交"（`fontSize.lg`，`medium`），右边关闭 ×（44dp）→ 三行信息（`fontSize.base`，行高 24，`foregroundMuted`；第一行 `foreground`）："项目 · 分支 → 远端"（例如 `ledger-core · main → origin`）、"2 个文件有改动"、"提交信息自动生成" → 操作条（同 F-02：64dp，"Ⓑ 取消" `secondary` / "Ⓐ 提交" `default`）。
  2. 推送确认用同一结构，标题"推送"，第三行换成"N 个提交"。
- 验收：重拍 08：sheet 顶边在 y≈570px 以下（原来 380px）；第一行有"→ origin"；按钮有 Ⓑ / Ⓐ。

### S-08 对话页页头

- 类别：B（`dual-screen/console/conversation/bottom-conversation.tsx`）
- 依赖：T-02
- 界面：下屏对话页（截图 14、16、19）
- 做什么：
  1. 页头高 48dp，1px `border` 下边线；左 44dp 返回键；中间标题两行：第一行 agent 标题（`fontSize.base`，`medium`，`foreground`，一行省略），第二行"项目 · 状态词"（`fontSize.sm`，`foregroundMuted`；状态词用状态色，同 S-01）；右边保留"↑ 上屏打开"（用户定的文案），`fontSize.base`，`foregroundMuted`，命中区 ≥ 44dp 高。标题左右与返回键、"上屏打开"各留 8dp。
  2. 消息流的可视区上沿就是这条边线：滚上去的正文被截在线下，不能透到页头里。
- 验收：重拍 14：页头下有一条细线；标题下多一行"harbor-web · 待查看"；正文最上面一行没有和页头文字重叠。

### S-09 用量页紧凑

- 类别：B（`dual-screen/console/tabs/usage-tab.tsx`）+ C（供应商卡若是上游组件：错误文字颜色、"尚无成功更新"位置）
- 依赖：T-02、T-06
- 界面：下屏"用量"（截图 04）
- 做什么：
  1. 删掉顶部"刷新全部 / 设置"那一行（56dp）。
  2. 卡片无描边，`surface1` 底，圆角 `xl`，内边距 12，卡间 8。标题行 40dp：图标 + 名称（`fontSize.lg`）+ 状态徽标（现有）+ 刷新（44dp 命中区）。"尚无成功更新"并到标题行下面的次文字（`fontSize.sm`，`foregroundMuted`）。
  3. 错误文字（"登录已于 44 天前过期…"）改用 `statusDanger`、`fontSize.base`，最多两行。
  4. 目标：每张卡 ≤ 128dp，一屏能看到两张卡的全部。
- 验收：重拍 04：两张供应商卡完整可见；错误文字是深红，清楚可读；顶部没有单独一行的刷新和齿轮。

### S-10 计划页空状态

- 类别：C（计划页空状态组件，`SchedulesScreenContent` 所在文件）
- 依赖：T-06
- 界面：更多 → 计划（截图 11）
- 做什么：只在下屏：空状态只留一句"暂无计划"（`fontSize.base`，`foregroundMuted`，居中）和一个"新建计划"按钮（`secondary`，下方 16dp）；去掉图标、说明句和"See docs"链接。上屏和单屏不变。
- 验收：重拍 11：只有"暂无计划"和"新建计划"两样东西，全中文。

### S-11 下屏终端 editor：键区和直通标记

- 类别：B（`dual-screen/composer/terminal-composer.tsx`）
- 依赖：T-01、T-06
- 界面：上屏聚焦终端时的下屏（截图 20、22-bottom）
- 做什么：
  1. 2×6 特殊键：高 36dp，间距 6dp，`surface2` 底，**无描边**，圆角 `full`，文字 `fontSize.base` `medium`。键区左右 `gutter`，和输入框之间 8dp。
  2. 输入框占位"输入命令"（T-06）；占位和输入文字用等宽字体保持现状。
  3. **直通开着**：所有特殊键加 2dp `accent` 描边（深色主题用 `accentBright`），输入框左侧（文字列前）显示 18dp `Gamepad2`，颜色同描边。直通关着时这两样都不出现。
  4. 键区 + 输入框总高 ≤ 176dp（现在约 190dp）。
- 验收：重拍 20（直通开）和新增 `20b-terminal-passthrough-off-bottom.png`（直通关）：开的时候键有绿色描边、输入框前有手柄图标；关的时候都没有；占位是"输入命令"。

### S-12 焦点接入下屏各页

- 类别：B
- 依赖：T-04，以及对应页面的卡（S-01～S-08、F-02、F-03）
- 做什么：用 T-04 的 `useThorFocusable` 接入下列元素，并声明每页的首个焦点：

| 页面                     | 可聚焦元素                                         | 首个焦点                                                   |
| ------------------------ | -------------------------------------------------- | ---------------------------------------------------------- |
| 输入                     | 提醒行、"还有 N 条"                                | 第一条提醒                                                 |
| 项目                     | 工作区行、agent 行（⋮ 不进焦点，只能触屏）         | 第一个 agent 行                                            |
| 状态                     | 行                                                 | 第一行                                                     |
| 用量                     | 每张卡的刷新按钮                                   | 第一张卡的刷新                                             |
| 更多                     | 7 个入口块（← → 在两列间移动）                     | Git                                                        |
| 更多子页                 | 返回键、页头 trailing 按钮；Git 页加操作条三个按钮 | 返回键右边第一个元素（Git 页是"提交"，没有改动时是"拉取"） |
| 对话页                   | 返回键、"上屏打开"、输入区（A = 按 X 聚焦输入）    | 输入区                                                     |
| 问答卡（独占）           | 分页胶囊、选项行、"其他…"、两个按钮                | 第一个选项                                                 |
| 审批卡、提交确认（独占） | 操作条按钮                                         | Ⓐ 按钮                                                     |

复用上游的列表（文件树、Git 文件列表、历史列表）这一期不接入：焦点在这些页面的页头时，再按 ↓ 进入列表区，此后 ↑ ↓ 每次滚动一行（48dp），← 回到页头。

- 验收（新截图 27a–27e，每张都要看到焦点环）：27a 更多页焦点在"历史"块；27b Git 页焦点在"提交"；27c 对话页焦点在输入区；27d 问答卡焦点在第二个选项；27e 提交确认焦点在"Ⓐ 提交"。

## 批次 4 · 上屏

### U-01 上屏终端：去掉重复的键栏

- 类别：C（`components/terminal-pane.tsx` 约 281 行 `shouldShowTerminalVirtualKeyBar`）
- 依赖：无
- 界面：上屏终端标签（截图 20-top、22-top）
- 做什么：双屏模式下不显示上屏终端底部的特殊键栏（下屏已有一份）；终端内容区左右各留 8dp（现在文字贴着屏幕左边）。单屏模式不变。
- 验收：重拍 22：上屏底部没有"Esc Tab Ctrl …"那一行，终端区一直到底；第一列字符距屏幕左边约 18px。

### U-02 上屏标签条：选中态和宽度

- 类别：C（`screens/workspace/workspace-tab-chip-backdrop.ts`、`workspace-desktop-tabs-row.tsx` 约 115–125 行）
- 依赖：无
- 界面：上屏标签条（截图 23-top、13-top）
- 做什么：只在双屏模式：
  1. 选中标签底色 `surface3`（现在 `surface2`），文字 `foreground`；未选中标签文字 `foregroundMuted`、底色透明。
  2. 选中标签最大宽度 280dp，未选中 160dp（最小 64 不变）。切标签时宽度直接变，不做动画。
- 验收：重拍 23：选中标签的灰底在截图上一眼可见（浅色主题下明显比现在深）；选中标签露出的标题比其他标签长。

### U-03 上屏工作区身份

- 类别：C（`workspace-desktop-tabs-row.tsx` 加一个尾部插槽）+ B（插槽内容放在 `dual-screen/`）
- 依赖：U-02
- 界面：上屏标签条（截图 01-top、23-top）
- 做什么：双屏模式下，标签条最右端固定显示"项目 · 分支"（例如 `ledger-core · main`）：`fontSize.sm`，`foregroundMuted`，最宽 240dp，超出时省略**项目名**的中间部分、分支名完整保留；距右边 16dp，和标签垂直居中。它不跟标签一起滚动；标签多到放不下时，标签区在它左边结束（沿用上游已有的溢出渐隐）。L2/R2 切工作区后立即更新。
- 验收：重拍 01 和 23：上屏标签条右端有"ledger-core · main"；按 R2 切到另一个工作区后补拍 `23b-top-workspace-switched-top.png`，文字变成另一个项目。

### U-04 上屏草稿标签：显示草稿

- 类别：B（新组件 `dual-screen/top/draft-mirror.tsx`）+ C（`composer/draft/workspace-tab.tsx` 在双屏上屏渲染它，沿用已有的 `THOR(bottom-composer)` 分支）
- 依赖：F-01
- 界面：上屏草稿标签（截图 13-top）
- 做什么：草稿标签的内容区（现在全空）显示一列居中内容，宽 560dp，距标签条下沿 64dp：
  1. "新建 agent"（`fontSize["2xl"]`，`normal`，`foreground`）
  2. 下 8dp："项目 · 分支"（`fontSize.base`，`foregroundMuted`）
  3. 下 4dp："provider 名 · 模型 · 思考档位"（`fontSize.base`，`foregroundMuted`；值来自草稿当前的选择，下屏改了这里跟着变）
  4. 下 24dp：草稿文字镜像：下屏输入框里正在输入的文字，`fontSize["2xl"]`，`foreground`，行高 1.4 倍，最多 8 行，超出时显示最后 8 行。空的时候什么都不显示（不加提示语）。只读。
  5. 下 24dp："导入会话"按钮（`outline`，`Download` 图标），沿用上游的导入入口（就是 F-01 从下屏拿掉的那个）。
- 验收：重拍 13：上屏草稿标签里有"新建 agent / ledger-core · main / DeepSeek … · High"；在下屏输入"hello world"后补拍 `13b-draft-typing-top.png`，上屏出现大号"hello world"；"导入会话"在上屏。

## 批次 5 · 待用户确认（README 第 7 节；用户同意前不做）

### R-01 输入区静止时收成一行

- 类别：B + C（`composer/` 需要一个隐藏工具行的参数）
- 依赖：T-03
- 做什么：下屏输入区没聚焦、没草稿文字、没附件时，只显示一行 56dp：占位文字（一行）+ 尾部圆（发送 / 停止 / 语音，按上游逻辑；圆仍是 36dp，ink 位置不变）。工具行（+、模型、思考档位、上下文圈、麦克风）隐藏。聚焦（点击或按 X）、有文字或有附件时展开成完整样子，展开不做动画。agent 运行中时停止圆照常可点。
- 验收：截图 01：输入框外框高 ≈ 129px（56dp）；按 X 后补拍 `01c-composer-expanded-bottom.png`，工具行出现。

### R-02 更多子页不显示输入区

- 类别：B
- 依赖：T-02
- 做什么：在更多的五个子页（文件、Git、主机、历史、计划）里不渲染输入区和轨道栏，内容区一直到屏幕底；按 X 时输入区从底部出现并聚焦，键盘收起后（B）再次隐藏。离开子页恢复。
- 验收：重拍 06、07：屏幕底部没有输入框；Git 页操作条贴着屏幕底（下边距 8dp）。

### R-03 关下屏时侧边栏保持收起

- 类别：C（`dual-top-clean.ts` 的 `resolveThorCleanSidebar*`）
- 依赖：无
- 做什么：下屏关掉切到单屏布局时，左侧栏默认收起（用户可以自己打开）；其他行为和上游一致。再开下屏时状态不残留。
- 验收：重拍 24：关下屏后上屏没有左侧栏，标签条从左边开始。

## 卡片总表

| 批次 | 卡                    | 类别    | 依赖             |
| ---- | --------------------- | ------- | ---------------- |
| 1    | T-01 Thor 界面常量    | A       | —                |
| 1    | T-02 下屏骨架         | B       | T-01             |
| 1    | T-03 输入区稳定       | B(C)    | T-02             |
| 1    | T-04 手柄焦点光标     | B       | T-01             |
| 1    | T-05 键位徽标         | B       | T-01             |
| 1    | T-06 中文文案         | C(资源) | —                |
| 2    | F-01 草稿态输入框     | B       | —                |
| 2    | F-02 问答卡           | B+C     | T-05             |
| 2    | F-03 审批卡           | B+C     | F-02             |
| 2    | F-04 上下文浮层       | C       | —                |
| 2    | F-05 附件"+"          | B(C)    | —                |
| 2    | F-06 历史两行         | C       | T-06             |
| 3    | S-01 提醒行           | B       | T-02、T-06       |
| 3    | S-02 状态页           | B(C)    | T-02             |
| 3    | S-03 项目页           | B       | T-02             |
| 3    | S-04 更多入口块       | B       | T-02、T-06       |
| 3    | S-05 文件页工具行     | B(C)    | T-02             |
| 3    | S-06 Git 页           | B(C)    | T-02、T-05、T-06 |
| 3    | S-07 提交确认         | B       | T-05、S-06       |
| 3    | S-08 对话页页头       | B       | T-02             |
| 3    | S-09 用量页           | B+C     | T-02、T-06       |
| 3    | S-10 计划空状态       | C       | T-06             |
| 3    | S-11 终端 editor      | B       | T-01、T-06       |
| 3    | S-12 焦点接入各页     | B       | T-04 + 各页卡    |
| 4    | U-01 上屏终端键栏     | C       | —                |
| 4    | U-02 上屏标签选中态   | C       | —                |
| 4    | U-03 上屏工作区身份   | C+B     | U-02             |
| 4    | U-04 上屏草稿镜像     | B+C     | F-01             |
| 5    | R-01 输入区收成一行   | B+C     | T-03（待确认）   |
| 5    | R-02 子页不显示输入区 | B       | T-02（待确认）   |
| 5    | R-03 关下屏侧边栏收起 | C       | —（待确认）      |

F-01、F-04、F-05、T-06、U-01、U-02 没有前置依赖，可以和批次 1 并行。
