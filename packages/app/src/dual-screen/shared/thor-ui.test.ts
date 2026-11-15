import { describe, expect, it } from "vitest";

import { FONT_SIZE } from "@/styles/theme";

import { THOR_BOTTOM, thorBottomType } from "./thor-ui";

describe("THOR_BOTTOM", () => {
  it("matches the UX-v2 card T-01 table as revised by R1-08", () => {
    // 这些数字被卡片、页头、输入区和焦点环共享，随手改一个就会让多张截图对不上。
    expect(THOR_BOTTOM).toEqual({
      tabBarHeight: 52,
      tabSegmentHeight: 44,
      tabSelectedHeight: 32,
      tabSelectedPaddingHorizontal: 8,
      pageHeaderHeight: 48,
      rowHeight: 48,
      rowHeightTwoLine: 56,
      reminderRowHeight: 64,
      tileHeight: 64,
      actionBarHeight: 44,
      actionButtonHeight: 32,
      actionHitSlopVertical: 6,
      actionHitSlopHorizontal: 8,
      minTarget: 48,
      focusRingWidth: 2,
      tabFocusRingWidth: 1,
      focusRingOffset: 2,
      gutter: 12,
      statusDiscSize: 28,
      trackRailClearance: 8,
      trackRailHeightFilled: 48,
      dockBottomSpacing: 8,
    });
  });

  it("keeps the derived heights consistent with their parts", () => {
    // 标签栏 = 分段 + 上下各 spacing[1]。
    expect(THOR_BOTTOM.tabBarHeight).toBe(THOR_BOTTOM.tabSegmentHeight + 4 * 2);
    // 选中态可见胶囊收窄在 44dp 触控区内，加上上下焦点环间隙仍不超出触控区。
    expect(THOR_BOTTOM.tabSelectedHeight).toBeLessThan(THOR_BOTTOM.tabSegmentHeight);
    expect(THOR_BOTTOM.tabSelectedHeight + THOR_BOTTOM.focusRingOffset * 2).toBeLessThanOrEqual(
      THOR_BOTTOM.tabSegmentHeight,
    );
    expect(THOR_BOTTOM.tabFocusRingWidth).toBeLessThan(THOR_BOTTOM.focusRingWidth);
    // 操作条 = 按钮 + 上下各 spacing[1.5]（UX-v2 紧凑操作条）。
    expect(THOR_BOTTOM.actionBarHeight).toBe(THOR_BOTTOM.actionButtonHeight + 6 * 2);
    // 卡 R2-03：32dp 按钮的命中区用它上下各 6dp 撑满 44dp 的条高。
    expect(THOR_BOTTOM.actionHitSlopVertical * 2 + THOR_BOTTOM.actionButtonHeight).toBe(
      THOR_BOTTOM.actionBarHeight,
    );
    expect(THOR_BOTTOM.actionHitSlopHorizontal).toBe(THOR_BOTTOM.actionHitSlopVertical + 2);
    // 轨道栏 = 胶囊 32 + 上下各 `trackRailClearance`（卡片 R2-04：上边那 8dp 是让内容停在
    // 胶囊上方、而不是压在胶囊上）。
    expect(THOR_BOTTOM.trackRailHeightFilled).toBe(32 + 2 * THOR_BOTTOM.trackRailClearance);
    // 两行行高必须容下单行行高，提醒行比列表行还高（卡片 R1-08）。
    expect(THOR_BOTTOM.rowHeightTwoLine).toBeGreaterThan(THOR_BOTTOM.rowHeight);
    expect(THOR_BOTTOM.reminderRowHeight).toBeGreaterThan(THOR_BOTTOM.rowHeightTwoLine);
  });

  it("names theme font sizes that actually exist, and only the big targets stay one tier up", () => {
    expect(thorBottomType).toEqual({
      glance: "lg",
      primary: "base",
      secondary: "sm",
      label: "sm",
    });
    // 组件里写 `theme.fontSize[thorBottomType.primary]`，键名打错会静默变成 undefined。
    for (const key of Object.values(thorBottomType)) {
      expect(FONT_SIZE).toHaveProperty(key);
    }
    // 卡片 R1-08 收回了"下屏升一级"：列表行主文字就是上游的 `base`，次文字回到 `sm`；
    // 只有 `glance`（提醒行标题、更多块名称、操作条按钮）还比主文字大一级。
    expect(FONT_SIZE[thorBottomType.primary]).toBe(FONT_SIZE.base);
    expect(FONT_SIZE[thorBottomType.secondary]).toBe(FONT_SIZE.sm);
    expect(FONT_SIZE[thorBottomType.glance]).toBeGreaterThan(FONT_SIZE[thorBottomType.primary]);
  });
});
