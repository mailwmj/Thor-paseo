import { describe, expect, it } from "vitest";

import { FONT_SIZE } from "@/styles/theme";

import { THOR_BOTTOM, thorBottomType } from "./thor-ui";

describe("THOR_BOTTOM", () => {
  it("matches the UX-v2 card T-01 table", () => {
    // 这些数字被卡片、页头、输入区和焦点环共享，随手改一个就会让多张截图对不上。
    expect(THOR_BOTTOM).toEqual({
      tabBarHeight: 52,
      tabSegmentHeight: 44,
      pageHeaderHeight: 48,
      rowHeight: 56,
      rowHeightTwoLine: 64,
      tileHeight: 64,
      actionBarHeight: 64,
      actionButtonHeight: 48,
      minTarget: 48,
      focusRingWidth: 2,
      focusRingOffset: 2,
      gutter: 12,
      statusDiscSize: 28,
      trackRailHeightFilled: 40,
      dockBottomSpacing: 8,
    });
  });

  it("keeps the derived heights consistent with their parts", () => {
    // 标签栏 = 分段 + 上下各 spacing[1]。
    expect(THOR_BOTTOM.tabBarHeight).toBe(THOR_BOTTOM.tabSegmentHeight + 4 * 2);
    // 操作条 = 按钮 + 上下各 spacing[2]。
    expect(THOR_BOTTOM.actionBarHeight).toBe(THOR_BOTTOM.actionButtonHeight + 8 * 2);
    // 轨道栏 = 胶囊 32 + 上下各 spacing[1]。
    expect(THOR_BOTTOM.trackRailHeightFilled).toBe(32 + 4 * 2);
  });

  it("names two theme font sizes that actually exist, one tier above the upstream role", () => {
    expect(thorBottomType).toEqual({ primary: "lg", secondary: "base", label: "sm" });
    // 组件里写 `theme.fontSize[thorBottomType.primary]`，键名打错会静默变成 undefined。
    for (const key of Object.values(thorBottomType)) {
      expect(FONT_SIZE).toHaveProperty(key);
    }
    // "下屏升一级"：主文字比上游同类（base）大一级，次文字比上游（sm）大一级。
    expect(FONT_SIZE[thorBottomType.primary]).toBeGreaterThan(FONT_SIZE.base);
    expect(FONT_SIZE[thorBottomType.secondary]).toBeGreaterThan(FONT_SIZE[thorBottomType.label]);
  });
});
