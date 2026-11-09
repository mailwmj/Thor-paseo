import { ScrollView, Text, View } from "react-native";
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
}: ApprovalTakeoverCardProps) {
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
    />
  );
  // A question form scrolls its own questions and keeps Submit pinned under them, so the buttons
  // stay inside the card however tall the question is. Other requests scroll as a whole.
  if (item.permission.request.kind === "question") {
    return (
      <View style={[styles.card, styles.pinned]} testID="approval-takeover">
        {header}
        <View style={styles.pinnedCard} testID="approval-takeover-pinned">
          {card}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.card} testID="approval-takeover">
      <ScrollView
        style={styles.scroll}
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
  // THOR(approval-takeover): in flow at the end of the message list, not an overlay. The card is
  // bounded by the page (`flexShrink`) so its own scrolling keeps the actions reachable.
  card: {
    flexShrink: 1,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
  },
  scroll: {
    flexShrink: 1,
  },
  pinned: {
    padding: theme.spacing[3],
    gap: theme.spacing[2],
  },
  pinnedCard: {
    flex: 1,
    minHeight: 0,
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
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: theme.fontSize.lg,
    fontWeight: theme.fontWeight.semibold,
    color: theme.colors.foreground,
  },
}));
