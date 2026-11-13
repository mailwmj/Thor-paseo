// THOR(terminal-pass-through): The lower screen types into and presses keys on the terminal the
// upper screen shows. Routed through the mounted pane so encoding honors the terminal's live input
// mode (application cursor keys, kitty, win32) and input queues while the stream attaches.
export interface TerminalSurfaceKeyInput {
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta?: boolean;
}

export interface TerminalSurfaceTarget {
  serverId: string;
  terminalId: string;
}

export interface TerminalSurfaceSink {
  sendKey(input: TerminalSurfaceKeyInput): void;
  sendText(text: string): void;
}

interface SinkEntry {
  owner: symbol;
  sink: TerminalSurfaceSink;
}

export function createTerminalSurfaceInput() {
  const entries = new Map<string, SinkEntry>();
  const key = (target: TerminalSurfaceTarget) =>
    JSON.stringify([target.serverId, target.terminalId]);
  return {
    register(target: TerminalSurfaceTarget, sink: TerminalSurfaceSink) {
      const owner = Symbol();
      entries.set(key(target), { owner, sink });
      return () => {
        if (entries.get(key(target))?.owner === owner) entries.delete(key(target));
      };
    },
    /** False when no pane owns the terminal, so the caller can keep the typed text. */
    sendKey(target: TerminalSurfaceTarget, input: TerminalSurfaceKeyInput): boolean {
      const entry = entries.get(key(target));
      if (!entry) return false;
      entry.sink.sendKey(input);
      return true;
    },
    sendText(target: TerminalSurfaceTarget, text: string): boolean {
      if (text.length === 0) return true;
      const entry = entries.get(key(target));
      if (!entry) return false;
      entry.sink.sendText(text);
      return true;
    },
  };
}

export const terminalSurfaceInput = createTerminalSurfaceInput();
