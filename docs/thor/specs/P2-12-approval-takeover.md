# P2-12：审批抢占下屏

> 作者：总设计师。状态：定稿（2026-11-09），可在 P2-06 合并前开工（不依赖 composer）。
> 依据：`docs/thor/design/P2-UX.md`（定稿）第 3 节"审批"和第 3a 节第 8 条；原型 v6.3 的 `approval_card_active`（只作布局依据）；`docs/thor/design/P2-reuse-map.md` 第 4.5 节（**这一节就是做法**）和第 2.2 节最后一段；P2-20 的控制台外壳和提醒条。
> 级别：轻量 + 核对（一次响应、mutation 归属属于高风险逻辑）。只改 JS，公司做；真机验证并入下一批。

## 目标

有待处理的审批时，下屏被审批卡抢占：显示"项目 · agent"、请求内容和原版的操作按钮；上屏切到对应 agent 的会话。处理完后，下屏回到抢占前的标签，上屏回到抢占前的标签。

## 范围

### A. 数据

- 请求从 session store 的 `pendingPermissions` 读（`agent-panel.tsx:1408` 的同一来源），只选需要的字段（`useShallow`），不从上屏卡片的 ref 搬运。
- 有多条待处理请求时：当前这条没处理完，不会被后来的请求顶掉；处理完后显示下一条（按到达顺序）。每条用请求 key 标识。

### B. 卡片和响应

- **直接复用** `PermissionRequestCard`（`agent-stream/view.tsx`）、`QuestionFormCard`（`components/question-form-card.tsx`）和 Plan 的允许或拒绝 footer（`agent-stream/view.tsx:1646–1687`）。不新做卡片，不硬编码 allow/deny：provider 给几个 action 就显示几个。
- **同一个请求只有一份可提交的实例**：双屏时，这张卡在下屏可操作；上屏会话里对应的卡只读（显示请求和结果，不能提交）。单屏时一切照原版。实现方式按复用地图 4.5：把 mutation 和 `isResponding`、`respondingActionId` 留在唯一的 owner 里，不要两边各挂一份 `useMutation`。
- 响应失败时显示原版的错误和重试；成功后卡片消失。
- QuestionFormCard 的本地答案（`question-form-card.tsx:370–374`）在抢占容器切换时不能丢：按请求 key 保留这张卡，或者先保存答案。

### C. 抢占和恢复

- 有请求时，下屏切到审批卡（盖住当前标签，输入区按设计保持原样或收起，以原型为准）；用 `navigateToAgent` 让上屏切到对应会话。
- 处理完（成功、或请求被别处处理掉）后，下屏恢复抢占前的标签，上屏恢复抢占前的标签（3a 第 8 条）。如果期间用户自己切过，尊重用户的选择，不强行恢复。
- 首页提醒条里的这条审批，处理后随状态消失（P2-20 已经从同一份状态读）。

### 不做

- 手柄 A 允许、B 拒绝、十字键在卡内移动（P2-13，这张卡只保证卡片能用触摸操作）。

## 步骤

1. 读依据，尤其是复用地图 4.5 整节；看 `PermissionRequestCard`、`QuestionFormCard` 的 props 和 mutation 在哪里。
2. 先写测试：只有一份可提交实例（双屏时上屏的卡是只读）；同一请求连点两次只响应一次；多条请求按顺序、当前这条不被顶掉；处理后恢复抢占前的标签；用户中途自己切过就不恢复；问答表单切换后答案还在；单屏行为不变。
3. 实现 A → C。上游文件只做薄接入，加 `// THOR(approval-takeover): …` 注释。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-12/SUMMARY.md`：

- [ ] mutation 的唯一 owner 在哪里，上屏的卡怎样变成只读（文件:行号）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 上游文件改动和"单屏行为不变"的依据。
- [ ] 真机验证清单：agent 请求权限时下屏被抢占、上屏切到该会话；点允许后 agent 继续、下屏和上屏回到原来的标签；拒绝同理；多选项和问答表单都能用；连点不会重复提交。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。如果做不到"只有一份可提交实例"而不复制卡片，先停下报告。

## 交付

分支 `p2-12-approval-takeover`，小步提交，push。最后回复不超过 8 行。
