import { useMemo } from "react";
import { ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { StatusBadge } from "@/components/ui/status-badge";
import { PermissionRequestCard } from "@/agent-stream/permission-request-card";
import type { PermissionRequestController } from "@/agent-stream/permission-request-controller";
import type { ApprovalQueueItem } from "./approval-takeover-model";

interface ApprovalTakeoverCardProps {
  item: ApprovalQueueItem;
  controller: PermissionRequestController;
  position: number;
  total: number;
  /** The conversation page's height in dp; the card never claims more than its share of it. */
  pageHeight?: number;
}

/**
 * THOR(approval-takeover): a card may claim at most this share of the conversation page, so the
 * message list above it keeps the rest on screen (C9).
 */
export const APPROVAL_CARD_MAX_HEIGHT_RATIO = 0.6;

/**
 * THOR(approval-takeover): what a question card spends on everything but its scrolling body — the
 * card's header row (34.3 dp), the question card's padding and border (26 dp), the gap above its
 * pinned action row (12 dp) and that row itself (48.1 dp). Measured on the lower screen
 * (1080 px @ 369 dpi, theme spacing 3/12); the body gets whatever the card's share leaves over.
 */
export const QUESTION_CARD_CHROME_HEIGHT = 121;

/** The card's height budget for the page it sits in. */
export function resolveApprovalCardMaxHeight(pageHeight?: number): number | undefined {
  if (!pageHeight || pageHeight <= 0) return undefined;
  return Math.round(pageHeight * APPROVAL_CARD_MAX_HEIGHT_RATIO);
}

/** The scrolling body's budget: the card's, minus the chrome that must stay visible. */
export function resolveQuestionBodyMaxHeight(pageHeight?: number): number | undefined {
  const cardMaxHeight = resolveApprovalCardMaxHeight(pageHeight);
  if (cardMaxHeight === undefined) return undefined;
  return Math.max(0, cardMaxHeight - QUESTION_CARD_CHROME_HEIGHT);
}

/**
 * The lower screen's approval content: request header plus the existing permission card. It adds
 * no action of its own so the provider's own actions remain the only choices. It sits at the end
 * of the conversation page's message list, right above the input area (P2-28).
 */
export function ApprovalTakeoverCard({
  item,
  controller,
  position,
  total,
  pageHeight,
}: ApprovalTakeoverCardProps) {
  const maxHeight = resolveApprovalCardMaxHeight(pageHeight);
  const scrollStyle = useMemo<StyleProp<ViewStyle>>(
    () =>
      maxHeight === undefined
        ? styles.scroll
        : { maxHeight, flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
    [maxHeight],
  );
  const header = (
    <View style={styles.header} testID="approval-takeover-header">
      <Text style={styles.title} numberOfLines={2} testID="approval-takeover-title">
        {item.title}
      </Text>
      {total > 1 ? (
        <View testID="approval-takeover-queue-badge">
          <StatusBadge variant="warning" size="sm" label={`${position}/${total}`} />
        </View>
      ) : null}
    </View>
  );
  const card = (
    <PermissionRequestCard
      permission={item.permission}
      serverId={item.serverId}
      controller={controller}
      layout="takeover"
      // THOR(approval-takeover): the question card bounds its own body instead of flexing it.
      bodyMaxHeight={resolveQuestionBodyMaxHeight(pageHeight)}
    />
  );
  // A question form scrolls its own questions and keeps Submit pinned under them, so the buttons
  // stay inside the card however tall the question is. Other requests scroll as a whole.
  if (item.permission.request.kind === "question") {
    return (
      <View style={styles.card} testID="approval-takeover">
        {header}
        <View testID="approval-takeover-pinned">{card}</View>
      </View>
    );
  }
  return (
    <View style={styles.card} testID="approval-takeover">
      <ScrollView
        style={scrollStyle}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="approval-takeover-scroll"
      >
        {header}
        {card}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // THOR(approval-takeover): in flow at the end of the message list, not an overlay. Its height is
  // content-sized and bounded by the page (`maxHeight` comes from the page measurement), so the
  // pinned actions of a tall question stay inside the card and inside the screen.
  card: {
    flexShrink: 0,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
  },
  scroll: {
    flexShrink: 1,
  },
  content: {
    padding: theme.spacing[3],
    gap: theme.spacing[2],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[1],
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: theme.fontSize.lg,
    fontWeight: theme.fontWeight.semibold,
    color: theme.colors.foreground,
  },
}));
