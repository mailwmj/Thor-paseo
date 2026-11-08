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
 * The bottom screen's approval content: request header plus the existing permission card. It adds
 * no action of its own so the provider's own actions remain the only choices.
 */
export function ApprovalTakeoverCard({
  item,
  controller,
  position,
  total,
}: ApprovalTakeoverCardProps) {
  return (
    <View style={styles.overlay} testID="approval-takeover">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        testID="approval-takeover-scroll"
      >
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
        <PermissionRequestCard
          permission={item.permission}
          serverId={item.serverId}
          controller={controller}
          layout="takeover"
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.surface0,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: theme.spacing[3],
    gap: theme.spacing[2],
    flexGrow: 1,
    justifyContent: "center",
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
