import { createContext, type ReactNode, useContext, useRef } from "react";

import { createKeyboardActionDispatcher } from "@/keyboard/keyboard-action-dispatcher";

type KeyboardActionDispatcher = ReturnType<typeof createKeyboardActionDispatcher>;

const KeyboardActionDispatcherContext = createContext<KeyboardActionDispatcher | null>(null);

// THOR(cross-root-shared): Both roots can provide one dispatcher; ordinary roots keep local ownership.
export function KeyboardActionDispatcherProvider({
  children,
  dispatcher,
}: {
  children: ReactNode;
  dispatcher?: KeyboardActionDispatcher;
}) {
  const dispatcherRef = useRef<KeyboardActionDispatcher | null>(null);
  if (!dispatcherRef.current) {
    dispatcherRef.current = dispatcher ?? createKeyboardActionDispatcher();
  }

  return (
    <KeyboardActionDispatcherContext.Provider value={dispatcher ?? dispatcherRef.current}>
      {children}
    </KeyboardActionDispatcherContext.Provider>
  );
}

export function useKeyboardActionDispatcher(): KeyboardActionDispatcher {
  const dispatcher = useContext(KeyboardActionDispatcherContext);
  if (!dispatcher) {
    throw new Error("useKeyboardActionDispatcher must be used within its provider");
  }
  return dispatcher;
}
