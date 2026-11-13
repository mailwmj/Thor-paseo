import { isNative } from "@/constants/platform";
import { focusWithRetries } from "@/utils/web-focus";

interface FocusableComposerInput {
  focus: () => void;
  /** Omitted by callers that cannot blur; native focus restoration then has no fallback. */
  blur?: () => void;
  getNativeElement?: () => unknown;
}

export interface BottomInputFocusTarget {
  isBottomSurface: boolean;
  messageInputRef: { current: FocusableComposerInput | null };
}

/**
 * Returns focus and the keyboard to the lower composer after a system picker closes.
 *
 * DocumentPicker and ImagePicker are system activities; they can only open on the activity's
 * display (the top screen), and when they return the IME client still belongs to that screen
 * (`thor-results/P2-01/MATRIX.md`, O5). The picker still has to open up top; this restores the
 * lower input so the user can keep typing without tapping it again.
 *
 * Native goes through `blur()` first. `TextInputState.focusTextInput` returns early while it still
 * records this input as the focused field
 * (`react-native/Libraries/Components/TextInput/TextInputState.js:88-95`), so `focus()` alone sends
 * no native focus command and the IME stays where the picker left it. `blurInput` clears that
 * record and dispatches the native blur; the `focus()` right after is then a real command, and
 * both are queued to the UI thread in that order.
 */
export function restoreBottomSurfaceInputFocus({
  isBottomSurface,
  messageInputRef,
}: BottomInputFocusTarget): void {
  if (!isBottomSurface) return;
  if (isNative) {
    const input = messageInputRef.current;
    if (!input) return;
    input.blur?.();
    input.focus();
    return;
  }
  focusWithRetries({
    focus: () => messageInputRef.current?.focus(),
    isFocused: () => {
      const element = messageInputRef.current?.getNativeElement?.() ?? null;
      const activeElement = (globalThis as { document?: Document }).document?.activeElement ?? null;
      return element != null && activeElement === element;
    },
  });
}

/**
 * Opens a system picker and gives the lower input its focus back on the way out.
 *
 * Every way a picker can end is a return: a chosen file, a cancel, or a picker that throws. The
 * focus restore lives in `finally` so none of them leaves the keyboard on the top screen. `run`
 * keeps its own result and errors; only the focus is this wrapper's business.
 */
export async function runWithPickerFocus<T>(
  target: BottomInputFocusTarget,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } finally {
    restoreBottomSurfaceInputFocus(target);
  }
}
