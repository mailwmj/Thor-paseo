import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IDLE_DUAL_STATE, ZERO_IME_INSET } from "./native-contract";
import * as platformNative from "./native";

describe("dual-screen native contract", () => {
  it("defines the idle constants on a module with no platform suffix", () => {
    expect(IDLE_DUAL_STATE.surfaceMounted).toBe(false);
    expect(IDLE_DUAL_STATE.surfaceVisible).toBe(false);
    expect(ZERO_IME_INSET).toStrictEqual({ generation: 0, bottomPx: 0, densityDpi: 0 });
  });

  it("re-exports the contract through the no-op module", () => {
    expect(platformNative.IDLE_DUAL_STATE).toBe(IDLE_DUAL_STATE);
    expect(platformNative.ZERO_IME_INSET).toBe(ZERO_IME_INSET);
  });

  it("never reaches the contract through a specifier Metro resolves per platform", () => {
    // Metro resolves "./native" inside native.android.ts to native.android.ts itself, so a shared
    // constant imported that way has no definition on Android only (gate A cold-start crash).
    for (const file of ["./native.ts", "./native.android.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      const platformSpecifiers = source
        .split("\n")
        .filter((line) => /from\s+"\.\/native"/.test(line));
      expect(platformSpecifiers).toStrictEqual([]);
    }
  });

  it("re-exports the contract from every platform module", () => {
    // Callers import from "./native", which is native.android.ts on Android: that file has to
    // re-export the constants too, not just import them for its own use.
    for (const file of ["./native.ts", "./native.android.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).toContain('export * from "./native-contract"');
    }
  });
});
