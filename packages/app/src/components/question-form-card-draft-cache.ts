/**
 * In-memory draft answers for a question permission request, keyed by the request key.
 *
 * THOR(approval-takeover): the bottom takeover container can unmount and remount the card while
 * the same request is still pending (another request resolved first, or the container re-renders).
 * Keeping the answers here preserves them across that switch without lifting form state into a
 * global store. The controller clears the entry once the response is accepted.
 */
export interface QuestionFormDraft {
  selections: Record<number, Set<number>>;
  otherTexts: Record<number, string>;
  activeQuestionIndex: number;
}

const questionFormDraftCache = new Map<string, QuestionFormDraft>();

export function getQuestionFormDraft(key: string): QuestionFormDraft | undefined {
  return questionFormDraftCache.get(key);
}

export function saveQuestionFormDraft(key: string, draft: QuestionFormDraft): void {
  questionFormDraftCache.set(key, draft);
}

export function clearQuestionFormDraft(key: string): void {
  questionFormDraftCache.delete(key);
}
