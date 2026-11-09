import { useCallback, useState } from "react";

import { THOR_BOTTOM } from "../shared/thor-ui";

/**
 * Height for the lower screen's pill rail (UX-v2 card T-02).
 *
 * The rail used to reserve the shared pill clearance (48dp) on every page, so a conversation with no
 * changes, no subagents and no send feedback carried a 48dp empty band between its content and the
 * composer. It reserves nothing until a pill is actually on screen, and `trackRailHeightFilled`
 * (40dp: the 32dp pill plus its clearances) when one is.
 *
 * Whether there is a pill is read from the rendered result rather than guessed from state: callers
 * hand `reportTrackContentHeight` to whatever renders the pills (`ComposerTrackBar.onContentLayout`
 * or `AgentTracks.onTrackContentLayout`), which measures the pill row and reports 0 when it is
 * empty.
 */
export function useTrackRail(): {
  railHeight: number;
  reportTrackContentHeight: (contentHeight: number) => void;
} {
  const [railHeight, setRailHeight] = useState(0);
  const reportTrackContentHeight = useCallback((contentHeight: number) => {
    setRailHeight(contentHeight > 0 ? THOR_BOTTOM.trackRailHeightFilled : 0);
  }, []);
  return { railHeight, reportTrackContentHeight };
}
