import { useEffect, useState } from "react";
import { create } from "zustand";

/**
 * How long the upper tab keeps its flash fill. Long enough to catch the eye when the lower screen
 * declines to open a second copy of the agent, short enough that it never reads as state.
 */
export const TOP_TAB_FLASH_MS = 600;

interface TopTabFlashRequest {
  serverId: string;
  agentId: string;
  /** Every request is a new flash, so the same agent flashing twice is two flashes. */
  token: number;
}

interface TopTabFlashState {
  request: TopTabFlashRequest | null;
  requestFlash: (input: { serverId: string; agentId: string }) => void;
  reset: () => void;
}

let nextFlashToken = 0;

/**
 * P2-UX §3c: when the agent the user picked is already the upper screen's tab, the lower screen
 * does not open a conversation — the upper tab says "here it is" instead. The two screens share
 * this store, so the signal is a plain state write, not a native message.
 */
export const useTopTabFlashStore = create<TopTabFlashState>((set) => ({
  request: null,
  requestFlash: ({ serverId, agentId }) =>
    set({ request: { serverId, agentId, token: (nextFlashToken += 1) } }),
  reset: () => set({ request: null }),
}));

export function requestTopTabFlash(input: { serverId: string; agentId: string }): void {
  useTopTabFlashStore.getState().requestFlash(input);
}

/** Whether this tab is the agent the lower screen just asked to flash. */
export function useTopTabFlash(serverId: string | null, agentId: string | null): boolean {
  const request = useTopTabFlashStore((state) => state.request);
  const matches = request !== null && request.serverId === serverId && request.agentId === agentId;
  const [shownToken, setShownToken] = useState(0);

  useEffect(() => {
    if (!matches || !request) return;
    setShownToken(request.token);
    const timer = setTimeout(() => setShownToken(0), TOP_TAB_FLASH_MS);
    return () => clearTimeout(timer);
  }, [matches, request]);

  return matches && shownToken === request.token;
}
