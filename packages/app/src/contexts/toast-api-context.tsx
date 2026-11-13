import { createContext, useContext, type ReactNode } from "react";
import type { ToastApi } from "@/components/toast-host";

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return value;
}

/**
 * THOR(speech): the toast API when this tree is under a provider, `null` when it is not. A panel that
 * is also rendered on its own (the lower screen's inputs are, in tests and inside a single panel)
 * reads the host this way instead of failing to render because no toast viewport is above it.
 */
export function useToastOptional(): ToastApi | null {
  return useContext(ToastContext);
}

export function ToastApiProvider({ api, children }: { api: ToastApi; children: ReactNode }) {
  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>;
}
