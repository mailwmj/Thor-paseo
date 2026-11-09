# P2-25 下屏"用量"标签：结果报告

2026-11-09。分支 `p2-25-usage-tab`，基于 `origin/thor`（`6c36d8013`）。任务卡：`docs/thor/specs/P2-23-26-lower-tabs.md` 的"通用"一节与 P2-25。

本机未跑 Gradle/APK，未连设备，未开模拟器；只跑了 vitest、typecheck、lint、format。

## 1. 改动

全部改动只有三处（另有本报告）：

| 文件                                                           | 增/删       | 说明                                                                                            |
| -------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| `packages/app/src/usage/hosts.ts`                              | +16 / −4    | 抽出不读路由的主机选择主体 `useUsageHostSelectionFor`；`useUsageHostSelection` 保留为 wrapper。 |
| `packages/app/src/dual-screen/console/tabs/usage-tab.tsx`      | 新增 93 行  | `ConsoleUsageTab`，无 props，自己从 `visible-workspace` 取上屏工作区。                          |
| `packages/app/src/dual-screen/console/tabs/usage-tab.test.tsx` | 新增 183 行 | 5 项用例。                                                                                      |

- 没有碰 `console-shell.tsx`、`console-tabbar.tsx`、`console-tab-store.ts`（按卡片的接口约定由 P2-23 接）。
- `tabs/` 目录本分支只放了 `usage-tab.tsx`；P2-23 的占位文件与本卡合并时，以本卡版本为准。组件根节点 testID 是 `console-tab-content-usage`，内容区是 `console-usage-host-<serverId>`、`console-usage-scroll`。
- 上游 `usage/hosts.ts` 的改动带 `// THOR(usage-console)` 注释。没有新增上游对 `@/dual-screen` 的静态 import，也没有新的 `@/dual-screen` 之外的依赖方向。

### 1.1 主机选择（"多主机怎么办"）

原版有两处入口读同一份选择逻辑：

- 侧边栏的用量摘要行：`useUsageHostId` → `resolveUsageHostId`（`usage/model.ts:189`）。
- 用量弹窗：`useUsageHostSelection` → `resolveUsageModalHostId`（`usage/model.ts:202`），优先级是 **设备上保存的选择 → 当前工作区的主机 → 第一个已连接主机**。

下屏这张卡是"完整用量界面"，所以沿用弹窗那套（`resolveUsageModalHostId`），只把"当前工作区"的来源从上屏路由换成 `useVisibleWorkspace()`（`dual-screen/shared/visible-workspace.ts:46`）。因此：

- 没保存过选择时，显示**上屏当前工作区所在主机**的用量；上屏换工作区/主机，标签内容跟着换。
- 保存过选择时，以保存的为准（这是原版行为，见下面的待裁决项）。
- 上屏还没发布工作区时（`ready: false`），退回原版兜底：第一个能报用量的主机。
- 一个已连接主机都没有时，显示原版的 `providerUsage.noHosts` 文案。

### 1.2 界面结构

```
ConsoleUsageTab            ← 取上屏 selection，解析主机
└ HostUsageConsole        ← 按 serverId 做 key（换主机时刷新状态不串）
  ├ UsageControls          ← 右上角一行：主机筛选（>1 台时）、Refresh all、设置齿轮
  └ ScrollView
    └ UsageBody            ← 原版内容主体（off/unavailable/loading/error/ready 全分支）
```

没有加标题：标签栏已经写着"用量"，`HostUsageSection` 里的 `SettingsSection` 标题在这里是重复的（`docs/thor/design/P2-UX.md` 第 3b 节 + 用户级准则第 9 节）。

## 2. 复用的函数和组件（都亲自打开看过）

| 界面/逻辑      | 复用                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 主机选择优先级 | `resolveUsageModalHostId`（`usage/model.ts:202`）、`resolveUsageHostId`（`:189`）                                                                                        |
| 主机列表       | `useUsageHosts`（`usage/queries.ts:229`）                                                                                                                                |
| 单主机用量视图 | `useHostUsage`（`usage/queries.ts:136`），经 `useHostUsageWithControls`（`usage/controls.tsx:79`）组装                                                                   |
| 内容主体       | `UsageBody`（`usage/usage-section.tsx:43`）                                                                                                                              |
| 空/无主机文案  | `UsageMessage`（`usage/usage-section.tsx:94`）                                                                                                                           |
| 右上角控件     | `UsageControls`（`usage/controls.tsx:22`）= `HostFilter`（`components/hosts/host-filter.tsx:36`）+ `UsageRefreshButton`（`usage/refresh-button.tsx:16`）+ `UsageOptions` |
| 报告卡片列表   | `UsageList`（`usage/list.tsx:10`）→ `UsageCard`（`usage/card.tsx:37`）                                                                                                   |
| 百分比显示偏好 | `useUsageDisplay`（`usage/display.ts:27`）                                                                                                                               |
| 上屏工作区     | `useVisibleWorkspace`（`dual-screen/shared/visible-workspace.ts:46`）                                                                                                    |

### 2.1 看过但没有复用的，以及原因

| 组件                                                    | 为什么不用                                                                                                                                                  |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UsageModal`（`usage/usage-modal.tsx:23`）              | 本体是 `AdaptiveModalSheet` 外壳 + `visible/onClose/onDismiss`，路由/浮层职责；下屏是常驻标签，没有可关闭的外壳。内容部分已经单独复用（`UsageBody`）。      |
| `HostUsageSection`（`usage/host-usage-section.tsx:7`）  | 本身已经不读路由，但它是"设置页里的一节"：自带 `SettingsSection` 标题"Provider usage"、没有主机筛选、刷新按钮挂在标题右端。下屏没有标题行，且要多主机切换。 |
| `HostUsagePage`（`screens/settings/host-page.tsx:349`） | 设置页包装（`useHostProfile` + `HostNotFound`），是设置导航的一部分。                                                                                       |
| 自写用量卡片 / 进度条                                   | 完全不需要：`UsageBody` 已经把 ready/off/loading/error/unavailable 和空列表都处理了。                                                                       |

## 3. 新写的行数与理由

- `usage-tab.tsx` 93 行（含样式）：本卡唯一的新组件。它做的事只有三件原版没有的：从 `visible-workspace` 取主机、无主机时的空态、把原版的控件行和内容区放进下屏的 `ScrollView`。换算下来新的逻辑约 25 行，其余是 import 和 `StyleSheet`。
- `usage/hosts.ts` +16 / −4：把 `useUsageHostSelection` 的主体原样搬进 `useUsageHostSelectionFor(activeServerId)`，原函数变成"读路由 + 调用"。逐行对比除参数来源外与上游一致。

## 4. 测试

逐个文件跑（`cd packages/app && npx vitest run <file>`）：

- `src/dual-screen/console/tabs/usage-tab.test.tsx` — 5 项通过：
  1. 上屏工作区在 host-b 时只渲染 host-b 的主机块和 host-b 的报告，host-a 的报告不出现，且 `useHostUsage` 收到的 serverId 是 host-b（去掉主机解析会退回 host-a，用例会失败）。
  2. 原版控件仍在：`usage-refresh-all`、多主机时的 `usage-host-filter-trigger`。
  3. 保存过选择（`settings.usage.serverId`）时，即使上屏在 host-a 也显示 host-b。
  4. 上屏没发布工作区时，退回第一个能报用量的主机（host-a）。
  5. 没有已连接主机时显示 `providerUsage.noHosts`，不渲染内容区。
- 回归：`src/usage/{model,copy,format,preferences,pinned}.test.ts` 5 个文件 85 项通过；`src/dual-screen/console/console-shell.test.tsx` 11 项通过。
- `tsgo --noEmit`（`packages/app`）零输出通过；`oxlint` 三个文件 0 warning 0 error；`oxfmt --check` 通过；`git diff --check` 通过。
- 没跑：整套 vitest、browser project（含 `src/usage/bars.browser.test.tsx`）、Gradle/APK、真机。

## 5. 真机验证清单

1. 上屏停在某个工作区时，切到下屏"用量"：显示的是这台主机（daemon）的用量卡片，卡片内容和手机上原版设置 → 主机 → 用量一致。
2. 上屏换到另一台主机的工作区：下屏"用量"内容跟着换，不残留上一台的刷新中状态。
3. 两台以上主机时右上角出现主机筛选；选另一台后内容切换，杀掉应用重进仍然是这台（原版会存设备偏好）。
4. 点 Refresh all：按钮转圈，结束后卡片时间更新；离线主机显示原版的不可用文案。
5. 主机没开"检查用量"（设置里关掉）时，下屏显示原版的开启提示和按钮，点它能打开该主机的开关。
6. 右上角齿轮在下屏弹出设置面板（仍在 538dp 窗口内，不跑到上屏），显示用量/剩余切换和"在侧边栏显示"。
7. 没有连接任何主机时，下屏显示"没有主机"文案，不是空白页。
8. 双屏开关关闭的包：行为和上游一致（本卡没有改任何上游默认路径）。

## 6. 需要裁决 / 未验证

- **"保存过的主机选择优先于上屏工作区"**：这是原版弹窗的行为，我按卡片"沿用它的做法"实现。如果总设计师要的是"永远只跟上屏工作区、保存的选择只管侧边栏摘要"，只需把 `useUsageHostSelectionFor` 里换成 `resolveUsageHostId` 的处理顺序（`usage/hosts.ts:53` 起），并以筛选项作为显式切换入口。请裁决。
- 下屏没有键盘/手柄焦点框架（P2-20 的十字键那层不属于本卡），本卡只保证控件都可达、可点。
- 齿轮面板、主机筛选面板在下屏的浮层行为依赖 P2-01/P2-07 的每窗口 sheet 栈（`bottom-screen-providers.tsx` 已挂 `BOTTOM_PORTAL_HOST` 和 `SheetHostScope`）；本卡只在 jsdom 里验到节点存在，真机弹出位置见清单第 6 条，未验证。
- 卡片的"多主机"分支在 jsdom 里用的是 mock 的主机列表，真实的连接状态、`supportsUsage` 门槛来自 `useSessionStore` 的 daemon features（`usage/queries.ts:229`），未在真机验证。
