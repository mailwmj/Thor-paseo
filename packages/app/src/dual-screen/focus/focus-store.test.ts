import { beforeEach, describe, expect, it, vi } from "vitest";

import { createThorFocusStore } from "./focus-store";

/** One 40x40 element, from its centre, so the numbers read like the layout they describe. */
function rect(centerX: number, centerY: number, size = 40) {
  return { x: centerX - size / 2, y: centerY - size / 2, width: size, height: size };
}

function setup() {
  const store = createThorFocusStore();
  // Tab bar: five segments across the top. Page: three rows below it.
  for (const [index, id] of ["input", "projects", "status", "usage", "more"].entries()) {
    store.register(`tab-${id}`, {
      group: "tabbar",
      trapId: null,
      radius: 22,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect(`tab-${id}`, rect(70 + index * 90, 26, 40));
  }
  for (const [index, id] of ["r1", "r2", "r3"].entries()) {
    store.register(id, {
      group: "content",
      trapId: null,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect(id, rect(270, 120 + index * 68, 490));
  }
  return store;
}

describe("the lower screen's focus cursor", () => {
  beforeEach(() => {
    // Each store is its own instance; the module singleton is untouched by these tests.
  });

  it("shows the page's first stop on the first press", () => {
    const store = setup();
    store.declareInitial("content", "r1");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
    expect(store.getSnapshot().visible).toBe(true);
  });

  it("falls back to the first element the page registered", () => {
    const store = setup();
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
  });

  it("walks down the rows and back up", () => {
    const store = setup();
    store.declareInitial("content", "r1");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r3");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("r2");
  });

  it("runs the element's action on A and nothing without a cursor", () => {
    const store = setup();
    const activate = vi.fn();
    store.register("r1", {
      group: "content",
      trapId: null,
      radius: 6,
      onActivate: activate,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("r1", rect(270, 120, 490));

    store.activate();
    expect(activate).not.toHaveBeenCalled();
    store.move("down");
    store.activate();
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it("goes into the tab bar from the top of the page", () => {
    const store = setup();
    store.declareInitial("content", "r1");
    store.declareInitial("tabbar", "tab-status");
    store.move("down");
    store.move("up");
    // The declared tab, not whichever segment is geometrically nearest: the ring must land on the
    // tab the page is showing.
    expect(store.getSnapshot().focusedId).toBe("tab-status");
  });

  it("runs the segment's own switch when the cursor lands on it", () => {
    const store = setup();
    const switched: string[] = [];
    for (const id of ["input", "projects", "status"]) {
      store.register(`tab-${id}`, {
        group: "tabbar",
        trapId: null,
        radius: 22,
        onActivate: undefined,
        onFocus: () => switched.push(id),
        scrollIntoView: undefined,
      });
    }
    store.setRect("tab-input", rect(70, 26));
    store.setRect("tab-projects", rect(160, 26));
    store.setRect("tab-status", rect(250, 26));
    store.declareInitial("tabbar", "tab-input");

    store.move("down"); // content first
    store.move("up"); // into the tab bar, on the tab already shown
    expect(store.getSnapshot().focusedId).toBe("tab-input");
    store.move("right");
    expect(store.getSnapshot().focusedId).toBe("tab-projects");
    // Moving onto a segment is what switches the tab, so the ring and the page never disagree.
    expect(switched).toEqual(["input", "projects"]);
  });

  it("comes back down into the page from the tab bar", () => {
    const store = setup();
    store.declareInitial("tabbar", "tab-input");
    store.declareInitial("content", "r1");
    store.move("up"); // no cursor yet, so the first press is still the page's
    expect(store.getSnapshot().focusedId).toBe("r1");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("tab-input");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
  });

  it("hides on touch and continues from where it was", () => {
    const store = setup();
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");

    store.hide();
    expect(store.getSnapshot().visible).toBe(false);
    // The position is remembered: coming back shows r2 again rather than skipping to r3.
    expect(store.getSnapshot().focusedId).toBe("r2");

    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");
    expect(store.getSnapshot().visible).toBe(true);
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r3");
  });

  it("restarts at the new page's first stop when the focused row unmounts", () => {
    const store = setup();
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");

    // A page switch: everything the old page registered goes away, the new page registers itself.
    store.unregister("r1");
    store.unregister("r2");
    store.unregister("r3");
    store.register("n1", {
      group: "content",
      trapId: null,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("n1", rect(270, 120, 490));
    expect(store.getSnapshot().focusedId).toBe("n1");
  });

  it("keeps the cursor in the tab bar while the page below it changes", () => {
    const store = setup();
    store.declareInitial("tabbar", "tab-input");
    store.move("down");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("tab-input");

    for (const id of ["r1", "r2", "r3"]) store.unregister(id);
    expect(store.getSnapshot().focusedId).toBe("tab-input");
  });

  it("never leaves a trap: a card's elements only move among themselves", () => {
    const store = setup();
    store.register("card-title", {
      group: "content",
      trapId: "card",
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.register("card-option-1", {
      group: "content",
      trapId: "card",
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.register("card-option-2", {
      group: "content",
      trapId: "card",
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-title", rect(270, 200, 490));
    store.setRect("card-option-1", rect(270, 300, 490));
    store.setRect("card-option-2", rect(270, 400, 490));

    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");

    // A card arrives and takes the cursor, the way an unanswered question takes the page.
    store.enterTrap("card", "card-option-1");
    expect(store.getSnapshot().focusedId).toBe("card-option-1");

    // Inside the card the cursor is closed in: ↑ from the top of the card must not escape to a row.
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("card-option-2");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("card-option-1");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("card-title");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("card-title");
  });

  it("starts a card on the stop the card declares, not the one that mounted first", () => {
    const store = setup();
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");

    // The card's deny button registers before the Ⓐ one, and only Ⓐ says "start here".
    store.register("card-deny", {
      group: "content",
      trapId: "card",
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.register("card-accept", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-deny", rect(270, 380, 200));
    store.setRect("card-accept", rect(270, 380, 200));

    store.openTrap("card");
    store.enterTrap("card", null);
    expect(store.getSnapshot().focusedId).toBe("card-accept");
    expect(store.hasTrap()).toBe(true);

    store.closeTrap("card");
    expect(store.hasTrap()).toBe(false);
  });

  it("pulls a cursor left on the page into the card that took the screen", () => {
    const store = setup();
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
    store.register("card-option", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-option", rect(270, 300, 490));
    // A card arrived while the ring was hidden by a touch, so `enterTrap` left the cursor alone.
    store.openTrap("card");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("card-option");
  });

  it("lands on the first stop a page declares even when it mounts after its siblings", () => {
    const store = setup();
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");

    // A page switch: the old page goes away, then the new one registers a workspace row before the
    // agent row that is its first stop.
    for (const id of ["r1", "r2", "r3"]) store.unregister(id);
    store.register("page-workspace", {
      group: "content",
      trapId: null,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("page-workspace", rect(270, 120, 490));
    store.register("page-agent", {
      group: "content",
      trapId: null,
      initial: true,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("page-agent", rect(270, 200, 490));
    expect(store.getSnapshot().focusedId).toBe("page-agent");
  });

  it("publishes one snapshot per change, so a list of rows does not re-render on noise", () => {
    const store = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    store.setRect("r1", rect(270, 120, 490));
    expect(listener).not.toHaveBeenCalled();
    store.move("down");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
