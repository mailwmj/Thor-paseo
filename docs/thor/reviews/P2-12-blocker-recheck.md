必须修改：共享 owner 在请求消失时没有失效旧引用，且程序导航的中间状态仍会误记为用户切走；原两项测试通过，但未覆盖这些边界。

## 核对基线与方法

- 分支 `p2-12-approval-takeover`，开始及核对结束前确认 HEAD 为 `b6bef5529c71663a1f5c8be5a2b3e35d082dbfb9`；审查范围 `git diff d40a4241b..b6bef5529 -- packages`。开始时工作树干净。
- 已列出 `docs/`，阅读任务规格、`dual-screen-store.ts`、相关路由与测试文档；当前树没有 `docs/thor/reviews/P2-12-check.md`，用 `git show origin/main:docs/thor/reviews/P2-12-check.md` 阅读原问题，重点核对第 1、2 条。
- 先从代码与直接调用链形成以下判断，再阅读实现者 SUMMARY。所有新报告、复现脚本与日志只写 `/tmp/thor-checks/`。未修改仓库文件、提交或 push；未编译 Gradle/APK，未启动 Metro、模拟器或 daemon，未跑全量测试。
- 依赖实际由仓库根 `node_modules` 提供：在 `packages/app` 执行 `require.resolve('@react-navigation/core/package.json')` 指向根目录，已核对其 `src/useFocusEvents.tsx`、`src/useIsFocused.tsx` 和 `src/NavigationProvider.tsx`，没有下载或更换依赖。

## 发现

### 1. 阻断｜删除 Map 条目没有撤销旧 owner，重新出现的相同请求还能取得第二把锁

**位置与原文：**

- `packages/app/src/agent-stream/permission-request-controller.ts:42`：`owners.delete(permissionIdentity(serverId, key));`
- 同文件 `:70`：`const owner = getOwner(identity);`；`:84`：`if (owner.state.isResponding) return;`。
- 同文件 `:101`：失败回调直接 `update(owner, { isResponding: false, ... })`；`:137–145`：pending key 消失时只调用 `clearPermissionResponse` 和清草稿。

`submit` 闭包持有旧 owner，删除 Map 不会给该对象标记 resolved/disposed，也不会检查当前请求是否仍 pending、自己是否仍是当前 owner。结果：

1. 请求被别处处理并从 session 删除后，仍挂着的旧卡/已保留的回调在旧 owner 空闲或失败后可以继续发送。同一轮状态更新中 UI 尚未卸载的窗口没有提交侧校验；不是只有测试直接调用导出删除函数才会发生。
2. 一个合法发送尚未结束，pending key 被目录更新移除、随后重新发布同一个 key，重挂载卡会 `getOwner` 创建新对象。新对象 `isResponding=false`，于是同一 `serverId + key` 有两次发送同时在途。实际目录来源 `runtime/directory-sync/internal/agent-store.ts:159` 全量替换 pending，`:182–185` 会在目录移除时删除 key；不能把一次本地列表缺席无条件当作旧异步调用已经结束。
3. 失败会释放旧对象上的锁；`submit` 没有屏幕归属检查。正常已提交的 UI 会隐藏非当前屏的按钮，但不能因此断言已排队/已保留的旧回调只能从当前可提交屏重试。

**验证：** `/tmp/thor-checks/p2-12-owner-navigation-repro.test.tsx` 使用真实 hook、真实 session store 订阅和未结束的客户端 Promise。删除 pending 后调用旧回调实际发送 **1 次**（预期 0）；另一个独立场景先在 pending 时合法发送，再删 key、重新发布并重挂载，得到 **2 次在途发送**（预期保持 1）。日志 `/tmp/thor-checks/p2-12-rc-owner-navigation-repro.log`。测试保持 Probe 挂载以模拟题目指定的旧引用；它不声称已经测得真机点击事件跨卸载的发生率。

**具体改法：** owner 显式记录请求是否仍有效，并在清理时先撤销提交资格、通知订阅者；提交前和真正发 RPC 的异步边界都验证当前 pending 身份及 owner 有效性。未结束的调用必须继续占用同一身份的锁，不能删 Map 后让重挂载取得一把新锁；调用结束后再按 pending 状态清理。旧调用的 catch 不得重新激活已失效请求。沿用现有 active/selection 数据，在提交入口核对调用屏当前的提交资格，不能只靠已渲染的按钮。补请求消失后的旧引用、在途消失/重现及失败后跨屏旧回调的回归断言。

### 2. 重要｜程序导航的中间状态会永久置 userMovedTop，审批结束不恢复

**位置与原文：**

- `packages/app/src/dual-screen/console/approval/approval-takeover-model.ts:229–231`：`else if (baseline.sawExpectedTop || !isOnBaselineTop(input, baseline)) baseline.userMovedTop = true;`
- 同文件 `:169`：`if (!baseline.userMovedTop && baseline.topSelection)` 才恢复。
- `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:72` 只传 `topSelection: visibleWorkspace.selection`，没有传 `visibleWorkspace.ready`。

**实际导航链：** `utils/navigate-to-agent/index.ts:8–20` → `utils/navigate-to-agent/resolve.ts:28–43` → `stores/navigation-active-workspace-store/navigation.ts:83–107`。它不是原子地把下屏观察到的 selection 和目标 tab 一起换掉：

- workspace 已知且可用时先同步打开/reveal 目标 tab，再请求路由跳转；在同 workspace 的正常暖路径中，未发现 helper 主动选择第三个 tab。
- `navigation.ts:92–100` 的原文 `const shouldDeferOpen = !resolvedWorkspaceId || !deps.isWorkspaceLayoutHydrated();` 会延迟开目标 tab。新 workspace 路由可先发布 selection，而目标 tab 仍为空或仍是旧 tab。`screens/workspace/workspace-screen.tsx:1353–1367` 在未 ready 时照样 publish selection；延迟请求要等 `stores/workspace-layout-store.ts:2457–2466` 的 workspace/layout 就绪才执行。下屏忽略 ready，将“目标 workspace 已到、目标 agent tab 未到”判断为用户切走。
- agent 无 workspace 时，`resolve.ts:33–36` 明确先走 host agent 解析路由；`app/h/[serverId]/agent/[agentId].tsx:145–160` 可等待 host/lookup。旧 workspace 失焦后不再 publish，新 workspace 尚未出现，`dual-screen/shared/visible-workspace.ts:33–37` 会发布空 selection。这个空值也同时不属于目标和基线。
- React Navigation 的 focus/blur 是独立通知（根 `node_modules/@react-navigation/core/src/useFocusEvents.tsx:70–71`）；这里没有跨路由、跨 root 的事务保证。普通已就绪的跨 workspace 跳转会不会把 cleanup 的空快照实际渲染给下屏，**不确定**，不能以静态代码声称每次必现。

**结果：** `userNavigationRevision` 没变也会置 `userMovedTop=true`；后续落到正确 agent 只设置 `sawExpectedTop`，不会清除该标记，最后不恢复。临时复现分别输入程序导航空快照和目标 workspace 的空 tab 快照，二者都将 `userMovedTop` 置 true；随后到目标并清队列，`restoreTop` 缺失。这证明模型误判；临时脚本没有执行真实 Router，不把它冒称为路由端到端证据。

**具体改法：** 程序导航未落地前，用已有 `userNavigationRevision` 记录的真实用户动作决定是否放弃恢复；把 ready/导航完成语义带入模型，不能根据 `null`、未 ready、延迟开 tab 的快照推断用户动作。用户可切换的入口继续汇入已有 `recordUserNavigation`，并保留落地后的用户选择保护。补“程序导航 → 空 selection/目标 workspace 旧 tab → 目标 agent → 请求消失”仍恢复的测试，同时保留提前用户切换不恢复的测试。

### 3. 建议｜按一致快照，原无人可处理问题已修复；严格逐帧的唯一入口仍需真机证据

**位置与原文：**

- `packages/app/src/agent-stream/pending-permission-cards.tsx:26`：`readOnly={active && identity === permissionIdentity(serverId, permission.key)}`。
- `packages/app/src/dual-screen/console/approval/approval-takeover-host.tsx:91–113` 在 `useEffect` 发布 identity；`:124–129` 在 `!active`、没有 currentItem 或 identity 不匹配时返回 null。
- `packages/app/src/dual-screen/dual-screen-store.ts:19`：`return state.surfaceVisible && state.displayOn && state.foreground;`，`:15–16` 明确 suspended 保留 surface 但隐藏。

| 一致快照状态                                     | 上屏对应请求                       | 下屏                                  | 判断                          |
| ------------------------------------------------ | ---------------------------------- | ------------------------------------- | ----------------------------- |
| active，identity 为当前请求                      | 只读                               | 当前请求可提交（在途时禁用）          | 归属正确                      |
| active，identity 为空，host 刚挂载               | 可提交                             | identity guard 阻止显示卡             | 不会因双屏开关一概锁上屏      |
| active，队列中非当前请求 / 其他 host 的请求      | 可提交                             | 只有当前请求                          | 无原先全量只读问题            |
| background / archived，被 selector 排除          | 可提交                             | 不接管                                | 过滤不再令两屏都不能处理      |
| suspended / 关下屏 / app 后台，identity 尚未清掉 | `active=false`，可提交资格回到上屏 | `!active` 返回 null；后台实际不可交互 | stale identity 不会单独锁上屏 |

跨 host 的身份使用 `JSON.stringify([serverId,key])`，生产调用上下屏都传同一个 serverId，不再互相覆盖。队列未显示的请求保留会话里的提交能力；这不表示未打开的会话已有一个物理可见的按钮。

**不确定：** identity 发布、上屏 render、下屏 render 不是同一 root 的原子提交。例如当前请求突然变 background/archived 时，`currentItem` 先不存在，而 identity 要到 effect 才更新，存在逻辑上暂时“下屏不显示、上屏仍只读”的快照。初次交接也不能从代码证明两个 root 没有先后提交窗口。不能声称“任何时刻恰好一个物理入口”已获证；目前未发现由这些条件造成的持续无人可处理状态。正确的共享 owner 应兜住交接期间的重复事件，见阻断 1。

**具体后续：** 在真机记录每次上下屏卡提交/卸载、active、identity、pending 身份和 RPC 发送数；覆盖 active→suspended→active、displayOn、foreground、真正关闭/重建下屏、当前 agent 变 background/archived。若存在可触摸的交接空窗，再收敛 identity claim 与展示提交的时序；不要仅因 effect 最终会收敛就宣称逐帧通过。按边界在其他机器构建/安装已有包，本机不运行 APK 构建。

## 四项核对结果

1. **唯一提交 owner：部分通过，必须修改。** 两条生产路径都汇入同一模块 Map：上屏 `PendingPermissionCards` → `PermissionRequestCard` → `OwnedPermissionRequestCard`（`:131`）；下屏 `CurrentApproval`（`approval-takeover-host.tsx:153`）→ 同一 hook，再把 controller 传给复用卡。相关文件没有第二个 `useMutation`。`contexts/session-context.tsx:799` 的 `_respondToPermission` 是未调用、未导出的既有回调，不是两屏卡片的另一条路径。pending 身份持续存在时，单一 JS runtime 内同步设锁，active/suspended/foreground 变化不会重置 owner；成功保持锁、失败统一释放，正常 UI 的重试归属正确。删除和旧引用见阻断 1。
2. **无人可处理：原第 2 个阻断已修复。** background/archived、其他 host 和非当前请求不会因 active 被全量只读。刚挂载 identity 为空、suspended identity 未清的两种指定快照均正确。逐帧跨 root 保证仍不确定，见建议 3。
3. **导航恢复：仍需修改。** 已追到真实 helper、延迟开 tab、解析路由和 visibleWorkspace 发布；导航中间状态确实是代码支持的路径。误判规则确定有问题；普通暖跨 workspace 的中间空快照是否被真实设备观察到需真机证据，见重要 2。
4. **定向测试：两项均通过，但不能拦住以上回归。** 详情如下。

## 实际执行的测试及覆盖限制

严格在 `packages/app` 逐个执行：

```bash
npx vitest run src/dual-screen/console/approval/approval-takeover-integration.test.tsx --bail=1 > /tmp/thor-checks/p2-12-rc-integration.log 2>&1
npx vitest run src/dual-screen/console/approval/approval-takeover-controller.test.tsx --bail=1 > /tmp/thor-checks/p2-12-rc-controller.log 2>&1
```

- integration：**7/7 通过**，exit 0；controller：**6/6 通过**，exit 0。均已读取完整结果；仅见依赖弃用警告。
- integration `:137–194` 能拦住“pending 始终存在时，下屏提交→suspended→上屏再次点击”的重复发送，以及失败在两屏显示、恢复 active 后下屏重试的回归。`:196–204` 断言 background 上屏仍可提交；`:206–264` 断言两个 host 相同 key 不覆盖，分别只发一次。这些是有效覆盖。
- controller `:139–170` 能拦住屏幕重挂载丢失锁；但 `:72` 使用默认空 serverId，未安装对应 session pending；`:101` 只在 teardown 清 owner。没有在卡仍挂着、Promise 未结束时触发真实删除/重现的断言，故阻断 1 不会让现有测试失败。
- integration `:41–45` 把两个真实导航 helper mock 掉；`:353–359` 的恢复场景仅在固定 workspace 直接 open/focus tab；`:395–426` 手工增加 user revision。没有真实跨 workspace 路由、ready:false 或解析页快照，因此重要 2 不会让现有测试失败。
- toggle `:82–97` 只改 surfaceVisible，始终 `surfaceMounted=true / displayOn=true / foreground=true`；不等于已验证真实下屏销毁、displayOff 或前后台生命周期。也没有断言 archived 与被过滤状态转换时的每次提交时序。
- 额外仅在 `/tmp` 写一个针对性反例，复用 app Vitest 配置、真实 hook/store/model，未改仓库测试：

```bash
npx vitest run --config /tmp/thor-checks/p2-12-owner-navigation-repro.config.mts /tmp/thor-checks/p2-12-owner-navigation-repro.test.tsx --bail=1 > /tmp/thor-checks/p2-12-rc-owner-navigation-repro.log 2>&1
```

该契约断言 **1/1 失败（预期的红例，exit 1）**，观测为 `sendsFromRemovedOwner=1`、`concurrentSendsForSameIdentity=2`、`userMovedWithoutUserEvent=true`、`restoredAfterProgrammaticGap=false`、`userMovedOnDeferredDestination=true`。没有把既有测试的通过解释为这些未覆盖边界也通过。未运行 typecheck/lint/format，本次没有仓库代码改动。

## SUMMARY 最后核对

在上述代码判断、两项既有测试和临时反例全部完成、报告主体写好后，最后阅读了 `thor-results/P2-12/SUMMARY.md`：

- `:8`、`:19`、`:31–32` 的共享 Map/同步锁引用属实；“切换屏幕不重建锁”在 pending 持续存在时成立。“第 1 条完成”仍需补阻断 1 的失效与在途清理，不能从同一模块 Map 推导所有生命周期都安全。
- `:9`、`:20`、`:75` 的过滤请求保留上屏能力与代码相符；严格“同一时刻只有一个入口”仍应限定到已收敛的展示状态，跨 root 的可交互交接时序见建议 3。
- `:11`、`:22` 的 tabId/paneId 恢复实现属实，但导航中间态的误判会阻止执行恢复；第 4 条不能据此认定全部完成，改法见重要 2。
- `:26` 所称 integration“覆盖 1–6 回归”范围过宽：确实用了两个 React root 与真实 store，但导航被替换，删除旧 owner 和 pending 重现未覆盖。`:57`、`:59` 的 6/7 个测试数量与本次实际结果一致；其余 48 个测试与 typecheck/lint/format 本次没有复跑，不作独立通过背书。
- `:78`、`:80–93` 如实保留了真机未执行的限制。清单还应纳入“pending 在途消失后重现”和“冷 host/延迟目标 tab 的自动恢复”，并保留发送次数、identity、ready、userNavigationRevision 的证据。

最终结论不变：原始第 2 个阻断已解除；原始第 1 个问题的正常双屏切换路径已改善，但请求失效边界仍破坏唯一 owner，不能合并当前修复。
