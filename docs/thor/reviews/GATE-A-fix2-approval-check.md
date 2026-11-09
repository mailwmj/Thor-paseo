# 关口 A B1（fix2 审批）核对结论：有阻断——根因未被证实，修复不解释 A8 证据；不变式也没有测试锁住

核对 `gate-a-fix2-approval`，HEAD / `origin/gate-a-fix2-approval` 均为 `211958db4`，范围 `git diff a3876ef4f..origin/gate-a-fix2-approval -- packages`。开始先 `git fetch origin`，任务卡、修复卡、上一轮审查取自 fetch 后的 `origin/main`；先独立读代码和证据，最后才看 `thor-results/gate-a-fix2-approval/SUMMARY.md`。本轮只读，未改仓库文件、未提交、未 push。交付前 `git status --porcelain=v1` 为空。

要点：所有权 Hook 和错误边界本身是实现**另一处**真实缺陷的正确改法（上屏会提前一帧只读；卡片抛错时上屏永远只读），建议保留。但本次卡要的是"下屏不显示审批卡"的根因，报告没有证到，新测试也复现不出来——它能通过的正是修复前的代码。

## 发现

### 阻断 1｜"identity 在卡片挂载前设置"解释不了 A8 证据，报告自己也只写成"若"

- 报告根因第 1 条：`approval-takeover-host.tsx:140-145`（修复前）`useApprovalTakeoverSelection.getState().setIdentity(...)` 在 `useEffect` 里先于卡片 commit 执行。这半句属实，但**只能让卡片晚一个 commit 出现**，不会让它出现不了。修复前的渲染门是
  `approval-takeover-host.tsx:161-163`（修复前）原文：
  `if (!active || !currentItem || selectedIdentity !== permissionIdentity(currentItem.serverId, currentItem.permission.key)) { return null; }`。
  门比的就是这个 effect 刚写进去的那个值，二者必然相等；identity 一变又触发重渲染，所以门在下一帧就打开。**identity 先设 ⇒ 卡片随后必渲染**，与"没有卡片"矛盾。
- 实证：把修复前的 `approval-takeover-host.tsx`（`a3876ef4f` 整文件，含 effect 里 setIdentity 和上面那道门）放回副本，跑实现者新加的"真实 `BottomComposerScreen` 组装 + 问答请求"用例：
  `npx vitest run src/dual-screen/composer/approval-assembly.test.tsx -t "mounts the question card"` → **1 passed，exit 0**（日志 `/tmp/thor-checks/b1-prefix-host-assembly.log`；整文件 10/10 全绿，`/tmp/thor-checks/b1-reverse.log`）。修复卡第 1 条要求"确认测试会失败，再修"，这条没有做到；报告也承认根因第 4 条是假设句："**若**子树发生渲染异常或挂载迟滞，整个卡片无法展示"。
- 证据本身排除了"卡片抛错"这条路：`evidence/run3/A8-question-bottom.png` 里下屏标签栏、文件标签、composer 都在正常渲染，而底部 surface 没有 `RootErrorBoundary`（`root-app.tsx:32` 只包上屏 ExpoRouter 根，`dual-screen/bottom-screen-root.tsx:10-15` 直挂 `BottomComposerScreen`）。修复前卡片一抛错，整个下屏根会一起崩，不会只剩下"标签栏 + 空内容 + composer"。
- 证据也排除了"只是 Submit 被挤出可视区"：截图里连覆盖层的标题（`approval-takeover-header` / `approval-takeover-title`，修复前在 `approval-takeover-card.tsx:32-39` 的最外层 ScrollView 第一项，不会被 question 表单挤出）都没有。也就是说**整个覆盖层没被看见**，而不是卡片内部布局挤掉了按钮。
- 而修复没有改变覆盖层的挂载位置和定位方式：question 分支仍是 `[styles.overlay, styles.pinned]`（`approval-takeover-card.tsx:49`），`overlay` 还是 `StyleSheet.absoluteFillObject`（`:73-77`），仍挂在 `console-shell.tsx:85` 的 `contentArea` 里。覆盖层"为什么不可见"这件事，本次一个变量都没动。
- 同一现象在第二轮也出现过（`attempts/round2/run2/A8-preempt-bottom.png`，同样是"文件标签 + 空内容 + composer"），两轮都复现、都未定位。
- 具体改法：
  1. 报告第 1 节整段重写。现在能站得住的根因只有一条："上屏只读由宿主 effect 发布，早于下屏卡片 commit；卡片渲染失败时没有任何东西把 identity 收回来"，这是**时序/容灾**缺陷，写成它，不要与 A8 的"没有卡片"合并。
  2. 保留 `use-bottom-owns-request.ts` 和 `approval-card-boundary.tsx`（见第 2 条），但在拿到 A8 失败链路的证据前不要把 B1 标成已修。
  3. A8 需要一次带日志的真机复跑（本轮已加 `dualLog("approval card mounted key=...")`，`use-bottom-owns-request.ts:20`）。建议再加三行：宿主渲染处打印 `state.currentKey` / `items.size` / `currentItem === null`；`console-shell.tsx` 的 `contentArea` 与 `approval-takeover` 各挂一个 `onLayout` 打印实测宽高；`console-shell.tsx:34` / `:41` 的 `dualLog` 里带上 `dualActive`。三种结果分别指向：宿主没渲染（选择器/队列）、渲染了但高度 0（原生布局）、渲染了但被遮挡（`ComposerDock` 的 `overflow: "hidden"` / `KeyboardTranslateView`）。
  4. 在拿到上述日志前，把设备验收清单第 1 项的预期改成"抓一张带上述日志的 `logcat` + 下屏截图"，不要只写"下屏立即弹出审批卡"。

### 重要 1｜不变式没有被测试锁住：把发布权改回修复前，全部相关测试仍绿

- 反向验证（卡第 4 项要求）：副本里把 `approval-takeover-host.tsx` 整文件换回 `a3876ef4f`（effect 里发布 identity + 渲染门，`CurrentApproval` 不再调 Hook，无边界），跑 `approval-assembly` / `approval-card-boundary` / `approval-takeover-components` / `approval-takeover-controller` / `approval-takeover-integration` / `approval-takeover-model` / `console-shell`：**7 文件 72 用例全通过，exit 0**（`/tmp/thor-checks/b1-reverse.log`）。HEAD 同集合 9 文件 81 用例全通过（`/tmp/thor-checks/b1-head.log`）。
- 为什么锁不住：`approval-card-boundary.test.tsx:57-65`（`ThrowingApprovalCard`）自己调用 `useBottomOwnsRequest`，测的是 Hook 自身语义，不是"宿主不再越权发布"。宿主一改回去，这个用例照样通过。
- 补法（都能在修复前代码上失败）：在 `approval-assembly.test.tsx` 的真实组装里加一例——让下屏卡片在渲染时抛错（例如 mock `PermissionRequestCard` 在 `layout === "takeover"` 时抛），断言三件事：下屏标签栏仍在（`console-home-content`/`console-tab-bar` 之一）、`useApprovalTakeoverSelection.getState().identity === null`、上屏 `PendingPermissionCards` 仍有 `question-form-primary-action`。修复前这例会因整个下屏根卸载而失败；现在的代码会通过。同一用例同时锁住"卡片挂载后才发布"和"卡片出错要收回"。

### 重要 2｜报告的行号有两处不属实（卡第 5 项抽查结果 6/8）

- `SUMMARY.md` 根因第 4 条引 `approval-takeover-card.tsx:58-69` 说"问答表单被放入整屏外层 ScrollView"。那几行是**样式**（`scroll`/`content`/`header`），外层 ScrollView 的 JSX 在 `:32-39`。
- 同一段引 `approval-takeover-host.tsx:137-147` 与 `:156-163` 说"effect 里同步 setIdentity"。修复前的 setIdentity 实际在 `:140-145`；`:156-163` 是卸载清理和渲染门。改法：按 `git show a3876ef4f:<路径>` 重新数一遍。
- 其余抽查属实：`pending-permission-cards.tsx:26`、`permission-request-controller.ts:103-111`、`approval-takeover-host.tsx:143-152` 与 `:171-173`、`use-bottom-owns-request.ts:15-26`、`approval-card-boundary.tsx:9-24`、`approval-takeover-card.tsx:47-56`、`question-form-card.tsx:331-343`。

### 建议 1｜挂载那一帧：下屏卡片可点、但提交被静默丢弃

- `use-bottom-owns-request.ts:16-19` 的发布在 passive effect 里，卡片 commit 与 effect 之间有极短窗口：下屏卡片已可见可点，`permission-request-controller.ts:114` 原文 `if (!eligible() || owner.state.isResponding) return;` 会让这次点击无声消失（`bottomOwns` 尚未成立），同一窗口上屏仍可提交。两屏"同时可提交"不会出现（唯一 owner 由同一个 identity 判定，`permission-request-controller.ts:103-111` 未改），"都不能提交"也没有，问题只是这一帧的下屏点击白丢。
- 改法：不用换机制。在 `ApprovalTakeoverCard` 上把 `pointerEvents` 或按钮 `disabled` 与 `useApprovalTakeoverSelection((s) => s.identity === id)` 绑定（`CurrentApproval` 已经知道 identity），或者干脆在 `useBottomOwnsRequest` 里用 `useLayoutEffect`（同样在 commit 之后，且早于首帧绘制）。

### 建议 2｜`use-bottom-owns-request` 是唯一收回 identity 的地方

- 修复前宿主有 `!active` 与卸载两处 `setIdentity(null)`（修复前 `approval-takeover-host.tsx:112-113`、`:154-158`），本次全删，只留 `use-bottom-owns-request.ts:21-25` 的 `if (selection.getState().identity === identity) ...`。正常路径都对：`active=false`（前后台、关下屏）会让 `ConsoleShell` 整个卸载，卡片卸载即清理；队列切下一项时旧的卸载先于新的 effect 执行，守卫也挡住乱序。
- 但一旦下屏 React 根被非 React 方式拆掉（`ReactSurface.stop`/释放）而没有跑到 passive 清理，identity 会残留，上屏永久只读，且现在没有任何二级兜底。建议在宿主里保留一行 `if (!active) setIdentity(null)`（幂等，成本为零），并在注释里写明它只是兜底。

### 建议 3｜问答卡布局：结构对，但"Submit 始终可见"这次没有可证伪的证据，且卡片现在总是填满整屏

- `approval-takeover-card.tsx:47-56` 的 question 分支：外层 `overlay` 仍是 absoluteFill，`pinned` 只加 padding/gap，`pinnedCard` 是 `flex:1,minHeight:0`；`question-form-card.tsx:332-343` 在 `layout === "takeover"` 时把问题区包进 `flex:1,minHeight:0` 的 ScrollView，按钮留在 ScrollView 之外（`:766-804`）。结构上确实是"内容滚动 + 按钮钉底"，单屏（`layout === undefined`）返回 `children` 与 `baseStyle`，与上游一致。
- 但 `pinnedCard` 的 `flex:1` 让短问答也占满 468dp，Submit 被推到屏幕最下沿，离问题很远；同时 `approval-takeover-scroll` 这个 testID 只在非 question 分支存在，已有的定位/截图脚本若引用它会静默查不到。两处都需要真机看一眼（`A4-ime-data-r3.txt` 的 537.7×468.3dp）。
- `question-form-card.tsx` 里只有 `:704` 一处 `// THOR(approval-takeover):`，而 `:331-343`、`:345-351` 这两个只服务下屏的 helper 没有标记。按"上游接入处加 THOR"的约定补上。

## 五项核对

### 1. 根因：不通过。见阻断 1

修复前的代码路径能正常渲染下屏卡片（实测），identity 先设只影响一个 commit；截图缺的是整个覆盖层（连标题都没有），而覆盖层的挂载点和定位本次未改。A8 的真实机制仍未定位，本轮改动把"上屏永久只读"这个副作用去掉了，但没有让下屏卡片回来。

### 2. 不变式：机制正确，测试不成立

- 挂载后才发布：`use-bottom-owns-request.ts:16-19` 在 `CurrentApproval`（`approval-takeover-host.tsx:172`）的 passive effect 里，晚于卡片 commit；唯一发布者是它（宿主已无 `setIdentity`，`approval-takeover-host.tsx` 全文只剩 `:172` 一处调用）。
- 卸载/出错收回：卸载清理有；挂载**之后**再抛错时，边界换 fallback → 子树卸载 → 清理执行，identity 归零。临时副本探针实测通过（`/tmp/thor-checks/b1-probe-late-failure.log`，探针文件只在 `/tmp/thor-checks/b1` 副本里）。挂载**当次**渲染抛错时 effect 从未执行，identity 也没被写过，两侧都成立。
- 单 owner：`permission-request-controller.ts:103-111` 未改，`surface === "bottom" ? bottomOwns : !bottomOwns` 保证同一 identity 下恰好一侧可提交；"两屏都不能提交"不会发生（identity 为空时上屏可提交，`pending-permission-cards.tsx:26` 同时解除只读）。与 P2-12 一致，本次没有引入第二条提交路径。
- 缺的正是"这条不变式一旦被改回去会不会有人报警"：没人。见重要 1。

### 3. 问答卡布局：薄接入、开关关闭一致，真机可见性未验

上游只动了 `question-form-card.tsx`：新增 1 个 ScrollView 包装 + 1 个样式合并函数 + 3 条样式，`layout !== "takeover"` 时原样返回，没有新增 `@/dual-screen` 静态 import；单屏调用方（`permission-request-card.tsx:296-305` 在 `layout` 为空时）行为不变。下屏可滚动、按钮在 ScrollView 外，结构成立；像素级"按钮在 468dp 可视区内"只能真机确认（无 Gradle/模拟器，本轮不做）。见建议 3。

### 4. 回归：接管逻辑未被改动，反向验证不通过

`applyApprovalTakeoverEffects`、恢复时比对目标（`approval-takeover-model.ts:142-166`、`isOnExpectedTop` `:216-230`）、等待 ready（`:153-158`）、抢占（`approval-takeover-host.tsx:128-130`）、track revision（`observeNavigation` `:168-176`）本次都没改；我跑的相关测试全绿。反向验证按卡做了两次：

- 换回修复前宿主整文件 → 72/72 全绿（`b1-reverse.log`），说明**现有测试抓不住这次回归**；
- 额外把 identity 改成在渲染阶段发布（真正的"挂载前"）会让 `approval-takeover-integration.test.tsx` 的"background agent 请求只在上屏可处理"失败（`b1-reverse2.log`），但渲染期写 store 是反模式，只能当作补充信号，不能算可靠的反向证明。

### 5. 规范：通过（行号另见重要 2）

- 新增 `from "@/dual-screen` 静态 import：0（逐文件扫 `git diff a3876ef4f..origin/gate-a-fix2-approval -- packages` 的新增行；上游只经 `question-form-card.tsx` 的 `layout` prop 接入，没有新增 import）。
- `git diff --check a3876ef4f..origin/gate-a-fix2-approval` 通过；9 个改动文件逐字节检查无 CRLF。
- 新文件都在 `src/dual-screen/console/approval/`；`approval-card-boundary.tsx` 只依赖 `react` 与同目录 `dual-screen-connection`。
- 行号抽查：8 处，6 处属实，2 处不属实（重要 2）。

## 执行证据与未执行项

本轮执行（副本 `/tmp/thor-checks/b1`：源文件 rsync 自 HEAD，`node_modules` 只读软链到 `gate-a-fix2-approval` 工作树；不改这两个工作树）：

- HEAD 基线：`npx vitest run` 9 文件 81 用例全绿，exit 0。日志 `b1-head.log`；`--reporter=verbose` 三个重点文件 25/25，`b1-verbose.log`（assembly 10、components 13、boundary 2，与报告计数一致）。
- 反向 1：宿主换回 `a3876ef4f` 后单跑新增问答组装用例 → 1 passed，exit 0，`b1-prefix-host-assembly.log`。
- 反向 2：宿主换回 `a3876ef4f` 后跑 7 个审批相关文件 → 72/72 通过，exit 0，`b1-reverse.log`。
- 反向 3（补充）：渲染期发布 identity → 1 例失败（integration 后台 agent 用例），`b1-reverse2.log`。
- 探针：已挂载卡片在后续渲染抛错 → 边界接管、identity 归零，通过，`b1-probe-late-failure.log`。
- `git status --porcelain=v1` 空；`HEAD == origin/gate-a-fix2-approval == 211958db4`。

未执行：Gradle/APK、Metro、模拟器、daemon、全量测试、真机；未跑 `npm run typecheck`/`lint`/`format`（报告称已通过，本轮未复核，只做了 `git diff --check` 与 CRLF 扫描）。

需真机证据（B1 重开的前提）：问答请求到达时下屏 `logcat` 里是否出现 `approval card mounted key=...`；`contentArea` 与 `approval-takeover` 的 `onLayout` 实测高度；超长问答（≥6 选项 + 每个 option 有 preview）下 Submit/Dismiss 是否在 537.7×468.3dp 内且不被键盘顶出；允许/拒绝类仍无 provider，靠测试。
