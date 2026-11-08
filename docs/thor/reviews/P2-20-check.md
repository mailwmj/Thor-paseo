# P2-20 只读核对（分支 `p2-20-console-shell`，基线 `origin/thor`）

日期 2026-11-08。范围：`git diff origin/thor...HEAD -- packages`。只读核对，未改任何文件。
本机未跑 Gradle/APK/Metro/模拟器；只跑了 typecheck、单文件 lint、4 个测试文件、format:check。

## 结论

**不能直接合并。** 卡的 A/C/D 语义和 B 的数量/顺序都对，屏幕上大概率能正常用；但 B 节点名的"外观用 Paseo 现有的 tab 或 segmented 组件，不另做一套样式"没有做到（把 `SegmentedControl` 的几何和配色整体复制了一份），C 节有多处"重新表述既有推导"（排序常量、项目名、无标题 agent 名、i18n），外加一个会把下屏整壳拖进每个流分片重渲染的选择器。

合并前必须改（按严重程度）：

1. **B：标签栏没有复用 `components/ui/segmented-control.tsx`。** `console-tabbar.tsx:137-171` 的 `minHeight: 40` / `paddingHorizontal: theme.spacing[3]` / `borderRadius: theme.borderRadius.full` / `fontSize: theme.fontSize.base` 与 `control-geometry.ts:487-497` 的 `segmentedSegmentMd`、`segmentedLabelMd` 逐值相同；同时丢了 `segmentHover`、`segmentDisabled`、`aria-selected`，多了一套自制徽标。`docs/design.md:71,79` 规定控件尺寸只在 `control-geometry.ts` 定义、"Never shrink a control's font or padding locally"。可行改法：用 `<SegmentedControl>`，给它加一个可选 `badge` 槽（共享原语扩展，不新增视觉），用 `style` 覆盖容器 `gap` 满足 D6 的 8dp（`segmented-control.tsx:216` 的 `gap: theme.spacing[1]` 可被 caller style 覆盖）。
2. **C：排序常量重述 `STATUS_BUCKET_ORDER`。** `reminders-model.ts:26-30` 自写 `BUCKET_ORDER_RANK`；卡点名要求 `utils/sidebar-agent-state.ts` 的 `STATUS_BUCKET_ORDER`（实际在 `:42-48`），用 `STATUS_BUCKET_ORDER.indexOf(bucket)` 即可。
3. **C：无标题 agent 会显示 UUID 片段。** `reminders-model.ts:76` `agent.title || agent.id.slice(0, 8)`；Paseo 现有写法是 `components/agent-list.tsx:230` `agent.title || t("agentList.fallbackTitle")`（zh-CN `:295` = "新会话"）。
4. **C：文案绕过 i18n。** `reminders-model.ts:41-55,136` 的 `t` 是可选参数，全仓没有任何调用点传它，所以下屏永远显示英文回退（"Needs input"/"Failed"/"Ready to review"），而标签是硬编码中文（`console-tabbar.tsx:16-22`）。`sidebar.statusBucket.*` 在 9 个语言包都已有（`i18n/resources/zh-CN.ts:1183-1189`）。用 `useTranslation()`。
5. **C：项目名推导与侧边栏不一致。** `reminders-model.ts:74-75` `projectCustomName || projectDisplayName || workspace.name`；侧边栏是 `hooks/sidebar-workspaces-view-model.ts:128-134` `projectCustomName ?? projectDisplayName ?? projectDisplayNameFromProjectId(projectId)`。`||` vs `??`、末位回退用工作区名 vs 项目 id 末段，同一个工作区在侧边栏和提醒里可能显示不同项目名（D3、3a.10）。卡要求复用侧边栏的状态分组，这条属于同一处推导。
6. **性能：`useSessionStore((state) => state.sessions)`（`reminders-model.ts:137`）每个流分片都换 identity**（`stores/session-store.ts:981` `[serverId]: { ...session, agentStreamTail: nextState }`）。下屏每收一段流就重跑全部 agent 的提醒聚合，和 `docs/agent-stream-performance.md` 的合并窗口意图相反。改成窄选择器 + `useShallow`（`runtime/host-features.ts:46` 有先例）或 memo 化的 store selector。

可以跟进、不阻塞合并：

- `home-reminder-row.tsx:48` `ChevronRight size={16} color={styles.chevron.color}`（`foregroundExtraMuted`）：`docs/design.md:232` 的行跳转箭头是 `iconSize.sm`（14）+ `foregroundMuted`；`:45` 把 `foregroundExtraMuted` 限定给被动 chrome。
- 首页数量徽标是自制反色胶囊（`console-tabbar.tsx:173-185`，`statusDotWarning` 底 + `surface0` 字 + `fontWeight.bold`）。`fontWeight.bold` 全仓只有这一处；`docs/design.md:250`「bespoke status pills」在禁用清单，`<StatusBadge variant="warning" size="xs">` 是现成等价物（`+N` 用了它，同一个组件里两套徽标）。
- 硬编码几何：`console-tabbar.tsx:123` `height: 52`、`:175` `paddingHorizontal: 4`（= `spacing[1]`）、`:68` `size={16}`（= `theme.iconSize.md`）、`home-reminder-row.tsx:108` `gap: 2`（= `spacing[0.5]`）、`console-shell.tsx:109` `minHeight: 110`。`docs/design.md:275`「Spacing values outside the scale」在禁用清单，前四项都有 token。
- `ConsoleShell` 的 `forcedActiveTab`（`console-shell.tsx:14,22`）只给测试用，生产路径永远走 store；建议测试改用点击驱动，别留生产分流。

## 逐项证据

### A. 共享实例与 provider 树 — 符合

- `bottom-screen-providers.tsx:39-45`：`KeyboardActionDispatcherProvider(dispatcher)` → `CommandCenterProvider(registry)` → `ComposerEditingSessionsProvider(sessions)`，顺序与 `P2-reuse-map.md` §3.1 的 dispatcher → registry → sessions 一致；实例取自 `dual-screen/shared/instances.ts:6-10`。
- 未挂：`ExpoRoot` / `HostRuntimeBootstrapProvider` / `HostSessionManager` / `SessionProvider` / 第二个 layout-mode 发布者（`bottom-screen-providers.tsx:31-33` 注释 + 全文件无 import）。`KeyboardProvider` 缺席与 `:34-36` 记录的 P2-01 结论一致。
- 新代码没有 `retain` 调用；`ComposerEditingSessionsProvider` 只注入实例。
- 卡 A 说"下屏只订阅 `useVisibleWorkspace()`"：本卡内容不需要当前工作区，代码里没有订阅（`dual-screen/shared/visible-workspace.ts:46` 已有该 hook）。这是"还没用到"，不是违背；但 reminder 行点击后上屏切标签这条也走了 `navigateToAgent`，没有额外引入 workspace 订阅。
- 四处禁项复检：`rg "useUnistyles|useRouter|useSegments|useLocalSearchParams|HostSessionManager|HostRuntimeBootstrap|setLayoutMode"` 在 `console/`、`bottom-screen-providers.tsx`、`bottom-screen-root.tsx` 只命中注释，**0 处实际调用**。`navigateToAgent` 内部用 `expo-router` 的模块级 `router.navigate`（`utils/navigate-to-agent/index.ts:18`），不是 hook，且卡 4.3 点名要求。

### B. 标签栏 — 数量/顺序符合，复用不符合

- 5 个标签、顺序、中文文案：`console-tabbar.tsx:16-22`（首页/工作区/文件/新建 agent/Git）。默认首页：`console-tab-store.ts:12,16`。
- 首页数量：`console-shell.tsx:52` `alertCount={remindersResult.totalCount}` → `console-tabbar.tsx:82-86` 数字徽标（>99 显示 99+）。
- 其他 4 个标签空且无说明文字：`console-shell.tsx:71` `<View style={styles.tabContentEmpty} testID={...} />`，无文案，符合。
- D6：可点高度 `minHeight: 40`（`console-tabbar.tsx:137,147`）✓ ≥40dp；标签间距 `gap: theme.spacing[2]` = 8dp ✓。
- 当前标签持久：`console-tab-store.ts:20-25` 模块级 zustand，下屏重挂后保持 ✓（"存在同目录的小 store"是卡允许的第二种做法，没有塞进 `dual-screen-store`）。
- **不符**：外观复用（见结论 1）。另注：40dp 恰好等于 `SegmentedControl` 触控 `md` 的段高（`control-geometry.ts:487-491` = `TOUCH_TARGET 44 - SEGMENTED_INSET 2*2`），说明这份自建样式是"抄了一遍"，不是"尺寸契约不同"。

### C. 首页提醒 — 语义符合，推导/文案有重复与偏差

- 三类筛选：`reminders-model.ts:32-34` `isReminderBucket` 只放 `needs_input | failed | attention`；桶本身来自复用的 `deriveSidebarStateBucket`（`:63-69`，`utils/sidebar-agent-state.ts:11-13` → `@getpaseo/protocol/agent-state-bucket`）✓ 没有新写状态模型。
- 排序 `needs_input → failed → attention`：`:95-104`；桶内按时间倒序再按标题 ✓。
- 最多 3 + `+N`：`:120-122` `slice(0,3)` / `Math.max(0, len-3)`；渲染 `console-shell.tsx:61-69`（`StatusBadge label="+N" variant="muted" size="sm"`）。
- 点击跳转：`home-reminder-row.tsx:22-25` `navigateToAgent({ serverId, agentId })` ✓（`NEXT`：审批抢占留给 P2-12，未越界）。
- "项目 · agent" + 一行摘要：`:77-78`，渲染在 `home-reminder-row.tsx:41-46`（`numberOfLines={1}`）✓。
- 状态一致、不另存已读：全文件没有本地 read 状态；`agent.archivedAt || agent.background` 在 `:59` 直接排除（与侧边栏默认隐藏后台工作区一致）✓。
- **偏差**：排序常量（结论 2）、无标题代理名（结论 3）、i18n（结论 4）、项目名推导（结论 5）。`hooks/sidebar-status-view-model.ts` 完全没被引用——它按工作区（`SidebarWorkspaceEntry`）分组，本卡要的是按 agent，改用其上游 `deriveSidebarStateBucket` 是合理的；但报告里声称的"复用 `STATUS_BUCKET_ORDER`"没有发生，也没在报告里说明为什么绕开了 `sidebar-status-view-model.ts`。

### D. 底部输入区位置 — 符合

`console-shell.tsx:73` `<View style={styles.reservedInputArea} />`，在内容区之外、`SafeAreaView` 内、所有标签共用；`:106-113` `minHeight: 110`、`surface1` 底、上边框、`flexShrink: 0`；无占位文字（测试断言 `textContent === ""`）。**不确定**：110dp 无出处，原型 `prototypes/thor-p2/thor-p2.html:877-887` 的 `.console-persistent-dock` 是内容自适应（无固定高度），卡说"高度参考原型"。等 P2-06 用真 composer 时以真高度为准。

### 设计规范

- 颜色：全部来自 `theme.colors.*`，无 hex、无 `palette` 直取 ✓。
- 字号：`fontSize.base` / `fontSize.sm` ✓；但 `fontWeight.bold`（`:183`）全仓唯一，见结论里的徽标问题。
- 间距：见"可以跟进"的硬编码清单。
- `useUnistyles()`：0 处 ✓（`StyleSheet.create((theme) => ...)` 全覆盖）。
- 图标：全 Lucide（`Home/Layers/FolderTree/Plus/GitBranch/ChevronRight`），无 emoji ✓；读色用 `styles.x.color` 喂 `color` 属性，与 `components/ui/floating-action-button.tsx:59`、`components/status-icon.tsx:41-42` 的现有做法一致（`docs/unistyles.md` 的 withUnistyles 只针对第三方组件）。
- 可点区域：标签 40dp ✓、提醒行 `minHeight: 48` ✓（`home-reminder-row.tsx:69`）；行间距 `gap: theme.spacing[2]` = 8dp ✓。
- 报告声称的复用逐条核实：
  | 报告声称 | 核实 |
  | --- | --- |
  | `useAllSessionsByServer` `sessions/client-sessions-store.ts:60` | **不存在**。实际是 `useSessionStore((state) => state.sessions)`（`reminders-model.ts:1,137`） |
  | `STATUS_BUCKET_ORDER` `sidebar-agent-state.ts:10-18` | **未复用**；该常量实际在 `:42-48`，文件 `:10-13` 是 `deriveSidebarStateBucket` |
  | `getStatusDotColor` | ✓ 真的用了（`home-reminder-row.tsx:95,98,101` 经 `:6` 引入） |
  | `STATUS_INDICATOR_FILLED_DOT_SIZE` "7dp" | ✓ 用了，但值是 **6**，位置 `utils/status-indicator-geometry.ts:1`（不是 `:18`） |
  | `PressHighlight` | ✓ 用了（`console-tabbar.tsx:59`、`home-reminder-row.tsx:29`），没有裸 `Pressable` |
  | `StatusBadge` | ✓ 只用于 `+N`（`console-shell.tsx:55`）；首页数字徽标没用它 |
  | `navigateToAgent` `utils/navigate-to-agent.ts:13` | ✓ 用了，实际路径 `utils/navigate-to-agent/index.ts:8` |
  | `sharedRootInstances` `shared/instances.ts:34` | ✓ 用了，实际文件只有 11 行，没有 `:34` |
  | `useBottomSurfaceMetrics:258` / `useBottomImeInset:262` | ✓ 用了，实际 `dual-screen-store.ts:113` / `:121` |

### 检查运行（本机执行）

| 命令                                                                                                                                | 结果                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `npm run typecheck`                                                                                                                 | EXIT 0（`/tmp/p220-typecheck.txt`，各 workspace 全过）         |
| `npm run lint -- <8 个改过的文件>`                                                                                                  | `Found 0 warnings and 0 errors`（`/tmp/p220-lint.txt`）        |
| `npm run format:check:files -- <11 个文件>`                                                                                         | `All matched files use the correct format`                     |
| `npx vitest run console-tab-store.test.ts reminders-model.test.ts console-shell.test.tsx bottom-screen-providers.test.tsx --bail=1` | 4 files / **21 tests passed**，EXIT 0（`/tmp/p220-tests.txt`） |

### 测试是否有行为意义

**总体有。** `reminders-model.test.ts` 用真实 `deriveSidebarStateBucket` 的输入字段断言输出，筛选/排序/`+N`/状态消失都会在逻辑回退时失败；`console-shell.test.tsx` 是真 jsdom 渲染 + 点击派发，`+N`、空态、点击 `navigateToAgent` 参数、预留区无文字都能挡住回退；`bottom-screen-providers.test.tsx` 用 `renderToStaticMarkup` 断言三个 provider 拿到的确实是 `sharedRootInstances` 的同一对象，这条能在装配回退时失败。

弱项（不阻塞，但报告没说）：

- `console-tab-store.test.ts:30-36`「persists active tab across unmount simulation」是同义反复——设完立刻读同一个 store，把持久化删掉也照样通过。真正的"重挂后保持"应该渲染 → 点击 → 卸载 → 重挂 → 断言选中项。
- 没有"点击标签 → `ConsoleShell` 内容切换"的集成用例（只有 `ConsoleTabBar` 的单测改 store，`ConsoleShell` 靠 `forcedActiveTab` 绕过 store）。
- 没有多 host 用例（卡 C 要求"跨所有已连接的 host"）。
- 桶内时间倒序无测试（报告声称有这一项，实际文件里没有）。
- "非首页无说明文字"只断言 `不含"开发中"/"under development"/"coming soon"`，换成别的占位文案不会失败；改为断言内容区 `textContent === ""` 才有意义。

### 报告（`thor-results/P2-20/SUMMARY.md`）的准确性

**不能作为验收依据，需要重写。** 除上表 4 处不存在的路径/函数/行号外：测试清单与真实测试不一致（声称的 "orders reminders by timestamp descending within the same bucket"、"subscribes to bottom metrics and IME inset hooks" 两个用例不存在；实际没有时间序用例）；"无 `useUnistyles()`"✓、"未挂禁用 provider"✓ 这两条属实。截图缺失已按要求写明理由 ✓。
