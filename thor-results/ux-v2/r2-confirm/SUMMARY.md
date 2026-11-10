# UX-v2 `r2-confirm`：R2-03 提交确认的焦点和操作条

分支 `r2-confirm`，基线 `origin/ux-v2`（`bcd453e95`），一个提交，一张卡。
纯 JS 会话：没有编包、没有碰设备、没有重启 daemon、没有改 daemon 配置、没有跑 CLI onboarding。
所有验收截图（08、27e、27g）都没拍，靠真机会话补；第 4 节列出要拍什么。

## 0. 检查与证据

- `npx tsgo --noEmit`（在 `packages/app`，即 `npm run typecheck` 的 app 段）：无输出。
- `npx oxlint <改动文件>`：0 warnings / 0 errors；`npx oxfmt --check <改动文件>`：全部符合。
- `git diff --check`：干净。
- 测试（`npx vitest run src/dual-screen src/components/question-form-card-core.test.ts`）：
  **70 个文件 / 590 个用例全通过**。其中直接相关的：
  - `dual-screen/focus/measure-settled.test.ts`（新，5 个）、`focus-store.test.ts`（26 个）、
    `thor-focus-scope.test.tsx`、`thor-focus-ring` 相关
  - `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`（11 个）
  - `dual-screen/console/console-git-tab.test.tsx`（24 个）
  - `dual-screen/console/approval/approval-takeover-components.test.tsx`（23 个）
  - `dual-screen/shared/thor-ui.test.ts`
- **没跑的**：`*.browser.test.*` 工程（`question-form-card.browser.test.tsx` 等）。本机没有 Playwright
  的浏览器可执行文件，`browserType.launch` 直接报找不到；与这次改动无关。
- 仓库根 `npm run typecheck` 没跑：它包含 `packages/cli` 等 workspace，前几轮的交付说明里记过 CLI 的
  `commander` 类型在共享 `node_modules` 上失败；本次 diff 只碰 app，结论取 app workspace 的结果。

## 1. 卡片 R2-03 做了什么

### 1.1 焦点：环落在 Ⓐ 上，坐标在面板停稳后才用

根因（推导，未在真机上抓帧）：环画在"元素 rect − 环层原点"上，两者都是 `measureInWindow` 的读数。
提交确认的面板在挂载后升起（gorhom 在 Android 上是 250ms 的 timing），元素和它所在的环层各自在
**不同的帧**里量了一次，差的就是面板还没走完的那一段：27e 里环出现在标题行右侧、大约一个面板高度的
位置，而不是"提交"上。握手柄按 A 不提交，是因为环的位置错了以后 `focusedId` 仍然对，但按 A 只
`activate` 焦点元素——27e 的现象按报告描述是"环在错的地方"，本次按这个根因修。

做法（`dual-screen/focus/`）：

1. 新增 `measure-settled.ts` 的 `measureRectUntilSettled`：逐帧量，直到连续两次读数相同（最少 6 次、
   最多 30 次兜底）为止；只有数值变了的读数才交给调用方。注释里写明为什么"量一次"不够。
2. `focus-store.focus()`：**每次**焦点移动都请求所有焦点元素重量一次（原来只在元素带 `scrollIntoView`
   时请求）。这同时满足卡片"焦点移动时，用当前坐标重新量一次"。
3. `useThorFocusable`：焦点落到自己身上时启动一段 `measureRectUntilSettled`（面板升起期间一直量），
   卸载/失焦即停止。
4. `ThorFocusRingLayer`：原点同样用 `measureRectUntilSettled`（挂载时 + 每次重量请求时重新开始一段），
   保证 rect 和原点来自同一个时刻。

首个焦点、← → 在 Ⓐ/Ⓑ 之间、A 激活焦点元素：沿用 S-12/R1-03 已有的 `initial` + `preferred` + 几何规则，
本次没有改逻辑（组件测试覆盖：`bottom-confirm-dialog-host.test.tsx` 的 S-12 用例）。

### 1.2 操作条按紧凑规则，两种确认面板统一

`bottom-confirm-dialog-host.tsx`：

- 44dp 条 + 32dp 按钮 + 右对齐 + 8dp 间距（本来就有，未动结构）。
- "Ⓑ 取消"从 `secondary` 改成 `ghost`；"Ⓐ 提交"是 `default`（见偏离说明第 1 条）。
- **推送确认（只有 `message` 的那种）也走同一条操作条**：原来两个按钮画在面板正文里、靠左、取消有
  底色，现在和结构化确认一样用 `AdaptiveModalSheet` 的 `footer` + `footerContainerStyle`。键位徽标只在
  原来就有徽标的结构化面板上保留（那个面板的 Ⓐ/Ⓑ 是上一轮加的）。

### 1.3 命中区：四处紧凑操作条都撑满 44dp

`THOR_BOTTOM` 新增 `actionHitSlopVertical: 6`、`actionHitSlopHorizontal: 8`（32 + 6×2 = 44），
四个操作条的按钮都加 `hitSlop: { top: 6, bottom: 6, left: 8, right: 8 }`：

| 操作条             | 文件                                                                         |
| ------------------ | ---------------------------------------------------------------------------- |
| 提交确认           | `dual-screen/overlays/bottom-confirm-dialog-host.tsx`                        |
| Git 页             | `dual-screen/console/console-git-tab.tsx`                                    |
| 问答卡（takeover） | `components/question-form-card.tsx`（C 类，带 `THOR(compact-actions)` 注释） |
| 审批卡（takeover） | `agent-stream/permission-request-card.tsx`（C 类，同上）                     |

两个上游文件不 import `@/dual-screen/`，所以 4 个数字写成文件内的 `TAKEOVER_ACTION_HIT_SLOP`，注释里指回
`THOR_BOTTOM` 的同名常量。

## 2. 改了哪些文件

- `dual-screen/focus/measure-settled.ts`（新）：逐帧量到停稳的读数循环。
- `dual-screen/focus/measure-settled.test.ts`（新）：升起期间一直量、停稳即停、不停也封顶、只报变化。
- `dual-screen/focus/focus-store.ts`：每次移动都请求重量；相关注释同步。
- `dual-screen/focus/focus-store.test.ts`：原来断言"停在静止行上不请求重量"，按卡片改成"每次移动都请求"，
  并新增一条独立用例。
- `dual-screen/focus/thor-focus-scope.tsx`：焦点元素在焦点期间逐帧量到停稳。
- `dual-screen/focus/thor-focus-ring.tsx`：环层原点同样量到停稳，并订阅重量请求。
- `dual-screen/overlays/bottom-confirm-dialog-host.tsx`：取消改 ghost；两种确认面板统一用一条操作条；
  两个按钮加命中区。
- `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`：改写 sheet 替身让 footer 可辨认；新增两条
  组件测试断言 ghost/default、footer 归属和命中区。
- `dual-screen/console/console-git-tab.tsx`：三个操作条按钮加命中区。
- `dual-screen/console/console-git-tab.test.tsx`：断言命中区。
- `dual-screen/console/approval/approval-takeover-components.test.tsx`：断言问答卡、审批卡操作条的命中区。
- `components/question-form-card.tsx`、`agent-stream/permission-request-card.tsx`：takeover 操作条按钮加
  命中区（各 1 行 + 一个文件内常量）。
- `dual-screen/shared/thor-ui.ts`、`thor-ui.test.ts`：新增两个命中区常量并锁住（6×2 + 32 = 44）。

C 类改动（两个上游卡片）都只加 `hitSlop` 和一个常量，只在 takeover 布局里生效（这两个按钮只在 takeover
里画），带 `// THOR(compact-actions)` 标记；没有新增上游对 `@/dual-screen` 的 import。

## 3. 测试怎么证明卡片要求

- "焦点移动时用当前坐标重量一次"：`focus-store.test.ts` 的两条用例（有 `scrollIntoView` 的元素 2 次重量、
  普通页面元素每次移动各 1 次）。
- "坐标在停稳后才用"：`measure-settled.test.ts` 用一个人为下落的 rect 证明读数会穿过整段动画、最后一帧
  是停稳值；用"永远在动"的宿主证明有 30 次上限；用"从不回调"的宿主证明不会空转。
- "四处操作条的命中区"：三段组件测试通过 mock `Button` 记录 `hitSlop`（`hitSlop` 在 react-native-web 里
  不进 DOM，只能这么断言），断言 `{top:6,bottom:6,left:8,right:8}`。
- "操作条规则"：`bottom-confirm-dialog-host.test.tsx` 断言取消 ghost、提交 default（destructive 请求仍是
  destructive）、两个按钮都由 sheet 的 footer 画。

## 4. 要靠真机截图确认的验收项

1. 重拍 08：两个按钮靠右，"取消"无底色。
2. 重拍 27e：环紧贴"Ⓐ 提交"（不是标题行右侧）。
3. `27g-focus-commit-cancel-bottom.png`：按 ← 后环在"Ⓑ 取消"上。
4. 按 A 能提交（报告里记下提交号）。
5. 触摸点按：32dp 按钮上下多出来的命中区在真机上确实能按到（命中区不进 DOM，单测无法证明手感）。
6. 面板升起时环不"跳"：本次改成升起期间逐帧量，理论上环从第一帧起就贴着按钮；这一点只能看真机。

## 5. 偏离卡片的地方和理由

1. **destructive 请求仍用 `destructive` 色调**。卡片写"Ⓐ 提交用 default"，指的是 Git 提交那条（
   `default`）；提醒删除类确认（如"归档子 agent"）原来就是 `destructive`，沿用。卡片没有说要抹掉
   这个语义，抹掉会让危险动作看起来像普通动作。
2. **消息版确认面板没有加 Ⓐ/Ⓑ 键位徽标**。卡片只要求"推送确认同样处理"操作条（条高、按钮、对齐、
   ghost 取消）；徽标是结构化面板上一轮加的东西，给消息版新增徽标属于改界面而不在卡片范围内。
3. **`THOR_BOTTOM` 加了两个常量**。卡片要求命中区数值一致，写死 4 次比集中成常量更容易漂；常量按
   T-01 的约定放 `thor-ui.ts` 并用单测锁住（原来的全量快照断言也跟着更新）。
4. **焦点重量是"每次移动都请求"**（原来只有滚动宿主）。这是卡片第 1 条的直接要求，代价是每次按键会
   多几次 `measureInWindow`；实测只在按键时发生，不属于热路径。

## 6. 环境备注

- 这个 worktree 里 `packages/*/node_modules` 也需要指向主工作区（`packages/app/node_modules` 里有嵌套
  依赖，例如 markdown 的原生包），只 junction 根 `node_modules` 会让部分测试文件解析失败。junction 不入库。
- 本机缺 Playwright 浏览器，`*.browser.test.*` 工程跑不了（与本次改动无关）。
