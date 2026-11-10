import { describe, expect, it } from "vitest";
import {
  attachBrowserHistory,
  browserHistoryCanGoBack,
  browserHistoryGoBack,
} from "./browser-history";

describe("the browser tab's history handle", () => {
  it("answers for the tab that is on screen, and never for a retired one", () => {
    const calls: string[] = [];
    expect(browserHistoryCanGoBack()).toBe(false);

    const first = { canGoBack: () => true, goBack: () => calls.push("first") };
    const detachFirst = attachBrowserHistory(first);
    expect(browserHistoryCanGoBack()).toBe(true);
    browserHistoryGoBack();
    expect(calls).toEqual(["first"]);

    // The tab the user switched to is the one that answers, not the one that mounted first.
    const second = { canGoBack: () => false, goBack: () => calls.push("second") };
    const detachSecond = attachBrowserHistory(second);
    expect(browserHistoryCanGoBack()).toBe(false);
    browserHistoryGoBack();
    expect(calls).toEqual(["first", "second"]);

    // The retired tab's cleanup must not take the newest attachment with it.
    detachFirst();
    expect(browserHistoryCanGoBack()).toBe(false);
    detachSecond();
    // Nothing is attached: B has no page to go back in and falls through to its own layers.
    expect(browserHistoryCanGoBack()).toBe(false);
    browserHistoryGoBack();
    expect(calls).toEqual(["first", "second"]);
  });
});
