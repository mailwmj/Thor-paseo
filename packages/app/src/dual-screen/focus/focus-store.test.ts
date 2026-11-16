import { beforeEach, describe, expect, it, vi } from "vitest";

import { createThorFocusStore, type ThorFocusGroup } from "./focus-store";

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

  it("draws the ring as soon as the row it landed on measures itself (card R2-06)", () => {
    const store = createThorFocusStore();
    const add = (id: string, initial = false) => {
      store.register(id, {
        group: "content",
        trapId: "card",
        initial,
        radius: 8,
        onActivate: undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
    };
    add("option-1");
    // The row the card opens on has mounted but has not reported a rect yet, which is what a row
    // inside a scrolling body looks like in the frame it appears in. The page under the card has a
    // measured row, so the cursor is already showing when the card takes it.
    add("other", true);
    store.register("page-row", {
      group: "content",
      trapId: null,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("page-row", rect(270, 60, 490));
    store.setRect("option-1", rect(270, 120, 490));
    store.declareInitial("content", "page-row");

    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("page-row");
    // The card mounts with the cursor already showing, and names its own first stop.
    store.openTrap("card");
    store.enterTrap("card", "other");
    expect(store.getSnapshot().focusedId).toBe("other");
    // Nothing to draw yet: the ring has no geometry, and a touch did not hide the cursor.
    expect(store.getSnapshot().visible).toBe(false);

    // The layout pass arrives; the cursor was showing, so the ring comes with it. Without this the
    // element kept the cursor but drew nothing until the user pressed a second time.
    store.setRect("other", rect(270, 180, 490));
    expect(store.getSnapshot().focusedId).toBe("other");
    expect(store.getSnapshot().visible).toBe(true);
    expect(store.getSnapshot().ring?.rect).toEqual(rect(270, 180, 490));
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
    // The position went with the element; nothing is guessed in between.
    expect(store.getSnapshot().focusedId).toBeNull();
    expect(store.getSnapshot().visible).toBe(false);
    store.register("n1", {
      group: "content",
      trapId: null,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("n1", rect(270, 120, 490));
    expect(store.getSnapshot().focusedId).toBeNull();
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("n1");
    expect(store.getSnapshot().visible).toBe(true);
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
    store.setPage("projects");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");

    // A page switch: the old page goes away, then the new one registers a workspace row before the
    // agent row that is its first stop.
    for (const id of ["r1", "r2", "r3"]) store.unregister(id);
    store.setPage("status");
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
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("page-agent");
  });

  it("forgets the position when the page changes, so the next press starts on the new page", () => {
    const store = setup();
    store.setPage("status");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");

    // A finger switched the tab: the ring is gone, and the row it was on belongs to the old page.
    store.hide();
    for (const id of ["r1", "r2", "r3"]) store.unregister(id);
    store.setPage("more");
    store.register("git-tile", {
      group: "content",
      trapId: null,
      initial: true,
      radius: 12,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("git-tile", rect(270, 150, 240));

    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("git-tile");
  });

  it("keeps the ring on the segment that switched the page, and drops the page beneath it", () => {
    const store = setup();
    const switched: string[] = [];
    for (const id of ["input", "projects", "status", "usage", "more"]) {
      store.register(`tab-${id}`, {
        group: "tabbar",
        trapId: null,
        radius: 22,
        onActivate: undefined,
        onFocus: () => switched.push(id),
        scrollIntoView: undefined,
      });
      store.setRect(
        `tab-${id}`,
        rect(70 + ["input", "projects", "status", "usage", "more"].indexOf(id) * 90, 26),
      );
    }
    store.declareInitial("tabbar", "tab-input");
    store.move("down");
    store.move("up");
    store.move("right");
    expect(store.getSnapshot().focusedId).toBe("tab-projects");

    // Selecting the tab swaps the page under the ring; the ring itself stays on the segment.
    store.setPage("projects");
    expect(store.getSnapshot().focusedId).toBe("tab-projects");
    expect(store.getSnapshot().visible).toBe(true);
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
  });

  it("lands on the next page's initial stop without remeasuring every stop", () => {
    const store = setup();
    store.setPage("input");
    store.move("down");
    for (const id of ["r1", "r2", "r3"]) store.unregister(id);

    const nextPageInitial = "next-page-initial";
    store.register(nextPageInitial, {
      group: "content",
      trapId: null,
      initial: true,
      radius: 6,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect(nextPageInitial, rect(270, 120, 490));
    const remeasure = vi.fn();
    store.subscribeRemeasure(remeasure);

    store.focusInitial("content");
    store.setPage("projects");

    expect(store.getSnapshot().focusedId).toBe(nextPageInitial);
    expect(remeasure).not.toHaveBeenCalled();
  });

  it("puts the cross inside a card that took the screen, with no cursor yet", () => {
    const store = setup();
    store.register("card-option", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-option", rect(270, 300, 490));
    store.openTrap("card");

    // The page's own rows are still registered above the card; the press belongs to the card.
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("card-option");
    expect(store.getSnapshot().ring).not.toBeNull();
  });

  it("takes the cursor when a trap's first stop arrives after the trap opened (card R2-03)", () => {
    const store = setup();
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");

    // A sheet opens while the ring shows: the trap is up before its content has committed (the
    // content lands on the far side of gorhom's portal, one render later), so `enterTrap` had
    // nothing to land on and the cursor stayed on the row behind the panel.
    store.openTrap("sheet");
    store.enterTrap("sheet", null);
    expect(store.getSnapshot().focusedId).toBe("r1");

    store.register("sheet-cancel", {
      group: "content",
      trapId: "sheet",
      radius: 16,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.register("sheet-accept", {
      group: "content",
      trapId: "sheet",
      initial: true,
      radius: 16,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("sheet-cancel", rect(230, 430, 32));
    store.setRect("sheet-accept", rect(320, 430, 32));

    // The trap's declared first stop, not whichever button registered first.
    expect(store.getSnapshot().focusedId).toBe("sheet-accept");
  });

  it("leaves a cursor hidden by a touch alone when a trap's first stop arrives (card R2-03)", () => {
    const store = setup();
    store.move("down");
    store.hide();

    store.openTrap("sheet");
    store.enterTrap("sheet", null);
    store.register("sheet-accept", {
      group: "content",
      trapId: "sheet",
      initial: true,
      radius: 16,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("sheet-accept", rect(320, 430, 32));

    // The ring is hidden, so the panel does not move it: the next press shows it where it was.
    expect(store.getSnapshot().focusedId).toBe("r1");
    expect(store.getSnapshot().visible).toBe(false);
  });

  it("always puts the ring somewhere after each page's mount and unmount sequence", () => {
    // The four paths the review found the cross dead on (card R1-01): the pages themselves, the
    // "more" subpage after B, a conversation, and a card holding one of them.
    const pages = [
      "input",
      "projects",
      "status",
      "usage",
      "more",
      "more|subpage:history",
      "conversation:a1",
    ];
    const store = setup();
    for (const page of pages) {
      store.setPage(page);
      store.register(`page-${page}-first`, {
        group: "content",
        trapId: null,
        initial: true,
        radius: 8,
        onActivate: undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      store.setRect(`page-${page}-first`, rect(270, 150, 490));
      store.move("down");
      expect(store.getSnapshot().focusedId, page).toBe(`page-${page}-first`);
      expect(store.getSnapshot().ring, page).not.toBeNull();
      store.unregister(`page-${page}-first`);
      for (const id of ["r1", "r2", "r3"]) store.unregister(id);
    }

    // A card arriving on the page it replaced still takes the first press. The page has no stop
    // registered yet, so the press lands on the tab bar first — a ring either way.
    store.openTrap("card");
    store.move("down");
    expect(store.getSnapshot().focusedId).not.toBeNull();
    expect(store.getSnapshot().ring).not.toBeNull();
    store.register("card-option", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-option", rect(270, 300, 490));
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("card-option");
  });

  it("lets a card keep the cursor while the page below it switches", () => {
    const store = setup();
    store.register("card-option", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("card-option", rect(270, 300, 490));
    store.openTrap("card");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("card-option");

    // The conversation page the card lives on re-renders as its own page; the cursor stays put.
    store.setPage("conversation:a1");
    store.move("right");
    expect(store.getSnapshot().focusedId).toBe("card-option");
    expect(store.getSnapshot().ring).not.toBeNull();
  });

  it("starts a conversation page on its input area and walks up into the header (card R1-02)", () => {
    const store = createThorFocusStore();
    const add = (
      id: string,
      group: ThorFocusGroup,
      area: ReturnType<typeof rect>,
      initial = false,
    ) => {
      store.register(id, {
        group,
        trapId: null,
        initial,
        radius: 8,
        onActivate: undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      store.setRect(id, area);
    };

    // The tab bar, the conversation page's header row and the dock along the bottom.
    add("tab-input", "tabbar", rect(35, 26, 70), true);
    add("header-back", "content", rect(36, 82, 48));
    add("header-open-on-top", "content", rect(470, 82, 100));
    add("composer", "content", rect(267, 760, 510));
    store.declareInitial("content", "composer");

    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("composer");
    // The dock spans the width, so the nearest control above it is the one at its right end.
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("header-open-on-top");
    store.move("left");
    expect(store.getSnapshot().focusedId).toBe("header-back");
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("tab-input");
    expect(store.getSnapshot().ring).not.toBeNull();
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

  it("takes ↓ from the last option to the Ⓐ action, not to Ⓑ beside it (card R1-03)", () => {
    // The question card: option rows the width of the card, then two buttons splitting the bar.
    const store = createThorFocusStore();
    const add = (id: string, area: ReturnType<typeof rect>, preferred = false) => {
      store.register(id, {
        group: "content",
        trapId: "card",
        radius: 8,
        preferred,
        onActivate: undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      store.setRect(id, area);
    };
    for (const [index, id] of ["option-0", "option-1", "option-2"].entries()) {
      add(id, rect(270, 120 + index * 56, 490));
    }
    add("dismiss", rect(150, 400, 240));
    add("primary", rect(390, 400, 240), true);
    store.openTrap("card");
    store.declareInitial("content", "option-0");

    store.move("down");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("option-2");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("primary");
    // ← moves between the two buttons, not out of the bar.
    store.move("left");
    expect(store.getSnapshot().focusedId).toBe("dismiss");
    store.move("right");
    expect(store.getSnapshot().focusedId).toBe("primary");
  });

  it("hands a scrolled row's own rect to the host and asks every stop to measure again", () => {
    const store = createThorFocusStore();
    const scrolled = vi.fn();
    const remeasured = vi.fn();
    store.subscribeRemeasure(remeasured);
    store.register("row", {
      group: "content",
      trapId: null,
      initial: true,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: scrolled,
    });
    const row = rect(270, 700, 490);
    store.setRect("row", row);

    store.move("down");
    expect(scrolled).toHaveBeenCalledWith(row);
    // A scroll moves the rows without a layout pass, so the cursor would otherwise keep drawing at
    // the offset the row had before the scroll.
    expect(remeasured).toHaveBeenCalledTimes(1);

    // Card R2-03: every move re-measures, including onto a row that does not scroll: the cursor may
    // be landing on a panel that is still rising, and one read keeps the coordinates it had in flight.
    store.register("stay", {
      group: "content",
      trapId: null,
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("stay", rect(270, 150, 490));
    store.move("up");
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(remeasured).toHaveBeenCalledTimes(2);
  });

  it("asks for fresh coordinates on every move, not just where something scrolls (card R2-03)", () => {
    const store = setup();
    const remeasured = vi.fn();
    store.subscribeRemeasure(remeasured);

    // The first press shows the cursor; every press after it re-reads where the new element is.
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r1");
    expect(remeasured).toHaveBeenCalledTimes(1);
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("r2");
    expect(remeasured).toHaveBeenCalledTimes(2);
  });

  it("asks for fresh coordinates when a host moves the page under the cursor (UX-11 collapse)", () => {
    const store = setup();
    const remeasured = vi.fn();
    store.subscribeRemeasure(remeasured);
    store.move("down");
    expect(remeasured).toHaveBeenCalledTimes(1);

    // A project collapsed under the ring: no press happened, so only the host can say the rows
    // moved. The ring has to be drawn from where the row is now.
    store.remeasure();
    expect(remeasured).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().focusedId).toBe("r1");
  });

  it("lets go of a button that stops being pressable (card R1-03)", () => {
    const store = createThorFocusStore();
    store.register("primary", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 8,
      preferred: true,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("primary", rect(270, 400, 240));
    store.openTrap("card");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("primary");

    // Answering the question locked the action, or the response is on its way: the ring must not
    // stay on a button A cannot press.
    store.setDisabled("primary", true);
    expect(store.getSnapshot().focusedId).toBeNull();
    store.move("down");
    expect(store.getSnapshot().focusedId).not.toBe("primary");
  });

  it("tags the ring with the layer that has to draw it (card R1-03)", () => {
    const store = createThorFocusStore();
    store.register("body-row", {
      group: "content",
      trapId: "card",
      initial: true,
      radius: 8,
      ringLayer: "card-body",
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("body-row", rect(270, 200, 490));
    store.openTrap("card");

    store.move("down");
    expect(store.getSnapshot().ring?.layer).toBe("card-body");
  });
});

describe("the cursor's own open-on-top action (P2-30)", () => {
  function withRow(openOnTop: (() => void) | undefined, hasOpenOnTop = openOnTop !== undefined) {
    const store = createThorFocusStore();
    store.register("row", {
      group: "content",
      trapId: null,
      radius: 8,
      onActivate: undefined,
      onOpenOnTop: openOnTop,
      hasOpenOnTop,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("row", rect(270, 120, 490));
    store.move("down");
    return store;
  }

  it("runs the focused row's action", () => {
    const openOnTop = vi.fn();
    const store = withRow(openOnTop);

    expect(store.hasOpenOnTop()).toBe(true);
    store.openOnTop();
    expect(openOnTop).toHaveBeenCalledTimes(1);
  });

  it("has nothing on a row that carries no such action", () => {
    const store = withRow(undefined);

    expect(store.hasOpenOnTop()).toBe(false);
    store.openOnTop();
    // Still no action anywhere: the press is simply nothing.
    expect(store.getSnapshot().focusedId).toBe("row");
  });

  it("answers for the action the row has now, not the one it had when it registered", () => {
    const openOnTop = vi.fn();
    // A status row registers before its agent is known: it has the callback, but nothing for Y yet.
    const store = withRow(openOnTop, false);
    expect(store.hasOpenOnTop()).toBe(false);
    store.openOnTop();
    expect(openOnTop).not.toHaveBeenCalled();

    // The agent arrives one render later and the row pushes the change; the press reads it then.
    store.setHasOpenOnTop("row", true);
    expect(store.hasOpenOnTop()).toBe(true);
    store.openOnTop();
    expect(openOnTop).toHaveBeenCalledTimes(1);

    store.setHasOpenOnTop("row", false);
    expect(store.hasOpenOnTop()).toBe(false);
    store.openOnTop();
    expect(openOnTop).toHaveBeenCalledTimes(1);
  });
});

/**
 * THOR(p2-34a): right stick scrolling keeps the focus ring on a completely visible stop so A
 * always activates what is highlighted. These tests replace the P2-33b suite that hid the ring on
 * scroll and picked a target on the next D-pad press.
 */
describe("right stick scroll keeps focus visible on screen", () => {
  const ROW_HEIGHT = 48;
  const VIEWPORT = { top: 80, height: 400, offset: 0 };

  function makeRowsStore(
    rows: ReadonlyArray<readonly [id: string, top: number]>,
    options?: {
      onActivate?: (id: string) => void;
      trapId?: string | null;
    },
  ) {
    const store = createThorFocusStore();
    for (const [id, top] of rows) {
      store.register(id, {
        group: "content",
        trapId: options?.trapId ?? null,
        radius: 8,
        onActivate: options?.onActivate ? () => options.onActivate?.(id) : undefined,
        onFocus: undefined,
        scrollIntoView: undefined,
      });
      store.setRect(id, { x: 40, y: top, width: 400, height: ROW_HEIGHT });
    }
    return store;
  }

  function shiftRows(
    store: ReturnType<typeof createThorFocusStore>,
    rows: ReadonlyArray<readonly [id: string, initialTop: number]>,
    scrolledDp: number,
  ) {
    for (const [id, top] of rows) {
      store.setRect(id, { x: 40, y: top - scrolledDp, width: 400, height: ROW_HEIGHT });
    }
  }

  it("(a) keeps focus on the current stop and visible when it remains completely in the viewport", () => {
    const rows = [
      ["row-1", 88],
      ["row-2", 200],
      ["row-3", 500],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });

    // Even when row-2 is at y=160 and row-1 sits inside 8dp top padding (y=88 -> y=80 after 8dp),
    // row-1 is still completely within [80, 480], so focus stays on row-1 and stays visible.
    shiftRows(store, rows, 8);
    store.stickScrolled({ ...VIEWPORT, offset: 8 }, 8);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });
  });

  it("(b) moves down to the topmost completely visible stop when scrolling down pushes focus off top", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 180],
      ["row-3", 260],
      ["row-4", 520],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("row-1");

    // Scrolling down 40dp puts row-1 at [60, 108], partially clipped at top=80.
    // row-2 ([140, 188]) is now the topmost completely visible stop.
    shiftRows(store, rows, 40);
    store.stickScrolled({ ...VIEWPORT, offset: 40 }, 40);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });
  });

  it("(b) moves up to the bottommost completely visible stop when scrolling up pushes focus off bottom", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 200],
      ["row-3", 300],
      ["row-4", 420],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");
    store.move("down");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-4", visible: true });

    // Scrolling up 50dp pushes row-4 to [470, 518], past bottom=480.
    // row-3 ([350, 398]) is now the bottommost completely visible stop.
    shiftRows(store, rows, -50);
    store.stickScrolled({ ...VIEWPORT, offset: 0 }, -50);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-3", visible: true });
  });

  it("(b) respects bottomInset when checking whether a stop fits completely in the viewport", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 200],
      ["row-3", 360],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("row-3");

    // With bottomInset=60, effective bottom is 80 + 400 - 60 = 420. Scrolling up 20dp pushes
    // row-3 to [380, 428], past 420, so focus lands on row-2 ([220, 268]).
    shiftRows(store, rows, -20);
    store.stickScrolled({ ...VIEWPORT, bottomInset: 60, offset: 0 }, -20);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });
  });

  it("(b) catches up once remeasured stop rects arrive after stickScrolled", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 220],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");

    // useLowerScrollSink calls stickScrolled right after scrollBy while rAF remeasure updates
    // rects asynchronously; once setRect runs, off-screen row-1 hands focus to visible row-2.
    store.stickScrolled({ ...VIEWPORT, offset: 60 }, 60);
    shiftRows(store, rows, 60);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });
  });

  it("(c) enters the first completely visible content stop when focus is empty or in the tab bar", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 500],
    ] as const;
    const store = makeRowsStore(rows);
    store.register("tab-status", {
      group: "tabbar",
      trapId: null,
      radius: 22,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("tab-status", { x: 200, y: 24, width: 90, height: 40 });

    // Empty focus -> first completely visible content stop.
    store.stickScrolled(VIEWPORT, 10);
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-1", visible: true });

    // Focus moved back into tabbar, then scrolled down 300dp -> enters content at row-2.
    store.move("up");
    expect(store.getSnapshot().focusedId).toBe("tab-status");
    shiftRows(store, rows, 300);
    store.stickScrolled({ ...VIEWPORT, offset: 300 }, 300);

    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });
  });

  it("(d) selects only from stops inside an open trap", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 200],
    ] as const;
    const store = makeRowsStore(rows);
    store.register("option-1", {
      group: "content",
      trapId: "card",
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("option-1", { x: 40, y: 40, width: 400, height: ROW_HEIGHT });
    store.register("option-2", {
      group: "content",
      trapId: "card",
      radius: 8,
      onActivate: undefined,
      onFocus: undefined,
      scrollIntoView: undefined,
    });
    store.setRect("option-2", { x: 40, y: 300, width: 400, height: ROW_HEIGHT });
    store.openTrap("card");

    store.stickScrolled(VIEWPORT, 20);
    expect(store.getSnapshot()).toMatchObject({ focusedId: "option-2", visible: true });

    // If no trapped stop fits in the viewport, focus does not fall back to background row-1.
    store.stickScrolled({ top: 100, height: 150, offset: 0 }, 20);
    expect(store.getSnapshot()).toMatchObject({ focusedId: null, visible: false });
  });

  it("(e) hides the focus ring when no stop fits completely in the viewport so A does nothing", () => {
    const activated: string[] = [];
    const rows = [
      ["row-1", 100],
      ["row-2", 500],
    ] as const;
    const store = makeRowsStore(rows, { onActivate: (id) => activated.push(id) });
    store.move("down");

    store.stickScrolled({ top: 200, height: 100, offset: 100 }, 100);
    expect(store.getSnapshot()).toMatchObject({ focusedId: null, visible: false });
    store.activate();
    expect(activated).toEqual([]);
  });

  it("(e) hides the focus ring when the viewport is null or has zero height", () => {
    const activated: string[] = [];
    const rows = [["row-1", 100]] as const;
    const store = makeRowsStore(rows, { onActivate: (id) => activated.push(id) });

    store.move("down");
    store.stickScrolled(null, 40);
    expect(store.getSnapshot()).toMatchObject({ focusedId: null, visible: false });
    store.activate();
    expect(activated).toEqual([]);

    store.move("down");
    store.stickScrolled({ top: 80, height: 0, offset: 0 }, 40);
    expect(store.getSnapshot()).toMatchObject({ focusedId: null, visible: false });
  });

  it("(f) steps down one row from the stick-highlighted stop instead of jumping to the viewport top", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 200],
      ["row-3", 300],
      ["row-4", 400],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");
    store.move("down");
    store.move("down");
    expect(store.getSnapshot().focusedId).toBe("row-3");

    // row-1 scrolls off top, row-2 becomes the topmost visible stop, and row-3 remains
    // completely visible so stickScrolled keeps focus on row-3.
    shiftRows(store, rows, 50);
    store.stickScrolled({ ...VIEWPORT, offset: 50 }, 50);
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-3", visible: true });

    // Next D-pad down must advance from row-3 to row-4, not jump back to viewport top (row-2).
    store.move("down");
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-4", visible: true });
  });

  it("lets a touch hide the stick-chosen stop and ignores subsequent stick remeasure rects", () => {
    const rows = [
      ["row-1", 100],
      ["row-2", 200],
      ["row-3", 500],
    ] as const;
    const store = makeRowsStore(rows);
    store.move("down");

    shiftRows(store, rows, 50);
    store.stickScrolled({ ...VIEWPORT, offset: 50 }, 50);
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });

    // Touch takes the screen back on row-2; late remeasures do not resurrect the ring.
    store.hide();
    shiftRows(store, rows, 80);
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: false });

    store.move("down");
    expect(store.getSnapshot()).toMatchObject({ focusedId: "row-2", visible: true });
  });
});

it("restores the original row when it registers after returning to its page", () => {
  const store = setup();
  store.setPage("projects|new-workspace");
  store.unregister("r2");
  store.setPage("projects|tab");
  store.restoreWhenRegistered("r2");
  store.register("r2", {
    group: "content",
    trapId: null,
    radius: 6,
    onActivate: undefined,
    onFocus: undefined,
    scrollIntoView: undefined,
  });
  store.setRect("r2", rect(270, 188, 490));
  expect(store.getSnapshot()).toMatchObject({ focusedId: "r2", visible: true });
});
