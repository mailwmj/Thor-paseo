# Thor 下屏视觉与组件规范

适用于 `packages/app/src/dual-screen/` 里的 Thor 自有组件。复用的上游组件（文件树、Git 文件列表、消息流、sheet、菜单）保持上游样式，规则见上游的 `docs/design.md`、`docs/unistyles.md`、`docs/floating-panels.md`、`docs/menus.md`。

尺寸的唯一来源是 `packages/app/src/dual-screen/shared/thor-ui.ts`（`THOR_BOTTOM`，有 `thor-ui.test.ts` 锁住）。本文不重复数值，改尺寸只改那个文件。

## 1. 方向

沿用 Paseo 安静的配色，把下屏做成高对比、大目标、焦点清晰的掌机控制面板：颜色只表达状态，描边只留给手柄焦点，常驻框架（标签栏 + 输入区）不超过下屏高度的三分之一。上屏只放内容，不放控件。

## 2. 物理事实

- 上屏 1920×1080，下屏 1240×1080，系统都报 369dpi（上屏 832×468dp，下屏 538×468dp）。
- 下屏的 dp 物理长度**不小于**上屏（`dumpsys display` 报 320.8dpi，约 0.183mm/dp），所以下屏不整体放大。设备照片：`docs/thor/design/reference/thor-device-photo.jpg`。
- 字号缩放是全局的（`appearance/apply.ts` 的 `scaleFontSize`，两屏共用一个 JS 运行时和 Unistyles 主题），不能给下屏单独换主题字号；字号规则只在 Thor 自有组件里落实。

## 3. 原则

1. **一秒读完**：状态靠"图形 + 颜色 + 数字"读出。需要你（提问、审批）用琥珀色排最前，失败红色，完成绿色，运行中蓝点。
2. **内容在上，控制在下**：上屏不放操作控件；下屏不放需要细读的长内容（细读用"↑ 上屏打开"）。
3. **下屏每一 dp 都要有用**：没有内容的区域高度为 0，不留空带。
4. **焦点永远看得见**：焦点环是下屏唯一的描边。
5. **键位写在按钮上**：卡片主次操作带 Ⓐ Ⓑ 徽标，Ⓑ 在左、Ⓐ 在右。不另写说明文字。
6. **状态变化不挪布局**：输入区在各种收件人状态下同高；徽标、计数出现时不推动其他元素。
7. **一个界面一种语言**：中文界面不出现英文界面词（Git、agent、provider、模型名等专有名词除外）。
8. **改在 Thor 自有组件上**：结构改动集中在 `dual-screen/`；必须动上游文件时改动要小、加 `THOR(...)` 注释、只在双屏下生效。

## 4. 颜色（只用现有 token，不改值）

| 用途                                         | token                                 |
| -------------------------------------------- | ------------------------------------- |
| 下屏底色、上屏内容底色                       | `surface0`                            |
| 标签栏、入口块、卡片底                       | `surface1`                            |
| 次要按钮、终端键、代码块底                   | `surface2`                            |
| 选中的分段、双屏下选中的上屏标签             | `surface3`                            |
| 按下                                         | `interactionHighlight`                |
| 主文字、焦点环                               | `foreground`                          |
| 次文字、占位文字、未选中标签                 | `foregroundMuted`                     |
| 页头和输入区的单条分隔线                     | `border`                              |
| 每屏唯一的主操作（发送、提交、允许、下一步） | `accent` / `accentForeground`         |
| 需要你（提问、审批）                         | `statusWarning` + `statusWarningTint` |
| 失败、错误文字                               | `statusDanger` + `statusDangerTint`   |
| 完成待查看                                   | `statusSuccess` + `statusSuccessTint` |
| 运行中                                       | `statusDotRunning`                    |
| 终端直通开着                                 | `accent`（键的描边和图标）            |

- 下屏的行和入口块不加描边，靠 `surface1` 或留白分组。
- 错误文字一律 `statusDanger`，不用 `palette.red[300]`。
- 主题跟随系统，两屏共用一个主题。

## 5. 字号

| 角色                                         | 字号                  | 字重                      |
| -------------------------------------------- | --------------------- | ------------------------- |
| 提醒行标题、"更多"入口块名称、操作条按钮文字 | `lg`                  | `normal`（按钮 `medium`） |
| 页头标题                                     | `base`                | `medium`                  |
| 列表行主文字                                 | `base`                | `normal`                  |
| 列表行次文字（项目 · 状态 · 时间）           | `sm`（提醒行 `base`） | `normal`                  |
| 分组标题、计数、键位徽标字母                 | `sm`                  | `medium`                  |
| 对话正文、问题正文                           | `content`             | `normal`                  |
| 上屏草稿镜像文字                             | `2xl`                 | `normal`                  |

不新增字号 token。

## 6. 间距、圆角、图标、动效

- 间距只用 `spacing` 刻度。圆角：行 `lg`，入口块和卡片 `xl`，sheet `2xl`，按钮和分段 `full`。下屏只有 sheet 有阴影。
- 图标用 `lucide-react-native`。状态图标：需要回答 `MessageCircleQuestion`、需要审批 `ShieldQuestion`、失败 `CircleAlert`、完成 `CircleCheck`、打开到上屏 `ArrowUpRight`、终端直通 `Gamepad2`。
- 不引入新字体，不引入新组件库。
- 焦点移动不做动画，只有焦点环第一次出现淡入 80ms（`focus/thor-focus-ring.tsx`）。页面切换沿用无动画；状态变化只换内容。系统"移除动画"开着时全部取消。

## 7. 焦点环

实现：`dual-screen/focus/`（`focus-store.ts` 的 `thorFocus`、`thor-focus-scope.tsx`、`thor-focus-target.tsx`、`thor-focus-ring.tsx`、`focus-geometry.ts`）。只在下屏生效。

- **出现**：第一次按十字键时落在当前页的初始焦点；手指触屏后消失，再按十字键从上次的位置继续。键盘弹起、终端直通开着时十字键不移动焦点。
- **移动**：按几何位置找方向上最近的停止点（同一列优先）。列表最上面再按 ↑ 进入标签栏。焦点元素在滚动区里时自动滚到可见。
- **右摇杆**：滚动时焦点不离开屏幕，规则见 [SPEC.md](SPEC.md) §5。
- **卡片**（问答、审批、提交确认）在场时焦点关在卡片里，A/B 是卡片的主次操作。
- **样子**：`focusRingWidth` 宽的 `foreground` 描边，与元素间隔 `focusRingOffset`，元素叠一层 `interactionHighlight`。标签栏用更细的 `tabFocusRingWidth`。
- **每页初始焦点**：输入页 = 第一条提醒；项目、状态页 = 第一行；更多 = 左上入口块；更多子页 = 返回键右边第一个元素；问答卡 = 第一个选项；审批卡和提交确认 = Ⓐ 按钮。
- 新增可交互元素时用 `useThorFocusable` 注册，A 必须调用与触摸 `onPress` 相同的动作。
