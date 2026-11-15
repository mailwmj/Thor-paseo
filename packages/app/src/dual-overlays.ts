import type { ReactElement } from "react";
import { THOR_DUAL_ENABLED } from "./dual-build-flag";

/**
 * The lower screen's overlay helpers, for upstream files.
 *
 * Upstream code (`composer/index.tsx`, `panels/agent-tracks.tsx`) must not import anything under
 * `src/dual-screen/`: an ordinary build inlines `THOR_DUAL_ENABLED` as false, and nothing in that
 * directory may be evaluated. Everything here is a no-op with the switch off, so the upstream
 * behaviour is exactly what it was before the card.
 *
 * Types come from `typeof import(...)`, which is erased at build time — the grep for upstream
 * `@/dual-screen` imports stays empty.
 */

/**
 * Overlay form factor for a surface. With the switch off there is only one screen, so the caller
 * falls back to the window breakpoint (`undefined`).
 */
export const resolveOverlayCompactLayout: typeof import("./dual-screen/overlays/surface-compact").resolveOverlayCompactLayout =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/overlays/surface-compact") as typeof import("./dual-screen/overlays/surface-compact")
      ).resolveOverlayCompactLayout
    : () => undefined;

type PickerFocusTarget = Parameters<
  typeof import("./dual-screen/overlays/picker-focus").runWithPickerFocus
>[0];

const runWithPickerFocusOff = async <T>(
  _target: PickerFocusTarget,
  run: () => Promise<T>,
): Promise<T> => run();

/** Runs a system picker and returns focus to the lower input. Single-screen: just the picker. */
export const runWithPickerFocus: typeof import("./dual-screen/overlays/picker-focus").runWithPickerFocus =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/overlays/picker-focus") as typeof import("./dual-screen/overlays/picker-focus")
      ).runWithPickerFocus
    : runWithPickerFocusOff;

/**
 * Asks a confirmation on the lower screen. `undefined` with the switch off, where callers fall back
 * to `utils/confirm-dialog.ts` as they always did.
 */
export const confirmBottomDialog:
  | typeof import("./dual-screen/overlays/bottom-confirm-dialog").confirmBottomDialog
  | undefined = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
    (
      require("./dual-screen/overlays/bottom-confirm-dialog") as typeof import("./dual-screen/overlays/bottom-confirm-dialog")
    ).confirmBottomDialog
  : undefined;

// THOR(git-console): the lower screen's diff pill opens the lower Git page, not an upper Changes tab.
// THOR(lower-tabs): Git is a subpage of "more" now, so the store remembers which page to open.
export function showBottomGitTab(): void {
  if (!THOR_DUAL_ENABLED) return;
  // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
  (
    require("./dual-screen/console/console-tab-store") as typeof import("./dual-screen/console/console-tab-store")
  ).useConsoleTabStore
    .getState()
    .openMoreSubpage("git");
}

// THOR(bottom-conversation): the lower screen asked an upper tab it already shows to flash.
// With the switch off there is no second screen to ask, so nothing ever flashes.
export const useTopTabFlash: typeof import("./dual-screen/console/conversation/flash").useTopTabFlash =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/console/conversation/flash") as typeof import("./dual-screen/console/conversation/flash")
      ).useTopTabFlash
    : () => false;

/**
 * THOR(ux-11) §A-1: the upper tab rail scrolls itself so the chip the lower screen just opened sits
 * fully on it. A no-op with the switch off, where nothing moves the selection from another screen.
 */
type TabRailRevealOptions = Parameters<
  typeof import("./dual-screen/top/tab-rail-reveal").useTabRailReveal
>[0];

const useTabRailRevealOff = (_options: TabRailRevealOptions): void => {};

export const useTabRailReveal: typeof import("./dual-screen/top/tab-rail-reveal").useTabRailReveal =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/tab-rail-reveal") as typeof import("./dual-screen/top/tab-rail-reveal")
      ).useTabRailReveal
    : useTabRailRevealOff;

/**
 * THOR(right-stick): the upper screen's stick scrolls the surface that calls this — the timeline and
 * the read-only file preview do (card P2-14b). Since P2-33 that is the left stick. A hook, not a
 * bare attach, because it has to read which surface the calling tree belongs to before attaching;
 * with the switch off it attaches nothing, so an ordinary build behaves as it always did.
 */
const useUpperScrollSinkOff = (): void => {};

/**
 * THOR(browser): the visible browser tab's own history, for the B key (card P2-15). The desktop
 * pane has no phone equivalent, so this is the native one: it registers while the tab is on
 * screen and detaches when it is not. With the switch off nothing registers, so B keeps its
 * ordinary layers.
 */
const attachBrowserHistoryOff = (): (() => void) => () => {};

export const attachThorBrowserHistory: typeof import("./dual-screen/console/browser-history").attachBrowserHistory =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/console/browser-history") as typeof import("./dual-screen/console/browser-history")
      ).attachBrowserHistory
    : attachBrowserHistoryOff;

/**
 * THOR(browser): the lower screen's "open URL" page, asked for from an upper-screen entry (the
 * command palette's row). A no-op with the switch off, where the caller never offers the row.
 */
export function requestOpenBrowserUrl(): void {
  if (!THOR_DUAL_ENABLED) return;
  // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
  (
    require("./dual-screen/console/console-tab-store") as typeof import("./dual-screen/console/console-tab-store")
  ).useConsoleTabStore
    .getState()
    .openUrlPrompt();
}

export const useUpperScrollSink: typeof import("./dual-screen/keys/upper-scroll-sink").useUpperScrollSink =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/keys/upper-scroll-sink") as typeof import("./dual-screen/keys/upper-scroll-sink")
      ).useUpperScrollSink
    : useUpperScrollSinkOff;

/**
 * THOR(p2-33b): the lower screen's half of the same surface contract — the right stick scrolls the
 * page that calls this, and a surface on the upper screen attaches nothing here. The conversation
 * page is the one upstream surface on both screens: it calls both hooks, and each one attaches only
 * on its own side.
 */
const useLowerScrollSinkOff = (): void => {};

export const useLowerScrollSink: typeof import("./dual-screen/keys/lower-scroll-sink").useLowerScrollSink =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/keys/lower-scroll-sink") as typeof import("./dual-screen/keys/lower-scroll-sink")
      ).useLowerScrollSink
    : useLowerScrollSinkOff;

/**
 * THOR(ux-v2) U-03: the top tab rail's right end names the focused workspace. `null` with the
 * switch off, where the tab strip is one of several ways to orient and the rail has room to spare.
 */
export const ThorTopWorkspaceIdentity:
  | typeof import("./dual-screen/top/workspace-identity").ThorTopWorkspaceIdentity
  | null = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
    (
      require("./dual-screen/top/workspace-identity") as typeof import("./dual-screen/top/workspace-identity")
    ).ThorTopWorkspaceIdentity
  : null;

/**
 * THOR(ux-v2) U-04: the upper screen's draft tab mirrors the lower composer — the labels it names
 * come from there, and only a dual-screen build has anything to mirror. With the switch off the
 * publish is a no-op and the resolution says nothing, so the draft composer behaves as it always
 * did and nothing under `src/dual-screen/` is evaluated.
 */
export const publishDraftMirrorSelection: typeof import("./dual-screen/top/draft-mirror-store").publishDraftMirrorSelection =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/draft-mirror-store") as typeof import("./dual-screen/top/draft-mirror-store")
      ).publishDraftMirrorSelection
    : () => {};

export const clearDraftMirrorSelection: typeof import("./dual-screen/top/draft-mirror-store").clearDraftMirrorSelection =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/draft-mirror-store") as typeof import("./dual-screen/top/draft-mirror-store")
      ).clearDraftMirrorSelection
    : () => {};

const EMPTY_DRAFT_MIRROR_SELECTION: import("./dual-screen/top/draft-mirror-store").DraftMirrorSelection =
  { providerLabel: null, modelLabel: null, thinkingLabel: null };

export const resolveDraftMirrorSelection: typeof import("./dual-screen/top/draft-mirror-store").resolveDraftMirrorSelection =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/top/draft-mirror-store") as typeof import("./dual-screen/top/draft-mirror-store")
      ).resolveDraftMirrorSelection
    : () => EMPTY_DRAFT_MIRROR_SELECTION;

/**
 * THOR(ux-v2) U-04: the mirror itself. Renders nothing with the switch off, which is also where the
 * caller never asks for it: only a dual-screen draft tab shows it.
 */
type DraftMirrorProps = Parameters<
  typeof import("./dual-screen/top/draft-mirror").ThorTopDraftMirror
>[0];

export const ThorTopDraftMirror: (props: DraftMirrorProps) => ReactElement | null =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (require("./dual-screen/top/draft-mirror") as typeof import("./dual-screen/top/draft-mirror"))
        .ThorTopDraftMirror
    : () => null;

/**
 * THOR(speech) P2-16: the lower screen's mic asks the phone's own recognizer instead of the daemon's
 * dictation. With the switch off there is no recognizer to ask and no second screen to type into, so
 * the press stays the caller's own dictation (`press` answers `false`).
 */
type SystemSpeechOptions = Parameters<
  typeof import("./dual-screen/speech/use-system-speech").useSystemSpeech
>[0];

const NO_SYSTEM_SPEECH = {
  enabled: false,
  listening: false,
  processing: false,
  press: () => false,
  start: () => false,
  stop: () => {},
  activate: () => {},
};
const useNoSystemSpeech = (_options: SystemSpeechOptions) => NO_SYSTEM_SPEECH;

export const useSpeechListening: typeof import("./dual-screen/speech/use-system-speech").useSpeechListening =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/speech/use-system-speech") as typeof import("./dual-screen/speech/use-system-speech")
      ).useSpeechListening
    : () => false;

export const useSystemSpeech: typeof import("./dual-screen/speech/use-system-speech").useSystemSpeech =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/speech/use-system-speech") as typeof import("./dual-screen/speech/use-system-speech")
      ).useSystemSpeech
    : useNoSystemSpeech;

/** The mic's recording state for either pipeline; with the switch off only dictation can listen. */
export const resolveMicRecording: typeof import("./dual-screen/speech/use-system-speech").resolveMicRecording =
  THOR_DUAL_ENABLED
    ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
      (
        require("./dual-screen/speech/use-system-speech") as typeof import("./dual-screen/speech/use-system-speech")
      ).resolveMicRecording
    : (dictating) => dictating;

// THOR(bottom-new-workspace): only a dual build can open the lower setup page.
export const openBottomWorkspaceFromProject:
  | typeof import("./dual-screen/console/open-new-workspace").openBottomWorkspaceFromProject
  | undefined = THOR_DUAL_ENABLED
  ? // oxlint-disable-next-line import/no-commonjs -- Conditional require keeps dual-screen out of ordinary builds.
    (
      require("./dual-screen/console/open-new-workspace") as typeof import("./dual-screen/console/open-new-workspace")
    ).openBottomWorkspaceFromProject
  : undefined;
