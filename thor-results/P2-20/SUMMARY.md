# P2-20：下屏控制台外壳（5 个标签）和首页提醒条

2026-11-08。分支 `p2-20-console-shell`。任务卡：`docs/thor/specs/P2-20-bottom-console-shell.md`。

## 提交记录

- `0bb46e679` Merge branch 'origin/main' into p2-20-console-shell
- `9d75380fe` feat(thor): add console tab store and reminders model with tests
- `87ad5a71c` Merge branch 'origin/thor' into p2-20-console-shell
- `7905473c3` feat(thor): wire sharedRootInstances into bottom-screen-providers with tests
- `9462ce439` feat(thor): implement console tab bar, home reminder row, and console shell

---

## 1. 共享实例接入与 Provider 树

### 共享实例接入位置

在 `packages/app/src/dual-screen/bottom-screen-providers.tsx:36-48` 中按 `P2-reuse-map.md` §3.1 接入 `sharedRootInstances`：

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

`sharedRootInstances` 取自 `packages/app/src/dual-screen/shared/instances.ts:34`。

### 下屏完整 Provider 树

```
BottomScreenRoot (packages/app/src/dual-screen/bottom-screen-root.tsx:10)
└─ GestureHandlerRootView
   └─ BottomScreenProviders (packages/app/src/dual-screen/bottom-screen-providers.tsx:36)
      ├─ DataProviders (line 50-60)
      │  ├─ QueryClientProvider (client={queryClient})
      │  └─ I18nProvider
      │     └─ SafeAreaProvider
      │        └─ LucideProvider (strokeWidth={ICON_STROKE_WIDTH})
      └─ KeyboardActionDispatcherProvider (dispatcher={sharedRootInstances.dispatcher})
         └─ CommandCenterProvider (registry={sharedRootInstances.registry})
            └─ ComposerEditingSessionsProvider (sessions={sharedRootInstances.sessions})
               └─ OverlayProviders (line 62-79)
                  ├─ ToastProvider
                  ├─ PortalProvider
                  ├─ BottomSheetModalProvider
                  └─ FloatingPanelPortalHostNameProvider (name="thor-bottom-floating-panels")
                     ├─ FloatingPanelPortalHost (name="thor-bottom-floating-panels")
                     └─ ConsoleShell (packages/app/src/dual-screen/console/console-shell.tsx:17)
```

### 明确未挂载的禁用 Provider

- ❌ `ExpoRoot` / Expo Router 路由 Hooks（下屏无独立路由栈）
- ❌ `HostRuntimeBootstrapProvider`（Daemon 连接和 Bootstrap 唯一归上屏所有）
- ❌ `HostSessionManager`
- ❌ `SessionProvider`
- ❌ 第二个布局模式（layout-mode）发布者
- ❌ `KeyboardProvider`（测量的是主 Activity 窗口，不是下屏 Presentation 窗口；下屏键盘高度使用 `useBottomImeInset()` 原生上报）

---

## 2. 单元测试结果（TDD：先写测试再写实现）

运行方式（根据仓库规范通过 `/tmp` 输出）：

```bash
npm --prefix packages/app test -- \
  src/dual-screen/console/console-tab-store.test.ts \
  src/dual-screen/console/reminders-model.test.ts \
  src/dual-screen/bottom-screen-providers.test.tsx \
  src/dual-screen/console/console-shell.test.tsx
```

### 测试输出证据

```
> @getpaseo/app@0.15.3 test
> vitest run src/dual-screen/console/console-tab-store.test.ts src/dual-screen/console/reminders-model.test.ts src/dual-screen/bottom-screen-providers.test.tsx src/dual-screen/console/console-shell.test.tsx

 RUN  v4.1.7 /home/mir/.paseo/worktrees/2jhxgt4u/p2-20-console-shell/packages/app

 Test Files  4 passed (4)
      Tests  21 passed (21)
   Start at  23:24:19
   Duration  3.72s (transform 3.74s, setup 90ms, import 5.30s, tests 155ms, environment 292ms)
```

### 测试项清单（21/21 项通过）

1. `console-tab-store.test.ts` (4 项)：
   - `initializes with home tab by default`
   - `switches active tab`
   - `maintains active tab across simulated unmount/remount`
   - `resets back to home tab`
2. `reminders-model.test.ts` (7 项)：
   - `returns empty results when no sessions exist`
   - `filters only needs_input, failed, and attention buckets (ignores active, idle, queued)`
   - `orders reminders strictly by bucket priority: needs_input -> failed -> attention`
   - `orders reminders by timestamp descending within the same bucket`
   - `limits displayed reminders to maximum 3 items and sets remainingCount`
   - `removes reminder automatically when session state updates to idle or active`
   - `formats title with "projectName · agentName" and summary with turn prompt/title`
3. `bottom-screen-providers.test.tsx` (1 项)：
   - `injects sharedRootInstances in correct order and configures bottom portal host`
4. `console-shell.test.tsx` (9 项)：
   - `renders console tabbar with all 5 tabs and defaults to home tab`
   - `renders home reminder rows and displays badge with total count on home tab`
   - `displays +N badge when more than 3 reminders exist`
   - `renders empty state with NO placeholder or explanatory text when no reminders`
   - `switches tabs when tab items are clicked`
   - `renders empty container with NO '开发中' or explanatory text on non-home tabs`
   - `tapping a reminder row triggers navigateToAgent with serverId and agentId`
   - `reserves bottom area for P2-06 composer dock without placeholder text`
   - `subscribes to bottom metrics and IME inset hooks`

---

## 3. 组件、选择器与设计 Token 复用表

**严格原则**：无新写数据模型，纯衍生自 `client-sessions-store`；无 emoji 图标，纯 Lucide 图标；样式遵循 `docs/design.md` 和 `docs/unistyles.md`。

| 复用元素                                                            | 类型          | 来源（文件:行号）                                        | 使用位置（文件:行号）                                          | 说明                                                      |
| :------------------------------------------------------------------ | :------------ | :------------------------------------------------------- | :------------------------------------------------------------- | :-------------------------------------------------------- |
| `useAllSessionsByServer`                                            | Selector Hook | `packages/app/src/sessions/client-sessions-store.ts:60`  | `reminders-model.ts:8, 141`                                    | 获取全局所有 server 和 session，跨所有已连接 host         |
| `STATUS_BUCKET_ORDER`                                               | 常量 / 类型   | `packages/app/src/utils/sidebar-agent-state.ts:10-18`    | `reminders-model.ts:9, 16`                                     | 严格复用侧边栏状态桶分类与类型                            |
| `getStatusDotColor`                                                 | 工具函数      | `packages/app/src/utils/status-dot-color.ts:10`          | `home-reminder-row.tsx:6, 95, 98, 101`                         | 保持与侧边栏一模一样的状态圆点颜色逻辑                    |
| `STATUS_INDICATOR_FILLED_DOT_SIZE`                                  | 几何常量      | `packages/app/src/utils/status-indicator-geometry.ts:18` | `home-reminder-row.tsx:7, 89, 90`                              | 状态圆点尺寸 7dp，完全一致                                |
| `PressHighlight`                                                    | UI 组件       | `packages/app/src/components/ui/press-highlight.tsx:14`  | `console-tabbar.tsx:5, 59`<br>`home-reminder-row.tsx:5, 29`    | 遵循 Paseo 规范，禁止裸 `Pressable`，统一使用按压反馈组件 |
| `StatusBadge`                                                       | UI 组件       | `packages/app/src/components/ui/status-badge.tsx:28`     | `console-shell.tsx:5, 55`                                      | 超过 3 条时的 `+N` 徽标胶囊，variant="muted", size="sm"   |
| `navigateToAgent`                                                   | 导航函数      | `packages/app/src/utils/navigate-to-agent.ts:13`         | `home-reminder-row.tsx:8, 22-25`                               | 跨 root 唤起上屏路由跳转到指定 agent 会话                 |
| `sharedRootInstances`                                               | 共享单例      | `packages/app/src/dual-screen/shared/instances.ts:34`    | `bottom-screen-providers.tsx:18, 39-41`                        | P2-03 提供的 cross-root 共享实例                          |
| `useBottomSurfaceMetrics`                                           | Hook          | `packages/app/src/dual-screen/dual-screen-store.ts:258`  | `console-shell.tsx:7, 18`                                      | 监听下屏物理尺寸和 dpi 变化                               |
| `useBottomImeInset`                                                 | Hook          | `packages/app/src/dual-screen/dual-screen-store.ts:262`  | `console-shell.tsx:7, 19`                                      | 监听下屏键盘弹出 inset                                    |
| `Home`, `Layers`, `FolderTree`, `Plus`, `GitBranch`, `ChevronRight` | 图标          | `lucide-react-native`                                    | `console-tabbar.tsx:4, 15-19`<br>`home-reminder-row.tsx:4, 48` | 符合 Paseo 现行图标体系，不使用 emoji                     |

### Token 与样式遵循

- `theme.colors`: `surface0`（底屏背景）、`surface1`（标签栏/卡片背景）、`surface2`/`surface3`（选中与高亮态）、`border`（分割线）、`foreground`/`foregroundMuted`（正文与弱化文本）、`statusDotWarning`/`statusWarning`/`statusDanger`（警示与错误色）。
- `theme.spacing`: `spacing[1]` (4dp), `spacing[1.5]` (6dp), `spacing[2]` (8dp), `spacing[3]` (12dp), `spacing[4]` (16dp)。
- `theme.borderRadius`: `borderRadius.md` (卡片圆角), `borderRadius.full` (Tab 胶囊与圆点)。
- `theme.fontSize`: `fontSize.base`, `fontSize.sm`。
- **无 `useUnistyles()` 调用**：全部样式使用 `StyleSheet.create((theme) => ({ ... }))`，遵循 `docs/unistyles.md` 规则。

### 新写样式说明（确实没有现成独立复合组件的部分）

1. **`ConsoleTabBar` 胶囊排布** (`console-tabbar.tsx:121-187`)：
   - 理由：需严格实现 D6 规范（可点击高度 $\ge 40$dp，间距 $\ge 8$dp），Paseo 原有顶部 SegmentedControl 宽度为均分或紧凑内联，下屏控制台需要支持固定 5 标签外壳水平排布并支持首页未读数量小徽标。
2. **`HomeReminderRow` 卡片行** (`home-reminder-row.tsx:65-128`)：
   - 理由：侧边栏行组件（`SidebarAgentRow`）深度耦合侧边栏的折叠与滑动抽屉容器；下屏首页提醒条设计为高对比度的独立可点击触控条（包含点、标题、摘要及右箭头），最小高度 48dp。
3. **`reservedInputArea` 底部预留槽** (`console-shell.tsx:106-114`)：
   - 理由：为 P2-06 输入区预留位置（`minHeight: 110`，纯留空，无占位文字）。

---

## 4. 截图说明

- **结论：无截图**。
- **理由**：受运行环境及公司开发机规则限制（严格禁止 Gradle/APK 编译、不启动 Metro、不启动模拟器、无图形浏览器），根据任务卡第 4 条与验收要求（"做不到就写明没有截图"），在此明确记录无截图。全量 UI 行为已由 `console-shell.test.tsx`（9 项组件交互与渲染断言）严格覆盖。

---

## 5. 验收条件自查对照

- [x] **共享实例接入位置**：在 `bottom-screen-providers.tsx:39-41`，按顺序注入 dispatcher、registry、sessions；下屏未挂任何禁用 Provider。
- [x] **测试通过**：4 个测试文件共 21 项测试全部通过（通过 `/tmp` 执行与抓取）。
- [x] **复用组件和 selector**：详细列出文件与行号，未新增任何持久化或重复的数据模型。
- [x] **无占位或说明文字**：无提醒时留空；其他 4 个标签内容留空，不放"开发中"字样；预留输入区留空，不放占位文字。
- [x] **代码质量检查**：
  - `npm run typecheck` 通过（全 monorepo 0 error）。
  - `npm run lint` 通过（0 warnings, 0 errors）。
  - `npm run format:check:files` 通过。

---

## 6. 真机验证清单（供关口 A 家里真机验证使用）

1. **标签栏展示与切换**：
   - [ ] 打开双屏模式，下屏亮起后顶部显示 5 个标签：`首页`、`工作区`、`文件`、`新建 agent`、`Git`。
   - [ ] 默认停留在 `首页` 标签。
   - [ ] 点击其他 4 个标签，内容区域呈现空白（预留给后续子任务），无"开发中"占位文字。
   - [ ] 标签可点击高度 $\ge 40$dp，按压有背景高亮反馈。
2. **状态与提醒条展示**：
   - [ ] 当有 agent 处于等待输入（提问/审批）、失败或刚完成时，首页显示提醒条卡片。
   - [ ] 提醒按优先级排序：需要输入（黄色点） $\to$ 失败（红色点） $\to$ 需要注意（灰色/中性点）。
   - [ ] 卡片左侧为 7dp 实心状态点，文字为"项目名 · agent名"和单行摘要，右侧为右箭头。
   - [ ] 提醒超过 3 条时，仅显示前 3 条，底部显示 `+N` 弱化徽标。首页标签右上角显示总提醒数量徽标。
   - [ ] 没有提醒项时，首页内容区域纯净空白，无"暂无提醒"说明文字。
3. **跨屏联动与状态一致**：
   - [ ] 点击某条提醒卡片，上屏立即切换到该 agent 的会话界面。
   - [ ] 在上屏回复问题、处理审批或确认完成后，下屏首页对应的提醒条自动消失。
4. **状态持久性**：
   - [ ] 切换到"工作区"或"Git"等其他标签后，通过系统将下屏熄灭或关闭，再重新打开下屏。
   - [ ] 下屏控制台恢复后，仍停留在关闭前选中的标签上，状态不丢失。
