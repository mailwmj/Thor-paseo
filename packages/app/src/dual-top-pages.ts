import { THOR_DUAL_ENABLED } from "./dual-build-flag";

/**
 * Upper-screen page adapters for upstream files (P2-31).
 *
 * `components/welcome-screen.tsx`, `desktop/browser/pane/index.tsx` and `screens/new-workspace-screen.tsx`
 * are upstream files. They must not import anything under `src/dual-screen/`, because an ordinary
 * build inlines `THOR_DUAL_ENABLED` as false and nothing in that directory may be evaluated. Every
 * export here is the upstream behaviour with the switch off, and the types come from
 * `typeof import(...)`, which is erased at build time.
 */

/**
 * The document a browser tab loads when the address bar is still empty. It is also how the pane
 * tells a freshly opened tab from one that is showing a page, so both roots read it from here.
 */
export const BLANK_BROWSER_URL = "about:blank";

/**
 * The upper screen's welcome page band by band, in dp.
 *
 * Upstream stacks the logo, the copy, three action cards, "settings" and the version label down one
 * centred column: 613dp of content, which the top screen's 468dp cuts off in the middle of the third
 * card. Thor's top screen is a landscape 832×468, so the dual layout spends the width it has (one row
 * of three cards) and tightens the vertical rhythm. Nothing is dropped and no copy is added: the same
 * five bands, the same order, the same tokens.
 */
export interface TopWelcomeLayout {
  /** True when this is the dual-screen variant; every value below then differs from upstream. */
  dual: boolean;
  /** Padding inside the scroll container, per side. */
  containerPadding: number;
  logoSize: number;
  /** Gap under the logo/copy block, before the action cards. */
  copyMarginBottom: number;
  actionsDirection: "column" | "row";
  /** The action list's measure; three columns need more than a single column does. */
  actionsMaxWidth: number;
  actionGap: number;
  actionPaddingVertical: number;
  settingsMarginTop: number;
  versionMarginTop: number;
}

/** Upstream values, read off `components/welcome-screen.tsx`: spacing[6]/[12]/[3]/[4] and a 420dp column. */
const STANDARD_WELCOME_LAYOUT: TopWelcomeLayout = {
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
};

/** The dual-screen variant: a 720dp row of three cards, 16dp of padding, a 64dp logo. */
const DUAL_WELCOME_LAYOUT: TopWelcomeLayout = {
  dual: true,
  containerPadding: 16,
  logoSize: 64,
  copyMarginBottom: 24,
  actionsDirection: "row",
  actionsMaxWidth: 720,
  actionGap: 12,
  actionPaddingVertical: 16,
  settingsMarginTop: 24,
  versionMarginTop: 16,
};

export function resolveTopWelcomeLayout(input: { dualActive: boolean }): TopWelcomeLayout {
  return input.dualActive ? DUAL_WELCOME_LAYOUT : STANDARD_WELCOME_LAYOUT;
}

/** One band of the page: where it starts and where it ends, measured from the top of the content. */
export interface TopWelcomeBand {
  start: number;
  end: number;
}

export interface TopWelcomeMetrics {
  logo: TopWelcomeBand;
  copy: TopWelcomeBand;
  actions: TopWelcomeBand;
  settings: TopWelcomeBand;
  version: TopWelcomeBand;
  /** Content height without the container's own padding. */
  contentHeight: number;
  /** Content height plus the container padding above and below it: what the viewport must hold. */
  totalHeight: number;
}

/** The theme's type scale, as the rows above measure it: one line of `base` text, `sm`, and the link. */
const TEXT_LINE = 22;
const LINK_LINE = 20;
const SETTINGS_LINE = 36;
const VERSION_LINE = 17;
/** `theme.spacing[2]`: the gap between the copy block's three rows. */
const COPY_ROW_GAP = 8;
/** `borderWidth[1]` on both edges of an action card. */
const ACTION_BORDER = 2;

/**
 * Measures the welcome page band by band.
 *
 * An action card is its own padding twice, one line of `base` text and its border, so the upstream
 * column costs three of those plus two gaps and the dual row costs one. The copy block is the title,
 * the subtitle and the paseo.sh link, 8dp apart as upstream lays them out.
 */
export function measureTopWelcomeLayout(layout: TopWelcomeLayout): TopWelcomeMetrics {
  const cardHeight = layout.actionPaddingVertical * 2 + TEXT_LINE + ACTION_BORDER;
  const actionCount = 3;
  const actionsHeight =
    layout.actionsDirection === "row"
      ? cardHeight
      : cardHeight * actionCount + layout.actionGap * (actionCount - 1);
  const copyHeight = TEXT_LINE * 2 + LINK_LINE + COPY_ROW_GAP * 2;

  let cursor = 0;
  const band = (height: number): TopWelcomeBand => {
    const start = cursor;
    cursor += height;
    return { start, end: start + height };
  };

  const logo = band(layout.logoSize);
  const copy = band(copyHeight);
  cursor += layout.copyMarginBottom;
  const actions = band(actionsHeight);
  cursor += layout.settingsMarginTop;
  const settings = band(SETTINGS_LINE);
  cursor += layout.versionMarginTop;
  const version = band(VERSION_LINE);

  return {
    logo,
    copy,
    actions,
    settings,
    version,
    contentHeight: cursor,
    totalHeight: cursor + layout.containerPadding * 2,
  };
}

/**
 * The upper screen's start page ("open project": add project, import session, set up providers,
 * pair device), band by band.
 *
 * Upstream wraps 220dp tiles two to a row inside a 452dp measure: three tiles cost two rows of 132dp,
 * and with the logo, the paddings and the community row the page comes to 524dp — taller than the top
 * screen's 468dp, which cut the third tile off. The dual layout puts the tiles in the single row the
 * 832dp width allows and tightens the rhythm above and below them.
 */
export interface TopStartPageLayout {
  dual: boolean;
  /** Padding inside the scroll content, per side. */
  contentPadding: number;
  logoMarginBottom: number;
  tilesMarginTop: number;
  /** The measure the tile row may use. */
  tilesMaxWidth: number;
  /** One row for every tile instead of upstream's two-per-row wrap. */
  tilesSingleRow: boolean;
  tileMinHeight: number;
}

/** Upstream values, read off `screens/open-project-screen.tsx` at `md`. */
const STANDARD_START_PAGE_LAYOUT: TopStartPageLayout = {
  dual: false,
  contentPadding: 24,
  logoMarginBottom: 32,
  tilesMarginTop: 48,
  tilesMaxWidth: 452,
  tilesSingleRow: false,
  tileMinHeight: 132,
};

const DUAL_START_PAGE_LAYOUT: TopStartPageLayout = {
  dual: true,
  contentPadding: 16,
  logoMarginBottom: 16,
  tilesMarginTop: 24,
  tilesMaxWidth: 760,
  tilesSingleRow: true,
  tileMinHeight: 132,
};

export function resolveTopStartPageLayout(input: { dualActive: boolean }): TopStartPageLayout {
  return input.dualActive ? DUAL_START_PAGE_LAYOUT : STANDARD_START_PAGE_LAYOUT;
}

/** The logo, the tile rows and the community row, plus the padding around them. */
export const START_PAGE_LOGO_SIZE = 52;
/** `theme.spacing[8]` between the tiles and the scroll content's top padding, in the dual layout. */
const START_PAGE_COMMUNITY_HEIGHT = 24;
/** `HEADER_INNER_HEIGHT` (36) + `theme.spacing[2]` (8) under the community row, at `md`. */
const START_PAGE_COMMUNITY_PADDING = 44;
/** The tile row's gap between tiles (`theme.spacing[3]`). */
const START_PAGE_TILE_GAP = 12;
/** Upstream's tile width at `md`; two of them plus the gap fill the 452dp measure. */
const START_PAGE_TILE_WIDTH = 220;

export interface TopStartPageMetrics {
  rows: number;
  /** Height of the tile block, both rows and the gap between them. */
  tilesHeight: number;
  totalHeight: number;
}

/**
 * Measures the start page for `tileCount` tiles.
 *
 * In the dual layout every tile sits in one row, so the block is one tile tall however many the host
 * offers; upstream fits `floor((maxWidth + gap) / (tileWidth + gap))` per row and wraps the rest.
 */
export function measureTopStartPageLayout(
  layout: TopStartPageLayout,
  tileCount: number,
): TopStartPageMetrics {
  const columns = layout.tilesSingleRow
    ? Math.max(1, tileCount)
    : Math.max(
        1,
        Math.floor(
          (layout.tilesMaxWidth + START_PAGE_TILE_GAP) /
            (START_PAGE_TILE_WIDTH + START_PAGE_TILE_GAP),
        ),
      );
  const rows = Math.max(1, Math.ceil(tileCount / columns));
  const tilesHeight = layout.tileMinHeight * rows + START_PAGE_TILE_GAP * (rows - 1);
  return {
    rows,
    tilesHeight,
    totalHeight:
      layout.contentPadding * 2 +
      START_PAGE_LOGO_SIZE +
      layout.logoMarginBottom +
      layout.tilesMarginTop +
      tilesHeight +
      START_PAGE_COMMUNITY_HEIGHT +
      START_PAGE_COMMUNITY_PADDING,
  };
}

/**
 * THOR(p2-31) item 5: whether this upper browser pane's address bar may be edited, and the request
 * that opens it. `false`/no-op with the switch off, where the upstream row is read-only.
 */
export const useThorBrowserAddressEditRequest: typeof import("./dual-screen/top/browser-address-edit").useBrowserAddressEditRequest =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/browser-address-edit") as typeof import("./dual-screen/top/browser-address-edit")
      ).useBrowserAddressEditRequest
    : () => false;

export const consumeThorBrowserAddressEdit: typeof import("./dual-screen/top/browser-address-edit").consumeBrowserAddressEdit =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/browser-address-edit") as typeof import("./dual-screen/top/browser-address-edit")
      ).consumeBrowserAddressEdit
    : () => {};

/**
 * THOR(p2-31) item 5: the address typed on the upper screen, normalized for a WebView. `null` when
 * the address is not one a browser tab can open, and also with the switch off, where no entry asks
 * for an address at all.
 */
export const normalizeThorBrowserAddress: typeof import("./dual-screen/console/browser-address").normalizeBrowserAddress =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/console/browser-address") as typeof import("./dual-screen/console/browser-address")
      ).normalizeBrowserAddress
    : () => null;

/**
 * THOR(p2-31) item 5: both "open a URL" entries — the lower screen's "more" tile and the command
 * palette's row — open a blank browser tab on the upper screen with its address bar ready. With the
 * switch off no entry offers this and the call is a no-op.
 */
export function openThorUpperBrowserAddress(): void {
  if (!THOR_DUAL_ENABLED) return;
  // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
  (
    require("./dual-screen/console/open-browser-target") as typeof import("./dual-screen/console/open-browser-target")
  ).openUpperBrowserAddressTarget();
}
