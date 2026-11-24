// THOR(pair-deep-link): verify `+native-intent.tsx` preserves single-screen behavior when the
// dual-screen build flag is unset.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NativeIntent } from "expo-router";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("+native-intent redirectSystemPath in single-screen builds", () => {
  it("returns every path unchanged when EXPO_PUBLIC_THOR_DUAL is unset", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", undefined);

    const nativeIntent: NativeIntent = await import("@/app/+native-intent");
    const redirect = nativeIntent.redirectSystemPath;
    if (!redirect) {
      throw new Error("Expected +native-intent.tsx to export redirectSystemPath");
    }

    expect(redirect({ path: "paseo://pair#offer=x", initial: true })).toBe("paseo://pair#offer=x");
    expect(redirect({ path: "paseo-thor://pair#offer=x", initial: false })).toBe(
      "paseo-thor://pair#offer=x",
    );
    expect(redirect({ path: "/pair", initial: true })).toBe("/pair");
    expect(redirect({ path: "pair?x=1", initial: false })).toBe("pair?x=1");
    expect(redirect({ path: "/settings", initial: true })).toBe("/settings");
  });
});
