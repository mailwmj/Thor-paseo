import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ComposerEditingScope,
  ComposerEditingSessions,
  ComposerEditingSessionsProvider,
  WorkspaceComposerEditingSessionsProvider,
  useComposerEditingSession,
} from "./index";

function readSession(sessions?: ComposerEditingSessions) {
  const received: ReturnType<typeof useComposerEditingSession>[] = [];
  function Consumer() {
    received.push(useComposerEditingSession("chat"));
    return null;
  }
  renderToStaticMarkup(
    <ComposerEditingSessionsProvider sessions={sessions}>
      <WorkspaceComposerEditingSessionsProvider workspaceKey="host:workspace">
        <ComposerEditingScope tabId="tab" targetKey="agent:a">
          <Consumer />
        </ComposerEditingScope>
      </WorkspaceComposerEditingSessionsProvider>
    </ComposerEditingSessionsProvider>,
  );
  return received[0]!;
}

describe("editing sessions provider", () => {
  it("shares a tab session and fullscreen state across two injected roots", () => {
    const sessions = new ComposerEditingSessions();
    const other = sessions.get("host:workspace", "other-tab", "agent:b", "chat");
    const upper = readSession(sessions);
    const lower = readSession(sessions);
    expect(upper).toBe(lower);
    expect(sessions.get("host:workspace", "other-tab", "agent:b", "chat")).toBe(other);
    lower.setFullscreen(true);
    expect(upper.getFullscreen()).toBe(true);
  });

  it("routes an upper command link to the lower editor after the upper editor detaches", () => {
    const sessions = new ComposerEditingSessions();
    const upper = readSession(sessions);
    let upperText = "upper";
    let lowerText = "lower";
    let lowerFocuses = 0;
    const detachUpper = upper.attachEditor({
      getText: () => upperText,
      replaceText: (text) => {
        upperText = text;
      },
      focus: () => {},
    });
    const lower = readSession(sessions);
    const detachLower = lower.attachEditor({
      getText: () => lowerText,
      replaceText: (text) => {
        lowerText = text;
      },
      focus: () => {
        lowerFocuses += 1;
      },
    });
    detachUpper();
    upper.insertCommand("/review");
    expect(upperText).toBe("upper");
    expect(lowerText).toBe("lower /review ");
    expect(lowerFocuses).toBe(1);
    detachLower();
    upper.insertCommand("/ignored");
    expect(lowerText).toBe("lower /review ");
  });

  it("keeps uninjected roots' editing state independent", () => {
    const upper = readSession();
    const lower = readSession();
    upper.setFullscreen(true);
    expect(lower.getFullscreen()).toBe(false);
    expect(upper).not.toBe(lower);
  });
});
