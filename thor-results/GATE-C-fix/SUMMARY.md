# 关口 C 修复：下屏审批卡、键盘、排队弹层

- 分支 `gate-c-fix`，基线 `origin/thor`（`41c9e674e`），代码提交 **`627647091`**。
- 最终 APK：`scripts/thor/build-poc.ps1` 完整编译（397.8 秒）→ `artifacts/paseo-dogfood-arm64.apk`，
  sha256 `a7d7e8a96dfe17d23abb680e1bed746dcf69e7b1d23af1feaa4902d645fafb19`，`install -r` 装回设备
  （数据保留），设备上 `base.apk` 的 sha256 与之一致（`evidence/00-APK.txt`）。
- 结论：**C9 通过**（3 选项、4 选项问答卡在下屏完整可见、可滚动，全部用**手点**选项和「提交」结清，
  `paseo permit ls` 为空）；**C6 通过**（含"已有未处理请求时再开弹层，新请求到达后弹层被关掉"）；
  **C7 通过**；**C8 通过**（上屏只读、下屏提交成功）；**C4 部分通过**，原因和数字见下（页头 +
  标签栏 + 停靠 composer 三者在键盘弹起时放不下，需要 composer 改动才能满足原始期望，见「没做到的」）。

| #    | 结果     | 一句话                                                                                      |
| ---- | -------- | ------------------------------------------------------------------------------------------- |
| C9   | 通过     | 卡片高度 = 对话页 60%，题面/选项在卡内滚动，「关闭/提交」钉在卡内、在输入区上方，手点能结清 |
| C6   | 通过     | 每一条新请求到达都先关下屏弹层；提交后回到进入前的标签；上屏全程逐像素不变                  |
| C7   | 通过     | 两条请求时「1/2」，点提交结清第一条后自动切到第二条，两条都结清回到进入前的页面             |
| C8   | 通过     | 上屏同一个 agent 的卡只读（无按钮），下屏点选项 + 提交成功                                  |
| C4   | 部分通过 | 键盘弹起时轨道条让位、消息列表拿到 85.5 dp 并停在最新一条；页头/标签栏仍会随 composer 上移  |
| 3    | 通过     | 有未处理审批时打开弹层，第二条请求到达后弹层被关掉，卡片仍是第一条 + 「1/2」                |
| 冒烟 | 通过     | 冷启动停在「输入」、更多→历史、「+」草稿、关下屏再开、crash 缓冲区 0 行、无 ANR             |

---

## C9（阻断）：下屏审批卡正文 0 高度

**根因（真机先量后修）**：`approval-takeover-card.tsx` 的 `pinnedCard` 和题卡里的
`pinnedContainer` / `pinnedScroll` 都是 `flex: 1`（basis 0）。卡片自身高度由内容决定，父级没有确定
高度，于是这条链上的 flex 子项拿到 0。修复前同一台设备的日志：卡片 58.97 dp、`pinnedCard` 0、
题卡 26.0（只剩内边距和边框）、题面 0、动作行 0——动作行被画到 composer 停靠区上，点击被 composer
吃掉。`flex: 1` 的元素在**不确定**高度里会退化成内容高度，所以那条链本身不是问题；问题是卡片既没有
确定高度、又被 0 高度的子项反过来定义了高度。

**改动**（只改下屏布局，上游只加一个可选参数）：

- `bottom-conversation.tsx`：对话页自己 `onLayout` 量高度，传给卡片；高度变小时把消息列表重新锚到
  最新一条（`scrollToBottom("jump-to-bottom")`）。
- `approval-takeover-card.tsx`：`APPROVAL_CARD_MAX_HEIGHT_RATIO = 0.6`、
  `QUESTION_CARD_CHROME_HEIGHT = 121`（实测：头部 34.3 + 题卡内边距边框 26 + 间隙 12 + 动作行 48.1），
  `resolveApprovalCardMaxHeight` / `resolveQuestionBodyMaxHeight` 两个纯函数；工具类审批的整卡滚动区用
  `maxHeight + flexGrow/Shrink 0` 兜住，问答卡把题面的预算往下传。
- `question-form-card.tsx`：新增**一个**可选参数 `bodyMaxHeight`（带 THOR 标记）。给了它，滚动区用
  `maxHeight` 自己定高（不再是 `flex: 1`），题卡容器也换成不占父级份额的那一档。
- `bottom-approval-card.tsx` / `permission-request-card.tsx`：把预算透传下去（薄接入，带 THOR 标记）。

**实测结果**（`evidence/measurements.txt`）：对话页 243.7 dp 时卡片 145.7 dp（59.8%），消息列表
41.6 dp 仍有可见高度；卡片内部题面可滚区 24.7 dp、动作行 48.1 dp 全在卡内。轨道条收起时页 290.5 dp、
卡 173.9 dp（59.9%）、题面 52.9 dp。3 选项和 4 选项（每项 25 字以上说明）都在卡内滚动、选项可点、
`提交` 可点（`C9-1-option-selected-in-scrolled-body.png`、`C8-3-bottom-option-selected.png`）。

**提醒负责人**：60% 这个初值在这块屏上给题面只剩 25–53 dp（卡片外框固定开销就 121 dp）。
如果嫌小，改 `APPROVAL_CARD_MAX_HEIGHT_RATIO` 一个常量即可；再大就要么牺牲消息列表，要么动
题卡的内边距/动作行（上游）。

## C4：键盘把对话页推出屏幕

**根因**：下屏窗口是 `SOFT_INPUT_ADJUST_NOTHING`（`BottomPresentation.kt`），composer 停靠区自己把
整个 dock 表面（内容 + composer）`translateY(-lift)` 抬起来。所以键盘一弹，标签栏、页头跟着走。
可用的空隙是算出来的：键盘 261.5 dp、composer 停靠区 169 dp（轨道条在）/121.3 dp（收起），屏 468.3 dp

- 停靠 composer 之上只剩 **37.8 / 85.5 dp**。

**改动**：`bottom-composer.tsx` 里新增 `useTypingRailCollapsed()`——下屏对话页打开且键盘弹起时，
composer 的胶囊轨道条让位（设计文档本来就写「键盘弹起时整个输入框保留，其他入口收起」），其他标签
下的键盘行为不变（有测试守着）。对话页高度变小时把列表锚到最新一条（同 C9 那处改动）。

**结果**：键盘弹起时 composer 之上的可见区从 37.8 dp 变成 **85.5 dp**，消息列表停在新的一条上
（`C4-3-keyboard-open-newest-message-visible.png` 能看到最后一条消息的末两行 + 结尾行）。

**没做到的**：页头和标签栏仍然会随 composer 上移。85.5 dp 装不下标签栏 55.6 + 页头 56.4 = 112 dp；
要让两者都不动，composer 在打字时必须 ≤ 94.8 dp，而它连"只剩输入框"也要 108 dp。这是几何上的硬
约束，不是接线问题——要么让 composer 在键盘弹起时收成一行（要动上游 composer 的布局），要么接受
页头/标签栏让位。**请负责人裁决**，本卡按"消息列表优先"实现。

## C6 / 第 3 项：排队时弹层不关

**根因**：`approval-takeover-host.tsx` 只在**当前卡片换了**的时候才 `preempt()`。第二条请求排在第一条
后面时当前卡片不变，于是弹层不关。

**改动**：`syncApprovalTakeover` 的返回值加了 `arrived`（本次同步里新出现的 key），host 改成
`if (current && (arrived || 当前卡片变了)) preempt()`。

**证据**：`C6-2`（弹层开着）→ `C6-3`（第二条请求到达：弹层关闭、卡片仍是 echo、右上角 1/2），
`C6-top-unchanged.txt`（上屏 `PSNR average:inf`，状态栏以下逐像素相同）。

## C7：排队

两条请求（echo 先、india 后）：`1/2` → 手点 `提交` 结清第一条后自动切到 india 的对话页（页头、卡片、
输入框占位文字都跟着换）→ 再手点结清 → 回到进入前的「项目」标签（`C7-1`…`C7-4`，逐条 CLI 输出见
`C9-hand-tap-submits.txt`）。

## C8：上屏开着同一个 agent

上屏正开着 hotel 时让 hotel 发起 4 选项问答：上屏是只读卡（题面 4 个选项 + 「其他…」，**没有**
「关闭/提交」，`C8-1-top-readonly-card.png`），下屏卡有按钮（`C8-2`）；在下屏滑到选项、点选、点提交
成功（`C8-3`），上屏卡片消失变回普通对话（`C8-4`），`paseo permit ls` 为空。

## 冒烟

冷启动停在「输入」并列出提醒（`C10-1`/`C10-2`）；「更多 → 历史」进得去、主机名已涂黑
（`C10-4-history-redacted.png`）、「‹」回到入口列表（`C10-5`）；「+」开草稿，上屏多一个「新建 Agen…」
标签（`C10-6`/`C10-7`），关掉后回到原来的标签（`C10-8`）；`dual_screen_display_mode=1` → 下屏全黑，
改回 0 → 回到「输入」标签（`C10-9`/`C10-10`）；**crash 缓冲区 0 行、`am_anr` 0 次，进程存活**
（`C10-11-crash-anr.txt`）。

---

## 测试与检查（都在 `packages/app` 下）

- `npx vitest run src/dual-screen`（41 个文件）→ **287 passed**。
- `npx vitest run src/components/question-form-card-core.test.ts` → 7 passed。
- 新增/更新的断言：
  - 卡片按页面高度定预算：题面滚动区的 `maxHeight` 等于 `60% × 页高 − 121`，动作行不在滚动区内；
    页面比外框还矮时预算取 0 而不是负数；工具类卡片同样受页面预算约束。
  - 卡片链上不再有 `flex: 1`（C9 的 0 高度形状）。
  - 集成测试：页面量出的高度真的传到了题面滚动区（直接驱动页面的 `onLayout`）。
  - 每一条到达都会 `preempt()`（集成测试里用 spy 断言第二次到达也会调用），model 层 `arrived` 语义。
  - 键盘弹起且对话页打开时轨道条消失、其他标签不受影响（`bottom-composer.test.tsx`）。
  - 内容位移函数与 dock 的升举量相等（`surface.test.ts`）。
- `npx tsgo --noEmit -p packages/app/tsconfig.json` → 干净。
- `npm run lint -- <15 个改动文件>`（oxlint）→ 0 warnings / 0 errors；`npm run format:files --` 跑过；
  `git diff --check` 干净。
- **没跑**：`src/components/question-form-card.browser.test.tsx`（浏览器项目需要 Playwright 的
  chromium，本机没装）。改动对它是纯新增可选参数，默认路径不变。
- 调试用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro，改 JS 秒级生效）验证交互，最终证据全部重新
  在 release 包上做一遍；`adb reverse tcp:8081` 结束时已清掉（`reverse --list` 为空）。

## 造的数据与清理

- 3 个 pi 夹具 agent（hotel/echo/india，各一个 `artifacts/gate-c-fix-fixtures/<name>/` 本地工作区）。
- 结束时：上屏先切到**原有的** Thor-paseo 工作区（没有归档上屏正在打开的工作区），3 个夹具 agent 与
  3 个工作区全部 archive，`artifacts/gate-c-fix-fixtures/` 删除；`workspace ls` 回到原有 5 个。
- 设备设置：`stay_on_while_plugged_in` 测试期 7、结束恢复 **0**（原值 0）；`dual_screen_display_mode`
  结束 **0**（原值 0）；`ime_fixed` 没动（null）；`adb reverse --remove-all` 已执行。
- 仓库内临时目录 `.thor-tmp/` 已删除；**没有重启 daemon**。

## 没做到 / 需要裁决

1. **C4 的"页头和标签栏不动"**：几何上放不下（见上），需要 composer 在打字时收成一行；本卡只做到
   "消息列表拿到全部空隙并停在最新一条"。
2. **C9 的 60% 初值**在下屏只留下 25–53 dp 的题面可视区（外框 121 dp）。要更宽松就改那一个常量。
