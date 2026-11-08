import { isNative } from "@/constants/platform";
import { focusWithRetries } from "@/utils/web-focus";

interface FocusableComposerInput {
  focus: () => void;
  getNativeElement?: () => unknown;
}

/**
 * Returns focus to the lower composer after a system picker closes.
 *
 * DocumentPicker and ImagePicker are system activities; they can only open on the activity's
 * display (the top screen), and when they return the IME client still belongs to that screen
 * (`thor-results/P2-01/MATRIX.md`, O5). The picker still has to open up top; this restores the
 * lower input so the user can keep typing without tapping it again.
 */
export function restoreBottomSurfaceInputFocus({
  isBottomSurface,
  messageInputRef,
}: {
  isBottomSurface: boolean;
  messageInputRef: { current: FocusableComposerInput | null };
}): void {
  if (!isBottomSurface) return;
  if (isNative) {
    messageInputRef.current?.focus();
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
