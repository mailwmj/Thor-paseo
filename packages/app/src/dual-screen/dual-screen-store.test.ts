import { beforeEach, describe, expect, it } from "vitest";
import { IDLE_DUAL_STATE, type BottomImeInset, type DualState } from "./native";
import { computeDualActive, toDp, useDualScreenStore } from "./dual-screen-store";

function dualState(overrides: Partial<DualState> = {}): DualState {
  return {
    sequence: 1,
    surfaceMounted: true,
    displayOn: true,
    foreground: true,
    displayId: 4,
    generation: 1,
    reason: "test",
    ...overrides,
  };
}

function imeInset(overrides: Partial<BottomImeInset> = {}): BottomImeInset {
  return { sequence: 1, generation: 1, bottomPx: 603, densityDpi: 369, ...overrides };
}

describe("computeDualActive", () => {
  it("is on only when the surface is mounted, the display is on and the app is in front", () => {
    expect(computeDualActive(dualState())).toBe(true);
    expect(computeDualActive(dualState({ surfaceMounted: false }))).toBe(false);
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

    store.applyDualState(dualState());
    expect(useDualScreenStore.getState().dual.surfaceMounted).toBe(true);

    // Bottom display switched off.
    store.applyDualState(dualState({ displayOn: false, generation: 2, sequence: 2 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applyDualState(dualState({ generation: 3, sequence: 3 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);

    // Surface unmounted.
    store.applyDualState(dualState({ surfaceMounted: false, generation: 4, sequence: 4 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    // Activity in the background: the surface is still mounted, but it is not visible.
    store.applyDualState(dualState({ foreground: false, generation: 5, sequence: 5 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applyDualState(dualState({ generation: 6, sequence: 6 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);
  });

  it("starts from the native snapshot so a cold start does not report the initial idle state", () => {
    useDualScreenStore.getState().applySnapshot({
      sequence: 7,
      dual: dualState({ generation: 7, sequence: 7 }),
      metrics: { sequence: 7, generation: 7, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset({ generation: 7, bottomPx: 0, sequence: 7 }),
    });

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(true);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
    expect(state.surface?.heightDp).toBeCloseTo(468.29, 2);
    expect(state.ime.bottomDp).toBe(0);
  });

  it("drops IME values produced by a window that no longer exists", () => {
    const store = useDualScreenStore.getState();

    store.applyImeInset(imeInset());
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);

    // The window was unmounted and the surface remounted: epoch 2 publishes the reset.
    store.applyDualState(dualState({ surfaceMounted: false, generation: 2, sequence: 2 }));
    store.applyImeInset(imeInset({ generation: 2, bottomPx: 0, sequence: 3 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);

    // A late event from the dead window must not bring the value back, even though its sequence is
    // the newest one seen.
    store.applyImeInset(imeInset({ generation: 1, sequence: 4 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);
  });

  it("keeps the surface size of the current window and drops an older window's", () => {
    const store = useDualScreenStore.getState();

    store.applySurfaceMetrics({
      sequence: 1,
      generation: 1,
      widthPx: 1240,
      heightPx: 1080,
      densityDpi: 369,
    });
    expect(useDualScreenStore.getState().surface?.widthDp).toBeCloseTo(537.67, 2);

    store.applySurfaceMetrics({
      sequence: 2,
      generation: 2,
      widthPx: 1000,
      heightPx: 800,
      densityDpi: 320,
    });
    expect(useDualScreenStore.getState().surface?.widthDp).toBe(500);

    store.applySurfaceMetrics({
      sequence: 3,
      generation: 1,
      widthPx: 1240,
      heightPx: 1080,
      densityDpi: 369,
    });
    expect(useDualScreenStore.getState().surface?.widthDp).toBe(500);
  });

  it("publishes nothing of the old window when the surface unmounts", () => {
    const store = useDualScreenStore.getState();
    store.applySurfaceMetrics({
      sequence: 1,
      generation: 1,
      widthPx: 1240,
      heightPx: 1080,
      densityDpi: 369,
    });
    store.applyImeInset(imeInset({ sequence: 2 }));

    store.applyDualState(dualState({ surfaceMounted: false, generation: 2, sequence: 3 }));

    const state = useDualScreenStore.getState();
    expect(state.surface).toBeNull();
    expect(state.ime.bottomDp).toBe(0);
  });

  it("ignores a payload whose sequence is not newer than what is already applied", () => {
    const store = useDualScreenStore.getState();

    store.applyImeInset(imeInset({ sequence: 5 }));
    // Same sequence: a duplicate delivery, not new information.
    store.applyImeInset(imeInset({ sequence: 5, bottomPx: 0 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);

    // A snapshot published before that event must not overwrite it, even at the same generation.
    store.applySnapshot({
      sequence: 4,
      dual: dualState({ sequence: 4 }),
      metrics: null,
      ime: imeInset({ sequence: 4, bottomPx: 0 }),
    });
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);
    expect(useDualScreenStore.getState().sequence).toBe(5);
  });

  it("takes a newer snapshot as the whole truth", () => {
    const store = useDualScreenStore.getState();
    store.applyDualState(dualState({ sequence: 1 }));

    store.applySnapshot({
      sequence: 9,
      dual: dualState({ surfaceMounted: false, generation: 9, sequence: 9 }),
      metrics: null,
      ime: imeInset({ generation: 9, bottomPx: 0, sequence: 9 }),
    });

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(false);
    expect(state.surface).toBeNull();
    expect(state.ime.bottomDp).toBe(0);
    expect(state.sequence).toBe(9);
  });
});
