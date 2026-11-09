# ux2-copy-history · 会话 3

分支 `ux2-copy-history`（基线 `origin/ux-v2` @ `3ee1b88e1`），worktree `.thor-tmp/ux2-copy-history`。
卡片顺序：T-06 → F-06。两个提交，各自一个卡。

| 卡   | 提交        | 一句话                                                   |
| ---- | ----------- | -------------------------------------------------------- |
| T-06 | `e3f5a04ab` | 补齐 7 张截图里的英文界面词（中文资源 + 两处硬编码文案） |
| F-06 | `cbc4ec325` | 下屏历史页改成两行布局，时间不再被切掉                   |

## T-06 中文文案补齐

### 改了什么

| 界面           | 键 / 位置                                               | 改动                                  |
| -------------- | ------------------------------------------------------- | ------------------------------------- |
| 05 更多        | `sidebar.actions.hosts`                                 | `Hosts` → `主机`                      |
| 17 模型 sheet  | `agentControls.thinking.title`                          | `Thinking` → `思考`                   |
| 20 终端 editor | `composer.placeholders.terminal`                        | `Prompt` → `输入命令`                 |
| 07 Git 页      | `workspace.git.actions.commit/pull/push.{label,…}`      | `Commit/Pull/Push` → `提交/拉取/推送` |
| 04 用量        | `providerUsage.labels.balance` / `.granted`（新键）     | `余额` / `赠送额度`                   |
| 11 计划        | `schedules.new` / `schedules.empty.title`（新 section） | `新建计划` / `暂无计划`               |

相对时间（`providerUsage.timing.justNow` / `minutesAgo` 等）上游 zh-CN 已经是“刚刚 / N 分钟前”，按卡片“已有中文的不要改”没动。

### 文件

- `packages/app/src/i18n/resources/zh-CN.ts`：上表全部取值；`providerUsage.labels` 加 `balance`/`granted`；新增 `schedules` section。
- `packages/app/src/i18n/resources/{ar,en,es,fr,ja,ko,pt-BR,ru}.ts`：只加同一批新键（`providerUsage.labels.balance|granted`、`schedules.new`、`schedules.empty.title`）。`resources.test.ts` 强制各语言键集一致，所以必须同步；非中文的取值是我补的译文，en 就是原文，需要母语者复核。
- `packages/app/src/screens/schedules-screen.tsx`：空状态标题和两处 “New schedule” 按钮改用 `t()`（文件里原本全是硬编码英文）。
- `packages/app/src/usage/format.ts`：`Balance` / `Granted` 来自第三方 usage 插件的 `balances[].label`，不在 i18n 资源里，也没有稳定 id，所以在 `formatProviderUsageLabel` 里按文案映射到 `providerUsage.labels.*`；其它未知标签原样保留。
- `packages/app/src/usage/format.test.ts`：新增一条断言（zh-CN 下 `Balance`/`Granted` 译出、未知标签不动）。
- `packages/app/src/git/policy.test.ts`：原本断言 zh 的 `Pull / 正在 pull... / 已 pull`，随文案更新。

### 偏离卡片 / 没做的

1. **截图 11 还会各有一处英文**：`Schedules run agents on a cadence.` 和 `See docs`。卡片对这句写的是“（删除这句，见 S-10）”，S-10 属批次 3，不在本会话范围，所以没有给它们做中文，留给 S-10 删整块（图标 + 说明句 + See docs）。这是照卡执行，不是漏翻，但 T-06 的验收项“截图 11 没有英文界面词”要等 S-10 落地才成立。
2. 同族的 `commit/pull/push` 的 `pending`/`success`（按钮进行中显示的就是它们）和 `pullAndPush` 三条一起改了，否则按钮会“提交 / 正在 pull...”中英混排。toast 里的 “Commit 失败 / Pull 失败 / Push 失败” 未动（不在卡片列表里，也不影响截图）。
3. `Balance`/`Granted` 的修法落在 `usage/format.ts`（C 类、资源目录之外），因为标签由插件提供；按文案匹配是唯一可行点，代价是该文案在所有语言、单屏/桌面上都生效（文本修正，不改布局）。
4. `High`、模型名、provider 名、“Git”按卡片不翻。`agentControls.thinking.extraHigh`（`Extra high`）也没动：它不在卡片列表，且是 provider 档位值。

## F-06 历史页两行布局

### 改了什么

- `packages/app/src/components/agent-list.tsx`
  - `AgentList` 新增 `layout?: "columns" | "stacked"`（默认 `columns`，上屏和单屏不传，渲染路径与原来一致）。
  - `stacked`：行高 64dp（`rowStacked.minHeight`），两行——第一行 provider 图标 + 会话标题（`fontSize.lg`、`foreground`、一行省略）+ 现有徽标；第二行 `host · 项目 · 分支 · 相对时间`（`fontSize.base`、`foregroundMuted`，一行）。项目/分支可各自省略，时间不收缩，所以时间完整、右侧不切字。
  - 为了不越过 `eslint(complexity)` 上限（SessionRow > 20），把两种行内容拆成 `StackedSessionContent` / `ColumnSessionContent`；`columns` 的 JSX 是原样搬过去的，没有行为改动。
- `packages/app/src/screens/sessions-screen.tsx`
  - `SessionsScreenContent` 新增必填 `listLayout`：上屏 wrapper `SessionsScreen` 传 `columns`，下屏历史页传 `stacked`。
  - `showHostColumn` 由 `resolveShowHostColumn(layout, hosts.length)` 决定：`stacked` 时只有多于一个 host 才显示 host（`columns` 保持原来的恒为 true）。
- `packages/app/src/dual-screen/console/tabs/more-tab.tsx`：`more → history` 传 `listLayout="stacked"`。
- 测试：新增 `packages/app/src/components/agent-list.test.tsx`（默认列布局/两行布局/host 位置三条）；`more-tab-history-providers.test.tsx` 加一条“下屏历史页要 `stacked`”的接线断言；`more-tab-page-headers.test.tsx` 补新必填 prop。

### 偏离卡片 / 待真机

1. **行高 64 写死在 `agent-list.tsx` 的 `rowStacked`**，注释标了 `THOR_BOTTOM.rowHeightTwoLine`。T-01 的 `dual-screen/shared/thor-ui.ts` 在 `ux2-global` 分支上，本分支没有；合并时换成常量。
2. 卡片写“第二行……一行省略”。实现是项目、分支各自省略、时间不收缩——整行仍是一行，但保证“时间完整、右侧没有被切掉的字”，与验收项一致。
3. 只接了这一个调用点，没有加其它列表的 `stacked` 用法。
4. 组标题、搜索框、行内徽标沿用上游，没改。
5. 视觉验收（每行两行字、时间完整、行高 64dp）必须靠真机截图 10 确认；本会话不碰设备，未拍。

## 验证

环境说明：worktree 里给 `node_modules` 与 `packages/*/node_modules` 建了 junction 指向主工作区（`.gitignore` 已忽略，不入库）。不建 `packages/cli/node_modules` 时根 typecheck 会因 commander 类型解析失败——是环境问题，与本次改动无关。

- `npm run typecheck`（根，全 workspace，pre-commit 钩子执行）：通过。
- `packages/app` 内 `npx tsgo --noEmit`：无输出（通过）。
- `npm run lint`（全仓 oxlint）：`Found 0 warnings and 0 errors`。
- `npx oxfmt --check`：所有改过的文件 `All matched files use the correct format`。
- `git diff --check`：干净。
- vitest（都在 `packages/app` 下跑，根目录跑会少 i18n 资源打包插件）：
  - `src/i18n/resources.test.ts`：40 passed
  - `src/usage/format.test.ts` + `src/git/policy.test.ts`：93 passed
  - `src/components/agent-list.test.tsx`：3 passed
  - `src/dual-screen/console/tabs/more-tab.test.tsx` + `more-tab-page-headers.test.tsx` + `more-tab-history-providers.test.tsx`：18 passed
  - `src/screens/schedules-screen-state.test.ts`：随上一组一起跑过，通过
  - 未跑全量测试（按规范）。

## 需要总设计师裁决

1. F-06 的 64dp 常量在合并时替换成 `THOR_BOTTOM.rowHeightTwoLine`（谁合谁改，或者我改在 ux2-global 合并之后）。
2. 非中文语言新增键（8 个文件）的译文需要复核；en 是原文。
3. `Balance`/`Granted` 的按文案翻译是否可接受（替代方案是让 usage 插件自己出 i18n，不在本仓）。
