import { create } from "zustand";
import { formatThinkingOptionLabel } from "@/agent-controls/labels";

/**
 * THOR(ux-v2) U-04: what the upper screen's draft tab says about the agent the draft will create.
 *
 * The draft's provider, model and thinking level are the lower composer's state — it owns the only
 * composer that can change them in dual-screen mode. The upper root has its own query client, so
 * re-reading the form preferences there would show a stale pick; the lower composer publishes the
 * labels instead, and both roots share this module-level store.
 *
 * The draft text needs no entry here: it already lives in the persisted draft store, keyed the same
 * way the lower composer keys it.
 */
export interface DraftMirrorSelection {
  providerLabel: string | null;
  modelLabel: string | null;
  thinkingLabel: string | null;
}

interface DraftMirrorState {
  selectionByDraftKey: Record<string, DraftMirrorSelection>;
}

const useDraftMirrorStore = create<DraftMirrorState>()(() => ({
  selectionByDraftKey: {},
}));

export function publishDraftMirrorSelection(draftKey: string, selection: DraftMirrorSelection) {
  useDraftMirrorStore.setState((state) => {
    const current = state.selectionByDraftKey[draftKey];
    if (
      current &&
      current.providerLabel === selection.providerLabel &&
      current.modelLabel === selection.modelLabel &&
      current.thinkingLabel === selection.thinkingLabel
    ) {
      return state;
    }
    return { selectionByDraftKey: { ...state.selectionByDraftKey, [draftKey]: selection } };
  });
}

export function clearDraftMirrorSelection(draftKey: string) {
  useDraftMirrorStore.setState((state) => {
    if (!(draftKey in state.selectionByDraftKey)) return state;
    const next = { ...state.selectionByDraftKey };
    delete next[draftKey];
    return { selectionByDraftKey: next };
  });
}

/** The selection the lower composer last published for this draft, if it is still mounted. */
export function useDraftMirrorSelection(draftKey: string): DraftMirrorSelection | null {
  return useDraftMirrorStore((state) => state.selectionByDraftKey[draftKey] ?? null);
}

/** `DeepSeek · Model · High`, or null when the composer has picked none of them yet. */
export function formatDraftMirrorSelection(selection: DraftMirrorSelection | null): string | null {
  if (!selection) return null;
  const parts = [selection.providerLabel, selection.modelLabel, selection.thinkingLabel].filter(
    (part): part is string => part !== null && part.trim().length > 0,
  );
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * The part of the draft composer's state the mirror names. Structural on purpose: the composer's
 * own types are wider, and only these fields decide what the upper screen prints.
 */
export interface DraftMirrorComposerState {
  selectedProvider: string | null;
  selectedModel: string;
  effectiveModelId: string;
  selectedThinkingOptionId: string;
  providerDefinitions: readonly { id: string; label: string }[];
  availableModels: readonly { id: string; label: string }[];
  availableThinkingOptions: readonly { id: string; label: string }[];
}

/** Names the lower composer's current pick by the labels it shows in its own controls. */
export function resolveDraftMirrorSelection(
  composerState: DraftMirrorComposerState,
): DraftMirrorSelection {
  const provider = composerState.selectedProvider;
  const model = composerState.selectedModel || composerState.effectiveModelId;
  const thinking = composerState.availableThinkingOptions.find(
    (option) => option.id === composerState.selectedThinkingOptionId,
  );
  return {
    providerLabel: provider
      ? (composerState.providerDefinitions.find((definition) => definition.id === provider)
          ?.label ?? provider)
      : null,
    modelLabel: model
      ? (composerState.availableModels.find((entry) => entry.id === model)?.label ?? model)
      : null,
    thinkingLabel: thinking ? formatThinkingOptionLabel(thinking) : null,
  };
}
