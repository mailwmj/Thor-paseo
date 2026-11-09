必须修改；优先处理双屏状态切换时的唯一提交 owner、被过滤请求不可操作和问答草稿覆盖，再处理恢复、队列和布局及集成测试。（阻断 2，重要 6，建议 1）

## 问题

1. **阻断｜双屏失活时同一请求存在两个 mutation owner，正在提交时可重复响应。** `packages/app/src/dual-screen/console/console-shell.tsx:71` 原文 `<ApprovalTakeoverHost />` 无双屏可用性门控；`packages/app/src/agent-stream/view.tsx:1008` 原文 `readOnly: isThorDualActive`。`packages/app/src/dual-screen/dual-screen-store.ts:15` 写明 suspended window 保留 surface 但隐藏，:19 的 active 则变 false。因此下屏 host/controller 仍挂载，上屏切回可提交 controller；下屏提交尚未完成时，在上屏可再次提交，两个独立 ref 互不知晓，隐藏 host 也仍会处理导航 effects。修复：按同一生命周期管理唯一共享请求 owner 和进行中的提交状态，切换屏幕时转移展示权而不重建并发锁；双屏不可用时停止下屏抢占副作用。增加在请求进行中切换 surface、跨屏点击及失败重试的集成测试。

2. **阻断｜部分待审批请求两屏都不能处理。** `packages/app/src/dual-screen/console/approval/approval-takeover-model.ts:42` 原文 `if (agent?.archivedAt || agent?.background) continue;`，而 `packages/app/src/agent-stream/view.tsx:1008` 将所有上屏待审批卡置只读。后台或已归档 agent 的请求被排除后，上屏依然无法提交；任务卡也没有授权此过滤。修复：对所有可在会话显示的 pending 请求建立下屏 owner，或仅对实际由下屏接管的请求设只读，并明确处理无法导航的 agent；测试这些状态下仍有且仅有一个可提交入口。

3. **重要｜问答草稿有多个写入者，切换时答案安全性不确定。** `packages/app/src/components/question-form-card.tsx:405` 原文 `useEffect(() => { saveQuestionFormDraft(permissionKey, ...` 无 `readOnly` 条件；上下屏各自持有独立 state，共写同一缓存，且上屏不订阅下屏答案。已有测试只分别渲染单实例，没有验证两 root 的挂载与 effect 交错；能否在实际调度下发生旧答案覆盖不确定。请求被别处处理时也没有清理缓存（controller 仅在自身成功时清理）。修复：明确唯一可编辑实例负责保存，或用按请求 key 的共享可订阅草稿，并在请求消失时清理；用真实双实例和切屏重挂载测试。

4. **重要｜上屏用户切换可能被恢复覆盖，原 tab 身份也未用于恢复。** `packages/app/src/dual-screen/console/approval/approval-takeover-model.ts:157` 原文 `else if (baseline.sawExpectedTop)`：导航未被观察到之前，用户选其他标签不会标记 `userMovedTop`，结束时仍执行恢复。:293-296 将 `restoreTop` 的 `tabId` 丢弃，仅按 target 重新打开；对于可存在同一 target 的不同 tab/pane，不保证回到原标签。测试 :287-294 只覆盖先到达目标再切换。修复：记录可区分程序导航与用户选择的导航版本/事件，恢复时按捕获的 tabId 和 pane 定位；覆盖导航尚未落地、连续请求和重复 target 的情况。若原 tab 已关闭，应明确回退行为。

5. **重要｜跨 host 请求 key 冲突和初始队列顺序不可靠。** `packages/app/src/dual-screen/console/approval/approval-takeover-model.ts:35` 按 server 遍历，:44 原文 `permission.key` 作为跨 server 全局 Map key；`packages/app/src/utils/agent-snapshots.ts:58` 该 key 仅由 agentId 和 request id 构成，未含 serverId。两个 host 碰撞会覆盖请求，且同时首次读到多个 host 的请求时顺序按 server 分组而非到达顺序。修复：队列和草稿使用包含 serverId 的复合身份，并使用可证明跨 host 的到达序号；补跨 host 同 key 和交错到达测试。实际部署碰撞概率与初始快照是否含可靠时间信息需进一步确认。

6. **重要｜对 agent 全量 map 订阅不满足流分片避免重算。** `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:59`、`:68` 原文分别选择 `session.agents`、`session.agentDetails` 整张 Map，`:89-104` 任一引用变化都会重新遍历全部请求和构建 items。`useShallow` 只比较 map 引用，不筛掉无关字段变化。修复：仅选择 pending 请求对应 agent 的标题、workspaceId、必要状态和对应 workspace 的名称，保证无关 agent/流更新不改变 selector 结果；增加流分片不重算的测试。具体流更新是否每次替换这些 map 需要运行时 profiling 确认。

7. **重要｜原型布局未落实，触摸目标需验证。** `packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx:26-42` 顶部标题加原卡滚动排列；原型 `prototypes/thor-p2/thor-p2.html:1432` 居中审批框、`:1456` 两列 action，`:1470` 大按钮。原卡在 compact 下 `packages/app/src/agent-stream/permission-request-card.tsx:203-207` 使用纵列。修复：在复用原卡和 provider 动作的前提下给下屏提供原型对应的居中卡和动作布局，保持多 action 可用；按 40dp 命中区和 8dp 间距核对。真实 Thor 屏幕尺寸、滚动、键盘及多选项可用性不确定，需要真机截图和触摸验证。

8. **重要｜关键测试是拆分模拟，缺少生命周期与端到端业务断言。** `packages/app/src/dual-screen/console/approval/approval-takeover-components.test.tsx:154` 使用手工 `readOnly` 和假 controller，`:221` 仅卸载单张表单；`approval-takeover-model.test.ts:238` 只检查 effects 对象，没执行实际导航；`approval-takeover-controller.test.tsx:112` 只测一个 controller 连点。无法证明真实双 root、开关切换、跨屏连点、页面恢复、提醒消失或成功后实际移除。修复：保留现有单元测试，增加真实 host/store 与上下屏组合测试，覆盖以上路径和问题 1–5 的回归；单屏测试也应经过真实双屏开关，而非直接构造卡片。

9. **建议｜新增只读说明与任务的简洁界面要求不一致。** `packages/app/src/agent-stream/permission-request-card.tsx:213-216` 和 `packages/app/src/components/question-form-card.tsx:657` 插入“需要权限”说明；任务要求无说明文字。移除多余提示，保留请求内容的只读展示。原卡迁移保留的硬编码图标尺寸、行高和边框（例如 permission-request-card.tsx:82、:326、:333）属于上游既有样式，不应误报为本次新增；`question-form-card.tsx` 的 `useUnistyles()` 也在基线已存在，但本次复用仍需按项目规范评估消除方式。

## 逐项核对与证据

- 基线：HEAD `d40a4241b5562fe88ece4ed3d64d936fe3165318`，`git merge-base --is-ancestor origin/thor HEAD` 成功；核对开始及结束 `git status --short` 为空。13 个 packages 文件与交接相符。
- 原版复用：`view.tsx` 删除的主体和样式搬至 `permission-request-card.tsx`，mutation 迁至 controller；原 PlanCard/footer 与 provider actions 的 map 得到复用。原版缺 actions 时的 accept/reject fallback 是搬移的既有行为；action 按钮换用 PressHighlight，新增只读分支及错误提示，因此并非纯搬移。原 `QuestionFormCard` 增加缓存、只读与局部函数。单屏当前基本提交路径有组件测试，但缓存与错误提示已改变上游行为，不能声称完全不变。
- 队列：单 host、逐次可观察的更新会保留当前 key，移除后前进；跨 host 和首次快照见问题 5。连续请求保留首个 baseline，但真实导航与提前用户切换见问题 4。
- 提醒条：`console-shell.tsx:48-51` 使用现有 reminders；同源状态随请求消失的实际联动未经集成测试，需补测。上屏只读不共享下屏 controller 的响应/错误状态（`permission-request-card.tsx:102-110` 使用 inert controller），故处理期间的结果反馈是否符合“显示请求和结果”不确定，需要产品确认及真机证据。
- 下屏覆盖 contentArea，标签栏与输入保留，符合原型的区域关系；卡内布局见问题 7。新增 UI 使用 theme/i18n，无新增 useUnistyles；存量硬编码见问题 9。上游 `view.tsx:1000`、`question-form-card.tsx:35` 和 `console-shell.tsx:70` 有 THOR 注释。
- 任务卡列举的测试名称均有对应单元测试，但覆盖的真实装配范围不足，见问题 8。原型指定的 `approval_card_active` 字符串在该 HTML 中未找到；按 `checkApprovalPreemption`（:2948）及其 CSS 核对布局。
- 指定参考报告 `docs/thor/reviews/P2-05-check.md` 在本 worktree 不存在，故以结论、优先级、证据和改法组织报告。

## 检查

- `npm run typecheck` 一次：通过；`npm run lint -- <13 个改动文件>`：0 warning / 0 error。
- 四个改动测试逐文件执行：controller 5/5、model 9/9 在仓库根通过；components 和 console-shell 在根目录因缺 app Vitest 配置分别以 `Unexpected token 'typeof'`、`window.matchMedia is not a function` 加载失败，随后在 `packages/app` 下逐文件重跑，分别 6/6、11/11 通过。日志 `/tmp/thor-checks/p2-12-*.log`。没有运行全量测试、构建、Metro、模拟器或 daemon。未运行会改文件的 format。
- 未做真机验证；需按 SUMMARY 真机清单验证跨屏生命周期、导航、表单、布局、键盘和断连。

## SUMMARY 引用抽查（最后核对）

`thor-results/P2-12/SUMMARY.md:16-20`：controller :49/:79/:89/:111、host :172、view :1001/:1008/:144、card :104/:119、shell :71 共 10 处引用均定位到所述代码；这些局部引用属实，但由此推断始终唯一 owner 的结论受问题 1 限制。:27 草稿单屏等价、:10 恢复原标签、:9 跨 host 到达顺序的笼统结论受问题 3–5 限制。:64、:88 的测试结果与本次 app 配置下结果一致。
