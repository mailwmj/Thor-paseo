/** @vitest-environment jsdom */
import React, { useCallback, useEffect } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { thorFocus } from "./focus-store";
import { ThorFocusScope, useThorFocusRegistration } from "./thor-focus-scope";

vi.mock("react-native-reanimated", async () => ({
  useReducedMotion: () => false,
}));

const noop = () => {};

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
function FocusRow({ id, top, onActivate }: { id: string; top: number; onActivate?: () => void }) {
  const { setRect } = useThorFocusRegistration({ id, radius: 6, onActivate });
  useEffect(() => {
    setRect({ x: 12, y: top, width: 500, height: 64 });
  }, [setRect, top]);
  return <div data-testid={`row-${id}`} />;
}

/** A tab bar segment: landing on it selects its tab, the way the real segments do. */
function TabSegment({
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
});
