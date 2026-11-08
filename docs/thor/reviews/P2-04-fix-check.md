# P2-04 修复核对

## 结论：还需修改，不能合并

PR 手动打开和插件导航直接绕过新守卫；后台 PR 自动添加也绕过守卫并写 tab。SUMMARY 对收口和测试的表述不实。全仓 format:check 失败。应补齐真实入口的双屏行为和回归测试、修正报告，并确认格式门禁。真机未验证。

## 基线及合并

HEAD c75afb6d3，merge-base --is-ancestor d24b2c956 HEAD 成功，工作区干净。合并引入 P2-20 下屏 console、provider、共享 segmented control 和文案；未见冲突标记。仅静态抽查，未实测合并后的下屏行为。git diff --check 发现 thor-results/P2-04/checks/test-output.txt 末尾多余空行。

## 入口全仓核对

- workspace-screen.tsx:1423、2507、2683、2696、3868 经 toggle/open 守卫；agent-stream/view.tsx:450 经 open 守卫；open-supporting-view.ts:42 的 Changes 经 open 守卫；terminal-panel.tsx:92 和 mobile-panels/explorer-open-gesture.tsx:46 经 show 守卫。
- explorer-sidebar.ts:34、52、79 分别守卫 open、show、toggle；hide:69 未守卫，直接调用会写关闭状态，但全仓无外部调用（toggle 被守卫）。单屏守卫返回 false，原函数逻辑不变。
- open-supporting-view.ts:74 手动 PR 直接调用 store.ensureExplorerSidebar，随后 openTab、revealWorkspaceTab；原生路径绕过守卫，可能改变 Explorer 和 tab 状态。plugins/navigation.ts:18 直接调用 store.showExplorerSidebar，能打开 Explorer。workspace-layout-store.ts:1304 是 store 内部 show 对 ensure 的调用，受直接调用者影响。
- pull-request/discovery.ts 调用 autoOpenWorkspacePullRequest，open-supporting-view.ts:94 起直接调用 store.autoOpenPullRequestTab，绕过守卫并写 tab；是否触发由 discovery 的 active 条件决定，不能称它必然打开 Explorer，但零写入的声明错误。
- dual-top-clean.ts:41-51 在 flag 关闭时先返回 false，条件 require 不执行；hook 的条件 require 同样在关闭时不执行。测试覆盖 override，不等于真实 store 链路。

## 测试与 SUMMARY

新增守卫测试 dual-top-clean.test.ts:424 调用三个真实 helper，但通过 \_\_setThorDualActiveForTest(true) 强制状态；若删除对应守卫，其断言可捕捉回归。没有覆盖 PR、插件和后台路径，也没有验证真实双屏 store 到 getter 的接线。:499 的所谓接线测试同样使用 override 和 helper，未渲染上游组件。

SUMMARY 已如实描述标准宽屏分支和隐藏 ScreenHeader，但仍错误声称 Changes/PR 和后台发现均汇入 explorer-sidebar、双屏零写入。抽查引用：workspace-screen.tsx:3604、3755 对应 focus 传参区域；split-container.tsx:211、242、820 与 workspace-desktop-tabs-row.tsx:1425 对应所描述分支；agent-stream/view.tsx:450 是入口；open-supporting-view.ts:74 却绕过守卫。SUMMARY 的 dual-top-clean.ts:34-41、49-54、62-67、75-80、88-93、101-106、114-119、127-132 等链接与当前 helper 定义行不一致（实际分别为 59、73、84、95、107、119、132、143）。其测试名 3、4、5 与实际 :205、282、345 不符；6、7 与 :424、499 相符。源码注释 dual-top-clean.ts:104、128 仍误称复用 focus 分支。

## 实际检查

- npm run typecheck：通过，exit 0，/tmp/p2-04-fix-typecheck.log。
- npm run lint -- 五个 P2-04 app 文件：通过，0 warnings、0 errors，/tmp/p2-04-fix-lint.log。
- packages/app 下 npx vitest run src/dual-top-clean.test.ts --bail=1：7/7 通过，/tmp/p2-04-fix-test.log。
- npm run format:check：失败，21 个文件存在格式问题，见 /tmp/p2-04-fix-format.log；输出列出的文件均未在本卡相对 d24b2c956 的修改列表中，不能归因于本卡。

未启动 Metro、模拟器或 daemon，未运行 Gradle、APK 或全量测试；没有修改仓库文件、提交或推送。

## fc22437aa 再核对（2026-11-09）

**结论：还要改。** 三条指定路径已经加守卫，但通用文件导航仍能在双屏时重新打开已有 Explorer pane，退出双屏后改变原来的关闭状态。SUMMARY 的“真实双屏接线回归测试”也仍与测试内容不符。

- HEAD `fc22437aa`，工作区干净。`open-supporting-view.ts:71-75` 守卫手动 PR；`:99-106` 守卫后台自动 PR；`plugins/navigation.ts:16-25,37-53` 守卫插件 workspace / agent panel 的 Explorer 目标。单屏时条件为 false，原逻辑不变；两条 PR 守卫在双屏时也拦截 main/side 目的地，是双屏行为变化。
- 全仓搜 `ensureExplorerSidebar` / `showExplorerSidebar`：生产直接调用仅 explorer-sidebar.ts、open-supporting-view.ts、plugins/navigation.ts 和 store 内 show 调 ensure；前述上层入口已守卫。Explorer 自身 helper 调用者 terminal-panel、mobile-panels gesture 和 workspace screen 经守卫。
- 另有通用写入路径：`workspace-screen.tsx:1750-1768` 助手文件导航走 `openPreferredWorkspaceTarget`；`workspace-tabs/open-beside.ts:102-132` 对已存在目标调用 `store.openTab`，`:124` 没有双屏守卫；若同一文件 tab 原在关闭的 Explorer 中，`workspace-layout-actions.ts:1466-1498` 复用它，`:1650` 聚焦，`:875-886` 将该 pane 的 `hidden` 清除。因此退出双屏后原先关闭的 Explorer 可再次打开。`workspace-tabs/navigation.ts:5-18` 在 compact 且目标属于 Explorer 时还直接调用 `showMobileFileExplorer`。这是静态路径推断，未做设备复现；建议覆盖已有 Explorer 文件 tab 的真实导航回归。其他通用 openTab、focusTab 和拖放也是能写任意 pane 的机制，不能据仅搜索 ensure/show 宣称所有写入都被守卫。
- 三项新增测试 `dual-top-clean.test.ts:509,537,561` 通过测试 override 进入双屏分支，分别直接执行 PR、自动 PR、插件调用，移除对应守卫会触发断言失败；各自也检查单屏恢复。插件仅覆盖 workspace panel，未直接测 agent panel；未覆盖真实双屏 store 的切换。`:583` 仍通过 override 和纯 helper 验证，未渲染真实上游或走真实双屏状态，SUMMARY 称“真实双屏接线回归测试”不准确。
- SUMMARY 引用抽查：`dual-top-clean.ts:59,73,84,95,106` 分别确为 sidebar presentation、mount、controls、gesture、header helper；测试引用 `dual-top-clean.test.ts:509,537,561` 和名称亦对应。报告声称上屏任何操作不向 Explorer 写 tab 尚未被通用导航路径保障。
- `npm run typecheck` 通过；`npm run lint --` 本轮 4 个源码文件通过，0 warnings/errors；`cd packages/app && npx vitest run src/dual-top-clean.test.ts --bail=1` 通过，10/10。输出分别在 `/tmp/p2-04-recheck-typecheck.log`、`/tmp/p2-04-recheck-lint.log`、`/tmp/p2-04-recheck-test.log`。按要求未跑全仓 format:check；未跑设备或构建。
