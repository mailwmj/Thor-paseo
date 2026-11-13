import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { PermissionRequestCard } from "@/agent-stream/permission-request-card";
import type {
  ApprovalQueuePosition,
  ApprovalTakeoverBadges,
} from "@/agent-stream/permission-request-card";
import type { PermissionRequestController } from "@/agent-stream/permission-request-controller";
import type { FocusSlot } from "@/components/ui/focus-slot";
import { KeyHint } from "../../shared/key-hint";
import { ThorFocusScope } from "../../focus/thor-focus-scope";
import { ThorFocusTarget } from "../../focus/thor-focus-target";
import { ThorFocusRingLayer } from "../../focus/thor-focus-ring";
import type { ApprovalQueueItem } from "./approval-takeover-model";
import { resolveApprovalToolTitle } from "./approval-tool-title";

interface ApprovalTakeoverCardProps {
  item: ApprovalQueueItem;
  controller: PermissionRequestController;
  position: number;
  total: number;
}

/** The corner the cursor's ring takes around a card's rows and buttons (card S-12). */
const FOCUS_RADIUS = 8;

/**
 * The ring layer of a card's scrolling body (card R1-03). It sits inside the box that clips the
 * body, so a row's ring is cut off at the action bar it would otherwise be drawn over.
 */
const CARD_BODY_RING_LAYER = "approval-takeover-body";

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
  const { t } = useTranslation();
  const queue = useMemo<ApprovalQueuePosition>(() => ({ position, total }), [position, total]);
  const badges = useTakeoverBadges();
  // R1-10: the card's first line is the tool's name in the UI's language, not the provider's
  // title with its arguments. The card itself cannot reach this tree, so the name is passed in.
  const toolTitle = useMemo(
    () => resolveApprovalToolTitle(item.permission.request, t),
    [item.permission.request, t],
  );
  // UX-v2 card S-12: the card owns the cross while it is up. Its own rows and buttons register
  // through this slot, so the card's file never imports the lower screen's focus tree; the first
  // stop is whichever element the card marks as its first (an option, else the Ⓐ button).
  const focusSlot = useFocusSlot();
  return (
    <Animated.View style={[styles.card, enterStyle]} testID="approval-takeover">
      <ThorFocusScope trap>
        <PermissionRequestCard
          permission={item.permission}
          serverId={item.serverId}
          controller={controller}
          layout="takeover"
          queue={queue}
          takeoverBadges={badges}
          takeoverTitle={toolTitle}
          focusSlot={focusSlot}
        />
      </ThorFocusScope>
    </Animated.View>
  );
}

/**
 * The slot the card draws its rows and buttons through; `useCallback` keeps it stable.
 *
 * Card R1-03: an element inside the card's scrolling body (`clipped`) has its ring drawn by the
 * body's own layer, and is revealed whole when the cursor lands on it. `clipRegion` is that body's
 * box: it clips, and it draws those rings above the body it scrolls.
 */
function useFocusSlot(): FocusSlot {
  const slot = useCallback<FocusSlot>(
    (spec, node: ReactNode) => (
      <ThorFocusTarget
        focusId={spec.id}
        onActivate={spec.onActivate}
        initial={spec.initial}
        preferred={spec.preferred}
        disabled={spec.disabled}
        radius={FOCUS_RADIUS}
        shape={spec.shape}
        scrollIntoView={spec.scrollIntoView}
        ringLayer={spec.clipped ? CARD_BODY_RING_LAYER : null}
        style={spec.stretch ? styles.stretch : undefined}
      >
        {node}
      </ThorFocusTarget>
    ),
    [],
  );
  return useMemo(
    () =>
      Object.assign(slot, {
        clipRegion: (node: ReactNode) => (
          <View style={styles.clipRegion}>
            {node}
            <ThorFocusRingLayer id={CARD_BODY_RING_LAYER} />
          </View>
        ),
      }),
    [slot],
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
  // A button that divides its row keeps dividing it from inside the cursor's wrapper.
  stretch: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  // THOR(ux-v2/R1-03): the card's scrolling body keeps its rings inside its own box.
  clipRegion: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 0,
    overflow: "hidden",
  },
  // THOR(ux-v2/F-02): no border and no fill of its own — the card is the page from the header down,
  // so it takes the page's own ground and the header's border is the only line above it.
  card: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surface0,
  },
}));
