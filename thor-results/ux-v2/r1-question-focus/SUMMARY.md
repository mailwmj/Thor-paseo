# UX-v2 第一轮修正：R1-03（问答卡：焦点按元素移动、滚到可见）

分支 `r1-question-focus`，基线 `origin/ux-v2`（`2d442f0e1`，R1-01/02/04/09 已合并）。一个提交。

没有编包、没有碰设备、没有动 daemon 或 daemon 配置、没有跑 onboarding。`27d`、`27f` 两张验收截图
**没有在真机上跑过**，见第 3 节。

## 0. 检查与证据

- `npx tsgo --noEmit`（`packages/app`）：无输出。
- `npx oxlint`（`packages/app/src/dual-screen/focus`、`packages/app/src/components/ui`、
  `dual-screen/console`、`question-form-card.tsx`）：0 warnings、0 errors。
- `npx oxfmt --check packages/app/src`：All matched files use the correct format。
- `git diff --check`：干净。
- 逐个跑过的测试（`--project=unit`，全部通过）：
  - `src/dual-screen/focus/**` 与 `src/components/ui/focus-scroll.test.ts`（新增文件在内，其中
    `focus-scroll.test.ts` 7 条）：52 条
  - `src/dual-screen/console/approval/approval-question-focus.test.tsx`（新增）：5 条
  - `src/dual-screen/console/**`、`src/dual-screen/composer/**`、`src/components/ui/**`、
    `src/agent-stream/**`、`src/components/question-form-card-core.test.ts` 一起重跑：128 文件 / 1095 条。
  - 整个 `packages/app` 的 unit 工程跑了一遍：759 文件通过、5 文件 6 条失败。这 6 条与本卡无关，
    在基线工作区（`ux2-round1-device`）上同样失败：`src/git/forges/index.test.ts`、
    `src/utils/time.test.ts`（3 条，日期相关）、`src/changelog/internal/parse-changelog.test.ts`、
    `src/utils/assistant-markdown-image-source.test.ts` 与 `src/components/markdown/image-source.test.ts`。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright 浏览器，`question-form-card.browser.test.tsx`
  需要浏览器工程；建议在能跑浏览器的机器上补跑一次）。

## 1. R1-03 焦点：问答卡按元素移动、滚到可见

**做了什么**

1. **操作条两个按钮是各自独立的停靠点**（R1-02 已经各包一层，本卡补上"按哪个方向落到哪个按钮"）：
   - 注册项新增 `preferred`，几何规则里同成本时优先取它（`focus-geometry.pickInDirection` 新增
     `ThorFocusCandidate.preferred`，同成本仍取先出现的，除非有 preferred）。
   - 问答卡把"Ⓐ 下一步/提交"标为 `preferred`：从最后一个选项（或"其他…"输入框）按 ↓ 时两个按钮
     距离完全相同，环落在 Ⓐ；← → 在两个按钮之间移动。A 只作用于环所在的元素（`focus-activate`）。
   - 注册项新增 `disabled`：禁用按钮仍是注册项（保住已测到的矩形），但十字键跳过它、A 到不了它；
     状态变化走新的 `focus-store.setDisabled()`，不重新注册（重新注册会清掉 `rect`，按钮在"从禁用变
     可用"之后就再也量不到自己）。问答卡的 Ⓐ 用 `primaryDisabled`、Ⓑ 用"正在关闭"标记。
     于是"没选选项时按 ↓ 到 Ⓑ"是自然结果：Ⓐ 那时是禁用停靠点。
2. **滚动让焦点元素整个露出来**：
   - 新文件 `components/ui/focus-scroll.ts`（中立区，问答卡在上游、不能静态 import `@/dual-screen`）：
     纯函数 `revealOffset(row, viewport)` + hook `useFocusScroll()`。规则：元素**整个**在框内、上下各留
     16dp 才算可见；需要滚时，能整个放下的行对齐下边距，放不下的行（比可视区还高）对齐上边距；不越过
     内容开头；框还没布局（高度 0）时不动。
   - 可见区域取**滚动容器自己的布局高度**，容器位置用 `getNativeScrollRef().measureInWindow()`，元素的
     位置用 `useThorFocusable` 已经量好的窗口矩形——所以这个方案不再依赖"行在内容里的偏移"。
   - 因此删掉 `focus/thor-focus-list.ts`（旧 hook 只对齐行顶、且取的是行在**父 View**里的 `layout.y`，
     状态页/项目页的行在分组 View 里，分组头之后的行会滚不到位）。`status-tab.tsx`、
     `console-workspaces-tab.tsx`、问答卡正文都改用 `useFocusScroll` + `scrollIntoView: reveal`。
   - `scrollIntoView` 的签名改成收元素自己的矩形：`(rect: ThorFocusRect) => void`。
3. **滚动后重新测量**：滚动不会触发 `onLayout`，矩形会停在滚动前的位置（环会画在旧位置）。注册项聚焦
   时如果发生了滚动，`focus-store` 会广播 `subscribeRemeasure`；`useThorFocusable` 在下一帧
   （`requestAnimationFrame`）重新 `measureInWindow`，所有停靠点一起更新——几何移动用的也是这些矩形。
4. **环被滚动容器裁切**：
   - 注册项新增 `ringLayer`，快照里的 ring 带上 `layer`；`ThorFocusRingLayer` 新增 `id`，只画归自己这
     一层的环（无 id 的层画未标记的环，页面根层和提交确认层的既有行为不变）。
   - 问答卡的正文（`takeoverBodyWrap`）外面由焦点槽的 `clipRegion` 包一层
     （`flexGrow/Shrink/Basis` + `overflow: "hidden"`），里面放这一层的 `ThorFocusRingLayer`：正文里
     的行，环由这一层画，被同一个盒子裁切，画不到 64dp 操作条和 40dp 分页行上；根层不再画这个环。
   - `FocusSlot` 接口：新增 `clipRegion?`（函数对象上挂一个方法）；新增 `wrapFocusClip()`。上游问答卡
     只经过 `focusSlot` 这一个口子拿焦点能力，没有新增对 `@/dual-screen` 的静态 import。
5. **R1-04 留的那一处**：问答分页胶囊传 `shape: "pill"`（仅 takeover 布局），并把
   `questionNavButtonTakeover` 的圆角改成 `borderRadius.full`——R1-09 只把高度改成 32dp、圆角还是
   `md`，只传 pill 会让环比元素更圆。改了圆角+"胶囊"才和 R1-09 卡里写的"32dp 胶囊"一致。

**改了哪些文件**

| 文件                                                                    | 原因                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `dual-screen/focus/focus-geometry.ts`（+test）                          | 同成本时优先 `preferred` 候选                                                              |
| `dual-screen/focus/focus-store.ts`（+test）                             | `preferred`/`disabled`/`ringLayer`、`setDisabled`、滚动后重测广播、`scrollIntoView` 收矩形 |
| `dual-screen/focus/thor-focus-scope.tsx`（+test）                       | 透传新选项、禁用项不重新注册、下一帧重测                                                   |
| `dual-screen/focus/thor-focus-target.tsx`                               | 透传 `preferred`/`disabled`/`ringLayer`/新 `scrollIntoView`                                |
| `dual-screen/focus/thor-focus-ring.tsx`                                 | 环层归属（`id`），一层只画自己的环                                                         |
| `dual-screen/focus/thor-focus-list.ts`                                  | 删除，被 `components/ui/focus-scroll.ts` 取代                                              |
| `components/ui/focus-slot.ts`                                           | 槽的规格新增 `scrollIntoView`/`clipped`/`preferred`/`disabled`，槽新增 `clipRegion`        |
| `components/ui/focus-scroll.ts`（新增，+test）                          | 滚动几何 + 滚动容器 hook                                                                   |
| `components/question-form-card.tsx`（C，已有标记）                      | 正文接焦点滚动与裁切层、分页胶囊 pill、操作条两个按钮 `preferred`/`disabled`               |
| `dual-screen/console/approval/approval-takeover-card.tsx`               | 槽：透传新规格、`clipRegion` 里放正文的环层                                                |
| `dual-screen/console/approval/approval-takeover-components.test.tsx`    | 分页胶囊圆角断言改 `9999px`                                                                |
| `dual-screen/console/approval/approval-question-focus.test.tsx`（新增） | 问答卡焦点的行为测试（见第 2 节）                                                          |
| `dual-screen/console/tabs/status-tab.tsx`                               | 改用 `useFocusScroll`，行不再自己报偏移                                                    |
| `dual-screen/console/console-workspaces-tab.tsx`                        | 同上（工作区行、agent 行）                                                                 |

**测试**（新增/改动）

- `focus-geometry.test.ts`：同成本给 `preferred`；`preferred` 不会赢下不是平局的按键。
- `focus-store.test.ts`：选项行下按 ↓ 落在 Ⓐ（← → 在两个按钮间）；`scrollIntoView` 收到元素矩形并
  触发一次重测；`setDisabled` 让光标从被禁用的按钮上离开；ring 带上 `layer`。
- `thor-focus-scope.test.tsx`：禁用停靠点被跳过（↓ 落到另一个按钮）；带 `layer` 的环只在对应层的
  `ThorFocusRingLayer` 里画出一份（两层挂载、只一个环）。
- `focus-scroll.test.ts`：整个可见时不滚、上下各 16dp、超高的行对齐上边距、不越过内容开头、取容器
  自己的布局高度、未布局时不滚。
- `approval-question-focus.test.tsx`：用"给每个停靠点标好矩形"的测试焦点槽跑真实 `QuestionFormCard`，
  断言 ↓ 的落点顺序（选项 → "其他…" → Ⓐ）、未回答时落到 Ⓑ、← → 在两个按钮间、A 只切换环所在的
  选项（不会误取消已选项）、正文行 `clipped`+`scrollIntoView`、操作条不 `clipped`、Ⓐ `preferred` 且
  未回答时 `disabled`、分页胶囊 `shape: "pill"`。

**偏离卡片**

- 卡片只写"可见区域取滚动容器自己的布局高度（问答卡正文、状态页、项目页都要传进来）"。我顺手把
  `thor-focus-list.ts` 整个换成了窗口坐标版本：旧版"行在内容里的偏移"取的是行在父 View 里的
  `layout.y`，状态页/项目页的行在分组 View 内，除第一组外都滚不到位；带着这个偏差做"整个露出来"
  也做不到。改动面就是三条页面的 4 处 `scrollIntoView`。
- 卡片的类别是 B+（问答卡）C。为了让"环被滚动容器裁切"成立，在 `components/ui/focus-slot.ts`
  （Thor 自己建的中立文件）上加了 `clipRegion`，属于卡片没点名的 B 类改动，理由：环层必须画在
  问答卡正文的盒子里，而上游卡片不能静态 import `@/dual-screen`。
- 卡片没写"滚动后要重测矩形"。不加这一步，滚动之后环会画在滚动前的位置（旧 hook 也有这个问题），
  27d 的"环完整、不压操作条"就不可能达到，所以加了 `subscribeRemeasure`。
- 卡片没写分页胶囊的圆角。R1-04 的交付说明写"R1-09 会把它们改成 32dp 胶囊"，但 R1-09 实际只改了
  高度。本卡把圆角一并改成 `borderRadius.full`，否则传 `shape: "pill"` 只会让环比元素更圆。

## 2. 哪些验收项只能靠真机确认

- **27d**（重拍）：选项多于可见行数的问题，焦点落在一个原本被操作条挡住的选项上→ 该选项完整露出、
  环完整、不压操作条。代码层面能保证的是"滚动量与裁切"，像素位置要看截图。
- **27f**（新增）：环只圈住"Ⓐ 下一步"一个按钮（`27f-focus-question-next-bottom.png`）。环的尺寸/圆角
  依赖真机测量，jsdom 里量不到。
- 另外值得在真机上看的：分页胶囊的环是否贴成跑道形；从最后一个选项按 ↓ 时环从选项跳到底部按钮的
  视觉连贯性；长选项（高度超过正文可视区）时环是否仍被正文下沿裁掉。

## 3. 未验证 / 需要别人决定

- 第 2 节三条都没跑真机：本会话不编包、不碰设备。
- 滚动后重测用 `requestAnimationFrame` 等一帧：真机上 `scrollTo({animated:false})` 到画面提交的时
  间没有实测。如果复拍时发现环画在滚动前的位置，就是这一帧不够，改成两帧或 `InteractionManager`。
- `preferred` 只在**完全同成本**（浮点相等）时生效。问答卡操作条两按钮是均分宽度，成本严格相等；
  若以后布局变成不等分，需要另找规则。
- `packages/app` 全量 unit 的 6 条失败是基线就有的（第 0 节已给证据），不在本卡范围。
