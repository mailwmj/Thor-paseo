import type { CreateAgentRequestOptions } from "@getpaseo/client/internal/daemon-client";
import type { AgentProvider } from "@getpaseo/protocol/agent-types";
import type { ComposerAttachment } from "@/attachments/types";
import type { MessagePayload } from "@/composer/types";
import type { useAgentInputDraft } from "@/composer/draft/input-draft";
import {
  resolveComposerAttachmentSubmitFormat,
  splitComposerAttachmentsForSubmit,
} from "@/composer/attachments/submit";
import { encodeImages } from "@/utils/encode-images";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { generateDraftId } from "@/stores/draft-keys";
import { useCreateFlowStore } from "@/stores/create-flow-store";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import {
  useWorkspaceDraftSubmissionStore,
  type PendingWorkspaceDraftSetup,
} from "@/stores/workspace-draft-submission-store";
import type { WorkspaceDraftTabSetup, WorkspaceTabTarget } from "@/workspace-tabs/model";
import {
  getWorkspaceNamingAttachments,
  remapDraftCwdToWorkspace,
} from "../new-workspace-fork-context";
import { captureWorkspaceDraftCleanup } from "./background-handoff";
import { retriedAgentRequest } from "./retry-agent-request";

import type {
  CreateWorkspaceRequestOptions,
  DaemonClient,
} from "@getpaseo/client/internal/daemon-client";
import type {
  AgentAttachment,
  AgentSnapshotPayload,
  CreationSnapshot,
} from "@getpaseo/protocol/messages";
import type { JsonValue } from "@getpaseo/protocol/agent-types";
import { getHostProjectId, type HostProjectListItem } from "@/projects/host-projects";
import { normalizeWorkspaceDescriptor } from "@/stores/session-store";
import {
  defaultBasePickerItem,
  pickerItemToCheckoutRequest,
  startsNewBranch,
  type PickerCheckoutRequest,
  type PickerItem,
} from "../new-workspace-picker-item";
import { ensureCheckoutStatus } from "@/git/checkout-status-cache";
import type { QueryClient } from "@tanstack/react-query";

type SubmitOutcome = "navigated" | "background";

function buildFirstAgentContext(input: {
  prompt: string;
  attachments: AgentAttachment[];
}): { prompt?: string; attachments?: AgentAttachment[] } | undefined {
  const trimmedPrompt = input.prompt.trim();
  if (!trimmedPrompt && input.attachments.length === 0) {
    return undefined;
  }

  return {
    ...(trimmedPrompt ? { prompt: trimmedPrompt } : {}),
    attachments: input.attachments,
  };
}

export interface WorkspaceCreationResult {
  workspace: ReturnType<typeof normalizeWorkspaceDescriptor>;
  agent?: AgentSnapshotPayload;
}

export async function createMultiplicityWorkspace(input: {
  idempotencyKey: string;
  worktreeSlug: string;
  client: DaemonClient;
  isolation: "local" | "worktree";
  project: HostProjectListItem;
  sourceDirectory: string;
  checkoutRequest: PickerCheckoutRequest | undefined;
  /** Names the new branch of a worktree cut from a branch. */
  branchName: string | null;
  /** Stored on the created workspace. */
  metadata: Readonly<Record<string, JsonValue>>;
  withInitialAgent: boolean;
  agent?: CreateWorkspaceRequestOptions["agent"];
  onEvent?: (snapshot: CreationSnapshot) => void;
  prompt: string;
  attachments: AgentAttachment[];
  mergeWorkspaces: (
    serverId: string,
    workspaces: ReturnType<typeof normalizeWorkspaceDescriptor>[],
  ) => void;
  serverId: string;
  createFailedMessage: string;
}): Promise<WorkspaceCreationResult> {
  const projectId = getHostProjectId(input.project, input.serverId);
  if (!projectId) throw new Error("Project is not available on the selected host");
  const isWorktree = input.isolation === "worktree";
  const firstAgentContext = buildFirstAgentContext({
    prompt: input.prompt,
    attachments: input.attachments,
  });
  const payload = await input.client.createWorkspace({
    idempotencyKey: input.idempotencyKey,
    agent: input.agent,
    onEvent: input.onEvent,
    source: isWorktree
      ? {
          kind: "worktree",
          cwd: input.sourceDirectory,
          projectId,
          worktreeSlug: input.worktreeSlug,
          ...input.checkoutRequest,
          ...(input.branchName && startsNewBranch(input.checkoutRequest)
            ? { branchName: input.branchName }
            : {}),
        }
      : {
          kind: "directory",
          path: input.sourceDirectory,
          projectId,
        },
    ...(firstAgentContext ? { firstAgentContext } : {}),
    ...(Object.keys(input.metadata).length > 0 ? { metadata: { ...input.metadata } } : {}),
  });
  if (payload.error || !payload.workspace) {
    throw new Error(payload.error ?? input.createFailedMessage);
  }
  const normalizedWorkspace = normalizeWorkspaceDescriptor(payload.workspace);
  const workspaceForInitialMerge = input.withInitialAgent
    ? { ...normalizedWorkspace, status: "running" as const, statusEnteredAt: new Date() }
    : normalizedWorkspace;
  input.mergeWorkspaces(input.serverId, [workspaceForInitialMerge]);
  return { workspace: normalizedWorkspace, agent: payload.agent };
}

/** Inputs common to chat, empty and terminal workspace creation. */
export interface EnsureNewWorkspaceInput {
  serverId: string;
  project: HostProjectListItem | null;
  sourceDirectory: string | null;
  isolation: "local" | "worktree";
  supportsWorkspaceMultiplicity: boolean;
  selectedItem: PickerItem | null;
  branchName: string | null;
  metadata: Readonly<Record<string, JsonValue>>;
  idempotencyKey: string;
  worktreeSlug: string;
  queryClient: QueryClient;
  resolveClient: () => DaemonClient;
  existing?: WorkspaceCreationResult | { workspace: null };
  onCreated?: (result: WorkspaceCreationResult) => void;
  mergeWorkspaces: Parameters<typeof createMultiplicityWorkspace>[0]["mergeWorkspaces"];
  createFailedMessage: string;
  /** Context used for workspace naming; the agent request carries its own full message. */
  prompt: string;
  attachments: AgentAttachment[];
  withInitialAgent: boolean;
  agent?: CreateWorkspaceRequestOptions["agent"];
  onEvent?: (snapshot: CreationSnapshot) => void;
}

export async function ensureNewWorkspace(
  input: EnsureNewWorkspaceInput,
): Promise<WorkspaceCreationResult> {
  if (input.existing?.workspace) return input.existing;
  if (!input.project) throw new Error("Choose a project");
  if (!input.sourceDirectory) throw new Error("Choose a host for this project");
  const client = input.resolveClient();
  const createsWorktree = !input.supportsWorkspaceMultiplicity || input.isolation === "worktree";
  const status = createsWorktree
    ? await ensureCheckoutStatus({
        queryClient: input.queryClient,
        client,
        serverId: input.serverId,
        cwd: input.sourceDirectory,
      })
    : null;
  const result = await createMultiplicityWorkspace({
    idempotencyKey: input.idempotencyKey,
    worktreeSlug: input.worktreeSlug,
    client,
    isolation: createsWorktree ? "worktree" : "local",
    project: input.project,
    sourceDirectory: input.sourceDirectory,
    checkoutRequest: status
      ? pickerItemToCheckoutRequest(input.selectedItem ?? defaultBasePickerItem(status))
      : undefined,
    branchName: input.branchName,
    metadata: input.metadata,
    withInitialAgent: input.withInitialAgent,
    agent: input.agent,
    onEvent: input.onEvent,
    prompt: input.prompt,
    attachments: input.attachments,
    mergeWorkspaces: input.mergeWorkspaces,
    serverId: input.serverId,
    createFailedMessage: input.createFailedMessage,
  });
  input.onCreated?.(result);
  return result;
}

/** Creates a workspace and its first agent, returning their identifiers after creation succeeds. */
export async function createWorkspaceWithAgent(
  input: Omit<EnsureNewWorkspaceInput, "withInitialAgent" | "agent"> & {
    agent: NonNullable<CreateWorkspaceRequestOptions["agent"]>;
  },
): Promise<
  WorkspaceCreationResult & { agent: AgentSnapshotPayload; workspaceId: string; agentId: string }
> {
  const result = await ensureNewWorkspace({ ...input, withInitialAgent: true });
  if (!result.agent) throw new Error("Workspace creation returned no agent");
  return {
    ...result,
    agent: result.agent,
    workspaceId: result.workspace.id,
    agentId: result.agent.id,
  };
}

interface SubmitDraftInput {
  clearConsumedDraft: () => void;
  agentCreation?: {
    result: Promise<AgentSnapshotPayload>;
    retry: (input: CreateAgentRequestOptions) => Promise<AgentSnapshotPayload>;
  };
  serverId: string;
  draftKey: string;
  clearDraft: (lifecycle: "sent" | "abandoned") => void;
  draftId?: string;
  draftContextScopeKey: string | null;
  initialSetup?: WorkspaceDraftTabSetup;
  workspaceId: string;
  workspaceDirectory: string;
  text: string;
  attachments: ComposerAttachment[];
  provider: AgentProvider;
  composerState: NewWorkspaceComposerState;
  supportsForgeSearch: boolean;
  resolveClient: () => DaemonClient;
  isStillOnCreateScreen: () => boolean;
}

type NewWorkspaceComposerState = NonNullable<
  ReturnType<typeof useAgentInputDraft>["composerState"]
>;

interface WorkspaceDraftSubmissionConfig {
  cwd: string;
  provider: AgentProvider;
  modeId: string | null;
  model: string | null;
  thinkingOptionId: string | null;
  providerOptions: Record<string, unknown> | undefined;
  target: WorkspaceTabTarget;
}

interface CreateChatAgentInput {
  payload: MessagePayload;
  composerState: ReturnType<typeof useAgentInputDraft>["composerState"];
  forkDraftSetup?: PendingWorkspaceDraftSetup | null;
  ensureWorkspace: (input: {
    cwd: string;
    prompt: string;
    attachments: AgentAttachment[];
    withInitialAgent: boolean;
    agent?: CreateWorkspaceRequestOptions["agent"];
    onEvent?: (snapshot: CreationSnapshot) => void;
  }) => Promise<WorkspaceCreationResult>;
  serverId: string;
  draftKey: string;
  clearDraft: (lifecycle: "sent" | "abandoned") => void;
  draftId?: string;
  draftContextScopeKey: string | null;
  supportsForgeSearch: boolean;
  resolveClient: () => DaemonClient;
  isStillOnCreateScreen: () => boolean;
  labels: {
    composerStateRequired: string;
    selectModel: string;
  };
}

function buildWorkspaceDraftSetupFromComposer(input: {
  cwd: string;
  provider: AgentProvider;
  composerState: NewWorkspaceComposerState;
}): WorkspaceDraftTabSetup {
  return {
    provider: input.provider,
    cwd: input.cwd,
    modeId: input.composerState.effectiveModeId || null,
    model: input.composerState.effectiveModelId || null,
    thinkingOptionId: input.composerState.effectiveThinkingOptionId || null,
    providerOptions: input.composerState.providerOptions ?? {},
  };
}

function buildWorkspaceDraftSetupForCreatedWorkspace(input: {
  forkDraftSetup: PendingWorkspaceDraftSetup | null | undefined;
  workspaceDirectory: string;
  provider: AgentProvider;
  composerState: NewWorkspaceComposerState;
}): WorkspaceDraftTabSetup | undefined {
  if (!input.forkDraftSetup) {
    return undefined;
  }
  return buildWorkspaceDraftSetupFromComposer({
    cwd: remapDraftCwdToWorkspace({
      cwd: input.forkDraftSetup.setup.cwd,
      sourceDirectory: input.forkDraftSetup.sourceDirectory,
      workspaceDirectory: input.workspaceDirectory,
    }),
    provider: input.provider,
    composerState: input.composerState,
  });
}

const pendingWorkspaceSubmissions = new Map<string, Promise<SubmitOutcome>>();
export function runCreateChatAgent(input: CreateChatAgentInput): Promise<SubmitOutcome> {
  const key = JSON.stringify([input.serverId, input.draftId]);
  const pending = pendingWorkspaceSubmissions.get(key);
  if (pending) return pending;
  const submission = Promise.resolve().then(() => createWorkspaceChatAgent(input));
  pendingWorkspaceSubmissions.set(key, submission);
  void submission.finally(() => pendingWorkspaceSubmissions.delete(key)).catch(() => undefined);
  return submission;
}

// THOR(bottom-new-workspace): both composers must build the same first-agent request.
export async function prepareFirstWorkspaceAgent(input: {
  payload: MessagePayload;
  composerState: NewWorkspaceComposerState;
  provider: AgentProvider;
  draftId: string | undefined;
  supportsForgeSearch: boolean;
}): Promise<{
  agent: NonNullable<CreateWorkspaceRequestOptions["agent"]>;
  workspaceNamingAttachments: AgentAttachment[];
}> {
  const attachmentSubmitFormat = resolveComposerAttachmentSubmitFormat({
    supportsForgeAttachments: input.supportsForgeSearch,
  });
  const { attachments: reviewAttachments } = splitComposerAttachmentsForSubmit(
    input.payload.attachments,
    {
      format: attachmentSubmitFormat,
    },
  );
  const workspaceNamingAttachments = getWorkspaceNamingAttachments(reviewAttachments);
  const wirePayload = splitComposerAttachmentsForSubmit(input.payload.attachments, {
    format: attachmentSubmitFormat,
  });
  const images = await encodeImages(wirePayload.images);
  const initialAgent: NonNullable<CreateWorkspaceRequestOptions["agent"]> = {
    config: {
      provider: input.provider,
      cwd: input.payload.cwd,
      modeId: input.composerState.effectiveModeId || undefined,
      model: input.composerState.effectiveModelId || undefined,
      thinkingOptionId: input.composerState.effectiveThinkingOptionId || undefined,
      providerOptions: input.composerState.providerOptions,
    },
    ...(Object.keys(input.composerState.metadata).length > 0
      ? { metadata: input.composerState.metadata }
      : {}),
    initialPrompt: input.payload.text,
    clientMessageId: `${input.draftId}:initial-message`,
    images: images?.length ? images : undefined,
    attachments: wirePayload.attachments?.length ? wirePayload.attachments : undefined,
  };
  return { agent: initialAgent, workspaceNamingAttachments };
}

async function createWorkspaceChatAgent(input: CreateChatAgentInput): Promise<SubmitOutcome> {
  const { payload, composerState, ensureWorkspace, serverId, clearDraft } = input;
  const clearConsumedDraft = captureWorkspaceDraftCleanup(input);
  const { text, attachments, cwd } = payload;
  if (!composerState) {
    throw new Error(input.labels.composerStateRequired);
  }
  const provider = composerState.selectedProvider;
  if (!provider) {
    throw new Error(input.labels.selectModel);
  }
  const { agent: initialAgent, workspaceNamingAttachments } = await prepareFirstWorkspaceAgent({
    payload,
    composerState,
    provider,
    draftId: input.draftId,
    supportsForgeSearch: input.supportsForgeSearch,
  });
  let navigated = false;
  let outcome: SubmitOutcome = "background";
  const execute = async (requestedAgent = initialAgent): Promise<AgentSnapshotPayload> => {
    const { agent } = await ensureWorkspace({
      cwd,
      prompt: text,
      attachments: workspaceNamingAttachments,
      withInitialAgent: true,
      agent: requestedAgent,
      onEvent: (snapshot) => {
        if (!snapshot.workspace || navigated) return;
        navigated = true;
        if (!input.isStillOnCreateScreen()) return;
        const workspace = normalizeWorkspaceDescriptor(snapshot.workspace);
        getHostRuntimeStore().acceptWorkspaceSnapshots(serverId, [
          { ...workspace, status: "running" },
        ]);
        const initialSetup = buildWorkspaceDraftSetupForCreatedWorkspace({
          forkDraftSetup: input.forkDraftSetup,
          workspaceDirectory: workspace.workspaceDirectory,
          provider,
          composerState,
        });
        outcome = submitWorkspaceDraft({
          clearConsumedDraft,
          draftKey: input.draftKey,
          draftContextScopeKey: input.draftContextScopeKey,
          resolveClient: input.resolveClient,
          isStillOnCreateScreen: input.isStillOnCreateScreen,
          serverId,
          clearDraft,
          draftId: input.draftId,
          initialSetup,
          workspaceId: workspace.id,
          workspaceDirectory: workspace.workspaceDirectory,
          text,
          attachments,
          provider,
          composerState,
          supportsForgeSearch: input.supportsForgeSearch,
          agentCreation,
        });
      },
    });
    if (!agent) throw new Error("Workspace creation returned no agent");
    return agent;
  };
  const agentCreation = {
    result: Promise.resolve().then(() => execute()),
    retry: (request: CreateAgentRequestOptions) =>
      execute(retriedAgentRequest(initialAgent, request, cwd)),
  };
  await agentCreation.result;
  if (outcome === "background") clearConsumedDraft();
  return outcome;
}

function resolveWorkspaceDraftSubmissionConfig(input: {
  draftId: string;
  workspaceDirectory: string;
  provider: AgentProvider;
  composerState: NewWorkspaceComposerState;
  initialSetup?: WorkspaceDraftTabSetup;
}): WorkspaceDraftSubmissionConfig {
  const { draftId, workspaceDirectory, provider, composerState, initialSetup } = input;
  if (initialSetup) {
    return {
      cwd: initialSetup.cwd,
      provider: initialSetup.provider,
      modeId: initialSetup.modeId,
      model: initialSetup.model,
      thinkingOptionId: initialSetup.thinkingOptionId,
      providerOptions: initialSetup.providerOptions,
      target: { kind: "draft", draftId, setup: initialSetup },
    };
  }
  return {
    cwd: workspaceDirectory,
    provider,
    modeId: composerState.effectiveModeId || null,
    model: composerState.effectiveModelId || null,
    thinkingOptionId: composerState.effectiveThinkingOptionId || null,
    providerOptions: composerState.providerOptions,
    target: { kind: "draft", draftId },
  };
}

function submitWorkspaceDraft(input: SubmitDraftInput): SubmitOutcome {
  const {
    serverId,
    clearDraft,
    draftId: draftIdInput,
    workspaceId,
    workspaceDirectory,
    text,
    attachments,
    provider,
    composerState,
    initialSetup,
  } = input;
  const draftId = draftIdInput?.trim() || generateDraftId();
  const clientMessageId = `${draftId}:initial-message`;
  const timestamp = Date.now();
  const wirePayload = splitComposerAttachmentsForSubmit(attachments, {
    format: resolveComposerAttachmentSubmitFormat({
      supportsForgeAttachments: input.supportsForgeSearch,
    }),
  });
  const submission = resolveWorkspaceDraftSubmissionConfig({
    draftId,
    workspaceDirectory,
    provider,
    composerState,
    initialSetup,
  });
  const started = useCreateFlowStore.getState().trySetPending({
    serverId,
    draftId,
    workspaceId,
    agentId: null,
    clientMessageId,
    text: text.trim(),
    timestamp,
    ...(wirePayload.images.length > 0 ? { images: wirePayload.images } : {}),
    ...(wirePayload.attachments.length > 0 ? { attachments: wirePayload.attachments } : {}),
  });
  if (!started) return "navigated";
  useWorkspaceDraftSubmissionStore.getState().setPending({
    serverId,
    workspaceId,
    draftId,
    text: text.trim(),
    attachments,
    cwd: submission.cwd,
    provider: submission.provider,
    clientMessageId,
    timestamp,
    ...(submission.modeId ? { modeId: submission.modeId } : {}),
    ...(submission.model ? { model: submission.model } : {}),
    ...(submission.thinkingOptionId ? { thinkingOptionId: submission.thinkingOptionId } : {}),
    ...(submission.providerOptions ? { providerOptions: submission.providerOptions } : {}),
    allowEmptyText: true,
    agentCreation: input.agentCreation,
  });
  clearDraft("sent");
  navigateToWorkspace({
    serverId,
    workspaceId,
    target: submission.target,
  });
  return "navigated";
}
