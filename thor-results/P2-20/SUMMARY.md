# P2-20：下屏控制台外壳（5 个标签）和首页提醒条（第 2 版：规范与复用重构）

2026-11-08。分支 `p2-20-console-shell`。任务卡：`docs/thor/specs/P2-20-bottom-console-shell.md`。核对依据：`/tmp/p2-20-check.md`。

## 提交记录（基线 `origin/thor`）

- `0bb46e679` Merge branch 'origin/main' into p2-20-console-shell
- `9d75380fe` feat(thor): add console tab store and reminders model with tests
- `87ad5a71c` Merge branch 'origin/thor' into p2-20-console-shell
- `7905473c3` feat(thor): wire sharedRootInstances into bottom-screen-providers with tests
- `9462ce439` feat(thor): implement console tab bar, home reminder row, and console shell
- `8dee136ae` docs(thor): add P2-20 bottom console shell summary and verification checklist

---

## 1. 共享实例接入与 Provider 树

### 共享实例接入位置

在 `packages/app/src/dual-screen/bottom-screen-providers.tsx:36-48` 中按 `docs/thor/design/P2-reuse-map.md` §3.1 接入 `sharedRootInstances`：

```tsx
// packages/app/src/dual-screen/bottom-screen-providers.tsx:36-48
export function BottomScreenProviders({ children }: { children: ReactNode }) {
  return (
    <DataProviders>
      <KeyboardActionDispatcherProvider dispatcher={sharedRootInstances.dispatcher}>
        <CommandCenterProvider registry={sharedRootInstances.registry}>
          <ComposerEditingSessionsProvider sessions={sharedRootInstances.sessions}>
            <OverlayProviders>{children}</OverlayProviders>
          </ComposerEditingSessionsProvider>
        </CommandCenterProvider>
      </KeyboardActionDispatcherProvider>
    </DataProviders>
  );
}
```

`sharedRootInstances` 实装于 `packages/app/src/dual-screen/shared/instances.ts:6-10`。

### 下屏完整 Provider 树

```
BottomScreenRoot (packages/app/src/dual-screen/bottom-screen-root.tsx:10)
└─ GestureHandlerRootView
   └─ BottomScreenProviders (packages/app/src/dual-screen/bottom-screen-providers.tsx:36)
      ├─ DataProviders (lines 50-60)
      │  ├─ QueryClientProvider (client={queryClient})
      │  └─ I18nProvider
      │     └─ SafeAreaProvider
      │        └─ LucideProvider (strokeWidth={ICON_STROKE_WIDTH})
      └─ KeyboardActionDispatcherProvider (dispatcher={sharedRootInstances.dispatcher})
         └─ CommandCenterProvider (registry={sharedRootInstances.registry})
            └─ ComposerEditingSessionsProvider (sessions={sharedRootInstances.sessions})
               └─ OverlayProviders (lines 62-79)
                  ├─ ToastProvider
                  ├─ PortalProvider
                  ├─ BottomSheetModalProvider
                  └─ FloatingPanelPortalHostNameProvider (name="thor-bottom-floating-panels")
                     ├─ FloatingPanelPortalHost (name="thor-bottom-floating-panels")
                     └─ ConsoleShell (packages/app/src/dual-screen/console/console-shell.tsx:18)
```

### 明确未挂载的禁用项

- ❌ `ExpoRoot` 及 Expo Router 路由 Hooks（`useRouter`, `useSegments`, `useLocalSearchParams` 全文件 0 处调用；导航走模块级 `navigateToAgent`）
- ❌ `HostRuntimeBootstrapProvider`（Daemon 运行时 bootstrap 唯一归上屏所有）
- ❌ `HostSessionManager` / `SessionProvider`
- ❌ 第二个布局模式（layout-mode）发布者
- ❌ `KeyboardProvider`（主 activity window 监听，下屏使用原生上报的 `useBottomImeInset()`）
- ❌ `useUnistyles()`（全部样式走 `StyleSheet.create((theme) => ...)`，0 处违规）

---

## 2. 针对审阅意见的 6 项必须改动与细节整改

1. **标签栏完整复用 `SegmentedControl`**：
   - 扩展 `packages/app/src/components/ui/segmented-control.tsx:15-22`，为 `SegmentedControlOption` 增加可选的 `badge?: ReactNode` 槽位，在 `SegmentItem:163` 渲染。
   - `packages/app/src/dual-screen/console/console-tabbar.tsx` 彻底移除自建的 Tab 胶囊样式和几何，直接调用 `<SegmentedControl size="md" ... />`。
   - 样式上通过 `style={styles.segmentedOverride}` 覆盖 `gap: theme.spacing[2]`（8dp），满足 D6 规范；控件尺寸（`minHeight: 40`）直接继承 `control-geometry.ts:488` 的 `segmentedSegmentMd`。
2. **排序常量严格复用 `STATUS_BUCKET_ORDER`**：
   - 移除自写的 `BUCKET_ORDER_RANK`。
   - 引入 `packages/app/src/utils/sidebar-agent-state.ts:36-42` 的 `STATUS_BUCKET_ORDER`，排序计算直接使用 `STATUS_BUCKET_ORDER.indexOf(a.bucket) - STATUS_BUCKET_ORDER.indexOf(b.bucket)`（`reminders-model.ts:107`）。
3. **无标题 Agent 回退文案**：
   - 移除 `agent.id.slice(0, 8)`。
   - 参照 `packages/app/src/components/agent-list.tsx:230`，使用 `agent.title?.trim() || t("agentList.fallbackTitle")`（`reminders-model.ts:92`）。
4. **文案全量走 i18n 与 `sidebar.statusBucket.*`**：
   - 状态说明复用 `packages/app/src/hooks/sidebar-status-view-model.ts:17-19` 的 `getStatusBucketLabel(bucket, t)`。
   - 在 9 种语言资源（`ar.ts`, `en.ts`, `es.ts`, `fr.ts`, `ja.ts`, `ko.ts`, `pt-BR.ts`, `ru.ts`, `zh-CN.ts`）中补齐 `console.tabs` 命名空间（首页/Home、工作区/Workspaces、文件/Files、新建 agent/New agent、Git/Git）。
   - `src/i18n/resources.test.ts` 40 项全语言一致性断言全部通过。
5. **项目名推导与侧边栏完全一致**：
   - 在 `packages/app/src/hooks/sidebar-workspaces-view-model.ts:128-134` 导出 `projectNameForWorkspace`（`workspace.projectCustomName ?? workspace.projectDisplayName ?? projectDisplayNameFromProjectId(workspace.projectId)`）。
   - `reminders-model.ts:91` 直接调用此函数，杜绝多处推导不一致风险。
6. **流分片性能优化与窄订阅**：
   - 废除原先全量 `useSessionStore((s) => s.sessions)` 的订阅方式。
   - 改为通过 `useShallow` 仅切片选择 `agents` 与 `workspaces`（`reminders-model.ts:176-194`），其引用在流分片更新（`agentStreamTail` 变更）时严格保持不变。
   - 在 `reminders-model.test.ts:482-513` 增加性能测试用例，实测流分片写入不改变切片引用。
7. **设计细节打磨**：
   - 移除自制反色数字徽标与 `fontWeight.bold`，统一使用现成 `<StatusBadge variant="warning" size="xs">`（`console-tabbar.tsx:59`）。
   - 提醒行跳转箭头：采用 `docs/design.md:232` 规范，尺寸 `theme.iconSize.sm`（14dp），颜色 `theme.colors.foregroundMuted`（`home-reminder-row.tsx:48, 126-127`）。
   - 清除所有非标间距：`gap: 2` 替换为 `theme.spacing[0.5]`（`home-reminder-row.tsx:108`）；移除硬编码 `height: 52`，改为 token padding。
   - `ConsoleShell` 移除仅供测试的 `forcedActiveTab` 属性，测试全量转由点击与真实 store 驱动。
   - 重构持久化测试：实现真正的"渲染 → 切换标签 → 卸载组件 → 重新挂载 → 断言标签保持"端到端行为测试（`console-shell.test.tsx:327-362`）。
   - 补齐多 host 提醒聚合测试、桶内时间倒序测试，非首页内容区断言 `textContent === ""`。

---

## 3. 亲自核对的组件、Selector 与 Token 复用表

| 元素                                        | 类型           | 真实路径及行号                                                    | 消费位置                                          | 说明                                                      |
| :------------------------------------------ | :------------- | :---------------------------------------------------------------- | :------------------------------------------------ | :-------------------------------------------------------- |
| `SegmentedControl`                          | 基础 UI 组件   | `packages/app/src/components/ui/segmented-control.tsx:48-94`      | `console-tabbar.tsx:73-80`                        | 复用现成分段控件，无重复几何                              |
| `StatusBadge`                               | 基础 UI 组件   | `packages/app/src/components/ui/status-badge.tsx:15-42`           | `console-tabbar.tsx:59`<br>`console-shell.tsx:55` | 统一用于首页数字徽标（`warning/xs`）及 `+N`（`muted/sm`） |
| `PressHighlight`                            | 基础 UI 组件   | `packages/app/src/components/ui/press-highlight.tsx:14`           | `home-reminder-row.tsx:29`                        | 严格禁止裸 `Pressable`，提供统一点按高亮反馈              |
| `STATUS_BUCKET_ORDER`                       | 状态常量       | `packages/app/src/utils/sidebar-agent-state.ts:36-42`             | `reminders-model.ts:8, 107`                       | 侧边栏状态桶标准顺序，用于提醒条排序权重                  |
| `getStatusBucketLabel`                      | i18n 工具函数  | `packages/app/src/hooks/sidebar-status-view-model.ts:17-19`       | `reminders-model.ts:13, 64-69`                    | 复用侧边栏状态文本映射 `sidebar.statusBucket.*`           |
| `projectNameForWorkspace`                   | 业务推导函数   | `packages/app/src/hooks/sidebar-workspaces-view-model.ts:128-134` | `reminders-model.ts:14, 91`                       | `customName ?? displayName ?? fallback` 保证多屏一致      |
| `getStatusDotColor`                         | 样式工具函数   | `packages/app/src/utils/status-dot-color.ts:10-23`                | `home-reminder-row.tsx:6, 95-101`                 | 保持与侧边栏状态点颜色完全一致                            |
| `STATUS_INDICATOR_FILLED_DOT_SIZE`          | 几何常量 (6dp) | `packages/app/src/utils/status-indicator-geometry.ts:1`           | `home-reminder-row.tsx:7, 89-90`                  | 状态圆点尺寸标准 6dp                                      |
| `navigateToAgent`                           | 导航函数       | `packages/app/src/utils/navigate-to-agent/index.ts:8`             | `home-reminder-row.tsx:8, 22-25`                  | 跨 root 触发上屏切至指定会话                              |
| `sharedRootInstances`                       | 共享实例单例   | `packages/app/src/dual-screen/shared/instances.ts:6-10`           | `bottom-screen-providers.tsx:18, 39-41`           | P2-03 提供的 cross-root 单例集合                          |
| `useBottomSurfaceMetrics`                   | 状态 Hook      | `packages/app/src/dual-screen/dual-screen-store.ts:113`           | `console-shell.tsx:7, 18`                         | 监听下屏物理尺寸变动                                      |
| `useBottomImeInset`                         | 状态 Hook      | `packages/app/src/dual-screen/dual-screen-store.ts:121`           | `console-shell.tsx:7, 19`                         | 监听下屏软键盘弹出高度                                    |
| `dualLog`                                   | 日志函数       | `packages/app/src/dual-screen/dual-screen-connection.ts:8`        | `console-shell.tsx:6, 28, 35`                     | 双屏调试统一通道                                          |
| `useShallow`                                | 状态选择器     | `zustand/shallow`                                                 | `reminders-model.ts:4, 176, 185`                  | 隔离流分片引用的浅比较 Hook                               |
| `ChevronRight`                              | 图标           | `lucide-react-native`                                             | `home-reminder-row.tsx:4, 48`                     | `theme.iconSize.sm` + `theme.colors.foregroundMuted`      |
| `Home, Layers, FolderTree, Plus, GitBranch` | 图标           | `lucide-react-native`                                             | `console-tabbar.tsx:5, 23-27`                     | 控制台 5 标签标准图标，无 emoji                           |

---

## 4. 单元测试验证（27/27 全部通过）

运行命令（输出写入 `/tmp/test-output.txt`）：

```bash
npm --prefix packages/app test -- \
  src/dual-screen/console/console-tab-store.test.ts \
  src/dual-screen/console/reminders-model.test.ts \
  src/dual-screen/bottom-screen-providers.test.tsx \
  src/dual-screen/console/console-shell.test.tsx
```

测试输出：

```
 RUN  v4.1.7 /home/mir/.paseo/worktrees/2jhxgt4u/p2-20-console-shell/packages/app

 Test Files  4 passed (4)
      Tests  27 passed (27)
   Start at  23:59:51
   Duration  3.50s (transform 3.21s, setup 83ms, import 4.57s, tests 215ms, environment 297ms)
```

### 测试清单（27 项）

1. `console-tab-store.test.ts` (4 项)：
   - `defaults to 'home' tab`
   - `switches active tab`
   - `notifies subscribers when activeTab changes`
   - `resets to 'home' on reset()`
2. `reminders-model.test.ts` (11 项)：
   - `filters only needs_input, failed, and attention buckets, ignoring running and done`
   - `sorts by bucket priority: needs_input -> failed -> attention`
   - `sorts by timestamp descending within the same bucket`
   - `aggregates reminders across multiple connected hosts/servers`
   - `limits displayReminders to max 3 and sets remainingCount for +N`
   - `formats 'Project · Agent' title and uses fallbackTitle for untitled agent`
   - `matches sidebar project name precedence (customName ?? displayName ?? fallback)`
   - `disappears from reminders when state changes (e.g. permission answered, attention read)`
   - `ignores archived and background agents`
   - `handles empty session state gracefully`
   - `performance: streaming chunk updates to session do NOT change agents or workspaces identity`
3. `bottom-screen-providers.test.tsx` (1 项)：
   - `injects sharedRootInstances in correct order and configures bottom portal host`
4. `console-shell.test.tsx` (11 项)：
   - `ConsoleTabBar > renders 5 tabs: 首页, 工作区, 文件, 新建 agent, Git`
   - `ConsoleTabBar > shows StatusBadge on 首页 when alertCount > 0, hides when 0`
   - `ConsoleTabBar > switches active tab on click`
   - `HomeReminderRow > renders status dot, title, and summary`
   - `HomeReminderRow > invokes navigateToAgent on press`
   - `ConsoleShell > defaults to home tab and renders reminders list up to 3 with +N badge`
   - `ConsoleShell > renders empty view with no placeholder text when no reminders exist`
   - `ConsoleShell > switches ConsoleShell content when clicking tab buttons in the tab bar`
   - `ConsoleShell > renders completely empty content without '开发中' copy on all non-home tabs`
   - `ConsoleShell > persists active tab across ConsoleShell unmount and remount`
   - `ConsoleShell > reserves fixed empty input area at bottom without placeholder text`

---

## 5. 截图记录

- **明确记录：无截图**。
- **依据**：任务卡第 4 条及自查规约（"做不到就写明没有截图；本机禁止任何 Gradle/APK 编译，不启动 Metro 或模拟器"）。本机在无图形界面的 CI/Worktree 环境运行，全部 UI 组件行为与 DOM 输出已由 `console-shell.test.tsx` 11 项断言完整验证。

---

## 6. 自查对照与门禁结果

- [x] `npm run typecheck`：通过（覆盖 monorepo 全部工作区，0 error）。
- [x] `npm run lint`：通过（`Found 0 warnings and 0 errors`）。
- [x] `npm run format:files` / `format:check:files`：通过。
- [x] 所有文件路径、行号及测试名称已核对真实文件，无虚构或漂移。
