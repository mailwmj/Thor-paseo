// THOR(pair-deep-link): verify `+native-intent.tsx` omits `redirectSystemPath` in single-screen
// builds and redirects pairing deep links in dual-screen builds.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NativeIntent } from "expo-router";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadNativeIntent(thorDual: string | undefined): Promise<NativeIntent> {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", thorDual);
  return await import("@/app/+native-intent");
}

describe("+native-intent redirectSystemPath", () => {
  it("exports redirectSystemPath as undefined when EXPO_PUBLIC_THOR_DUAL is unset or off", async () => {
    const unsetIntent = await loadNativeIntent(undefined);
    expect(unsetIntent.redirectSystemPath).toBeUndefined();

    const offIntent = await loadNativeIntent("0");
    expect(offIntent.redirectSystemPath).toBeUndefined();
  });

  it("redirects pairing deep links and preserves normal paths when EXPO_PUBLIC_THOR_DUAL=1", async () => {
    const dualIntent = await loadNativeIntent("1");
    const redirect = dualIntent.redirectSystemPath;
    expect(typeof redirect).toBe("function");
    if (!redirect) {
      throw new Error("Expected +native-intent.tsx to export redirectSystemPath in dual builds");
    }

    expect(redirect({ path: "paseo://pair#offer=x", initial: true })).toBe("/");
    expect(redirect({ path: "paseo://pair#offer=x", initial: false })).toBe("/");
    expect(redirect({ path: "paseo-thor://pair#offer=x", initial: true })).toBe("/");
    expect(redirect({ path: "paseo-thor://pair#offer=x", initial: false })).toBe("/");
    expect(redirect({ path: "/settings", initial: true })).toBe("/settings");
    expect(redirect({ path: "/settings", initial: false })).toBe("/settings");
  });
});
