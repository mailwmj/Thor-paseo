import { Component, type ErrorInfo, type ReactNode } from "react";
import { dualLog } from "../../dual-screen-connection";

/**
 * Keeps a failing approval card from taking the lower screen down with it. The fallback is empty on
 * purpose: nothing under the boundary has committed, so the upper card was never made read-only
 * (`use-bottom-owns-request.ts`) and the request can still be answered there.
 */
export class ApprovalCardBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    dualLog(`approval card render failed: ${error.message}`);
    console.error("[approval-takeover] card render failed", error, info.componentStack);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
