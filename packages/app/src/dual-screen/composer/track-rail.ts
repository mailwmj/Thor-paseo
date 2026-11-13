import { useCallback, useState } from "react";

import { THOR_BOTTOM } from "../shared/thor-ui";

/**
 * Height for the lower screen's pill rail (UX-v2 card T-02, corrected by R2-04).
 *
 * The rail used to reserve the shared pill clearance (48dp) on every page, so a conversation with no
 * changes, no subagents and no send feedback carried a 48dp empty band between its content and the
 * composer. It reserves nothing until a pill is actually on screen.
 *
 * Its height is the pill row's *measured* height plus the clearance on both sides (card R2-04), not
 * a constant. The pill row lives in `ComposerTrackBar`, whose bar is absolutely positioned at the
 * bottom of this box: with a fixed height the pills were drawn flush against the rail's upper edge,
 * so the content above ended exactly where a pill started and read as covered by it. Measuring keeps
 * the rail at least as tall as what it holds, whatever the pills' height is.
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
    setRailHeight(contentHeight > 0 ? contentHeight + 2 * THOR_BOTTOM.trackRailClearance : 0);
  }, []);
  return { railHeight, reportTrackContentHeight };
}
