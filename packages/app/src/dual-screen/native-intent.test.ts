import { describe, expect, it } from "vitest";
import { resolveThorSystemPath } from "./native-intent";

describe("resolveThorSystemPath", () => {
  it("redirects paseo://pair#offer=x to /", () => {
    expect(resolveThorSystemPath("paseo://pair#offer=x")).toBe("/");
  });

  it("redirects paseo-thor://pair#offer=x to /", () => {
    expect(resolveThorSystemPath("paseo-thor://pair#offer=x")).toBe("/");
  });

  it("redirects /pair to /", () => {
    expect(resolveThorSystemPath("/pair")).toBe("/");
  });

  it("redirects pair?x=1 to /", () => {
    expect(resolveThorSystemPath("pair?x=1")).toBe("/");
  });

  it("redirects pair links with other schemes, trailing slashes, or no fragment to /", () => {
    expect(resolveThorSystemPath("paseo://pair")).toBe("/");
    expect(resolveThorSystemPath("paseo-thor://pair/")).toBe("/");
    expect(resolveThorSystemPath("paseo:///pair#offer=x")).toBe("/");
    expect(resolveThorSystemPath("custom://pair#connect=x")).toBe("/");
    expect(resolveThorSystemPath("https://app.paseo.sh/pair#offer=x")).toBe("/");
    expect(resolveThorSystemPath("pair")).toBe("/");
  });

  it("keeps normal path /settings unchanged", () => {
    expect(resolveThorSystemPath("/settings")).toBe("/settings");
  });

  it("keeps non-pair paths and deep links unchanged", () => {
    expect(resolveThorSystemPath("paseo://settings")).toBe("paseo://settings");
    expect(resolveThorSystemPath("paseo://h/server-1/agent/agent-1")).toBe(
      "paseo://h/server-1/agent/agent-1",
    );
    expect(resolveThorSystemPath("paseo://pair/extra")).toBe("paseo://pair/extra");
    expect(resolveThorSystemPath("/pairing")).toBe("/pairing");
    expect(resolveThorSystemPath("/settings?next=/pair")).toBe("/settings?next=/pair");
    expect(resolveThorSystemPath("relay://relay.example:443/srv_1?key=abc")).toBe(
      "relay://relay.example:443/srv_1?key=abc",
    );
    expect(resolveThorSystemPath("paseo://#offer=x")).toBe("paseo://#offer=x");
    expect(resolveThorSystemPath("https://pair/")).toBe("https://pair/");
  });
});
