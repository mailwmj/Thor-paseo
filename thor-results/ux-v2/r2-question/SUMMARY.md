# UX-v2 第二轮修正：R2-04、R2-05、R2-06（会话 S）

分支 `r2-question`，基线 `origin/ux-v2`（`bcd453e95`）。三张卡三个提交，另加本文件的提交。

| 卡片  | 提交        |
| ----- | ----------- |
| R2-04 | `a81a8ec98` |
| R2-05 | `974664ab7` |
| R2-06 | `75cfeeaa5` |

没有编包、没有碰设备、没有动 daemon 或 daemon 配置、没有跑 onboarding。所有"要看真机"的
验收项见第 4 节，**都没有在真机上跑过**。

## 0. 检查与证据

- `npm run typecheck`（仓库根，全部 workspace，即 pre-commit 跑的那条）：三个提交的 pre-commit
  都通过。
- `oxfmt --check` / `oxlint`（本次改动的文件）：pre-commit 逐次通过，另单独跑过，0 warnings、
  0 errors。
- `git diff --check`：干净。
- 跑过的测试（`--project=unit`）：
  - 改动文件逐个跑：`dual-screen/composer/track-rail.test.ts`、`dual-screen/shared/thor-ui.test.ts`、
    `dual-screen/console/console-shell.test.tsx`、`dual-screen/composer/bottom-composer.test.tsx`、
    `dual-screen/console/approval/approval-takeover-components.test.tsx`、
    `dual-screen/console/approval/approval-question-focus.test.tsx`、
    `components/question-form-card-core.test.ts`、`composer/input/presentation.test.tsx`、
    `components/ui/focus-scroll.test.ts`、`dual-screen/focus/*`（含 focus-store/focus-geometry/
    thor-focus-scope）。
  - 面：`src/dual-screen` + `src/components` + `src/composer` 205 文件 / 1790 条，1789 通过。
  - 面：`src/agent-stream` + `src/panels` 43 文件 / 384 条，全部通过。
- **唯一失败**：`src/components/markdown/image-source.test.ts`（1 条）。与本卡无关，是基线就有的
  Windows 临时目录/路径问题（R1-03 的交付说明里也记了同样两条）。
- **没跑的**：`*.browser.test.*` / `e2e/browser`（本机没有 Playwright 浏览器）。问答卡的
  `question-form-card.browser.test.tsx` 建议在能跑浏览器的机器上补跑一次。

## 1. R2-04 内容区在胶囊上方结束

**做了什么**

1. **轨道栏按实测高度占位**（`dual-screen/composer/track-rail.ts`）：
   `railHeight = 胶囊行实测高度 + 2 × THOR_BOTTOM.trackRailClearance`（8dp），没有胶囊时为 0。
   原来固定用 `trackRailHeightFilled`（40）。
2. `THOR_BOTTOM`：新增 `trackRailClearance: 8`，`trackRailHeightFilled` 40 → 48（= 32 + 8 × 2），
   注释说明它只是"一行胶囊时的高度"，实际高度来自测量。
3. **下屏不再有常量保留条**（`console/console-shell.tsx`）：删掉 `RESERVED_INPUT_AREA_MIN_HEIGHT`
   和 `showReservedInputArea` 分支（唯一调用方本来就传 `false`），内容区的下沿完全由 dock 的
   排版决定。
4. `dual-screen/composer/bottom-composer.tsx`：`<ConsoleShell />` 不再传那个 prop。

**为什么不是"直接把下沿对到轨道栏上沿"**：dock 里 content 与 composer 是同级的流式布局，内容区的
下沿本来就等于轨道栏的上沿，问题在轨道栏内部——`ComposerTrackBar` 的胶囊条是
`position: absolute; bottom: 0`，自己还留了 8dp 底部内边距。盒子固定 40dp 时，胶囊的**顶边**正好
等于内容区的下沿（03、10 里最后一行和胶囊只隔 3dp/0dp，读起来就是被压住）。盒子按实测高度算，
上面那 8dp 才真正属于内容区。副作用是胶囊行比一行更高时（`onContentLayout` 报的高度更大），
盒子跟着变高，胶囊也不会向上溢出到内容上——固定常量做不到这一点。

**改了的文件**

| 文件                                             | 原因                                                       |
| ------------------------------------------------ | ---------------------------------------------------------- |
| `dual-screen/composer/track-rail.ts`（+test）    | 高度改为实测值 + 两侧空隙                                  |
| `dual-screen/shared/thor-ui.ts`（+test）         | 新增 `trackRailClearance`，`trackRailHeightFilled` 改成 48 |
| `dual-screen/console/console-shell.tsx`（+test） | 删掉常量保留条；测试改为断言"没有保留条"                   |
| `dual-screen/composer/bottom-composer.tsx`       | 不再传 `showReservedInputArea`                             |

## 2. R2-05 问答卡露出 3 个选项

**做了什么**

1. **单行输入区落在 8dp 底线上**（`composer/index.tsx`，C + `THOR(compact-actions)` 注释）：
   `inputAreaContainer` 的 `minHeight: FOOTER_HEIGHT`（75dp）在 `singleLine` 时置 0。
   根因是从截图量出来的：单行外框 52dp，外框底距屏幕底 31dp（= 8 + 23），23dp 正好是
   75 − 52。列表里没有工具行，这个地板只剩空盒子，还把这 23dp 从卡片正文里吃掉。
2. **选项行 54dp**（`components/question-form-card.tsx`，`takeover` 布局）：上下内边距各 6，
   标题 `lg` + `lineHeight 24`，说明 `sm` + `lineHeight 18` + `foregroundMuted`，标题与说明之间
   `gap: 0`；单选圈仍是 20dp、`marginTop 2`，与 24dp 标题行垂直居中。
3. **说明默认一行省略，只有被选中的选项展开**：`numberOfLines={isSelected ? undefined : 1}`。
   焦点移动不改选中，所以十字键走过时布局不动。
4. **问题正文上下各 8dp**（`questionTextTakeover`），正文内容区改成 `gap: 8`、`paddingTop: 0`、
   `paddingBottom: 4`。
5. **渐隐 24 → 32dp**（`TAKEOVER_FADE_HEIGHT`），仍是"能往下滚时出现、滚到底消失"。

**改了的文件**：`composer/index.tsx`、`components/question-form-card.tsx`、
`dual-screen/console/approval/approval-takeover-components.test.tsx`。

**测试**：选项行 54/6/6、标题 24 行高、说明 `sm` + 18 行高 + 单行省略、正文 8/8、选中后只有它
展开（新增两条用例；原来那条"48dp 背靠背"改成 54dp 版本）。

**偏离**：标题没有 `numberOfLines={1}`。卡里按"标题一行"算的空间，但截断选项名会把用户正在
挑的东西藏起来，长标题现在换行、行高变大（`minHeight` 仍是 54）。如果要严格按 54dp 一格，
加一行 `numberOfLines={1}` 即可。

## 3. R2-06 问答卡焦点的深处选项和按钮

**做了什么**

1. **← → 只在自己那一行移动**（`dual-screen/focus/focus-geometry.ts`）：横向前进时只取与被聚焦
   元素**竖直区间重叠**的候选；同一行没有可去的元素就不动，不再跨行。原来 Ⓐ 在未作答时是禁用
   停靠点，Ⓑ 的 `→` 在自己那行找不到可去的元素，就落到了最近的行外元素上（本轮报的就是跳到
   "其他…"）。这条规则对所有下屏页面生效（标签栏、更多页的两列网格、Git 操作条都在同一行，
   测试全绿）。
2. **正文可见区减去渐隐**（`components/ui/focus-scroll.ts` + 问答卡）：`revealOffset` 新增
   `bottomInset`，滚动露白把底部 32dp 渐隐算成不可用区域，选项行整个落在 fade 上沿之上
   （`useFocusScroll({ bottomInset: TAKEOVER_FADE_HEIGHT })`）。可见区仍取滚动容器自己的实测
   高度，所以 R2-05 改完的布局自动生效。
3. **环不再"按一下消失"**（`dual-screen/focus/focus-store.ts`）：`setRect` 里元素拿到矩形时按
   `showing`（光标的意图）重新发布，而不是按上一次的 `visible`。卡片把初始停靠点交给一个还没
   量到矩形的元素时，环在它量到的那一帧就出现，不用再按一次。

**改了的文件**：`focus-geometry.ts`（+test）、`focus-store.ts`（+test）、
`components/ui/focus-scroll.ts`（+test）、`components/question-form-card.tsx`（只改 hook 调用）、
`dual-screen/console/approval/approval-question-focus.test.tsx`。

**测试**：行内 ← →（同行的兄弟优先、行内无可去元素时不动、跨行候选不抢）；渐隐带内的行被滚到
fade 之上、超高行对齐上沿；从 Ⓑ 按 → 仍在 Ⓑ、按 ↑ 回到"其他…"、再按 ↑ 到最后一个选项且环可见；
`setRect` 到达时把环画出来（去掉这一行改动该用例失败，已验证）。

**未证实的部分**：两处真机现象（"从'其他…'按 ↑ 环消失"、"从 Ⓑ 按 → 跳到其他…"）在本会话
无法复现，上面是代码层的两条最可能来源：跨行候选 + 未测量就聚焦。修完后这两种路径都不成立，
但**真机上按 27h/27i 复拍前不能算验证过**。

## 4. 要靠真机截图确认的

- **R2-04**：05（有改动统计胶囊时"设置"块完整可见，或者能滚到且最后一块不被胶囊盖住）、
  10（历史第二条两行都可见或能滚到）、03（最后一行和胶囊之间有间隔，约 8dp）。
  代码层只能保证：内容区的下沿 = 轨道栏上沿，且胶囊顶边比它低 8dp。
  注意 05 里那一格内容变短 40dp 时是**可滚动**的，验收允许"能滚到"，但要真机看滚动条是否
  看得出、最后一块是否被胶囊盖住。
- **R2-05**：16（至少 3 个选项的标题 + 一行说明完整可见；单行输入框下沿 y≈1061px ±3；
  最后一个可见选项下面看得出渐隐）、16c（选第二个选项后只有它展开）。
  代码层能保证 8dp 底线、54dp 行、一行省略、32dp 渐隐；像素位置要截图。
- **R2-06**：27h（按 ↓ 走到第 4 个选项，整行可见、环完整）、27i（在"Ⓑ 关闭"上按 →，环在
  "Ⓐ 下一步"上）。环的绘制位置依赖真机 `measureInWindow` + 滚动落地的一帧，jsdom 量不到。
- 另外值得看一眼：选中选项展开后行变高时，环是否跟着变高、有没有被 fade 裁到。

## 5. 环境备注

worktree 里除根 `node_modules` 外，`packages/*/node_modules` 也用 junction 指向主工作区（否则根
`npm run typecheck` 会因两套依赖类型失败）。这些链接不入库。
