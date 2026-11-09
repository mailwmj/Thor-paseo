# UX-v2 第一轮修正：会话 A（`r1-focus`）

分支 `r1-focus`，基线 `origin/ux-v2`（`b62a40666`）。三张卡按顺序做，每张一个提交：

| 卡    | 提交        |
| ----- | ----------- |
| R1-01 | `e48df346e` |
| R1-02 | `e18376371` |
| R1-04 | `8ee8abe24` |

没有编包、没有碰设备、没有动 daemon 和 daemon 配置、没有跑 onboarding。所有"看截图才能判断"的验收项
见第 4 节，**都没有在真机上跑过**。

## 0. 检查与证据

- `npx tsgo --noEmit`（`packages/app`，即 `npm run typecheck` 的 app 段）：三张卡各跑一次，无输出。
- `npx oxlint` / `npx oxfmt --check`（改动文件，最后一次对 `packages/app/src` 全量）：0 warnings、格式干净。
- `git diff --check`：干净。
- 逐个跑过的测试（全部通过，`--project=unit`）：
  - `src/dual-screen/focus/{focus-store,thor-focus-scope,focus-geometry}.test.*`（36）
  - `src/dual-screen/keys/*`（key-table / apply-intent / thor-key-host / top-tab-history /
    terminal-pass-through-mode）
  - `src/dual-screen/console/*`（29 个文件，272 条，含 `console-shell`、`console-focus-page`）
  - `src/dual-screen/overlays/*`（含 `bottom-confirm-dialog-host`）
  - `src/dual-screen/console/approval/*`（含 `approval-takeover-integration`、`-components`、`-controller`）
  - `src/dual-screen/composer/*`（含 `approval-assembly`）
  - `src/components/question-form-card-core.test.ts`
  - 整个 `src/dual-screen` 目录最后一次全跑：66 文件 / 540 条通过。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright chromium，与改动无关；本次唯一碰到浏览器工程的
  上游文件是 `question-form-card.tsx`，改动只是给两个按钮的 `focusSlot` 规格加了 `shape: "pill"`，
  `question-form-card.browser.test.tsx` 建议在能跑浏览器的机器上补跑一次）。

## 1. R1-01 焦点：切页重置、返回后恢复

**做了什么**

- `focus-store.ts`
  - 新增 `setPage(key)`：页面标识一变就作废记住的位置（`focusedId = null`、环收起）。例外是"光标正停在
    标签分段上且环可见"——那正是按 ← → 切标签的路径，T-04 的验收 25b 要求环跟着走。
  - `register` 不再自动点亮光标（删掉 `pendingRestart` / `autoPicked` 那套"等新页面首个焦点挂载后自动
    移过去"的逻辑）：环只由按键点亮。
  - `unregister` 掉焦点元素时直接忘掉位置，不再猜一个 fallback。
  - 无光标时第一次十字键的顺序改为：已打开的 trap → 页面首个焦点 → 标签栏分段。
  - `firstTrapped` 只认已 `openTrap` 的 trap（登记了但还没打开的卡片不再抢第一按键）。
  - `firstMatching` 在"是否 initial"同级里优先已测量元素，避免按键后落在一个还没量到的元素上而不出环。
- 新增 `console/console-focus-page.ts`：`consoleFocusPageKey()`（下屏标签 + 更多子页 / 对话 agent /
  新建 agent 选择器 / 无）和 `useConsoleFocusPage()`；`ConsoleShell` 里调用一次。

**测试**：`focus-store.test.ts` 新增页面切换、卸载序列、trap 优先、标签分段保留等 6 条；`thor-focus-scope.test.tsx`
新增渲染级 28a（触摸切到"更多"后 ↓ 落在 Git 块、页面不被切回）与 28b（历史子页按 B 回来后再按 ↓ 重新出环）；
`console-focus-page.test.ts` 锁页面标识。

**偏离卡片**：卡片写的页面标识是"标签 +（更多子页 / 对话 agent / 无）"。我把"新建 agent 工作区选择器"
也算进页面标识——它也替换内容区，不独立成页的话，从"+"打开选择器后按 ↓ 会跳回上一页记住的那个分段，
正是 R1-01 要修的现象。

## 2. R1-02 焦点：对话页、提交确认、审批卡

**做了什么**

- `focus/thor-focus-ring.tsx`（新文件）：环从"根 scope 测量整块下屏"改成"每一层测量自己"。根 scope 用一层，
  面板内的操作行也能用一层。`ThorFocusScope` 不再自己测量 origin（`originRef`/`handleLayout`/`ThorFocusRing`
  全部删掉，改用 `<ThorFocusRingLayer/>`）。
- `focus-store`：`declareInitial` 只在有值时声明，新增 `clearInitial(group, id)`（只收回自己的声明），
  `ThorFocusScope` 用它当清理——原来下屏两个 content scope（ConsoleShell 的内容区、输入区那个 root scope）
  都会 `declareInitial(group, null)`，后挂载的会把前者声明的首焦点抹掉。
- 提交确认（`overlays/bottom-confirm-dialog-host.tsx`）：两个按钮的环改由操作行里的 `ThorFocusRingLayer`
  画，处在 sheet 自己这一层之上；`ThorFocusTarget` 的 `focusedStyle`（画进按钮的描边）删除，没有其他使用者。
- 卡片/确认框在场时：无光标时第一次十字键先进已打开的 trap（见 R1-01），A 仍是卡片自己的 A，B 保持原义。

**审批卡为什么在真机上不出环——复查结论**：卡片本身没问题。`ApprovalTakeoverCard` 的
`<ThorFocusScope trap>` 在挂载时就 `openTrap`，`key-table` 的 `focusTrapActive` 在按键时读得到
（新增的集成测试就断言了这一点：`hasTrap()` 为真、↓ 落在 `permission-action-focus-*`、A 触发
`respondToPermissionAndWait`）。真机上"十字键不出环"更可能是两件事叠加：一是 R1-01 那个被触摸隐藏的光标
停在旧页面元素上（`move` 会先 `focus(旧元素)`，旧元素已卸载或未测量时环画不出来）；二是提交确认那张
sheet 的环本来就在 sheet 之下。两处都在本次改掉。**这条是推断，没有真机复现**。

**测试**：`approval-takeover-integration.test.tsx` 新增"卡片拿到十字键、A 是卡片自己的动作"；
`bottom-confirm-dialog-host.test.tsx` 加断言"环层在 sheet 内部"；`focus-store.test.ts` 新增对话页序列
（首焦点是输入区；↑ 到页头右侧"上屏打开"；← 到返回键；↑ 进标签栏）。

**偏离卡片**：卡片写"↑ 依次到'↑ 上屏打开'、返回键、标签栏"。页头两个控件在同一行，几何规则只会按
"最近"落一个：从输入区 ↑ 落在"上屏打开"，← 到返回键，再 ↑ 进标签栏。没有为这两个控件编一条人工顺序。
另外：`jsdom` 没有布局，环本身的像素/层级只能靠真机截图，测试只断言到"落在哪个停靠点/哪一层"。

## 3. R1-04 焦点环跟随元素形状

**做了什么**

- `focus-store`：注册项加 `shape: "rect" | "pill"`（默认 `rect`），快照里的 ring 带上 shape；
  `useThorFocusable` / `useThorFocusRegistration` / `ThorFocusTarget` 都能传 `shape`。
- `thor-focus-ring.tsx`：`pill` 时环和 `interactionHighlight` 都用 `borderRadius.full`
  （同尺寸、不外扩，环在元素外 2dp）；`rect` 仍是元素圆角 + 4，高亮用元素圆角。
- 登记为 `pill` 的元素：标签栏分段、Git 操作条三个按钮、页头分支胶囊（`console-page-header` 新增
  `trailingShape`，Git 页传 `pill`）、卡片操作条按钮——问答卡（关闭 / 下一步）、审批卡每个动作按钮
  （经 `FocusSlotSpec.shape` 透传）、提交确认两个按钮。依据：上游 `Button` 的 `buttonMd/buttonSm`
  圆角就是 `borderRadius.full`，27b 里"拉取/推送/提交"确实是胶囊。

**测试**：`thor-focus-scope.test.tsx` 两条——pill 元素的环和高亮都是 `9999px`；rect 行（圆角 6）是
`10px` / `6px`。

**偏离/未做**

- **问答分页胶囊没登记 pill**：`questionNavButton` 现在是 `borderRadius.md`（8）的圆角矩形，27d 里
  "实现位置/单测"看着也是圆角矩形而不是胶囊。现在标 pill 会让环比元素更圆，比现在的偏差更明显。R1-09
  会把它们改成 32dp 胶囊（卡里写"胶囊"），**那张卡改圆角时应一并传 `shape: "pill"`**。
- **键位按钮**（终端键区 2×36dp）没有接焦点（S-12 的已知缺口：终端键区不注册焦点），所以没有可登记的对象。

## 4. 只能靠真机截图确认的验收项

- **28a**：按 → 把环放到"状态"，手指点"更多"，按 ↓ → 环在"Git"块、页面仍是"更多"。
- **28b**：进"历史"子页，按 B 回入口列表，按 ↓ → 环出现（Git 块）。
- **27c**：对话页首次按十字键，环在输入区外框外面；↑ 到"↑ 上屏打开"；← 到返回键；再 ↑ 到标签栏。
- **27e**：提交确认里按十字键，环在"Ⓐ 提交"外面，并且**画在 sheet 之上**（不是被 sheet 盖住）。
- **26b**：审批卡里按十字键，环在卡片内的停靠点上；按 ← 后环在"Ⓑ 拒绝"外。
- **27b**：Git 页"提交"按钮的环是跑道形，四角没有灰底；环与按钮之间有 2dp 间隙（原来是画进按钮的 2dp 描边）。
- 另外要看：标签栏分段的环是否贴着 44dp 胶囊；页头分支胶囊的环；问答卡两个按钮各自的环（形状部分，
  按钮当一格的问题属于 R1-03）。

## 5. 未验证 / 需要别人决定

- 全部像素级验收（第 4 节）都没跑真机：本会话不编包、不碰设备。
- R1-02 里"审批卡在真机上不出环"的根因是推断（第 2 节），真机复拍 26b 才能确认。
- 第 3 节两条偏离（问答分页胶囊的 shape、终端键区不接焦点）需要负责人裁一下：前者等 R1-09，后者要改
  上游键区。
- 与 R1-03 的接口：R1-03 要"焦点在滚动区里先滚到整个可见"、"环被滚动容器裁切"，`focus-store` 现在
  只有 `scrollIntoView`（行顶 - 16dp），可见区高度还没传进来；trap 与页面切换的重置已经就位，R1-03
  可以在上面加。
- 与 R1-08/R1-09 的接口：`thorBottomType`、行高常量和问答卡布局不在本会话范围内，未改。
