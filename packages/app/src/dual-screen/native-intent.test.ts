import { describe, expect, it } from "vitest";
import { resolveThorSystemPath } from "./native-intent";

describe("resolveThorSystemPath", () => {
  describe("when dual-screen mode is enabled", () => {
    it("redirects paseo://pair#offer=x to /", () => {
      expect(resolveThorSystemPath({ path: "paseo://pair#offer=x", isDualEnabled: true })).toBe(
        "/",
      );
    });

    it("redirects paseo-thor://pair#offer=x to /", () => {
      expect(
        resolveThorSystemPath({ path: "paseo-thor://pair#offer=x", isDualEnabled: true }),
      ).toBe("/");
    });

    it("redirects /pair to /", () => {
      expect(resolveThorSystemPath({ path: "/pair", isDualEnabled: true })).toBe("/");
    });

    it("redirects pair?x=1 to /", () => {
      expect(resolveThorSystemPath({ path: "pair?x=1", isDualEnabled: true })).toBe("/");
    });

    it("redirects pair links with other schemes, trailing slashes, or no fragment to /", () => {
      expect(resolveThorSystemPath({ path: "paseo://pair", isDualEnabled: true })).toBe("/");
      expect(resolveThorSystemPath({ path: "paseo-thor://pair/", isDualEnabled: true })).toBe("/");
      expect(resolveThorSystemPath({ path: "paseo:///pair#offer=x", isDualEnabled: true })).toBe(
        "/",
      );
      expect(resolveThorSystemPath({ path: "custom://pair#connect=x", isDualEnabled: true })).toBe(
        "/",
      );
      expect(
        resolveThorSystemPath({ path: "https://app.paseo.sh/pair#offer=x", isDualEnabled: true }),
      ).toBe("/");
      expect(resolveThorSystemPath({ path: "pair", isDualEnabled: true })).toBe("/");
    });

    it("keeps normal path /settings unchanged", () => {
      expect(resolveThorSystemPath({ path: "/settings", isDualEnabled: true })).toBe("/settings");
    });

    it("keeps non-pair paths and deep links unchanged", () => {
      expect(resolveThorSystemPath({ path: "paseo://settings", isDualEnabled: true })).toBe(
        "paseo://settings",
      );
      expect(
        resolveThorSystemPath({ path: "paseo://h/server-1/agent/agent-1", isDualEnabled: true }),
      ).toBe("paseo://h/server-1/agent/agent-1");
      expect(resolveThorSystemPath({ path: "paseo://pair/extra", isDualEnabled: true })).toBe(
        "paseo://pair/extra",
      );
      expect(resolveThorSystemPath({ path: "/pairing", isDualEnabled: true })).toBe("/pairing");
      expect(resolveThorSystemPath({ path: "/settings?next=/pair", isDualEnabled: true })).toBe(
        "/settings?next=/pair",
      );
      expect(
        resolveThorSystemPath({
          path: "relay://relay.example:443/srv_1?key=abc",
          isDualEnabled: true,
        }),
      ).toBe("relay://relay.example:443/srv_1?key=abc");
      expect(resolveThorSystemPath({ path: "paseo://#offer=x", isDualEnabled: true })).toBe(
        "paseo://#offer=x",
      );
      expect(resolveThorSystemPath({ path: "https://pair/", isDualEnabled: true })).toBe(
        "https://pair/",
      );
    });
  });

  describe("when dual-screen mode is disabled (single-screen)", () => {
    it("returns paseo://pair#offer=x unchanged", () => {
      expect(resolveThorSystemPath({ path: "paseo://pair#offer=x", isDualEnabled: false })).toBe(
        "paseo://pair#offer=x",
      );
    });

    it("returns paseo-thor://pair#offer=x unchanged", () => {
      expect(
        resolveThorSystemPath({ path: "paseo-thor://pair#offer=x", isDualEnabled: false }),
      ).toBe("paseo-thor://pair#offer=x");
    });

    it("returns /pair unchanged", () => {
      expect(resolveThorSystemPath({ path: "/pair", isDualEnabled: false })).toBe("/pair");
    });

    it("returns pair?x=1 unchanged", () => {
      expect(resolveThorSystemPath({ path: "pair?x=1", isDualEnabled: false })).toBe("pair?x=1");
    });

    it("returns normal path /settings unchanged", () => {
      expect(resolveThorSystemPath({ path: "/settings", isDualEnabled: false })).toBe("/settings");
    });
  });
});
