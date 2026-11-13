export interface QuestionFormDraft {
  selections: Record<number, Set<number>>;
  otherTexts: Record<number, string>;
  activeQuestionIndex: number;
}

// THOR(approval-takeover): both screens observe the same draft; only editing writes it.
const drafts = new Map<string, QuestionFormDraft>();
const listeners = new Map<string, Set<() => void>>();
const EMPTY: QuestionFormDraft = { selections: {}, otherTexts: {}, activeQuestionIndex: 0 };

export function getQuestionFormDraft(key: string): QuestionFormDraft {
  return drafts.get(key) ?? EMPTY;
}
export function subscribeQuestionFormDraft(key: string, listener: () => void): () => void {
  let subscriptions = listeners.get(key);
  if (!subscriptions) {
    subscriptions = new Set();
    listeners.set(key, subscriptions);
  }
  subscriptions.add(listener);
  return () => {
    subscriptions.delete(listener);
    if (subscriptions.size === 0) listeners.delete(key);
  };
}
export function saveQuestionFormDraft(key: string, draft: QuestionFormDraft): void {
  drafts.set(key, draft);
  listeners.get(key)?.forEach((listener) => listener());
}
export function clearQuestionFormDraft(key: string): void {
  if (drafts.delete(key)) listeners.get(key)?.forEach((listener) => listener());
}
