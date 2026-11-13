import { describe, expect, test } from "vitest";

import { resolveTerminalStickScroll } from "./terminal-stick-scroll";

const ROW_HEIGHT = 20;

describe("terminal stick scroll", () => {
  test("a push of one row's height moves one row", () => {
    const step = resolveTerminalStickScroll({
      deltaDp: ROW_HEIGHT,
      rowHeight: ROW_HEIGHT,
      owedRows: 0,
    });

    expect(step.rows).toBe(1);
    expect(step.owedRows).toBe(0);
  });

  test("two half-row pushes move one row between them", () => {
    const first = resolveTerminalStickScroll({
      deltaDp: ROW_HEIGHT / 2,
      rowHeight: ROW_HEIGHT,
      owedRows: 0,
    });
    expect(first.rows).toBe(0);
    expect(first.owedRows).toBeCloseTo(0.5, 6);

    const second = resolveTerminalStickScroll({
      deltaDp: ROW_HEIGHT / 2,
      rowHeight: ROW_HEIGHT,
      owedRows: first.owedRows,
    });
    expect(second.rows).toBe(1);
    expect(second.owedRows).toBeCloseTo(0, 6);
  });

  test("reversing spends what was owed before scrolling back", () => {
    const back = resolveTerminalStickScroll({
      deltaDp: -ROW_HEIGHT / 2,
      rowHeight: ROW_HEIGHT,
      owedRows: 0.5,
    });

    expect(back.rows).toBe(0);
    expect(back.owedRows).toBeCloseTo(0, 6);
  });

  test("a full row's push with half a row owed moves one row and keeps the rest", () => {
    const step = resolveTerminalStickScroll({
      deltaDp: -ROW_HEIGHT * 1.5,
      rowHeight: ROW_HEIGHT,
      owedRows: 0.5,
    });

    expect(step.rows).toBe(-1);
    expect(step.owedRows).toBeCloseTo(0, 6);
  });

  test("a row height or a push that is not a number moves nothing and keeps what is owed", () => {
    for (const input of [
      { deltaDp: 20, rowHeight: 0, owedRows: 0.25 },
      { deltaDp: Number.NaN, rowHeight: ROW_HEIGHT, owedRows: 0.25 },
    ]) {
      const step = resolveTerminalStickScroll(input);

      expect(step.rows).toBe(0);
      expect(step.owedRows).toBeCloseTo(0.25, 6);
    }
  });
});
