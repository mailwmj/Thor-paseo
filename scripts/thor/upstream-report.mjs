#!/usr/bin/env node
// 上游盘点（移植卡用）：跑一次就知道当前分支和 `upstream/main` 分叉多远、Thor 改过哪些上游文件、
// 哪些改动漏了 THOR 标记。
//
// 用法（仓库任意 worktree 内）：
//   node scripts/thor/upstream-report.mjs                 # 默认 HEAD vs upstream/main
//   node scripts/thor/upstream-report.mjs --base origin/main   # 开移植卡之前先看主线和上游的分叉
//   node scripts/thor/upstream-report.mjs --check             # 检查无标记文件是否都在欠账清单
//
// 前置：`git fetch upstream` + `git fetch origin`。
// 注意：输出里只有 ref 名和仓库内路径，不打印远端 URL（URL 带账号）。

import { execFileSync } from "node:child_process";

// Thor 自己的目录：整目录都是 Thor 的，不需要 THOR 标记，也不参与上游冲突盘点。
const THOR_DIRS = [
  "packages/app/src/dual-screen/",
  "packages/app/modules/paseo-dual-display/",
  "scripts/thor/",
  "docs/thor/",
  "thor-results/",
];

const MARKER = "THOR(";

// Existing unmarked files are migration debt. Keep this list exact: --check reports a stale
// entry when a file gains a THOR marker, so repaired files must be removed from the debt list.
const UNMARKED_ALLOWLIST = new Set([
  ".agents/skills/release-beta/SKILL.md",
  ".agents/skills/release-stable/SKILL.md",
  ".claude/skills/store-screenshots/SKILL.md",
  ".github/FUNDING.yml",
  ".github/ISSUE_TEMPLATE/bug-report.yml",
  ".github/ISSUE_TEMPLATE/config.yml",
  ".github/PULL_REQUEST_TEMPLATE.md",
  "CHANGELOG.md",
  "CHANGELOG.zh-CN.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "docker/base/Dockerfile",
  "docker/base/rootfs/usr/local/bin/paseo-docker-entrypoint",
  "docker/docker-compose.example.yml",
  "docker/Dockerfile.agents.example",
  "docker/README.md",
  "docs/ad-hoc-daemon-testing.md",
  "docs/agent-lifecycle.md",
  "docs/agent-stream-disclosure.md",
  "docs/agent-stream-performance.md",
  "docs/android.md",
  "docs/architecture.md",
  "docs/browser-capture-harness.md",
  "docs/connected-hosts.md",
  "docs/custom-providers.md",
  "docs/data-model.md",
  "docs/design.md",
  "docs/development.md",
  "docs/docker.md",
  "docs/file-observation.md",
  "docs/floating-panels.md",
  "docs/forge-providers.md",
  "docs/glossary.md",
  "docs/hover.md",
  "docs/hub.md",
  "docs/i18n.md",
  "docs/markdown-renderer.md",
  "docs/menus.md",
  "docs/mobile-testing.md",
  "docs/opencode-global-event-baseline.md",
  "docs/permissions.md",
  "docs/plugins.md",
  "docs/product.md",
  "docs/protocol-compatibility.md",
  "docs/providers.md",
  "docs/qa-evidence/foreign-agent-tabs/after.png",
  "docs/qa-evidence/foreign-agent-tabs/before.png",
  "docs/qa-evidence/question-response-retry/after.png",
  "docs/qa-evidence/question-response-retry/before.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-compact.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-dark.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-light.png",
  "docs/qa-evidence/sidebar-empty-state-card/before-dark.png",
  "docs/qa-evidence/sidebar-empty-state-card/before-light.png",
  "docs/qa.md",
  "docs/refactors/session-decomposition-plan.md",
  "docs/relay-endpoint-security.md",
  "docs/release.md",
  "docs/rpc-namespacing.md",
  "docs/service-proxy.md",
  "docs/terminal-performance.md",
  "docs/terminal-worker.md",
  "docs/timeline-sync.md",
  "docs/unistyles.md",
  "docs/website-i18n.md",
  "nix/npm-deps.hash",
  "package-lock.json",
  "package.json",
  "packages/app/e2e/browser/acp-provider-catalog.spec.ts",
  "packages/app/e2e/browser/agent-profile-modeless-preferences.spec.ts",
  "packages/app/e2e/browser/agent-timeline-resume.spec.ts",
  "packages/app/e2e/browser/agent-timeline-sync-retry.spec.ts",
  "packages/app/e2e/browser/agent-turn-end.spec.ts",
  "packages/app/e2e/browser/appearance-font-family.spec.ts",
  "packages/app/e2e/browser/archive-tab.spec.ts",
  "packages/app/e2e/browser/background-reconnect.spec.ts",
  "packages/app/e2e/browser/branch-switcher.spec.ts",
  "packages/app/e2e/browser/changes-pane.spec.ts",
  "packages/app/e2e/browser/compact-workspace-sheet.spec.ts",
  "packages/app/e2e/browser/composer-control-density.spec.ts",
  "packages/app/e2e/browser/composer-focus.spec.ts",
  "packages/app/e2e/browser/context-window-meter.spec.ts",
  "packages/app/e2e/browser/direct-terminal-shortcut-pane-placement.spec.ts",
  "packages/app/e2e/browser/explorer-resize-performance.spec.ts",
  "packages/app/e2e/browser/explorer-sidebar.spec.ts",
  "packages/app/e2e/browser/host-confirmation.spec.ts",
  "packages/app/e2e/browser/new-workspace-live-pin.spec.ts",
  "packages/app/e2e/browser/plugin-timeline.spec.ts",
  "packages/app/e2e/browser/schedules-edit-model-hydration.spec.ts",
  "packages/app/e2e/browser/sessions-search.spec.ts",
  "packages/app/e2e/browser/settings-navigation.spec.ts",
  "packages/app/e2e/browser/sidebar-workspace-mark-unread.spec.ts",
  "packages/app/e2e/browser/sidebar-workspace.spec.ts",
  "packages/app/e2e/browser/turn-collapse.spec.ts",
  "packages/app/e2e/browser/workspace-archive-undo.spec.ts",
  "packages/app/e2e/support/helpers/archive-tab.ts",
  "packages/app/e2e/support/helpers/composer-control-density.ts",
  "packages/app/e2e/support/helpers/context-window.ts",
  "packages/app/e2e/support/helpers/host-confirmation.ts",
  "packages/app/e2e/support/helpers/plugin-timeline.ts",
  "packages/app/e2e/support/helpers/sheet.ts",
  "packages/app/e2e/support/helpers/sidebar-views.ts",
  "packages/app/e2e/support/helpers/sidebar.ts",
  "packages/app/e2e/support/helpers/timeline-pagination.ts",
  "packages/app/e2e/support/helpers/timeline-resume.ts",
  "packages/app/e2e/support/helpers/usage-reports.ts",
  "packages/app/e2e/support/helpers/workspace-archive-undo.ts",
  "packages/app/e2e/support/helpers/workspace-tabs.ts",
  "packages/app/e2e/support/helpers/workspace-ui.ts",
  "packages/app/modules/paseo-window-layout/ios/PaseoWindowLayoutModule.swift",
  "packages/app/package.json",
  "packages/app/src/agent-commands/cache/index.ts",
  "packages/app/src/agent-controls/icons.ts",
  "packages/app/src/agent-profiles/internal/materialize-profile.test.ts",
  "packages/app/src/agent-profiles/internal/materialize-profile.ts",
  "packages/app/src/agent-profiles/internal/profile-form-model.test.ts",
  "packages/app/src/agent-profiles/internal/profile-form-model.ts",
  "packages/app/src/agent-profiles/internal/profile-summary.ts",
  "packages/app/src/agent-profiles/internal/use-agent-profile-picker.ts",
  "packages/app/src/agent-profiles/internal/use-profile-form-inputs.ts",
  "packages/app/src/agent-profiles/settings/agent-profile-edit-modal.tsx",
  "packages/app/src/agent-stream/disclosure.tsx",
  "packages/app/src/agent-stream/history-start-pagination.test.ts",
  "packages/app/src/agent-stream/history-start-pagination.ts",
  "packages/app/src/agent-stream/legend-list-held-row.browser.test.tsx",
  "packages/app/src/agent-stream/native-disclosure-hold.test.ts",
  "packages/app/src/agent-stream/native-disclosure-hold.ts",
  "packages/app/src/agent-stream/presentation.test.ts",
  "packages/app/src/agent-stream/presentation.ts",
  "packages/app/src/agent-stream/reading-anchor.test.ts",
  "packages/app/src/agent-stream/reading-anchor.ts",
  "packages/app/src/agent-stream/spacing.test.ts",
  "packages/app/src/agent-stream/spacing.ts",
  "packages/app/src/agent-stream/strategy-web.browser.test.tsx",
  "packages/app/src/agent-stream/strategy-web.test.tsx",
  "packages/app/src/agent-stream/strategy-web.tsx",
  "packages/app/src/agent-stream/turn-collapse/model.test.ts",
  "packages/app/src/agent-stream/turn-collapse/model.ts",
  "packages/app/src/agent-stream/turn-collapse/summary-line.tsx",
  "packages/app/src/agent-stream/web-virtualization.ts",
  "packages/app/src/assets/acp-provider-icons.ts",
  "packages/app/src/client-slash-commands/index.test.ts",
  "packages/app/src/client-slash-commands/index.ts",
  "packages/app/src/command-center/agent-control-contributions.test.ts",
  "packages/app/src/command-center/agent-control-contributions.ts",
  "packages/app/src/command-center/agent-control-registration.tsx",
  "packages/app/src/command-center/workspace-contributions.test.ts",
  "packages/app/src/components/attachment-lightbox.test.tsx",
  "packages/app/src/components/combined-model-selector.tsx",
  "packages/app/src/components/headers/compact-header.tsx",
  "packages/app/src/components/highlighted-code-block.tsx",
  "packages/app/src/components/plan-card.tsx",
  "packages/app/src/components/retained-panel.tsx",
  "packages/app/src/components/sidebar/sidebar-workspace-row-content.tsx",
  "packages/app/src/components/split-container.tsx",
  "packages/app/src/components/toast-host.tsx",
  "packages/app/src/components/ui/anchor.test.ts",
  "packages/app/src/components/ui/anchor.ts",
  "packages/app/src/components/ui/control-geometry.test.ts",
  "packages/app/src/components/ui/control-geometry.ts",
  "packages/app/src/components/ui/hover-card.tsx",
  "packages/app/src/components/ui/isolated-bottom-sheet-modal/index.tsx",
  "packages/app/src/components/ui/menu/menu-overlay.tsx",
  "packages/app/src/components/ui/modal.tsx",
  "packages/app/src/components/user-message/index.tsx",
  "packages/app/src/composer/agent-controls/control.tsx",
  "packages/app/src/composer/agent-controls/layout.test.ts",
  "packages/app/src/composer/agent-controls/layout.ts",
  "packages/app/src/composer/agent-controls/mode.test.ts",
  "packages/app/src/composer/agent-controls/utils.test.ts",
  "packages/app/src/composer/agent-controls/utils.ts",
  "packages/app/src/composer/draft/input-draft-core.ts",
  "packages/app/src/composer/draft/input-draft.ts",
  "packages/app/src/composer/input/toolbar-rails.test.ts",
  "packages/app/src/composer/input/toolbar-rails.ts",
  "packages/app/src/composer/tracks-panel.browser.test.tsx",
  "packages/app/src/contexts/session-context.tsx",
  "packages/app/src/create-agent-preferences/preferences.test.ts",
  "packages/app/src/create-agent-preferences/preferences.ts",
  "packages/app/src/data/acp-provider-catalog.ts",
  "packages/app/src/data/provider-snapshot-cache.test.ts",
  "packages/app/src/data/provider-snapshot-cache.ts",
  "packages/app/src/data/providers-snapshot.ts",
  "packages/app/src/data/push-router.test.ts",
  "packages/app/src/data/push-router.ts",
  "packages/app/src/data/query.ts",
  "packages/app/src/desktop/browser/panel.tsx",
  "packages/app/src/diagnostics/app-diagnostic-report.test.ts",
  "packages/app/src/diagnostics/app-diagnostic-report.ts",
  "packages/app/src/dictation/dictation-stream-sender.test.ts",
  "packages/app/src/dictation/dictation-stream-sender.ts",
  "packages/app/src/git/changed-files-tree.tsx",
  "packages/app/src/git/diff-order.ts",
  "packages/app/src/git/diff-sharing.ts",
  "packages/app/src/git/diff-tree.ts",
  "packages/app/src/git/file-header.tsx",
  "packages/app/src/git/use-diff-query.test.ts",
  "packages/app/src/git/use-diff-query.ts",
  "packages/app/src/git/use-working-diff.ts",
  "packages/app/src/hooks/feature-preferences.test.ts",
  "packages/app/src/hooks/feature-preferences.ts",
  "packages/app/src/hooks/use-acp-provider-catalog.test.ts",
  "packages/app/src/hooks/use-acp-provider-catalog.ts",
  "packages/app/src/hooks/use-agent-autocomplete.ts",
  "packages/app/src/hooks/use-agent-form-state.ts",
  "packages/app/src/hooks/use-agent-history.ts",
  "packages/app/src/hooks/use-agent-screen-state-machine.test.ts",
  "packages/app/src/hooks/use-agent-screen-state-machine.ts",
  "packages/app/src/hooks/use-dictation-audio-source.d.ts",
  "packages/app/src/hooks/use-dictation-audio-source.native.ts",
  "packages/app/src/hooks/use-dictation-audio-source.types.ts",
  "packages/app/src/hooks/use-dictation-audio-source.web.ts",
  "packages/app/src/hooks/use-dictation.shared.ts",
  "packages/app/src/hooks/use-dictation.ts",
  "packages/app/src/hooks/use-draft-agent-features.ts",
  "packages/app/src/hooks/use-fork-agent.ts",
  "packages/app/src/hooks/use-form-preferences.test.ts",
  "packages/app/src/hooks/use-is-dictation-ready.ts",
  "packages/app/src/hooks/use-load-older-agent-history.test.ts",
  "packages/app/src/hooks/use-load-older-agent-history.ts",
  "packages/app/src/hooks/use-providers-snapshot.ts",
  "packages/app/src/panels/provider-subagent-panel.tsx",
  "packages/app/src/plugins/actions.ts",
  "packages/app/src/plugins/buttons/model.test.ts",
  "packages/app/src/plugins/catalog-sync-model.test.ts",
  "packages/app/src/plugins/client-state/fixtures.ts",
  "packages/app/src/plugins/client-state/snapshots.test.ts",
  "packages/app/src/plugins/client-state/snapshots.ts",
  "packages/app/src/plugins/command-center/contributions.test.ts",
  "packages/app/src/plugins/command-center/registration.tsx",
  "packages/app/src/plugins/evaluate.test.ts",
  "packages/app/src/plugins/evaluate.ts",
  "packages/app/src/plugins/icons.ts",
  "packages/app/src/plugins/installation-provider.test.tsx",
  "packages/app/src/plugins/installation-provider.tsx",
  "packages/app/src/plugins/react-native/ui.ts",
  "packages/app/src/plugins/registry-lifecycle.test.ts",
  "packages/app/src/plugins/registry-requirements.test.ts",
  "packages/app/src/plugins/registry.ts",
  "packages/app/src/plugins/sidebar-groups.test.ts",
  "packages/app/src/plugins/surface-contribution.test.ts",
  "packages/app/src/plugins/theme.test.ts",
  "packages/app/src/plugins/timeline/model.test.ts",
  "packages/app/src/plugins/timeline/projection.ts",
  "packages/app/src/plugins/types.ts",
  "packages/app/src/plugins/workspace-panels/resolution.test.ts",
  "packages/app/src/provider-selection/provider-selection.ts",
  "packages/app/src/provider-selection/resolve-agent-form.test.ts",
  "packages/app/src/runtime/directory-sync/agent-replica.test.ts",
  "packages/app/src/runtime/directory-sync/index.ts",
  "packages/app/src/runtime/directory-sync/internal/agent-store.ts",
  "packages/app/src/runtime/host-runtime.ts",
  "packages/app/src/runtime/replica-cache/index.test.ts",
  "packages/app/src/runtime/replica-cache/index.ts",
  "packages/app/src/screens/new-workspace-picker-item.test.ts",
  "packages/app/src/screens/new-workspace-picker-item.ts",
  "packages/app/src/screens/new-workspace/background-handoff.test.ts",
  "packages/app/src/screens/new-workspace/form/index.tsx",
  "packages/app/src/screens/settings/providers-section.tsx",
  "packages/app/src/screens/settings/voice/speech-provider-form.test.ts",
  "packages/app/src/screens/settings/voice/speech-provider-form.ts",
  "packages/app/src/screens/settings/voice/speech-provider-sheet.tsx",
  "packages/app/src/screens/settings/voice/use-local-speech-models.ts",
  "packages/app/src/screens/settings/voice/voice-page.tsx",
  "packages/app/src/screens/settings/voice/voice-settings.test.ts",
  "packages/app/src/screens/settings/voice/voice-settings.ts",
  "packages/app/src/screens/workspace/explorer-sidebar.tsx",
  "packages/app/src/screens/workspace/workspace-draft-agent-config.ts",
  "packages/app/src/stores/draft-store/index.ts",
  "packages/app/src/stores/navigation-active-workspace-store/navigation.test.ts",
  "packages/app/src/stores/navigation-active-workspace-store/navigation.ts",
  "packages/app/src/stores/session-store.ts",
  "packages/app/src/stores/workspace-draft-submission-store.ts",
  "packages/app/src/stores/workspace-layout-persistence.test.ts",
  "packages/app/src/stores/workspace-layout-storage.ts",
  "packages/app/src/stores/workspace-layout-store.test.ts",
  "packages/app/src/stores/workspace-subagents-integration.test.ts",
  "packages/app/src/subagents/provider-store.test.ts",
  "packages/app/src/subagents/provider-store.ts",
  "packages/app/src/subagents/select.test.ts",
  "packages/app/src/subagents/sheet-tab.test.tsx",
  "packages/app/src/timeline/replica.test.ts",
  "packages/app/src/timeline/turn-liveness.ts",
  "packages/app/src/timeline/viewed-timeline-sync.test.ts",
  "packages/app/src/timeline/viewed-timeline-sync.ts",
  "packages/app/src/tool-calls/presentation.test.ts",
  "packages/app/src/types/stream.ts",
  "packages/app/src/usage/queries.ts",
  "packages/app/src/utils/agent-snapshots.test.ts",
  "packages/app/src/utils/agent-snapshots.ts",
  "packages/app/src/utils/desktop-window.test.ts",
  "packages/app/src/utils/desktop-window.tsx",
  "packages/app/src/utils/navigate-to-agent/resolve.test.ts",
  "packages/app/src/utils/navigate-to-agent/resolve.ts",
  "packages/app/src/utils/prepare-workspace-tab.ts",
  "packages/app/src/utils/test-daemon-connection.test.ts",
  "packages/app/src/utils/test-daemon-connection.ts",
  "packages/app/src/utils/tool-call-detail-state.ts",
  "packages/app/src/window-layout/context.ts",
  "packages/app/src/window-layout/index.ios.tsx",
  "packages/app/src/window-layout/index.tsx",
  "packages/app/src/window-layout/model.test.ts",
  "packages/app/src/window-layout/model.ts",
  "packages/app/src/workspace-tabs/identity.ts",
  "packages/app/src/workspace-tabs/model.ts",
  "packages/app/src/workspace/archive-undo/internal/workspace-archived-toast.tsx",
  "packages/cli/package.json",
  "packages/cli/tests/15-provider.test.ts",
  "packages/cli/tests/46-daemon-terminal-worker-upgrade.test.ts",
  "packages/client/package.json",
  "packages/client/src/connection.test.ts",
  "packages/client/src/daemon-client-transport-types.ts",
  "packages/client/src/daemon-client-transport.test.ts",
  "packages/client/src/daemon-client-websocket-transport.ts",
  "packages/client/src/daemon-client.test.ts",
  "packages/client/src/daemon-client.ts",
  "packages/client/src/hosts/index.ts",
  "packages/client/src/index.test.ts",
  "packages/client/src/index.ts",
  "packages/desktop/e2e/browser-tabs.e2e.mjs",
  "packages/desktop/package.json",
  "packages/desktop/src/features/browser-automation/snapshot-engine.ts",
  "packages/expo-two-way-audio/package.json",
  "packages/highlight/package.json",
  "packages/highlight/src/__tests__/highlighter.test.ts",
  "packages/highlight/src/__tests__/parsers.test.ts",
  "packages/highlight/src/parsers.ts",
  "packages/plugin/package.json",
  "packages/plugin/src/boundaries.test.ts",
  "packages/plugin/src/client/contracts.ts",
  "packages/plugin/src/client/host.ts",
  "packages/plugin/src/client/index.ts",
  "packages/plugin/src/client/runtime-context-bridge.tsx",
  "packages/plugin/src/client/ui.ts",
  "packages/plugin/src/contracts.ts",
  "packages/plugin/src/server/acp-internal/connection.ts",
  "packages/plugin/src/server/acp.test.ts",
  "packages/plugin/src/server/lifecycle.ts",
  "packages/plugin/src/server/provider.ts",
  "packages/protocol/package.json",
  "packages/protocol/src/agent-profile.ts",
  "packages/protocol/src/agent-types.ts",
  "packages/protocol/src/binary-frames/demux.ts",
  "packages/protocol/src/binary-frames/index.ts",
  "packages/protocol/src/chunked-transport.test.ts",
  "packages/protocol/src/chunked-transport.ts",
  "packages/protocol/src/hosts.ts",
  "packages/protocol/src/messages.checkout-pr-schema.test.ts",
  "packages/protocol/src/messages.test.ts",
  "packages/protocol/src/messages.ts",
  "packages/protocol/src/provider-icon-names.ts",
  "packages/protocol/src/schedule/types.ts",
  "packages/relay/package.json",
  "packages/relay/src/secure-channel.ts",
  "packages/server/package.json",
  "packages/server/scripts/measure-file-observer.test.ts",
  "packages/server/src/server/agent/agent-loading.test.ts",
  "packages/server/src/server/agent/agent-loading.ts",
  "packages/server/src/server/agent/agent-manager.test.ts",
  "packages/server/src/server/agent/agent-manager.ts",
  "packages/server/src/server/agent/agent-projections.test.ts",
  "packages/server/src/server/agent/agent-projections.ts",
  "packages/server/src/server/agent/agent-sdk-types.ts",
  "packages/server/src/server/agent/agent-storage.test.ts",
  "packages/server/src/server/agent/agent-storage.ts",
  "packages/server/src/server/agent/agent-timeline-store.ts",
  "packages/server/src/server/agent/create-agent-mode.ts",
  "packages/server/src/server/agent/create-agent/create.test.ts",
  "packages/server/src/server/agent/create-agent/create.ts",
  "packages/server/src/server/agent/directory.test.ts",
  "packages/server/src/server/agent/finish-subscriptions/finish-subscriptions.test.ts",
  "packages/server/src/server/agent/finish-subscriptions/internal/observation-stream.test.ts",
  "packages/server/src/server/agent/finish-subscriptions/internal/observation.ts",
  "packages/server/src/server/agent/import-sessions.test.ts",
  "packages/server/src/server/agent/mcp-parity.e2e.test.ts",
  "packages/server/src/server/agent/mcp-server.test.ts",
  "packages/server/src/server/agent/plugin-provider.test.ts",
  "packages/server/src/server/agent/plugin-provider.ts",
  "packages/server/src/server/agent/provider-options.ts",
  "packages/server/src/server/agent/provider-registry-wrap.test.ts",
  "packages/server/src/server/agent/provider-registry.test.ts",
  "packages/server/src/server/agent/provider-registry.ts",
  "packages/server/src/server/agent/provider-snapshot-manager.test.ts",
  "packages/server/src/server/agent/provider-snapshot-manager.ts",
  "packages/server/src/server/agent/providers/acp-agent.test.ts",
  "packages/server/src/server/agent/providers/acp-agent.ts",
  "packages/server/src/server/agent/providers/acp-options.ts",
  "packages/server/src/server/agent/providers/claude/agent.background-subagent.test.ts",
  "packages/server/src/server/agent/providers/claude/agent.redesign.test.ts",
  "packages/server/src/server/agent/providers/claude/agent.test.ts",
  "packages/server/src/server/agent/providers/claude/agent.ts",
  "packages/server/src/server/agent/providers/claude/feature-definitions.ts",
  "packages/server/src/server/agent/providers/claude/model-manifest.ts",
  "packages/server/src/server/agent/providers/claude/models.test.ts",
  "packages/server/src/server/agent/providers/claude/options.ts",
  "packages/server/src/server/agent/providers/claude/runtime-safety.ts",
  "packages/server/src/server/agent/providers/claude/tool-call-detail-parser.ts",
  "packages/server/src/server/agent/providers/claude/tool-call-mapper.test.ts",
  "packages/server/src/server/agent/providers/codex-app-server-agent.features.test.ts",
  "packages/server/src/server/agent/providers/codex-app-server-agent.local.e2e.test.ts",
  "packages/server/src/server/agent/providers/codex-app-server-agent.process-exit.test.ts",
  "packages/server/src/server/agent/providers/codex-app-server-agent.test.ts",
  "packages/server/src/server/agent/providers/codex-app-server-agent.ts",
  "packages/server/src/server/agent/providers/codex-feature-definitions.ts",
  "packages/server/src/server/agent/providers/codex-plan-mode.real.e2e.test.ts",
  "packages/server/src/server/agent/providers/codex/options.ts",
  "packages/server/src/server/agent/providers/codex/tool-call-detail-parser.ts",
  "packages/server/src/server/agent/providers/cursor-acp-agent.test.ts",
  "packages/server/src/server/agent/providers/mock-load-test-agent.test.ts",
  "packages/server/src/server/agent/providers/mock-load-test-agent.ts",
  "packages/server/src/server/agent/providers/omp/agent.test.ts",
  "packages/server/src/server/agent/providers/omp/agent.ts",
  "packages/server/src/server/agent/providers/omp/provider-config.ts",
  "packages/server/src/server/agent/providers/omp/test-utils/omp-harness.ts",
  "packages/server/src/server/agent/providers/opencode-agent.full-access.test.ts",
  "packages/server/src/server/agent/providers/opencode-agent.test.ts",
  "packages/server/src/server/agent/providers/opencode-agent.ts",
  "packages/server/src/server/agent/providers/opencode/options.ts",
  "packages/server/src/server/agent/providers/opencode/runtime-client.test.ts",
  "packages/server/src/server/agent/providers/opencode/runtime-client.ts",
  "packages/server/src/server/agent/providers/opencode/tool-call-detail-parser.ts",
  "packages/server/src/server/agent/providers/opencode/tool-call-mapper.test.ts",
  "packages/server/src/server/agent/providers/opencode/v2/agent.test.ts",
  "packages/server/src/server/agent/providers/opencode/v2/agent.ts",
  "packages/server/src/server/agent/providers/opencode/v2/configuration.test.ts",
  "packages/server/src/server/agent/providers/opencode/v2/configuration.ts",
  "packages/server/src/server/agent/providers/opencode/v2/permissions.ts",
  "packages/server/src/server/agent/providers/opencode/v2/session.ts",
  "packages/server/src/server/agent/providers/pi/agent.test.ts",
  "packages/server/src/server/agent/providers/pi/agent.ts",
  "packages/server/src/server/agent/providers/tool-call-detail-primitives.ts",
  "packages/server/src/server/agent/tools/paseo-tools.ts",
  "packages/server/src/server/authorization/operation-permissions.ts",
  "packages/server/src/server/bootstrap.smoke.test.ts",
  "packages/server/src/server/checkout-diff-manager.test.ts",
  "packages/server/src/server/checkout-diff-manager.ts",
  "packages/server/src/server/checkout/status-projection.ts",
  "packages/server/src/server/connected-hosts/hosts.e2e.test.ts",
  "packages/server/src/server/connected-hosts/index.ts",
  "packages/server/src/server/connected-hosts/link.ts",
  "packages/server/src/server/connected-hosts/session.ts",
  "packages/server/src/server/daemon-client.e2e.test.ts",
  "packages/server/src/server/daemon-config-store.test.ts",
  "packages/server/src/server/daemon-config-store.ts",
  "packages/server/src/server/daemon-e2e/checkout-diff-content.e2e.test.ts",
  "packages/server/src/server/daemon-e2e/checkout-diff-subscription.e2e.test.ts",
  "packages/server/src/server/daemon-e2e/filesystem.e2e.test.ts",
  "packages/server/src/server/daemon-e2e/live-preferences.e2e.test.ts",
  "packages/server/src/server/daemon-e2e/models.e2e.test.ts",
  "packages/server/src/server/file-observer/index.test.ts",
  "packages/server/src/server/file-observer/internal/linux.ts",
  "packages/server/src/server/file-observer/internal/native-recursive.test.ts",
  "packages/server/src/server/git-filename-diffs.e2e.test.ts",
  "packages/server/src/server/git-metadata-event-rules.test.ts",
  "packages/server/src/server/git-metadata-event-rules.ts",
  "packages/server/src/server/hub/daemon-executions.test.ts",
  "packages/server/src/server/hub/daemon-executions.ts",
  "packages/server/src/server/hub/execution-controller.ts",
  "packages/server/src/server/hub/test-utils/relationship-harness.ts",
  "packages/server/src/server/owned-subscriptions.e2e.test.ts",
  "packages/server/src/server/paseo-worktree-service.test.ts",
  "packages/server/src/server/paseo-worktree-service.ts",
  "packages/server/src/server/persistence-hooks.ts",
  "packages/server/src/server/plugins/builtin/index.ts",
  "packages/server/src/server/plugins/index.posix.test.ts",
  "packages/server/src/server/plugins/lifecycle.e2e.test.ts",
  "packages/server/src/server/plugins/lifecycle/handlers.test.ts",
  "packages/server/src/server/plugins/lifecycle/index.ts",
  "packages/server/src/server/plugins/plugin-process-protocol.ts",
  "packages/server/src/server/schedule/service.test.ts",
  "packages/server/src/server/schedule/service.ts",
  "packages/server/src/server/selective-timeline-delivery.e2e.test.ts",
  "packages/server/src/server/session.test.ts",
  "packages/server/src/server/session.ts",
  "packages/server/src/server/session.workspaces.test.ts",
  "packages/server/src/server/session/agent-config/agent-config-session.test.ts",
  "packages/server/src/server/session/agent-config/agent-config-session.ts",
  "packages/server/src/server/session/checkout/checkout-session.test.ts",
  "packages/server/src/server/session/checkout/checkout-session.ts",
  "packages/server/src/server/session/provider/provider-catalog-session.test.ts",
  "packages/server/src/server/session/provider/provider-catalog-session.ts",
  "packages/server/src/server/session/workspace-provisioning/workspace-provisioning-service.ts",
  "packages/server/src/server/snapshot-mutation-ownership.test.ts",
  "packages/server/src/server/test-utils/fake-agent-client.ts",
  "packages/server/src/server/test-utils/session-stubs.ts",
  "packages/server/src/server/utils/diff-highlighter.ts",
  "packages/server/src/server/websocket-server.relay-reconnect.test.ts",
  "packages/server/src/server/websocket-server.ts",
  "packages/server/src/server/wire-compat.test.ts",
  "packages/server/src/server/workspace-directory.test.ts",
  "packages/server/src/server/workspace-git-service.observation.integration.test.ts",
  "packages/server/src/server/workspace-git-service.observation.test.ts",
  "packages/server/src/server/workspace-git-service.primitive.test.ts",
  "packages/server/src/server/workspace-git-service.test.ts",
  "packages/server/src/server/workspace-git-service.ts",
  "packages/server/src/server/workspace-reconciliation-service.test.ts",
  "packages/server/src/server/workspace-reconciliation-service.ts",
  "packages/server/src/server/workspace-registry.ts",
  "packages/server/src/server/worktree-bootstrap.test.ts",
  "packages/server/src/terminal/worker-terminal-manager.test.ts",
  "packages/server/src/utils/checkout-git.commits.test.ts",
  "packages/server/src/utils/checkout-git.ts",
  "packages/server/src/utils/git-file-contents.ts",
  "packages/server/src/utils/git-process-scheduler.test.ts",
  "packages/server/src/utils/git-process-scheduler.ts",
  "packages/server/src/utils/run-git-command.ts",
  "packages/website/e2e/i18n.spec.ts",
  "packages/website/e2e/plugins.spec.ts",
  "packages/website/package.json",
  "packages/website/public/schemas/paseo.config.v1.json",
  "packages/website/src/components/language-selector.tsx",
  "packages/website/src/plugins/plugin-search.tsx",
  "patches/@gorhom+bottom-sheet+5.2.14.patch",
  "patches/@legendapp+list+3.7.1.patch",
  "plugin-examples/provider-direct/README.md",
  "plugin-examples/provider-direct/server/provider.test.ts",
  "plugin-examples/provider-direct/server/provider.ts",
  "plugins/package.json",
  "public-docs/plugins/hooks.md",
  "public-docs/plugins/hooks.zh-CN.md",
  "public-docs/plugins/index.md",
  "public-docs/plugins/index.zh-CN.md",
  "public-docs/plugins/migration.md",
  "public-docs/plugins/migration.zh-CN.md",
  "public-docs/plugins/providers.md",
  "public-docs/plugins/providers.zh-CN.md",
  "public-docs/plugins/reference.md",
  "public-docs/plugins/reference.zh-CN.md",
  "public-docs/supported-providers.md",
  "public-docs/supported-providers.zh-CN.md",
  "README.ja.md",
  "README.ko.md",
  "README.md",
  "README.zh-CN.md",
  "scripts/postinstall-patches.mjs",
]);

function parseArgs(argv) {
  const args = { base: "HEAD", upstream: "upstream/main", check: false };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--base" && value) {
      args.base = value;
      i += 1;
    } else if (key === "--upstream" && value) {
      args.upstream = value;
      i += 1;
    } else if (key === "--check") {
      args.check = true;
    } else {
      throw new Error(`未知参数：${key}（支持 --base / --upstream / --check）`);
    }
  }
  return args;
}

function git(...cmdArgs) {
  return execFileSync("git", cmdArgs, {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function gitOrNull(...cmdArgs) {
  try {
    return git(...cmdArgs);
  } catch {
    return null;
  }
}

function revParse(ref) {
  const out = gitOrNull("rev-parse", "--verify", `${ref}^{commit}`);
  if (out === null) {
    throw new Error(`找不到 ref：${ref}（先 git fetch 相关远端）`);
  }
  return out.trim();
}

function subject(ref) {
  return git("log", "-1", "--date=iso-strict", "--format=%h %ad %s", ref).trim();
}

function changedFiles(from, to) {
  return git("diff", "--name-only", `${from}`, `${to}`)
    .split("\n")
    .filter((line) => line.length > 0);
}

function isThorPath(file) {
  return THOR_DIRS.some((dir) => file.startsWith(dir));
}

function countMarkers(ref, file) {
  const content = gitOrNull("show", `${ref}:${file}`);
  if (content === null) return 0;
  return content.split("\n").filter((line) => line.includes(MARKER)).length;
}

function upstreamModifiedByThor(base, thor) {
  // 只算“上游本来就有、Thor 又改了”的文件；Thor 新建的文件无法和上游冲突。
  return changedFiles(base, thor).filter(
    (file) => !isThorPath(file) && gitOrNull("cat-file", "-e", `${base}:${file}`) !== null,
  );
}

function main() {
  const { base, upstream, check } = parseArgs(process.argv.slice(2));
  const baseSha = revParse(base);
  const upstreamSha = revParse(upstream);
  const fork = git("merge-base", baseSha, upstreamSha).trim();

  const upstreamOnly = changedFiles(fork, upstreamSha).filter((f) => !isThorPath(f));
  const upstreamCommitCount = Number(git("rev-list", "--count", `${fork}..${upstreamSha}`).trim());
  const thorCommitCount = Number(git("rev-list", "--count", `${fork}..${baseSha}`).trim());

  const thorFiles = upstreamModifiedByThor(fork, baseSha);
  const thorFileSet = new Set(thorFiles);
  const bothSides = upstreamOnly.filter((file) => thorFileSet.has(file)).sort();

  const marked = [];
  const unmarked = [];
  for (const file of thorFiles) {
    const markers = countMarkers(baseSha, file);
    (markers > 0 ? marked : unmarked).push({ file, markers });
  }
  marked.sort((a, b) => b.markers - a.markers || a.file.localeCompare(b.file));
  unmarked.sort((a, b) => a.file.localeCompare(b.file));

  const lines = [];
  lines.push(`# 上游同步盘点（${base} vs ${upstream}）`, "");
  lines.push(`分叉点：${subject(fork)}`);
  lines.push(`上游 HEAD：${subject(upstreamSha)}`);
  lines.push(`Thor HEAD：${subject(baseSha)}`);
  lines.push("");
  lines.push(`上游新增提交：${upstreamCommitCount}`);
  lines.push(`Thor 独有提交：${thorCommitCount}`);
  lines.push(`上游改动文件：${upstreamOnly.length}`);
  lines.push(
    `Thor 改过的上游文件：${thorFiles.length}（带标记 ${marked.length}，无标记 ${unmarked.length}）`,
  );
  lines.push(`两边都改过（冲突候选）：${bothSides.length}`);
  lines.push("");

  lines.push(`## 两边都改过的文件（${bothSides.length}）`, "");
  if (bothSides.length === 0) lines.push("无。");
  for (const file of bothSides) lines.push(`- ${file}`);
  lines.push("");

  lines.push(`## Thor 改过的上游文件，THOR 标记数（${marked.length}）`, "");
  if (marked.length === 0) lines.push("无。");
  for (const { file, markers } of marked) lines.push(`- ${markers}\t${file}`);
  lines.push("");

  lines.push(`## 没带 THOR 标记的上游改动（${unmarked.length}，应为 0）`, "");
  if (unmarked.length === 0) lines.push("无。");
  for (const { file } of unmarked) lines.push(`- ${file}`);
  lines.push("");

  process.stdout.write(`${lines.join("\n")}\n`);

  if (!check) return;
  const actualUnmarked = new Set(unmarked.map(({ file }) => file));
  const unexpected = [...actualUnmarked].filter((file) => !UNMARKED_ALLOWLIST.has(file));
  const stale = [...UNMARKED_ALLOWLIST].filter((file) => !actualUnmarked.has(file));
  if (unexpected.length === 0 && stale.length === 0) {
    console.log(`upstream-report --check 通过：${actualUnmarked.size} 个现有欠账文件。`);
    return;
  }

  console.error("upstream-report --check 失败。");
  if (unexpected.length > 0) {
    console.error("请在以下文件的改动处添加 THOR(<主题>): <为什么>，见 UPSTREAM-PORT.md §8：");
    for (const file of unexpected) console.error(`- ${file}`);
  }
  if (stale.length > 0) {
    console.error("以下文件已不再违规，请从 UNMARKED_ALLOWLIST 移出：");
    for (const file of stale) console.error(`- ${file}`);
  }
  process.exitCode = 1;
}

main();
