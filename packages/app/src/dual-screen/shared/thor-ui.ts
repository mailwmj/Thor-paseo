/**
 * Thor 下屏界面常量的唯一来源（UX-v2 卡片 T-01）。
 *
 * 下屏的 dp 不比上屏小（第一轮验收用 `dumpsys display` 和照片各核了一次，见
 * `docs/thor/design/ux-v2/review-round1.md` §2），所以下屏不再整体放大：列表回到上游的
 * 字号和行高，只有一屏最多几个的大目标（提醒行、更多入口块）留在 `lg`。
 *
 * 这些常量不进 `styles/theme.ts`：它们只属于 Thor 的下屏，不该污染上游主题。
 * 改这里的值会同时移动标签栏、页头、轨道栏和输入区，因此它有单测锁住
 * （`thor-ui.test.ts`）。
 */
export const THOR_BOTTOM = {
  /** 标签栏总高：分段 44 + 上下各 `spacing[1]`。 */
  tabBarHeight: 52,
  /** `SegmentedControl` 分段高度。 */
  tabSegmentHeight: 44,
  /** 选中态与悬浮高亮的内部可见胶囊高度（外层触控区仍由 `tabSegmentHeight` 保持 44dp）。 */
  tabSelectedHeight: 32,
  /** 内部胶囊左右内边距（取 `spacing[2]` = 8dp，在窄栏中给标题和徽标留出余量）。 */
  tabSelectedPaddingHorizontal: 8,
  /** 页头（更多子页、对话页）总高，含 1px 下边线。 */
  pageHeaderHeight: 48,
  /** 单行列表行。 */
  rowHeight: 48,
  /** 两行列表行（历史、状态、项目、用量）。 */
  rowHeightTwoLine: 56,
  /** 提醒行：一屏最多几条，所以它还留在 `lg` 行高上（卡片 R1-08）。 */
  reminderRowHeight: 64,
  /** "更多"入口块。 */
  tileHeight: 64,
  /** 卡片和 Git 页底部操作条：按钮 32 + 上下各 6，按钮靠右排列（UX-v2 紧凑操作条）。 */
  actionBarHeight: 44,
  /** 操作条按钮高度；宽度跟着文字走，最小 72，左右各 12 内边距。 */
  actionButtonHeight: 32,
  /** 操作条按钮的命中区：上下各补齐到 44dp 的条高（卡 R2-03）。 */
  actionHitSlopVertical: 6,
  /** 操作条按钮的命中区：左右各 8dp，与按钮之间的间距一致。 */
  actionHitSlopHorizontal: 8,
  /** 任何可点元素的最小命中区。 */
  minTarget: 48,
  /** 焦点环线宽。 */
  focusRingWidth: 2,
  /** 标签栏焦点环细描边线宽（跟随内部可见胶囊，不与 `surface3` 叠出过粗高亮）。 */
  tabFocusRingWidth: 1,
  /** 焦点环与元素之间的间隙。 */
  focusRingOffset: 2,
  /** 下屏左右边距，等于 `spacing[3]`。 */
  gutter: 12,
  /** 输入区外框到屏幕底边的距离（卡 R1-07）。 */
  dockBottomSpacing: 8,
  /** 提醒行左侧状态圆直径。 */
  statusDiscSize: 28,
  /** 胶囊行上下各留的空隙（等于 `ComposerTrackBar` 给胶囊自己留的底部空隙）。 */
  trackRailClearance: 8,
  /**
   * 一行 32dp 胶囊时轨道栏的高度：胶囊 + 上下各 `trackRailClearance`（卡片 R2-04）。
   *
   * 轨道栏的实际高度由胶囊行的实测高度算出来（`useTrackRail`），不是这个常量：胶囊行比
   * 一行更高时，轨道栏跟着变高，内容区的下沿才不会被胶囊压住。
   */
  trackRailHeightFilled: 48,
} as const;

/**
 * 下屏的字号角色，键名对应 `theme.fontSize` 的键。不新增 token：两块屏共用一份主题。
 *
 * `glance` 只给一屏最多四个的大目标（提醒行标题、更多入口块名称、卡片和 Git 操作条
 * 按钮文字）；列表行回到上游字号（卡片 R1-08，取代原来的"下屏升一级"）。
 */
export const thorBottomType = {
  /** 提醒行标题、更多入口块名称、卡片和 Git 操作条按钮文字。 */
  glance: "lg",
  /** 列表行主文字、页头标题。 */
  primary: "base",
  /** 列表行次文字（项目 · 状态 · 时间）。 */
  secondary: "sm",
  /** 分组标题、计数、键位徽标字母。 */
  label: "sm",
} as const;
