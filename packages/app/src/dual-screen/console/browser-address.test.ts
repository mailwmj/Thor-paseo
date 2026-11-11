import { describe, expect, it } from "vitest";
import { normalizeBrowserAddress } from "./browser-address";

describe("normalizeBrowserAddress", () => {
  it("keeps an address that already carries a scheme a browser can open", () => {
    expect(normalizeBrowserAddress("http://devbox.example.ts.net:3000")).toBe(
      "http://devbox.example.ts.net:3000/",
    );
    expect(normalizeBrowserAddress(" https://devbox.example.ts.net/app ")).toBe(
      "https://devbox.example.ts.net/app",
    );
  });

  it("fills in the scheme the person left out", () => {
    // A development server without TLS: a loopback host or an explicit port is clear text.
    expect(normalizeBrowserAddress("localhost:5173")).toBe("http://localhost:5173/");
    expect(normalizeBrowserAddress("127.0.0.1:8080/app")).toBe("http://127.0.0.1:8080/app");
    expect(normalizeBrowserAddress("devbox.example.ts.net:3000")).toBe(
      "http://devbox.example.ts.net:3000/",
    );
    // A bare name has no reason to be clear text.
    expect(normalizeBrowserAddress("devbox.example.ts.net")).toBe("https://devbox.example.ts.net/");
    // A scheme-relative address means the https it implies.
    expect(normalizeBrowserAddress("//devbox.example.ts.net/app")).toBe(
      "https://devbox.example.ts.net/app",
    );
  });

  it("refuses an address a browser tab cannot load", () => {
    expect(normalizeBrowserAddress("")).toBeNull();
    expect(normalizeBrowserAddress("   ")).toBeNull();
    // Nothing here is a host, and a search phrase is not an address.
    expect(normalizeBrowserAddress("what is on the dev server")).toBeNull();
    expect(normalizeBrowserAddress("http://")).toBeNull();
    // These belong to the system, not to a WebView.
    expect(normalizeBrowserAddress("mailto:someone@example.com")).toBeNull();
    expect(normalizeBrowserAddress("file:///sdcard/page.html")).toBeNull();
    expect(normalizeBrowserAddress("javascript:alert(1)")).toBeNull();
  });
});
