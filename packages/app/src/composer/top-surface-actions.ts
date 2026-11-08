// THOR(bottom-composer): Route lower input events to the owning upper conversation.
interface Actions {
  focus(): void;
  submit(): void;
  sent(): void;
}
export function createTopComposerActions() {
  const entries = new Map<string, { owner: symbol; actions: Actions }>();
  const key = (serverId: string, agentId: string) => JSON.stringify([serverId, agentId]);
  return {
    register(serverId: string, agentId: string, actions: Actions) {
      const id = key(serverId, agentId);
      const owner = Symbol();
      entries.set(id, { owner, actions });
      return () => {
        if (entries.get(id)?.owner === owner) entries.delete(id);
      };
    },
    focus(serverId: string, agentId: string) {
      entries.get(key(serverId, agentId))?.actions.focus();
    },
    submit(serverId: string, agentId: string) {
      entries.get(key(serverId, agentId))?.actions.submit();
    },
    sent(serverId: string, agentId: string) {
      entries.get(key(serverId, agentId))?.actions.sent();
    },
  };
}
export const topComposerActions = createTopComposerActions();
