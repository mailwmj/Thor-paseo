# UX-v2 会话 8：`ux2-misc`（S-09、S-10、S-11、U-04）

分支 `ux2-misc`，基线 `origin/ux-v2`（`3ad424440`）。四个提交，一张卡一个：

| 提交        | 卡   |
| ----------- | ---- |
| `0609da78e` | S-09 |
| `972fab746` | S-10 |
| `2f947d58c` | S-11 |
| `b613a35c7` | U-04 |

没有编包、没有碰设备、没有动 daemon。所有界面尺寸/位置的验收都要靠真机截图，见第 3 节。

## 0. 检查与证据

每张卡都跑了：`npx tsc -p packages/app/tsconfig.json --noEmit`（无输出 = 通过）、改动文件的
`npx oxlint` / `npx oxfmt`、相关测试文件 `npx vitest run <file> --bail=1`、`git diff --check`。

**仓库级 `npm run typecheck` 在本机是坏的，与本分支无关。** `packages/cli` 全量报 `Command` /
`CommanderStatic` 类型不兼容，原因是共享的 `node_modules/commander` 是 `7.2.0`，而
`packages/cli/package.json` 要求 `^12.0.0`（本 worktree 的 `node_modules` 是 junction 到主工作区的，
install 是别的会话的环境）。证据：报错行全部在 `packages/cli/src/**`，我的 diff 一个 CLI 文件都没有；
修它要动共享 node_modules，会和其它并行会话打架，所以没动。因此四次提交用
`LEFTHOOK_EXCLUDE=typecheck`（format/lint 钩子照常跑并通过），typecheck 用 app workspace 的结果作为依据。

## 1. 各卡做了什么

### S-09 用量页紧凑（B + C）

- 下屏用量页去掉页首的"刷新全部 / 设置"整行（`dual-screen/console/tabs/usage-tab.tsx`）：每张卡自带
  刷新，齿轮是设置面板的入口，下屏没有它的位置。**多宿主时保留宿主机筛选**（它替代不了，见第 2 节）。
- 卡片改成无描边 `surface1`、圆角 `xl`、内边距 12、卡间 8（`usage/list.tsx` 的 `cardConsole`）。
- 卡片内部（`usage/card.tsx`）：标题行 40dp、供应商名 `fontSize.lg`、刷新按钮沿用 44dp 命中区；
  "尚无成功更新"从卡片底部移到标题行下面的次文字（`fontSize.sm`、`foregroundMuted`）；错误文字改
  `statusDanger` + `fontSize.base`、最多两行。
- 实现方式：`UsageCard`/`UsageList`/`UsageBody` 加 `variant?: "default" | "console"`，只有下屏用量页
  传 `console`；上屏用量弹窗和侧栏卡片走默认分支，形状不变。三处改动都带 `// THOR(ux-v2) S-09`。
- 测试：`usage-tab.test.tsx` 6 passed。原来的"保留上游控件"用例改成两条：一条断言
  `usage-refresh-all` / `usage-options-menu` 都不再渲染、每张卡有自己的 `usage-refresh`；一条断言
  宿主机筛选还在。

### S-10 计划页空状态（C）

- `screens/schedules-screen.tsx`：`SchedulesScreenContent` 加 `emptyState?: "default" | "console"`
  （沿用 `SessionsScreenContent listLayout="stacked"` 的做法），透传到 `SchedulesEmptyState`。
- `console` 分支只渲染"暂无计划"（`fontSize.base`、`foregroundMuted`、居中）和下方 16dp 的
  "新建计划"（`secondary`）；图标、说明句、`See docs` 链接都不渲染。
- `dual-screen/console/tabs/more-tab.tsx` 的 `schedules` 页传 `emptyState="console"`。上屏路由
  （`SchedulesScreen`）不传，行为不变。
- 测试：`more-tab-page-headers.test.tsx` 6 passed。新增两条：下屏空状态只有这两样、没有说明句和链接；
  上屏仍保留说明句和 `See docs`。

### S-11 下屏终端 editor：键区和直通标记（B + C）

- 2×6 特殊键（`dual-screen/composer/terminal-composer.tsx`）：高 36dp、间距 6dp、`surface2` 底、
  无描边、圆角 `full`，文字 `fontSize.base` + `medium`，颜色 `foreground`。键区左右 `THOR_BOTTOM.gutter`，
  和输入框之间 8dp；**去掉了键区上方原来的 8dp 内边距**——卡片要求 36+6+36+8 = 86dp 的键区，加
  T-03 对齐过的 ~90dp 输入框正好 176dp。
- 直通开着：每个键 2dp `accent` 描边（深色主题 `accentBright`，按 `theme.colorScheme` 选），
  输入框文字列左侧 18dp `Gamepad2`，颜色与描边一致。
- 直通状态原本只有 `getEnabled()`/`toggle()`/`reset()`，没有订阅；`keys/terminal-pass-through-mode.ts`
  新增 `subscribe(listener)`（`reset()` 真的翻转状态时才通知），editor 用 `useSyncExternalStore` 读它。
- 输入框是上游 `Composer`：新增可选插槽 `inputLeading`（`composer/index.tsx` → `composer/input/input.tsx`
  → `composer/input/presentation.tsx`，三处都带 `// THOR(ux-v2) S-11`）。不传时文字列位置与原来完全一致，
  只有下屏终端 editor 传。
- 占位"输入命令"由 T-06 已经落好（`i18n/resources/zh-CN.ts:155` 的
  `composer.placeholders.terminal`），本卡没有改。
- 测试：`terminal-composer.test.tsx` + `terminal-pass-through-mode.test.ts` 12 passed（新增两条：直通
  开关时 editor 的 `inputLeading` 出现/消失；订阅在 toggle/reset 时通知、退订后不再通知）。
  `src/dual-screen/composer` + `src/dual-screen/keys` 合计 6 个文件 86 passed。

### U-04 上屏草稿标签：显示草稿（B + C）

- 新组件 `dual-screen/top/draft-mirror.tsx`：宽 560dp、距标签条下沿 64dp 的一列只读内容 ——
  "新建 agent"（`fontSize["2xl"]`、`normal`）、下 8dp"项目 · 分支"（复用 U-03 的
  `resolveTopWorkspaceIdentity` / `formatTopWorkspaceIdentity`）、下 4dp"provider · 模型 · 思考档位"、
  下 24dp 草稿文字镜像（`fontSize["2xl"]`、行高 1.4 倍、最多 8 行、超出取最后 8 行、空时不渲染）、
  下 24dp"导入会话"按钮（`outline` + `Download`，用上屏 pane context 的 `openImportSheet`）。
- 草稿文字直接读共享的 `draft-store`（下屏 composer 负责 hydrate，两个 React root 共用一个模块 store）。
- provider/模型/思考档位由下屏草稿 composer 发布到新 store `dual-screen/top/draft-mirror-store.ts`
  （`publishDraftMirrorSelection` / `clearDraftMirrorSelection` / `resolveDraftMirrorSelection`）；
  发布点就在 `composer/draft/workspace-tab.tsx` 已有的 `THOR(bottom-composer)` 分支旁边
  （`isBottomSurface` 时），卸载时清理。
- 挂载：`panels/agent-panel.tsx` 的 `ChatAgentReadyContent`，条件由 `resolveMirroredDraft(...)` 决定
  （双屏 + 有草稿 + 没有待创建时间线），此时用镜像替换内容区。
- 上游文件不直接 import `src/dual-screen/`：`workspace-tab.tsx` 的发布/清理/解析和 `agent-panel.tsx`
  的镜像组件都经 `src/dual-overlays.ts` 的条件 `require` 桥接（照 U-03 的写法）。开关关闭时发布是空操作、
  解析返回空选择、镜像组件渲染 `null`，`src/dual-screen/` 下没有任何模块被求值；
  `dual-overlays.test.ts` 新增断言（关闭时上述四条 + 在"毒化 dual-screen 模块"下加载
  `composer/draft/workspace-tab` 与 `panels/agent-panel` 仍成功；打开时新桥接拿到桩实现）。
- 测试：新增 `dual-screen/top/draft-mirror.test.tsx` 11 passed（命名、文字镜像、只显示最后 8 行、
  空草稿、导入入口可用、没有发布时不显示旧值、`resolveDraftMirrorSelection` 的标签映射与回退、
  `formatDraftMirrorSelection` 的分隔）。回归：`src/dual-screen` + `src/composer/draft` 68 文件
  519 passed；`src/panels/agent-panel-descriptor.test.tsx` + `src/dual-screen/composer` 84 passed。

## 2. 偏离卡片的地方和理由

1. **S-09 保留宿主机筛选。** 卡片只说删掉"刷新全部 / 设置"那一行，没说筛选。多个宿主时它是下屏唯一
   能换宿主的控件（卡片各自没有），删掉就是功能倒退，所以多宿主时仍在同一行显示，单宿主时那行高度为 0。
2. **S-09 用 `variant="console"` 而不是另写一套卡片。** 卡片内容（窗口条、余额、明细、刷新状态）都是
   上游 `UsageCard` 的能力；另写一份会重复 300 行。C 类改动是三个可选参数，默认分支不变。
3. **S-10 上屏仍保留 "Schedules run agents on a cadence."。** T-06 的表里写了"删除这句"，但 T-06 已合入
   时没有删；S-10 又明确"上屏和单屏不变"。我按 S-10 只改下屏，这句在上屏留着，需要负责人裁决是否单独删。
4. **S-11 给上游 `Composer` 加了 `inputLeading` 插槽。** "输入框文字列前"在上游 composer 的输入框内部，
   只用 `dual-screen/` 的文件够不到；参数可选、只有下屏终端 editor 传，单屏/上屏形状不变。
5. **U-04 的挂载点不是 `composer/draft/workspace-tab.tsx`。** 卡片写"在 workspace-tab 里渲染"，但双屏时
   `ChatSurface` 的 `hideComposer` 分支根本不渲染 composer 子节点，`WorkspaceDraftComposer` 在上屏
   **不会被挂载**，写在那里不会显示。所以：发布逻辑留在 workspace-tab（卡片点名的 `THOR(bottom-composer)`
   分支），实际渲染放在 `panels/agent-panel.tsx` 里草稿标签的内容区。
6. **U-04 的两处上游改动走 `dual-overlays.ts` 桥接，而不是直接 import `@/dual-screen`。** 首版直接静态
   import 违反了卡片第 0 节"不新增上游对 `@/dual-screen` 的静态 import"；已按 U-03 的条件 `require`
   改造，见上文 U-04 最后一条。
7. **U-04 的 provider/模型/思考档位要经过一个模块 store。** 两个 React root 有各自的 `QueryClient`
   （`dual-screen/bottom-screen-providers.tsx`），上屏重新读偏好只会读到旧值；由持有状态的 composer
   发布标签才是"下屏改了这里跟着变"。
8. **U-04 草稿正在创建时不显示镜像。** 有 `draftTimeline`（首条 prompt 已提交、agent 正在建）时仍显示
   原时间线，避免刚发出去的那条 prompt 从上屏消失。

## 3. 要靠真机截图确认的验收项

- **S-09（重拍 04）**：一屏能看到两张供应商卡的完整内容；错误文字是深红、清楚可读；顶部没有单独一行的
  刷新和齿轮。每张卡 ≤ 128dp 是目标而不是硬约束，**没有量过**——两张窗口条 + 次文字行是否超 128dp
  只能看截图。
- **S-10（重拍 11）**：只有"暂无计划"和"新建计划"两样，全中文。
- **S-11（重拍 20、新增 `20b-terminal-passthrough-off-bottom.png`）**：直通开时键有绿色描边、输入框前有
  手柄图标，关时都没有；占位是"输入命令"；键区 + 输入框总高 ≤ 176dp（按 T-03 的 ~90dp 输入框推算 86+90=176，
  **真机没量**）。
- **U-04（重拍 13、新增 `13b-draft-typing-top.png`）**：上屏草稿标签里有"新建 agent / 项目 · 分支 /
  provider · 模型 · 思考档位"，下屏输入后上屏出现大号文字；"导入会话"在上屏；镜像列宽 560dp、距标签条
  下沿 64dp。
