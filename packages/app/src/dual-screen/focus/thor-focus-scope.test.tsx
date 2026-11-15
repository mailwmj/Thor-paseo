/** @vitest-environment jsdom */
import React, { useCallback, useEffect } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { thorFocus } from "./focus-store";
import { ThorFocusScope, useThorFocusRegistration } from "./thor-focus-scope";
import { ThorFocusRingLayer } from "./thor-focus-ring";

vi.mock("react-native-reanimated", async () => ({
  useReducedMotion: () => false,
}));

const noop = () => {};

/**
 * The corner radius a ring layer drew. React Native Web writes the four corners separately, so
 * reading one of them is what tells a pill from a rounded rectangle.
 */
function cornerRadius(element: HTMLElement): string {
  return element.style.getPropertyValue("border-top-left-radius");
}

// Module scope: the lint rules for inline props are about re-renders, and these record calls.
const selected: string[] = [];
const recordSelection = (tab: string) => {
  selected.push(tab);
};
let activations = 0;
const countActivation = () => {
  activations += 1;
};

/** A row the cursor can land on. Registered without a view, so its rect can be stated outright. */
function FocusRow({
  id,
  top,
  onActivate,
  initial,
  disabled,
  enabled,
  ringLayer,
}: {
  id: string;
  top: number;
  onActivate?: () => void;
  initial?: boolean;
  disabled?: boolean;
  enabled?: boolean;
  ringLayer?: string;
}) {
  const { setRect } = useThorFocusRegistration({
    id,
    radius: 6,
    onActivate,
    initial,
    disabled,
    enabled,
    ringLayer,
  });
  useEffect(() => {
    setRect({ x: 12, y: top, width: 500, height: 64 });
  }, [setRect, top]);
  return <div data-testid={`row-${id}`} />;
}

/** A pill the cursor can land on — a `Button`, a tab segment — drawn with full corners. */
function PillRow({ id }: { id: string }) {
  const { setRect } = useThorFocusRegistration({ id, radius: 22, shape: "pill" });
  useEffect(() => {
    setRect({ x: 12, y: 4, width: 90, height: 44 });
  }, [setRect]);
  return <div data-testid={`pill-${id}`} />;
}

/**
 * The lower screen with one page under its tab bar, named the way the console names it
 * (card R1-01): changing `page` swaps the content without unmounting the tab bar.
 */
function PagedScreen({ page, onSelect }: { page: string; onSelect: (tab: string) => void }) {
  useEffect(() => {
    thorFocus.setPage(page);
  }, [page]);
  return (
    <ThorFocusScope root>
      <ThorFocusScope group="tabbar" initialFocusId="tab-input">
        <TabSegment id="tab-input" left={12} tab="input" onSelect={onSelect} />
        <TabSegment id="tab-status" left={112} tab="status" onSelect={onSelect} />
        <TabSegment id="tab-more" left={212} tab="more" onSelect={onSelect} />
      </ThorFocusScope>
      <ThorFocusScope group="content">{pageBody(page)}</ThorFocusScope>
    </ThorFocusScope>
  );
}

function pageBody(page: string) {
  if (page === "more") {
    return (
      <>
        <FocusRow id="tile-git" top={120} initial />
        <FocusRow id="tile-history" top={192} />
      </>
    );
  }
  if (page.startsWith("more|")) return <FocusRow id="page-back" top={120} />;
  return (
    <>
      <FocusRow id="status-first" top={120} initial />
      <FocusRow id="status-second" top={192} />
    </>
  );
}

/** A tab bar segment: landing on it selects its tab, the way the real segments do. */ function TabSegment({
  id,
  left,
  tab,
  onSelect,
}: {
  id: string;
  left: number;
  tab: string;
  onSelect: (tab: string) => void;
}) {
  const select = useCallback(() => onSelect(tab), [onSelect, tab]);
  const { setRect } = useThorFocusRegistration({
    id,
    radius: 22,
    onActivate: select,
    onFocus: select,
  });
  useEffect(() => {
    setRect({ x: left, y: 4, width: 90, height: 44 });
  }, [left, setRect]);
  return null;
}

function Screen({ onSelect }: { onSelect: (tab: string) => void }) {
  return (
    <ThorFocusScope root>
      <ThorFocusScope group="tabbar" initialFocusId="tab-input">
        <TabSegment id="tab-input" left={12} tab="input" onSelect={onSelect} />
        <TabSegment id="tab-projects" left={112} tab="projects" onSelect={onSelect} />
        <TabSegment id="tab-status" left={212} tab="status" onSelect={onSelect} />
      </ThorFocusScope>
      <ThorFocusScope group="content" initialFocusId="first">
        <FocusRow id="first" top={120} />
        <FocusRow id="second" top={192} />
      </ThorFocusScope>
    </ThorFocusScope>
  );
}

beforeEach(() => {
  thorFocus.reset();
  selected.length = 0;
  activations = 0;
});

afterEach(() => {
  cleanup();
});

describe("the focus cursor on the lower screen", () => {
  it("draws nothing until the cross is pressed", () => {
    render(<Screen onSelect={noop} />);
    expect(screen.queryByTestId("thor-focus-ring")).toBeNull();
  });

  it("appears on the page's first stop, then moves down", () => {
    render(<Screen onSelect={noop} />);

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("first");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("second");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();
  });

  it("goes up into the tab bar and switching a segment follows the ring", () => {
    render(<Screen onSelect={recordSelection} />);

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("up"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-input");
    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-projects");
    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-status");
    // The ring and the page never disagree: moving onto a segment selected its tab.
    expect(selected).toEqual(["input", "projects", "status"]);
  });

  it("drops the ring on a touch and re-shows it where it was", () => {
    render(<Screen onSelect={noop} />);

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("second");

    act(() => thorFocus.hide());
    expect(screen.queryByTestId("thor-focus-ring")).toBeNull();
    // The position survives the touch.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("second");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();
  });

  it("runs the focused row's action on A", () => {
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="first">
          <FocusRow id="first" top={120} onActivate={countActivation} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    act(() => thorFocus.activate());
    expect(activations).toBe(1);
  });

  it("starts on the new page after a touch switched it, instead of pulling the old one back", () => {
    // Screenshot 28a: the ring was on "状态" (a segment), a finger switched to "更多", and ↓ used
    // to return to the remembered segment — which switched the page back.
    const { rerender } = render(<PagedScreen page="status" onSelect={recordSelection} />);

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("up"));
    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-status");
    expect(selected).toEqual(["input", "status"]);

    act(() => thorFocus.hide());
    rerender(<PagedScreen page="more" onSelect={recordSelection} />);
    selected.length = 0;

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tile-git");
    expect(selected).toEqual([]);
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();
  });

  it("keeps the ring on the segment that switched the page", () => {
    const { rerender } = render(<PagedScreen page="status" onSelect={recordSelection} />);

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("up"));
    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-status");

    // The new page mounts under the ring; the ring does not blink and stays on the segment.
    rerender(<PagedScreen page="more" onSelect={recordSelection} />);
    expect(thorFocus.getSnapshot().focusedId).toBe("tab-status");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tile-git");
  });

  it("draws a pill's ring as a pill, not as a rounded rectangle (card R1-04)", () => {
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="pill">
          <PillRow id="pill" />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().ring?.shape).toBe("pill");
    // Both layers take the element's own shape: the highlight must not show its corners either.
    expect(cornerRadius(screen.getByTestId("thor-focus-ring"))).toBe("9999px");
    expect(cornerRadius(screen.getByTestId("thor-focus-ring-highlight"))).toBe("9999px");
  });

  it("keeps the element's own corners for a rectangle", () => {
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="row">
          <FocusRow id="row" top={120} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().ring?.shape).toBe("rect");
    // The row's radius is 6; the ring sits 4 outside it.
    expect(cornerRadius(screen.getByTestId("thor-focus-ring"))).toBe("10px");
    expect(cornerRadius(screen.getByTestId("thor-focus-ring-highlight"))).toBe("6px");
  });

  it("omits the stacked highlight layer and uses a custom thin stroke when requested", () => {
    function ThinPill({ id }: { id: string }) {
      const { setRect } = useThorFocusRegistration({
        id,
        radius: 16,
        shape: "pill",
        highlight: false,
        ringWidth: 1,
      });
      useEffect(() => {
        setRect({ x: 12, y: 10, width: 80, height: 32 });
      }, [setRect]);
      return <div data-testid={`pill-${id}`} />;
    }

    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="tab-pill">
          <ThinPill id="tab-pill" />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    const ring = screen.getByTestId("thor-focus-ring");
    expect(screen.queryByTestId("thor-focus-ring-highlight")).toBeNull();
    expect(cornerRadius(ring)).toBe("9999px");
    expect(ring.style.getPropertyValue("border-top-width")).toBe("1px");
  });

  it("shows the ring again after coming back from a subpage (screenshot 28b)", () => {
    const { rerender } = render(<PagedScreen page="more" onSelect={noop} />);

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tile-git");
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tile-history");

    // A opens the subpage: the entry list goes away, the subpage's header takes its place.
    rerender(<PagedScreen page="more|subpage:history" onSelect={noop} />);
    expect(thorFocus.getSnapshot().focusedId).toBeNull();
    expect(screen.queryByTestId("thor-focus-ring")).toBeNull();

    // B comes back to the entry list.
    rerender(<PagedScreen page="more" onSelect={noop} />);
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("tile-git");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();
  });

  it("skips a disabled button, so ↓ reaches the one that still works (card R1-03)", () => {
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="option">
          <FocusRow id="option" top={120} />
          <FocusRow id="dismiss" top={200} onActivate={countActivation} />
          {/* The card's Ⓐ action before its question is answered: the same tie as the live one, but
              a press no longer lands on a button that does nothing. */}
          <FocusRow id="primary" top={200} disabled />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("dismiss");
    act(() => thorFocus.activate());
    expect(activations).toBe(1);
  });

  it("re-renders only the stops whose own answer changed (P2-30)", () => {
    // Why this matters: every stop used to subscribe to the whole snapshot, so one press re-rendered
    // every row on the page. The projects page then stuttered while the three-row input page did
    // not. A stop that neither gained nor lost the cursor must not render again.
    const renders = { a: 0, b: 0, c: 0 };
    function CountedRow({ id, top }: { id: "a" | "b" | "c"; top: number }) {
      const { setRect } = useThorFocusRegistration({ id, radius: 6 });
      renders[id] += 1;
      useEffect(() => {
        setRect({ x: 12, y: top, width: 500, height: 64 });
      }, [setRect, top]);
      return <div data-testid={`counted-${id}`} />;
    }

    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="a">
          <CountedRow id="a" top={120} />
          <CountedRow id="b" top={200} />
          <CountedRow id="c" top={280} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );
    renders.a = 0;
    renders.b = 0;
    renders.c = 0;

    act(() => thorFocus.move("down"));
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("b");
    expect(renders.a).toBeGreaterThan(0);
    expect(renders.b).toBeGreaterThan(0);
    expect(renders.c).toBe(0);
  });

  it("never lands on a stop that asked to stay out of the cursor (P2-30)", () => {
    // A row's "+" and "⋮" are touch targets only once ← → switch tabs. They are not registered at
    // all, rather than registered-then-skipped: every stop is measured again on each press.
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="row">
          <FocusRow id="row" top={120} />
          <FocusRow id="row-plus" top={200} enabled={false} />
          <FocusRow id="row-menu" top={200} enabled={false} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row");
    // Nothing below the row is a stop, so ↓ has nowhere to go.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row");
  });

  it("draws a clipped row's ring in the layer that clips it, and nowhere else (card R1-03)", () => {
    // The question card's body: its own layer sits inside the box that cuts the ring off at the
    // action bar, so the root layer must not draw this ring over the bar instead.
    render(
      <ThorFocusScope root>
        <ThorFocusScope group="content" initialFocusId="body-row">
          <FocusRow id="body-row" top={120} ringLayer="card-body" />
          <ThorFocusRingLayer id="card-body" />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().ring?.layer).toBe("card-body");
    // Two layers are mounted — the root's and the card body's — and only the second drew a ring.
    expect(screen.getAllByTestId("thor-focus-ring-layer")).toHaveLength(2);
    expect(screen.getAllByTestId("thor-focus-ring")).toHaveLength(1);
  });
});

/**
 * A status row whose "open on top" arrives after the row itself (P2-30): the row renders before the
 * session index knows its agent, so the action exists only a render later.
 */
function LateOpenRow({
  id,
  top,
  onOpenOnTop,
}: {
  id: string;
  top: number;
  onOpenOnTop: (() => void) | undefined;
}) {
  const { setRect } = useThorFocusRegistration({ id, radius: 6, initial: true, onOpenOnTop });
  useEffect(() => {
    setRect({ x: 12, y: top, width: 500, height: 64 });
  }, [setRect, top]);
  return <div data-testid={`row-${id}`} />;
}

function StatusScreen({ onOpenOnTop }: { onOpenOnTop: (() => void) | undefined }) {
  return (
    <ThorFocusScope root>
      <ThorFocusScope group="content">
        <LateOpenRow id="status-row" top={120} onOpenOnTop={onOpenOnTop} />
      </ThorFocusScope>
    </ThorFocusScope>
  );
}

describe("a row's open-on-top action that arrives after it mounted (P2-30)", () => {
  it("answers Y on the row's action of the moment, not on whether it had one at mount", () => {
    const open = vi.fn();
    const { rerender } = render(<StatusScreen onOpenOnTop={undefined} />);

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("status-row");
    expect(thorFocus.hasOpenOnTop()).toBe(false);

    // The agent arrives: the same row, now with an action.
    rerender(<StatusScreen onOpenOnTop={open} />);

    expect(thorFocus.hasOpenOnTop()).toBe(true);
    act(() => thorFocus.openOnTop());
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("a stop that steps out of the cursor while the ring is on it (P2-30)", () => {
  it("drops the ring instead of leaving it over an element the cross cannot reach", () => {
    // The composer dock does this: on a conversation page it is where the cursor arrives, and
    // opening a tab page turns it into a touch target only (`enabled` false). The ring must not
    // stay behind on an element A no longer reaches.
    const { rerender } = render(
      <ThorFocusScope root>
        <ThorFocusScope group="content">
          <FocusRow id="dock" top={120} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("dock");
    expect(screen.getByTestId("thor-focus-ring")).toBeTruthy();

    rerender(
      <ThorFocusScope root>
        <ThorFocusScope group="content">
          <FocusRow id="dock" top={120} enabled={false} />
        </ThorFocusScope>
      </ThorFocusScope>,
    );

    expect(thorFocus.getSnapshot().focusedId).toBeNull();
    expect(screen.queryByTestId("thor-focus-ring")).toBeNull();
  });
});
