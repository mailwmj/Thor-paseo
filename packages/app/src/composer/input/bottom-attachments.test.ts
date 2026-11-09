import { describe, expect, it } from "vitest";
import { resolveShowsAttachButton } from "./bottom-attachments";

describe("resolveShowsAttachButton", () => {
  it("withholds the attachment button on the lower surface", () => {
    expect(resolveShowsAttachButton({ showAttachments: true, isBottomSurface: true })).toBe(false);
  });

  it("keeps it on the upper surface and in single-screen mode", () => {
    expect(resolveShowsAttachButton({ showAttachments: true, isBottomSurface: false })).toBe(true);
  });

  it("keeps it out of modes without attachments, such as a terminal prompt", () => {
    expect(resolveShowsAttachButton({ showAttachments: false, isBottomSurface: false })).toBe(
      false,
    );
  });
});
