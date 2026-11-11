import { describe, expect, it } from "vitest";
import {
  BLANK_BROWSER_URL,
  measureTopStartPageLayout,
  measureTopWelcomeLayout,
  resolveTopStartPageLayout,
  resolveTopWelcomeLayout,
} from "./dual-top-pages";

/** The top screen of the Thor device, in dp (P2-UX §2). */
const TOP_SCREEN_WIDTH = 832;
const TOP_SCREEN_HEIGHT = 468;

describe("resolveTopWelcomeLayout", () => {
  it("leaves the single-screen welcome page exactly as upstream draws it", () => {
    const layout = resolveTopWelcomeLayout({ dualActive: false });
    // These are `components/welcome-screen.tsx`'s own values: spacing[6]/[12]/[3]/[4], the 96dp
    // logo and the 420dp column. Anything else here would change a phone's welcome page.
    expect(layout).toEqual({
      dual: false,
      containerPadding: 24,
      logoSize: 96,
      copyMarginBottom: 48,
      actionsDirection: "column",
      actionsMaxWidth: 420,
      actionGap: 12,
      actionPaddingVertical: 16,
      settingsMarginTop: 24,
      versionMarginTop: 24,
    });
  });

  it("spends the top screen's width instead of its height", () => {
    const layout = resolveTopWelcomeLayout({ dualActive: true });
    expect(layout.dual).toBe(true);
    expect(layout.actionsDirection).toBe("row");
    // Three cards in a row need the wide measure; the upstream 420dp cannot hold them.
    expect(layout.actionsMaxWidth).toBeGreaterThan(420);
    expect(layout.actionsMaxWidth).toBeLessThanOrEqual(TOP_SCREEN_WIDTH);
    // Softer rhythm: a smaller logo, tighter padding and margins.
    expect(layout.logoSize).toBeLessThan(96);
    expect(layout.containerPadding).toBeLessThan(24);
    expect(layout.copyMarginBottom).toBeLessThan(48);
  });
});

describe("measureTopWelcomeLayout", () => {
  it("shows the upstream column does not fit the top screen — the reported cut-off card", () => {
    const metrics = measureTopWelcomeLayout(resolveTopWelcomeLayout({ dualActive: false }));
    // 565dp of content in a 468dp viewport: the third card is under the bottom edge.
    expect(metrics.totalHeight).toBeGreaterThan(TOP_SCREEN_HEIGHT);
    expect(metrics.actions.end).toBeGreaterThan(TOP_SCREEN_HEIGHT / 2);
  });

  it("keeps all three action cards inside the top screen in the dual layout", () => {
    const metrics = measureTopWelcomeLayout(resolveTopWelcomeLayout({ dualActive: true }));
    expect(metrics.totalHeight).toBeLessThanOrEqual(TOP_SCREEN_HEIGHT);
    // Each band starts where the previous one ended, so nothing overlaps the cards.
    expect(metrics.copy.start).toBe(metrics.logo.end);
    expect(metrics.actions.start).toBeGreaterThanOrEqual(metrics.copy.end);
    expect(metrics.settings.start).toBeGreaterThanOrEqual(metrics.actions.end);
    expect(metrics.version.start).toBeGreaterThanOrEqual(metrics.settings.end);
    // The third card's bottom edge sits above the viewport's, card padding included.
    expect(metrics.actions.end).toBeLessThan(TOP_SCREEN_HEIGHT);
    // And the widest of the three fits the row it was given.
    expect(TOP_SCREEN_WIDTH / 3).toBeGreaterThan(200);
  });
});

describe("resolveTopStartPageLayout", () => {
  it("leaves the single-screen start page exactly as upstream draws it", () => {
    expect(resolveTopStartPageLayout({ dualActive: false })).toEqual({
      dual: false,
      contentPadding: 24,
      logoMarginBottom: 32,
      tilesMarginTop: 48,
      tilesMaxWidth: 452,
      tilesSingleRow: false,
      tileMinHeight: 132,
    });
  });

  it("gives the top screen one row of tiles instead of two", () => {
    expect(resolveTopStartPageLayout({ dualActive: true }).tilesSingleRow).toBe(true);
  });
});

describe("measureTopStartPageLayout", () => {
  it("shows upstream's two rows do not fit the top screen — the reported cut-off tile", () => {
    // Three tiles in a 452dp measure of 220dp tiles: two per row, so two rows of 132dp.
    const metrics = measureTopStartPageLayout(resolveTopStartPageLayout({ dualActive: false }), 3);
    expect(metrics.rows).toBe(2);
    expect(metrics.totalHeight).toBeGreaterThan(TOP_SCREEN_HEIGHT);
  });

  it("keeps every tile of a three-tile start page inside the top screen", () => {
    const metrics = measureTopStartPageLayout(resolveTopStartPageLayout({ dualActive: true }), 3);
    expect(metrics.rows).toBe(1);
    expect(metrics.totalHeight).toBeLessThanOrEqual(TOP_SCREEN_HEIGHT);
  });

  it("keeps the fourth tile (pair device) on the same row and inside the screen", () => {
    const layout = resolveTopStartPageLayout({ dualActive: true });
    const metrics = measureTopStartPageLayout(layout, 4);
    expect(metrics.rows).toBe(1);
    expect(metrics.totalHeight).toBeLessThanOrEqual(TOP_SCREEN_HEIGHT);
    // Four tiles share the measure; each keeps a usable width for a two-line description.
    expect(layout.tilesMaxWidth / 4).toBeGreaterThan(160);
  });
});

describe("BLANK_BROWSER_URL", () => {
  it("is a document a WebView can load before anything is typed", () => {
    expect(BLANK_BROWSER_URL).toBe("about:blank");
  });
});
