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
  it("shares a tab session across two injected roots without retaining from the lower root", () => {
    const sessions = new ComposerEditingSessions();
    const other = sessions.get("host:workspace", "other-tab", "agent:b", "chat");
    const upper = readSession(sessions);
    const lower = readSession(sessions);
    expect(upper).toBe(lower);
    expect(sessions.get("host:workspace", "other-tab", "agent:b", "chat")).toBe(other);
    lower.setFullscreen(true);
    expect(upper.getFullscreen()).toBe(true);
  });

  it("keeps uninjected roots' editing state independent", () => {
    const upper = readSession();
    const lower = readSession();
    upper.setFullscreen(true);
    expect(lower.getFullscreen()).toBe(false);
    expect(upper).not.toBe(lower);
  });
});
