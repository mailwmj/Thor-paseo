/**
 * Thor 下屏界面常量的唯一来源（UX-v2 卡片 T-01）。
 *
 * 下屏面板比上屏物理上更密（同样 dp 实际小一圈），所以 Thor 自有的下屏组件用一套
 * 固定的尺寸，而不是各组件各写一遍数字。改这里的值会同时移动标签栏、页头、轨道栏和
 * 输入区，因此它有单测锁住（`thor-ui.test.ts`）。
 *
 * 这些常量不进 `styles/theme.ts`：它们只属于 Thor 的下屏，不该污染上游主题。
 */
export const THOR_BOTTOM = {
  /** 标签栏总高：分段 44 + 上下各 `spacing[1]`。 */
  tabBarHeight: 52,
  /** `SegmentedControl` 分段高度。 */
  tabSegmentHeight: 44,
  /** 页头（更多子页、对话页）总高，含 1px 下边线。 */
  pageHeaderHeight: 48,
  /** 单行列表行。 */
  rowHeight: 56,
  /** 两行列表行（提醒、历史、状态）。 */
  rowHeightTwoLine: 64,
  /** "更多"入口块。 */
  tileHeight: 64,
  /** 卡片和 Git 页底部操作条：按钮 48 + 上下各 8。 */
  actionBarHeight: 64,
  /** 操作条按钮高度。 */
  actionButtonHeight: 48,
  /** 任何可点元素的最小命中区。 */
  minTarget: 48,
  /** 焦点环线宽。 */
  focusRingWidth: 2,
  /** 焦点环与元素之间的间隙。 */
  focusRingOffset: 2,
  /** 下屏左右边距，等于 `spacing[3]`。 */
  gutter: 12,
  /** 输入区外框到屏幕底边的距离（卡 R1-07）。 */
  dockBottomSpacing: 8,
  /** 提醒行左侧状态圆直径。 */
  statusDiscSize: 28,
  /** 轨道栏有胶囊时的高度：胶囊 32 + 上下各 4。 */
  trackRailHeightFilled: 40,
} as const;

/**
 * 下屏"升一级"的字号角色，键名对应 `theme.fontSize` 的键。
 *
 * 下屏物理上更密，所以 Thor 自有组件的主文字比上游同类大一级（`base` → `lg`），
 * 次文字 `sm` → `base`。不新增字号 token：两块屏共用一份主题。
 */
export const thorBottomType = {
  /** 行主文字、入口名、按钮文字、页头标题。 */
  primary: "lg",
  /** 行次文字（项目 · 状态 · 时间）。 */
  secondary: "base",
  /** 分组标题、计数、键位徽标字母。 */
  label: "sm",
} as const;
