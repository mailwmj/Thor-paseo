# P2-06：下屏输入区

> 作者：总设计师。状态：定稿（2026-11-08）。
> 依据：`docs/thor/design/P2-UX.md`（定稿）第 3 节"输入区"和第 3a 节 D1、D2、D4、D7；`docs/thor/design/P2-reuse-map.md` 第 3.1 节（ComposerEditingSession 只有一个 editor 槽）和第 4.1 节（**这一节就是做法**）；`thor-results/P2-03/SUMMARY.md`（共享编辑会话的接法，以及上屏读 fullscreen 的位置表）；P2-02 的 `useBottomImeInset()` 和 `useBottomSurfaceMetrics()`；P2-01 的 O6。
> 级别：轻量 + Sol 审查（输入目标和异步归属属于高风险逻辑）。只改 JS，公司做；真机验证并入下一批，其中"关下屏后在上屏 composer 里打字"补上 P2-02 遗留的 V8。

## 目标

双屏时，Paseo 原版的 composer 出现在下屏底部（外观和控件与原版一致），输入发给上屏当前标签对应的对象；上屏的会话里不再显示 composer。单屏时，composer 回到上屏，和上游一致。

## 范围

### A. 输入目标跟随上屏当前标签（D4、D2）

- 目标从 layout store 派生：`useVisibleWorkspace()` → `layoutByWorkspace[workspaceKey]` → focused pane → focused tab → target。**不要用** `resolveFocusedChatTarget`（它是"附件加到哪个聊天"的语义，复用地图 4.1）。
- agent 标签 → 这个 agent，复用 `ActiveAgentComposer` 的装配（把它提成可导出的共享内容段）。草稿标签 → `WorkspaceDraftComposer`。
- 文件预览和浏览器标签 → **打开这个标签时绑定的 agent**（D2）：打开时记录当时的目标 agent，存在 tab 的 state 里（`OpenWorkspaceTabInput` 已支持 `state`），不随"最近访问"变化。没有绑定（比如用户手动打开、绑定的 agent 已不存在）时，输入框禁用，占位文字留空。
- 终端标签：这张卡只让输入框禁用；终端输入在 P2-10 做。
- 占位文字：agent 标签和预览标签写"回复 <agent 名>"；新建草稿标签写"新 agent 的第一条指令…"，按钮是"启动"。

### B. 每个 agent 各自的草稿（D1）

用原有的 `buildDraftStoreKey` / `useAgentInputDraft`。A → B → A 切换时，A 的草稿和附件还原；发送是异步的，发送期间切了标签，也只发给提交时捕获的那个 agent，且只发一次。

### C. 只有一个编辑器

- 双屏（P2-02 的 `isDualActive`）时编辑器挂在下屏，上屏的 `AgentPanel` 不渲染 composer；单屏时恢复上屏。同一编辑会话里只有一个 editor（P2-03 已保证注销按 token）。
- 区分"编辑器画在哪块屏"和"这个 agent 能不能输入"：上屏仍保留命令链接（`insertCommand` 插到下屏的编辑器）、attention 和 timeline 的数据加载；只去掉由上屏本地输入造成的底部留白（`agent-panel.tsx` 的 `showsComposer`、`hasActiveComposer`，复用地图 4.1 第 5 段）。
- fullscreen：下屏放大输入框时，不能让上屏会话或标签栏跟着变（P2-03 SUMMARY 列出的上屏读点）。只在上屏的这些读点按"输入实际在哪块屏"限定，不复制草稿和会话。

### D. 键盘和外观

- 下屏键盘高度用 P2-02 的 `useBottomImeInset()` 接进 ComposerDock 和 KeyboardShift 的现有契约（P2-02 卡的 D 节，P2-01 审查"重要 3"）：**不复制 dock 的布局算法**，也不用外层 `paddingBottom` 硬抬。
- 下屏的紧凑判断用 `useBottomSurfaceMetrics()`（538dp），通过 composer 已有的 `isCompactLayout` 或容器宽度入口传入；不改全局断点，不调用 `setLayoutMode`。
- composer 的 active/focus 判断（`composer/index.tsx:1227–1232` 用全局 mobilePanel）改为在下屏按 Thor 自己的可见性判断。停止仍用原来的 `cancelComposerAgent`。
- 外观就是原版 composer，不改样式。上方的改动统计胶囊照原版保留。

### E. 发送反馈（D7）

发送后在改动统计胶囊右侧短暂显示"发送中 → 已送达 ✓"，失败显示"失败，点击重试"（重试复用原有的发送路径）。用原版已有的发送状态，没有就在 composer 的发送回调里取，不新建网络请求。

### 不做

- 模型、思考档位、附件选择器在下屏弹出（P2-07，这张卡里点了可以先不弹）；终端输入（P2-10）；麦克风改系统识别（P2-16）；新建 agent 的下屏标签（P2-08）。

## 步骤

1. 读依据，尤其是复用地图 4.1 整节和 P2-03 SUMMARY 的 fullscreen 读点表。
2. 先写测试：目标派生（agent、草稿、预览绑定、未绑定、终端）；A→B→A 草稿还原；发送期间切标签只发给原目标一次；双屏只挂一个编辑器、单屏回到上屏；上屏命令链接插到下屏编辑器；fullscreen 不影响上屏。
3. 实现 A → E。上游文件只做薄接入，加 `// THOR(bottom-composer): …` 注释；开关关闭时上游路径不变。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。typecheck 报跨包错误先 `npm run build:client`。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-06/SUMMARY.md`：

- [ ] 改了哪些上游文件、各多少行，"开关关闭和单屏时行为不变"的依据（测试名、代码位置）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 真机验证清单（给家里用）：双屏时 composer 在下屏、上屏会话没有 composer 和底部留白；切换上屏标签，占位文字跟着变；A→B→A 草稿还原；在预览标签下发送，消息到了绑定的 agent；键盘弹起时输入框贴着键盘、上屏会话视口不变；用命令关下屏后，composer 回到上屏并能打字（P2-02 的 V8）；发送反馈出现。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。如果只有复制 dock 布局算法或改全局断点才能做到，先停下报告。

## 交付

分支 `p2-06-bottom-composer`，小步提交，push。最后回复不超过 12 行。
