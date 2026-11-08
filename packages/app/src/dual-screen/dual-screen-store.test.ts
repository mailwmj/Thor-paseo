import { beforeEach, describe, expect, it } from "vitest";
import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type BottomImeInset,
  type BottomSurfaceMetrics,
  type DualSnapshot,
  type DualState,
} from "./native";
import { computeDualActive, toDp, useDualScreenStore } from "./dual-screen-store";

function dualState(overrides: Partial<DualState> = {}): DualState {
  // Native never reports a hidden-but-unmounted or visible-but-unmounted surface; keep the pair
  // consistent unless a test overrides it on purpose.
  return {
    surfaceMounted: true,
    surfaceVisible: true,
    displayOn: true,
    foreground: true,
    displayId: 4,
    generation: 1,
    reason: "test",
    ...overrides,
  };
}

function metrics(overrides: Partial<BottomSurfaceMetrics> = {}): BottomSurfaceMetrics {
  return { generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369, ...overrides };
}

function ime(overrides: Partial<BottomImeInset> = {}): BottomImeInset {
  return { generation: 1, bottomPx: 603, densityDpi: 369, ...overrides };
}

function snapshot(overrides: Partial<DualSnapshot> = {}): DualSnapshot {
  return {
    sequence: 1,
    reason: "test",
    dual: dualState(),
    metrics: metrics(),
    ime: ime({ bottomPx: 0 }),
    ...overrides,
  };
}

describe("computeDualActive", () => {
  it("is on only when the bottom window is visible, its display is on and the app is in front", () => {
    expect(computeDualActive(dualState())).toBe(true);
    // A suspended window keeps its surface but is hidden: waiting for a settled density leaves it
    // exactly like this, and that must not count as dual-screen mode.
    expect(computeDualActive(dualState({ surfaceVisible: false }))).toBe(false);
    expect(computeDualActive(dualState({ surfaceMounted: false, surfaceVisible: false }))).toBe(
      false,
    );
    expect(computeDualActive(dualState({ displayOn: false }))).toBe(false);
    expect(computeDualActive(dualState({ foreground: false }))).toBe(false);
    expect(computeDualActive(IDLE_DUAL_STATE)).toBe(false);
  });
});

describe("toDp", () => {
  it("keeps the fraction instead of rounding the bottom screen's density", () => {
    // 1240px at 369dpi is 537.7dp, not 538.
    expect(toDp(1240, 369)).toBeCloseTo(537.67, 2);
    expect(toDp(603, 369)).toBeCloseTo(261.46, 2);
    expect(toDp(100, 0)).toBe(0);
  });
});

describe("dual-screen store", () => {
  beforeEach(() => {
    useDualScreenStore.getState().reset();
  });

  it("follows every native transition that leaves dual-screen mode", () => {
    const store = useDualScreenStore.getState();

    store.applySnapshot(snapshot({ sequence: 1 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);

    // Bottom display switched off.
    store.applySnapshot(
      snapshot({ sequence: 2, dual: dualState({ displayOn: false, generation: 2 }) }),
    );
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applySnapshot(snapshot({ sequence: 3, dual: dualState({ generation: 3 }) }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);

    // Surface unmounted.
    store.applySnapshot(
      snapshot({
        sequence: 4,
        dual: dualState({ surfaceMounted: false, surfaceVisible: false, generation: 4 }),
      }),
    );
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    // Suspended (hidden) while the surface still exists.
    store.applySnapshot(
      snapshot({
        sequence: 5,
        dual: dualState({ surfaceVisible: false, generation: 5 }),
        metrics: null,
      }),
    );
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    // Activity in the background.
    store.applySnapshot(
      snapshot({ sequence: 6, dual: dualState({ foreground: false, generation: 6 }) }),
    );
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applySnapshot(snapshot({ sequence: 7, dual: dualState({ generation: 7 }) }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);
  });

  it("starts from the native snapshot so a cold start does not report the initial idle state", () => {
    useDualScreenStore.getState().applySnapshot(
      snapshot({
        sequence: 7,
        dual: dualState({ generation: 7 }),
        metrics: metrics({ generation: 7 }),
        ime: ime({ generation: 7, bottomPx: 0 }),
      }),
    );

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(true);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
    expect(state.surface?.heightDp).toBeCloseTo(468.29, 2);
    expect(state.ime.bottomDp).toBe(0);
  });

  it("keeps the whole newer state, including fields the older payload also carried", () => {
    const store = useDualScreenStore.getState();

    // Snapshot 10 describes a visible surface of 537.7dp with the keyboard closed.
    store.applySnapshot(snapshot({ sequence: 10 }));

    // A later snapshot 11 carries a new keyboard height *and* the same geometry/facts, because
    // native publishes the whole state — nothing is lost by dropping the older one.
    store.applySnapshot(snapshot({ sequence: 11, ime: ime({ bottomPx: 603 }) }));

    const state = useDualScreenStore.getState();
    expect(state.ime.bottomDp).toBeCloseTo(261.46, 2);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
    expect(computeDualActive(state.dual)).toBe(true);
  });

  it("ignores a snapshot that is not newer, so a slow read cannot roll the state back", () => {
    const store = useDualScreenStore.getState();

    // The keyboard opens (sequence 11) while the startup snapshot (10) is still in flight.
    store.applySnapshot(snapshot({ sequence: 11, ime: ime({ bottomPx: 603 }) }));
    store.applySnapshot(snapshot({ sequence: 10, ime: ime({ bottomPx: 0 }) }));

    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);
    expect(useDualScreenStore.getState().sequence).toBe(11);

    // Same sequence twice is a duplicate delivery, not new information.
    store.applySnapshot(snapshot({ sequence: 11, ime: ime({ bottomPx: 0 }) }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);
  });

  it("publishes nothing of the old window when the surface goes away", () => {
    const store = useDualScreenStore.getState();
    store.applySnapshot(snapshot({ sequence: 1, ime: ime({ bottomPx: 603 }) }));

    store.applySnapshot(
      snapshot({
        sequence: 2,
        dual: dualState({ surfaceMounted: false, surfaceVisible: false, generation: 2 }),
        metrics: null,
        ime: ZERO_IME_INSET,
      }),
    );

    const state = useDualScreenStore.getState();
    expect(state.surface).toBeNull();
    expect(state.ime.bottomDp).toBe(0);
  });
});
