import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";
import { RECENT_ADDRESS_LIMIT, rememberRecentAddress } from "./browser-address";

/**
 * THOR(browser): the addresses the lower screen's "open URL" page offers as candidates (P2-15).
 *
 * Kept apart from the browser store because a recent address outlives the tab it opened (the upper
 * screen closes tabs, and a phone restart drops every browser record), and because the list is the
 * lower screen's memory of what was typed, not a page's state.
 */
interface RecentAddressState {
  addresses: string[];
  remember: (address: string) => void;
}

const RecentAddressPersistedStateSchema = z.strictObject({
  addresses: z.array(z.string()),
});

export const useRecentAddressStore = create<RecentAddressState>()(
  persist(
    (set) => ({
      addresses: [],
      remember: (address) =>
        set((state) => {
          const next = rememberRecentAddress(state.addresses, address);
          return next.length === state.addresses.length &&
            next.every((entry, index) => entry === state.addresses[index])
            ? state
            : { addresses: [...next] };
        }),
    }),
    {
      name: "thor-browser-recent-addresses",
      storage: createValidatedPersistStorage(AsyncStorage, RecentAddressPersistedStateSchema),
      partialize: (state) => ({ addresses: state.addresses.slice(0, RECENT_ADDRESS_LIMIT) }),
    },
  ),
);
