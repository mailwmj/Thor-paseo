# UX-v2 会话：`ux2-focus`（S-12 焦点接入下屏各页）

分支 `ux2-focus`，基线 `origin/ux-v2`（`eb61b26ee`，第一、二波全部卡已合并，含 T-04 的焦点光标与
trap）。一个提交，一张卡。

没有编包、没有碰设备、没有动 daemon 与 daemon 配置、没有跑 onboarding。所有"看截图才能判断"的验收项
见第 4 节，**都没有跑过真机**。

## 0. 检查与证据

- `npx tsgo --noEmit`（在 `packages/app`，即 `npm run typecheck` 的 app 段）：无输出。
- `npm run lint -- <改动文件>`：0 warnings / 0 errors。
- `npm run format` + `git diff --check`：干净（`npm run format` 会顺手重排仓库根的 `AGENTS.md`
  和 `packages/server/AGENTS.md`，每次都已 `git checkout` 还原，不在提交里）。
- 逐个跑过的测试文件（全部通过）：
  - `src/dual-screen/focus/{focus-store,thor-focus-scope,focus-geometry}.test.*`（27）
  - `src/dual-screen/keys/{key-table,apply-intent,thor-key-host,top-tab-history,terminal-pass-through-mode}.test.*`
  - `src/dual-screen/console/{console-shell,console-page-header,console-workspaces-tab,console-git-tab}.test.tsx`
  - `src/dual-screen/console/tabs/*.test.tsx`（more-tab / status-tab / usage-tab / files-page / files-services）
  - `src/dual-screen/console/conversation/bottom-conversation.test.tsx`
  - `src/dual-screen/console/approval/*.test.*`（含 `approval-takeover-components`）
  - `src/dual-screen/composer/*`、`src/dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`
  - `src/usage/*.test.ts*`、`src/components/question-form-card-core.test.ts`
- **没跑的**：`*.browser.test.*` 工程（`src/components/question-form-card.browser.test.tsx`、
  `src/usage/bars.browser.test.tsx` 等）——本机没有 Playwright 的 chromium 可执行文件，
  `browserType.launch` 直接报找不到。这是环境缺失，与改动无关；我只是没有安装浏览器二进制。
- 仓库级 `npm run typecheck` 在本 worktree 里会先在 `packages/cli` 失败（`commander` 的
  `Command`/`CommanderStatic` 类型不兼容），是共享 `node_modules` 的既有问题，我的 diff 里没有 CLI
  文件；因此 typecheck 的证据取 app workspace 的结果。

## 1. 做了什么

S-12 的表格逐行落地，另外把 T-04 留下的"卡片在场时十字键 `none`"打开。

**焦点能力（T-04 之上新增，都在 `dual-screen/focus/`）**

- `focus-store.ts`：注册项新增 `initial?: boolean`——"我是本带的第一个焦点"。`firstInGroup`/
  `firstTrapped` 优先取带标记的元素，其次才是注册顺序。新增 `openTrap`/`closeTrap`/`hasTrap`：
  按键表要能问"现在有没有卡/面板占着十字键"。`move` 增加两条规则：trap 开着而光标还停在页面元素上
  时，按任意方向先进卡；光标由 store 自己放置（`autoPicked`）而页面声明的首焦点随后才挂载时，改落到
  首焦点上——这解决了"工作区行先于 agent 行注册"这类顺序问题。
- `thor-focus-scope.tsx`：`useThorFocusable`/`useThorFocusRegistration` 接 `initial`；新增
  `onLayout` 选项（行既要把偏移交给列表滚动，又不该自己串两个 `onLayout`）；trap 作用域挂载即
  `openTrap`、卸载 `closeTrap`；新增 `ThorFocusTrap`——只提供上下文、不渲染任何 View，给
  "在别处展示的卡片"（下屏确认面板）用。
- `thor-focus-target.tsx`：把"一个可聚焦元素"做成组件，供 `focusSlot` 与页面直接复用；
  `focusedStyle` 是给覆盖层够不到的元素（面板按钮）自己画焦点环用的。
- `thor-focus-list.ts`：`useThorFocusList()`，行报自己的偏移、列表负责滚到"行顶 - 16dp"。
- `keys/key-table.ts`：`ThorKeyContext` 加 `focusTrapActive`（按键时读 `thorFocus.hasTrap()`）。
  新增 `trappedIntent`：↑↓←→ = `focus-move`（键盘弹起时仍归系统）；A 在环可见时 =
  `focus-activate`，环被触摸隐藏时退回卡片自己的 A（审批卡的 `approval-allow`，面板的 `none`）；
  B 与其它键仍走卡片/覆盖层原本的语义（审批卡 `approval-deny`、面板 `dismiss-overlay`）。

**逐页接入（B 类）**

| 页面 | 可聚焦元素 | 首个焦点 |
| --- | --- | --- |
| 输入 | 提醒行（T-04 已接）、"还有 N 条" | 第一条提醒（`console-shell` 的 `contentInitialFocusId`，未改） |
| 项目 | 工作区行、agent 行；⋮ 不进 | 第一个 agent 行（`initial`） |
| 状态 | 行 | 第一行（pin 优先） |
| 用量 | 每张卡的刷新按钮（经 `focusSlot` 包出来） | 第一张卡的刷新 |
| 更多 | 7 个入口块 | Git（`initial`） |
| 更多子页 | `ConsolePageHeader` 的返回键 + 页头 trailing；Git 页另有操作条三按钮 | 文件页 = 页头"⋯"（A 打开菜单，菜单是覆盖层，十字键交回系统）；Git = "提交"，无改动时"拉取" |
| 对话页 | 返回键、"上屏打开"、输入区 | 输入区（`initial`，A = X 的 `focusInput`） |
| 问答卡（trap） | 分页胶囊、选项行、"其他…"输入、两个按钮 | 第一个选项 |
| 审批卡 / 提交确认（trap） | 操作条按钮 | Ⓐ 按钮 |

- 输入区在 `bottom-composer.tsx` 里包了一个自己的 `ThorFocusScope root`（环由它画，因为它在
  console 内容区之下），scope 用 `flexBasis: "auto"` 贴合内容，不撑开 dock 槽位。
- 提交确认面板（`overlays/bottom-confirm-dialog-host.tsx`）用 `ThorFocusTrap` + 自带焦点环的按钮：
  面板在 gorhom 的栈里，位置在下屏自己的视图树之上，根覆盖层画的环会落到面板底下，所以这两个按钮
  自己画 2dp `foreground` 描边。

**上游文件（C 类，都只在双屏下生效，带 `// THOR(ux-v2) S-12`）**

- 新文件 `components/ui/focus-slot.ts`：只有类型（`FocusSlot` / `FocusSlotSpec`）和一个
  `wrapFocusSlot`。上游卡片把"一个可聚焦节点"交给调用方包，自己不 import `dual-screen/`；
  沿用 F-02 通过 props 注入 `takeoverBadges` 的先例。
- `agent-stream/permission-request-card.tsx`：`focusSlot` 透传到 takeover 操作条的每个按钮，
  Ⓐ 按钮标 `initial`、标 `stretch`（包一层后仍均分整行）。
- `components/question-form-card.tsx`：`focusSlot` 透传到分页胶囊、选项行、"其他…"输入、两个按钮；
  第一个选项标 `initial`，两个按钮标 `stretch`。
- `usage/card.tsx` / `list.tsx` / `usage-section.tsx`：`focusSlot` 透传到每张卡的刷新按钮，
  上游导出 `usageRefreshFocusId(entryId)` 给下屏算首焦点。

## 2. 测试改动

- `focus-store.test.ts`：+3 条——卡片落在"自己声明的第一个"而不是先注册的那个；trap 开着时把停在
  页面上的光标拉进卡；页面首个焦点后挂载仍然胜出。
- `key-table.test.ts`：`focusTrapActive` 进上下文；原来"卡片在场十字键 = none"的用例改写为
  "卡片在场但停靠点还没注册时仍是 none"；新增两条（卡片 / 面板各有：十字键移动、A 激活、
  B 保留原语义、键盘弹起时十字键归系统）；穷举矩阵的范围从 64 个状态扩到 128 个。
- `approval-takeover-components.test.tsx`：两处布局断言改成"按钮 → 光标包装层 → 操作条"，并断言
  包装层拿到 `flexGrow: 1`（按钮仍均分整行）。这是这次包装唯一改变 DOM 结构的地方，所以断言跟着改。
- `more-tab.test.tsx`：+1 条——第一次按十字键落在 Git 块上，A 打开 Git 页。
- `bottom-confirm-dialog-host.test.tsx`：+1 条——面板在时 `hasTrap()` 为真、首焦点是
  `bottom-confirm-accept-focus`、A 就是确认；面板消失后 trap 关闭。

## 3. 偏离卡片的地方与理由

1. **上游列表的键盘滚动没做**（"文件树、Git 文件列表、历史列表……↓ 每次滚动一行 48dp，← 回页头"）。
   `FileExplorerPane`、`ControlledChangesSurface`、`SessionsScreenContent` 都不对外暴露滚动句柄，
   要实现得改这三个上游列表组件（C 类、三处、还要动它们的滚动实现）。落在这里的代价大于收益，
   因此这三页的页头能聚焦，列表仍靠触屏/滚轮滚动。**这一条是缺口，需要负责人裁决是否补。**
2. **Git 页头 trailing（分支胶囊）能聚焦但 A 不打开它**：上游 `BranchSwitcher` 没有编程式打开入口，
   塞一个假动作更糟。触屏照旧。文件页的 trailing 是 Thor 自己的"⋯"，所以那里 A 会打开菜单。
3. **卡片内所有元素的焦点环圆角统一用 8**：`theme.borderRadius` 的值只能在 StyleSheet 里读，
   而 `focusSlot` 的规格里没带圆角；分页胶囊（半径 16）的环会比方一点。
4. **提交确认面板的环画在按钮上**（不是覆盖层的偏移 2dp 环）：面板层级在根覆盖层之上，覆盖层画的
   环会被面板盖住。视觉上仍是 2dp `foreground` 描边。
5. **状态/项目页的滚动只是"行顶对齐 16dp"**：T-04 的 `scrollIntoView` 没有给出可见区域高度，
   这里按"滚动到行顶留 16dp"实现，不保证行底也在视野内。

## 4. 只能靠真机截图确认的验收项

- 27a 更多页焦点在"历史"块（Git → ↓ → →）。
- 27b Git 页焦点在"提交"。
- 27c 对话页焦点在输入区：**尤其需要看** 输入区外面那圈环，以及输入区高度是否被包一层后变化
  （`bottom-composer.tsx` 的 scope 是 `flexBasis: "auto"`，布局改动最小的写法，但只在真机上能证）。
- 27d 问答卡焦点在第二个选项。
- 27e 提交确认焦点在"Ⓐ 提交"。
- 另外要看：审批卡操作条两个按钮仍均分整行（`stretch` 包装）、文件页页头"⋯"、用量页首张卡的刷新环、
  卡片里 ↑↓←→ 的移动顺序是否顺手。

## 5. 未验证 / 需要别人决定

- 第 3 节第 1 条（上游列表键盘滚动）没有做，是否补做需要裁决。
- 所有像素级验收（第 4 节）都没跑真机，本会话不编包、不碰设备。
- `*.browser.test.*` 工程本机跑不了（缺 chromium），其中
  `question-form-card.browser.test.tsx` 会覆盖问答卡的交互，建议在能跑浏览器的机器上补跑一次。
