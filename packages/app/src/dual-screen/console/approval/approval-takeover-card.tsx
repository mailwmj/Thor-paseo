import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Platform } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { PermissionRequestCard } from "@/agent-stream/permission-request-card";
import type {
  ApprovalQueuePosition,
  ApprovalTakeoverBadges,
} from "@/agent-stream/permission-request-card";
import type { PermissionRequestController } from "@/agent-stream/permission-request-controller";
import { KeyHint } from "../../shared/key-hint";
import type { ApprovalQueueItem } from "./approval-takeover-model";

interface ApprovalTakeoverCardProps {
  item: ApprovalQueueItem;
  controller: PermissionRequestController;
  position: number;
  total: number;
}

/** How far the card rises while it fades in (F-02). */
const ENTER_OFFSET = 12;
/** The entry animation's duration (F-02). */
const ENTER_DURATION = 180;

/**
 * THOR(approval-takeover): the lower screen's card fills the conversation page between its header
 * and the input area (F-02). The card is the page's whole body while a request is pending, so a
 * question and its options get the room the transcript had; the message list comes back when the
 * queue empties (`bottom-conversation.tsx`).
 *
 * Everything inside the frame — the question form and a tool request's actions — comes from the
 * upstream card in its `takeover` layout, so the provider's own actions remain the only choices.
 */
export function ApprovalTakeoverCard({
  item,
  controller,
  position,
  total,
}: ApprovalTakeoverCardProps) {
  const enterStyle = useEnterStyle();
  const queue = useMemo<ApprovalQueuePosition>(() => ({ position, total }), [position, total]);
  const badges = useTakeoverBadges();
  return (
    <Animated.View style={[styles.card, enterStyle]} testID="approval-takeover">
      <PermissionRequestCard
        permission={item.permission}
        serverId={item.serverId}
        controller={controller}
        layout="takeover"
        queue={queue}
        takeoverBadges={badges}
      />
    </Animated.View>
  );
}

/**
 * THOR(ux-v2/F-02): the card rises 12dp while it fades in, so a request taking the page reads as
 * arriving rather than as a page swap. The card mounts once per request, so this runs once.
 */
function useEnterStyle() {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: ENTER_DURATION,
      easing: Easing.out(Easing.ease),
      // The web driver has no native side to hand the animation to.
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);
  return {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [ENTER_OFFSET, 0],
        }),
      },
    ],
  };
}

/**
 * THOR(ux-v2/F-02): the gamepad letters this screen prints on the card's two ends — Ⓑ on the
 * dismiss-shaped action, Ⓐ on the one the pad's A button triggers. The card owns the discs (they
 * are Thor components, T-05) and hands them to the upstream buttons as icons.
 */
function useTakeoverBadges(): ApprovalTakeoverBadges {
  return useMemo<ApprovalTakeoverBadges>(
    () => ({
      deny: <KeyHint letter="B" />,
      primary: <KeyHint letter="A" tone="onAccent" />,
    }),
    [],
  );
}

const styles = StyleSheet.create((theme) => ({
  // THOR(ux-v2/F-02): no border and no fill of its own — the card is the page from the header down,
  // so it takes the page's own ground and the header's border is the only line above it.
  card: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surface0,
  },
}));
