# P2-28 审批不切上屏：在下屏对话里处理

> 作者：总设计师（2026-11-09）。发给家里 DeepSeek（新会话）。基线：`origin/p2-27-bottom-conversation`（`3511ec126`，P2-27 下屏对话，还没合进 `thor`）。
> 设计依据：`docs/thor/design/P2-UX.md` 第 3c 节"审批"那一条；原型 `docs/thor/prototype/v6/index.html`（都在 `origin/main` 上）。P2-27 的说明：该分支上的 `thor-results/P2-27/SUMMARY.md`。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。不问用户。绝不重启 daemon。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；不对 unistyles 的 `StyleSheet` 常量做展开或读取；开关关闭行为与上游一致。UI 不加解释性文字。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/p2-27-bottom-conversation` 新建 `p2-28-approval-bottom`，在仓库内的 worktree `.thor-tmp/p2-28` 里做（纯 JS，不编包、不上真机；主工作区和真机正被 `gate-b-fix` 占用，不要动）。

【现状】P2-12 的审批接管在 `packages/app/src/dual-screen/console/approval/`：请求到达时上屏切到请求方，下屏显示审批卡，处理完上屏切回原标签。相关的有导航和恢复（`approval-takeover-navigation.ts`）、到达顺序（`approval-arrival-order.ts`）、选择器、model、controller、host、卡片，唯一提交 owner（`permission-request-controller`），只读身份（`use-bottom-owns-request.ts`、`approval-card-boundary.tsx`），以及弹层抢占（`overlays/approval-preemption.tsx`）。

【要做的】

1. **请求到达**：先关掉下屏的弹层（保留现有的抢占），然后下屏打开请求方 agent 的对话页（用 P2-27 的对话页状态，记住进入前的标签和对话页），并在对话页里显示审批卡。**上屏不切换，不改上屏的标签和滚动位置。**
2. **审批卡的位置**：放在对话页消息列表的末尾、输入区上方，复用现有的审批卡组件和唯一提交 owner。有多个请求时卡上显示"1/2"这样的序号，按到达顺序处理（沿用 `approval-arrival-order`）。
3. **处理完**：提交或拒绝之后，如果还有下一个请求，就切到下一个请求方的对话页；没有了就回到进入前的下屏页面（标签，或者原来打开着的对话页）。
4. **上屏开着同一个 agent**：上屏那张原版审批卡保持只读，提交只能在下屏（沿用现有的只读身份发布规则：下屏卡挂载之后才发布）。
5. **删除**：上屏的导航、恢复基线、等待上屏 ready、用户导航 revision 这些逻辑全部删掉，连同只为它们存在的测试。保留并继续通过的是：唯一提交 owner、只读身份、弹层抢占、到达顺序。删之前先列出要删的函数和文件，在 SUMMARY 里写清楚删了什么、为什么不再需要。
6. **测试**（覆盖业务意图）：
   - 请求到达后，上屏的活动标签和工作区都不变；
   - 下屏打开的是请求方的对话页，审批卡在页内；
   - 下屏原来开着弹层时，会先关掉弹层；
   - 两个请求时显示"1/2"，处理完第一个自动切到第二个，处理完全部回到进入前的页面（标签和对话页两种情况都要测）；
   - 上屏开着同一个 agent 时，上屏的卡只读，只有下屏能提交；
   - 开关关闭时，行为和上游一致。

【不做】编包和真机验证（之后单独开卡，和 P2-27 一起上真机）。

【交付】`thor-results/P2-28/SUMMARY.md`：删了什么、改了什么、每个测试文件和结果、typecheck 和 lint 的结果、有疑问的地方。提交并 push `p2-28-approval-bottom`。最后回复不超过 10 行。
