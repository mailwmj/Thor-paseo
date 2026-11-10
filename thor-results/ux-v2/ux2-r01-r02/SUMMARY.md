# UX-v2 批次 5：R-01 输入区静止时收成一行 + R-02 更多子页不显示输入区

分支 `ux2-r01-r02`，基线 `origin/ux-v2`（`0c64165c0`，与 `thor` 相同）。两个提交：

| 卡片 | 提交        |
| ---- | ----------- |
| R-01 | `ead746536` |
| R-02 | `ae04c0f8e` |

没有编包、没有碰设备、没有动 daemon 或 daemon 配置、没有跑 onboarding。所有"要看真机"的验收项
见第 3 节，**都没有在真机上跑过**。

## 0. 检查与证据

- `npm run typecheck`（仓库根，全部 workspace）：R-01 单独跑一次通过；R-02 由 pre-commit 再跑一次通过。
- `npx oxlint` / `npx oxfmt --check`（本次改动的 7 + 4 个文件）：0 warnings / 0 errors，格式正确。
- `git diff --check origin/ux-v2`：干净。
- 跑过的测试（`--project=unit`，全部通过）：
  - `src/dual-screen` + `src/composer` + `src/panels`：117 文件 / 939 条（R-01 之后）。
  - `src/dual-screen/composer`（R-02 之后）：13 文件 / 75 条。
  - 逐条：`src/composer/input/single-line.test.ts`（新）、`src/composer/input/presentation.test.tsx`、
    `src/dual-screen/composer/bottom-composer.test.tsx`、`assembly.test.tsx`、`approval-assembly.test.tsx`。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright chromium），包括 `composer/input/text-input.web.browser.test.tsx`。

## 1. R-01 输入区静止时收成一行

**做了什么**

- 复用"卡片在场时单行"的那一套形态，没有第二套：`singleLine` 仍是那一个开关，输入框、框内发送圆、
  没有工具行和附件槽的实现一行没改，只多了一个决定它何时为真的输入。
- 新的纯函数 `composer/input/single-line.ts`：`resolveOneLineDock({ forced, collapseWhenIdle,
inputFocused, hasText, attachmentCount })`。卡片在场（`forced`）恒为单行；否则 `collapseWhenIdle`
  且**未聚焦、无文字、无附件**时为单行。
- `composer/index.tsx` 在 `ComposerContentImpl` 里算一次 `oneLineDock`，用它替换原来直接用
  `singleLine` 的三处（输入区底部留白的 `inputAreaSingleLine`、传给 `MessageInput` 的开关）。
  聚焦状态用现成的 `isMessageInputFocused`（`onFocusChange` 来的），文字用现成的 `hasText`，
  附件用 `selectedAttachments.length`——不新增订阅、不新增状态。
- 点输入框聚焦（原生 TextInput 自己处理）和按 X（`bottomSurfaceFocus` → `inputRef.focus()`）走同一
  条 focus 路径，因此两者都会展开；有文字或附件时一直保持展开，删空且失焦后回到单行。没有动画。
- 单行高度按卡改成 56dp（`composer/input/input.tsx` 的 `singleLineWrapper`，原 52）。两条触发条件
  共用这一个形态，所以卡片在场时也变成 56，见偏离说明 2。
- 传递链：`bottom-composer.tsx` 的 `AgentComposer` 传 `collapseWhenIdle` →
  `panels/agent-panel.tsx` 的 `ActiveAgentComposer` 透传 → `composer/index.tsx`。只有一个上游文件
  新增一个布尔参数，带 `// THOR(ux-v2 R-01)` 注释。

**改了的文件**

- `packages/app/src/composer/input/single-line.ts`、`single-line.test.ts`（新）
- `packages/app/src/composer/index.tsx`、`composer/input/input.tsx`
- `packages/app/src/panels/agent-panel.tsx`
- `packages/app/src/dual-screen/composer/bottom-composer.tsx`、`bottom-composer.test.tsx`

**测试**

- `single-line.test.ts`：静止单行；聚焦、有字、有附件分别展开；`collapseWhenIdle=false` 保持完整形态；
  卡片在场时有字有附件有焦点仍是单行。
- `bottom-composer.test.tsx`：下屏 agent dock 把 `collapseWhenIdle` 交给编辑器；终端目标仍走自己
  的单行编辑器，不叠加聊天输入框的形态。
- `assembly.test.tsx` / `approval-assembly.test.tsx`：这两条真 composer 的用例原来在挂载后直接断言
  工具行（"+"、模型胶囊），现在先聚焦编辑器再断言——单行静止时工具行本就不在，这是卡片的预期行为，
  不是把断言放宽。

**偏离说明**

1. **只作用于 agent dock**（和卡片在场的单行完全同一范围）。草稿 dock、无收件人 dock、终端 editor
   不变：终端 editor 本来就是一行（R1-12）；无收件人 dock 是只读的，点它也不会聚焦，塌成一行后
   没有展开的路径；草稿 dock 的工具行承载 provider/模型/思考档位，首条消息前必须能看见。卡里没有
   点名这三种状态，这条留给验收时裁决。
2. **单行高度 52 → 56dp**，两种触发共用。卡要求 56dp（验收 129px，56 × 2.30625 = 129.15px），而
   任务要求只有一套单行形态，所以改的是那一个共享样式，卡片在场时的下屏 dock 也从 52 变 56。这是
   对已验收的"卡片在场时单行"的一处可见变化，需要真机复核一次（上下各多 2dp）。
3. 上游 `input.tsx` / `index.tsx` / `agent-panel.tsx` 的改动都只有一个布尔参数和它的用法，都带
   `// THOR(...)` 注释，只在双屏下屏生效：`collapseWhenIdle` 只有 `BottomComposerScreen` 传，上屏和
   桌面的 `ActiveAgentComposer` / `Composer` 不传（默认 false）。
4. 没有为 56dp 新增 `THOR_BOTTOM` 常量：规范不允许上游对 `@/dual-screen` 新增静态 import，上游这里
   是字面量 + 注释，和 F-02/F-03、R2 紧凑操作条的写法一致。

## 2. R-02 更多子页不显示输入区

**做了什么**

- `bottom-composer.tsx` 新增 `subpageHidesDock(subpage)`，五个子页就是 `more-tab.tsx` 自己画的页面：
  `files`、`git`、`hosts`、`history`、`schedules`（计划）。`search`、`settings` 是上屏的页面，不算。
- 命中这五页时**整块 dock 不渲染**（`composerFocus` 整个不挂载），输入区和轨道栏一起走；内容区
  直接铺到屏幕底，dock 仍保留 8dp 的底部留白（`THOR_BOTTOM.dockBottomSpacing`），Git 页操作条因此
  距屏幕底 8dp。
- X：dock 不在时没人注册 `bottomSurfaceFocus`，所以这期间由 `BottomComposerScreen` 占住这个槽位，
  X（`key-table.ts` 的 `focus-input`，现有优先级，没有新订阅）只是把 `dockRevealed` 置真。dock 挂载后
  编辑器自己的注册顶替它，父组件的 effect 在子 effect 之后跑，于是 X 之后键盘弹起、光标在输入框里。
- B：`key-table.ts` 的 `backIntent` 在键盘弹起时给 `dismiss-keyboard`，键盘收起后 IME 归零，dock 跟着
  隐藏、页面不动；再按 B 才关子页。判断用"这次展开后见过键盘弹起"（一个 ref），避免动画期间把刚
  展开的 dock 立刻收掉。
- 离开子页（`moreSubpage` 变 null 或换页）重置展开状态，恢复原来的 dock。上屏、单屏布局不受影响
  （改动只在 `dual-screen/composer/bottom-composer.tsx`）。
- R1-11（Git 页不显示轨道栏）保留：X 把 dock 叫回来时，Git 页仍然没有轨道栏。

**改了的文件**

- `packages/app/src/dual-screen/composer/bottom-composer.tsx`、`bottom-composer.test.tsx`
- `packages/app/src/dual-screen/composer/assembly.test.tsx`、`approval-assembly.test.tsx`（见 R-01 那节）

**测试**

- 新用例：`files` 页不渲染编辑器、不渲染轨道栏，`ConsoleShell` 不重挂载；`bottomSurfaceFocus.focus()`
  之后编辑器回来；键盘弹起（IME 261.5）后收起（IME 0）编辑器再次消失；离开子页恢复。
- 新用例：`subpageHidesDock` 只认那五页，`null` / `search` / `settings` 为假。
- 改写 R1-11 的用例：Git 页现在整块 dock 都不在，X 叫回来后仍无轨道栏；换到 `files` 页 X 叫回来后
  轨道栏在——两条卡同时成立。

**偏离说明**

1. 没有给"叫回 dock"另开一个状态仓库或按键订阅：用的就是 `bottomSurfaceFocus`（X 本来就走它）和
   现有的 `moreSubpage` 订阅，符合"X/B 走 key-table 现有优先级"。
2. 键盘从未弹起时（例如没有软键盘）按 X，dock 会一直留着，直到按 B 关子页或换页；卡里没有这个
   状态，按"展开后见过键盘才自动收起"处理，避免展开即消失。
3. 卡片在场时的单行逻辑不受影响：卡片出现会把下屏切到对话页，不是这五个子页。

## 3. 要靠真机截图确认的

- R-01：输入框外框高 ≈129px（56dp）、只有一行占位文字、尾部圆 36dp 且位置不变；点框或按 X 后工具行
  出现、无动画；有文字/附件时保持展开，删空失焦后回单行；卡片在场时的高度也从 52 变 56（见偏离 2）。
- R-01：agent 运行中时单行里的停止圆仍可点。
- R-02：文件、Git、主机、历史、计划五页底部没有输入框，内容铺到屏幕底；Git 页操作条距屏幕底 8dp；
  X 后 dock 从底部出现且键盘弹起；B 收键盘后 dock 消失、子页仍在；返回入口列表后 dock 恢复。
- R-02：叫回 dock 后按 B 两次的行为（先收键盘，再关子页）是否与设计师的预期一致。

## 4. 环境备注

worktree `.thor-tmp/ux2-r01-r02` 的 `node_modules`（根 + 各 workspace）是指向主工作区的 junction，
不入库。主工作区当前分支 `r2-03-fix` 有未提交改动，本次没有碰。
