import { describe, expect, it } from "vitest";

import { pickInDirection, type ThorFocusRect } from "./focus-geometry";

/** A rect from its centre, so a test reads like the picture it describes. */
function at(id: string, centerX: number, centerY: number, size = 40) {
  const rect: ThorFocusRect = {
    x: centerX - size / 2,
    y: centerY - size / 2,
    width: size,
    height: size,
  };
  return { key: id, rect };
}

const list = [at("a", 100, 100), at("b", 100, 200), at("c", 100, 300), at("d", 400, 200)];

describe("pickInDirection", () => {
  it("moves to the next row down", () => {
    expect(pickInDirection(list[0]!.rect, list, "down")).toBe("b");
    expect(pickInDirection(list[1]!.rect, list, "down")).toBe("c");
  });

  it("moves back up", () => {
    expect(pickInDirection(list[2]!.rect, list, "up")).toBe("b");
  });

  it("ignores everything behind it", () => {
    expect(pickInDirection(list[0]!.rect, list, "up")).toBeNull();
    expect(pickInDirection(list[0]!.rect, list, "left")).toBeNull();
  });

  it("prefers its own column over a nearer row in the next one", () => {
    // Straight on is 200 away; the nearer row is 100 down but 60 across, and its sideways offset
    // counts double (100 + 120 = 220). Without the doubling the cursor would drift into the next
    // column on every second press.
    const candidates = [at("column", 100, 300), at("side", 160, 200)];
    expect(pickInDirection(at("from", 100, 100).rect, candidates, "down")).toBe("column");
  });

  it("crosses columns when that is the only way", () => {
    expect(pickInDirection(list[1]!.rect, list, "right")).toBe("d");
    expect(pickInDirection(list[3]!.rect, list, "left")).toBe("b");
  });

  it("finds nothing in an empty or all-behind set", () => {
    expect(pickInDirection(list[1]!.rect, [], "down")).toBeNull();
    expect(pickInDirection(list[1]!.rect, [at("same", 100, 200)], "down")).toBeNull();
  });

  it("keeps the first of two equally good candidates", () => {
    const candidates = [at("first", 60, 200), at("second", 140, 200)];
    expect(pickInDirection(at("from", 100, 100).rect, candidates, "down")).toBe("first");
  });

  it("gives the same row's press to the preferred candidate (card R1-03)", () => {
    // The question card's action bar: Ⓑ on the left, Ⓐ on the right, both under a full-width option
    // row and the same distance from it. ↓ has to reach Ⓐ, so it is the one marked preferred.
    const candidates = [
      { ...at("dismiss", 60, 200), preferred: false },
      { ...at("primary", 140, 200), preferred: true },
    ];
    expect(pickInDirection(at("last-option", 100, 100).rect, candidates, "down")).toBe("primary");
    // The compact action bar hangs both buttons on the right, so Ⓐ sits further sideways than Ⓑ;
    // the press into their row is still the same press, and it is Ⓐ that takes it.
    const rightHung = [
      { ...at("dismiss", 280, 200), preferred: false },
      { ...at("primary", 420, 200), preferred: true },
    ];
    expect(pickInDirection(at("last-option", 100, 100).rect, rightHung, "down")).toBe("primary");
    // A preferred candidate does not win a press that is not on its own row.
    expect(
      pickInDirection(
        at("from", 100, 100).rect,
        [at("near", 100, 200), { ...at("far", 100, 300), preferred: true }],
        "down",
      ),
    ).toBe("near");
  });
});
