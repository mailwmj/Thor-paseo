# 关口 B 修复：历史崩溃、更多再点、已完成组

- 分支 `gate-b-fix`，基线 `f6a6e31b9`（`origin/thor`）。
- 代码与测试提交：`7657991b1`。
- 最终 APK：`artifacts/paseo-dogfood-arm64.apk`（`scripts/thor/build-poc.ps1`，362.9 s），
  sha256 `e5f7d739a9ff9935509bd19d170b339956f9be1e92abed35e9a6fbdb4653a083`；设备上 `pm path sh.paseo.debug`
  指向的 base.apk sha256 与上值一致。安装方式 `install -r`（保留数据）。
- 证据全部在 `thor-results/GATE-B-fix/evidence/`；截图用 `screencap -d <物理 display id>`，下屏点击用
  `input -d 4 tap/swipe`（下屏 400 ms 的 swipe 会被判成 fling 而不滚动，900 ms 才稳定生效）。
- 结论：三项都查清了，两项改了代码，一项是上游行为（未改）。

| #      | 结果     | 一句话                                                                                                   |
| ------ | -------- | -------------------------------------------------------------------------------------------------------- |
| B6/B10 | 修好     | 「更多 → 历史」不再抛 `useAddHost requires AddHostProvider`；七个入口的上游 hook 审计只差这一个 provider |
| B7     | 修好     | 在「更多」子页上再点「更多」标签回到入口列表；其他标签行为不变                                           |
| B4     | 无需改码 | 「已完成」没有行是**持久化的分组折叠偏好**（上游行为，点标题展开），不是布局或数据源 bug                 |

## B6/B10 「更多 → 历史」崩溃

**根因。** 上屏把 `AddHostProvider` 挂在 `app/_layout.tsx` 的 `RootAppTree`（`LucideProvider` 之下、
`RootProviders` 之上）。下屏是另一个 RN root（Presentation），只继承不到上屏 JSX 树里的 context。
「历史」页就是上游的 `SessionsScreenContent`，它 `useImportSession → useHostChooser → useAddHost`，
在下屏树里读不到 provider 就抛错，JS 线程直接崩（`B6-history-crash-buffer.txt` 在 `thor-results/GATE-B/`）。

**改动（做法与下屏已有的 dispatcher/registry/sessions 一致：交出同一个实例）。**

- `packages/app/src/hosts/add-host/index.tsx`：`AddHostProvider` 增加可选 `flow` 参数；不传时行为与上游一致
  （自己 `createAddHostFlow()`）。`// THOR(cross-root-shared)` 注明原因。
- `packages/app/src/dual-screen/shared/instances.ts`：`sharedRootInstances.addHost = createAddHostFlow()`。
- `packages/app/src/app/_layout.tsx`：`<AddHostProvider flow={thorSharedRootInstances?.addHost}>`，
  仍走既有的 `EXPO_PUBLIC_THOR_DUAL === "1"` 门控 require，单屏构建 `flow` 为 `undefined`，行为不变。
- `packages/app/src/dual-screen/bottom-screen-providers.tsx`：下屏树用同一个实例包一层 `AddHostProvider`。
  添主机的弹层仍由上屏的 `AddHostFlowHost` 画，下屏不另画一份（下屏 `Modal` 会落到上屏，见
  `composer/bottom-composer.tsx` 里 `OVERLAY_COMPACT_LAYOUT` 的注释）。`SessionsScreenContent` 本身没改。

**其他子页的上游 hook 审计。** 从 `more-tab.tsx`、`sessions-screen.tsx`、`schedules-screen.tsx`、
`file-explorer-pane.tsx`、`console-git-tab.tsx` 递归走 import 图（705 个模块），查所有「缺 provider 会抛错」的
hook（`useAddHost`、`useContributedThemes`、`useSidebarCallouts`、`useHorizontalScroll`、`useToolCallSheet`、
`useVoice*`、`useToast`、`useKeyboardShift`、`useSidebarModel`、`useCommandCenterRegistry`）：

- 只命中一处缺失：`hosts/host-chooser.tsx` 的 `useAddHost`（就是上面这个）。
- 命中的其余两个都已由下屏树提供：`useToast`（`ToastProvider`）、`useKeyboardShift`
  （`composer/keyboard-shift.tsx` 的 `BottomKeyboardShiftProvider` 提供同一个 context）。

**测试。** `packages/app/src/dual-screen/console/tabs/more-tab-history-providers.test.tsx`（新增）：
在下屏 provider 组合里渲染真的历史页（`useImportSession` 保持真实，只桩掉数据源/行/悬浮组件），
断言不抛错；另一个用例断言下屏拿到的就是 `sharedRootInstances.addHost`、`open()` 后共享流程里有 session。
撤掉修复后该文件报 `Error: useAddHost requires AddHostProvider`（实测，见下方验证记录），即覆盖住了这次崩溃。

**顺带改的测试环境（都不是运行时行为）。**

- `packages/app/test-stubs/expo-camera.ts` + `vitest.config.ts` 别名：`hosts/add-host/index.tsx` 顶层就 import
  扫码页，扫码页 import `expo-camera`，而 `expo-camera/build/Camera.types.js` 会 `import {} from "expo"`，
  在 unit 环境加载不了（`Cannot find module './ImportMetaRegistry'`）。任何 import 该流程的测试都会先死在这里。
- `packages/app/test-stubs/lucide-react-native.ts`：补 `LucideProvider`（真包有，替身没有；下屏树要用）。
- `packages/app/src/dual-screen/bottom-screen-providers.test.tsx`：`useBottomSheetModal` 覆盖成 `{ dismissAll }`
  （`approval-preemption.tsx` 只用这个）。**这条用例在本卡之前就是红的**（撤掉本卡对
  `bottom-screen-providers.tsx` 的改动、只留原文件，同样报 `Modal stack interactions require the real Gorhom
provider in browser E2E tests`），不是本卡引入的；覆盖写法和 `bottom-screen-overlays.test.tsx`、
  `assembly.test.tsx` 等既有用例一致。

## B7 再点「更多」回到入口列表

**根因。** store 里 `setActiveTab` 本来就会清 `moreSubpage`，问题是它压根没被调用：标签栏用
`SegmentedControl`，`SegmentItem.handlePress` 对「点的是当前已选中段」直接 return，`onValueChange` 不触发。

**改动。**

- `packages/app/src/components/ui/segmented-control.tsx`：新增**可选** `onSelectedPress`，只在点已选中段时回调；
  不给任何调用方就等于上游行为（其余 8 个调用点没动）。`// THOR(lower-tabs)` 注明。
- `packages/app/src/dual-screen/console/console-tabbar.tsx`：`handleSelectedPress` —— 仅当当前标签是 `more`
  且 `moreSubpage !== null` 时 `setMoreSubpage(null)`；其他标签、`moreSubpage` 为空时都不写 store。

**测试。** `packages/app/src/dual-screen/console/console-shell.test.tsx` 新增两条：子页上再点「更多」→
`moreSubpage` 为 null 且 `activeTab` 仍是 `more`；入口列表上再点「更多」→ store 对象不变（没有多余写入）。
撤掉修复后第一条失败（`expected 'git' to be null`）。

## B4 「已完成」组没有行、列表滑不动

**真机查清的根因：不是布局、不是数据源，是持久化的分组折叠偏好。**「状态」标签复用上游
`SidebarStatusWorkspaceListContent`，它按 `useSidebarCollapsedSectionsStore.collapsedWorkspaceGroupKeys`
折叠分组（`components/sidebar/sidebar-status-list.tsx` 的 `StatusGroupRows`）。这个 store 用
`persist` 存在 AsyncStorage（`sidebar-collapsed-sections`），侧边栏和「状态」标签共用，
点任意分组标题就是切换。折叠组只画标题、行整块不渲染，内容高度小于视口，于是「滑不动」;
下面空出来的是 `contentContainerStyle` 的 `flexGrow: 1`。

- 复现：`B4-before-done-header-only.png` —— 「已完成」只有标题，标题下面一大块空白，列表到底。
- 同一次会话里点一下「已完成」标题：行立刻出现（`B4-before-done-expanded-on-header-tap.png`）。
  这就是「点标题展开」，属于上游行为，按卡片要求**保持不改**。
- 另一张图里「运行中」整组不见：`buildStatusGroups` 对空桶直接不出组（`hooks/sidebar-status-view-model.ts`），
  当时没有运行中的工作区，是数据，不是 bug。

**修后验收（同一份 APK，先造满数据再看）。** 四个分组都有行、能滑到列表底、最后一行不被输入区盖住：

- `B4-after-groups-top.png`：已置顶 1 行 + 失败组有行。
- `B4-after-groups-mid.png`：运行中 1 行 + 已完成组有行。
- `B4-after-list-bottom.png`：滚到列表底，已完成组最后一行完整可见，下面才是胶囊与输入卡（输入区是
  `ComposerDock` 里 `content` 的兄弟节点，不是覆盖层，所以不存在「被盖住」）。

## 真机回归（APK `e5f7d739…`，提交 `7657991b1`）

- **B6 历史页**：更多 → 历史 打开正常（`B6-history-page.png`），进程仍是同一个 pid；返回回到入口列表
  （`B6-history-back.png`）。crash 缓冲区在新包启动前 `logcat -b crash -c` 清空，全程跑完仍为 0 行
  （`B10-crash-buffer-after.txt`），`am_anr` 计数 0（`B10-events-after.txt`）。
- **B7 胶囊 → Git 子页 → 再点「更多」**：点改动统计胶囊直达「更多 → Git」（`B7-pill-opens-git.png`），
  再点「更多」标签回到入口列表（`B7-more-retap-shows-list.png`，与 `B6-history-back.png` 内容一致）。
- **B4 状态标签**：见上一节三张图。
- **冒烟**：
  - 冷启动停在「输入」（`S1-cold-start-input.png`，force-stop → `am start`，等 22 s）。
  - 问答审批一轮：pi agent 的 `ask_user_question` 抢占下屏（`S3-approval-card.png`），选中 alpha 后提交按钮生效
    （`S3-approval-selected.png`），提交后卡片消失、下屏回到抢占前的「输入」标签（`S3-approval-submitted.png`）。
  - 「+」开草稿：下屏切到「输入」并进入新 agent 输入状态（`S2-plus-draft-composer.png`，`新 agent 的第一条指令…`
    - 启动按钮 + 导入会话胶囊）。上屏那一刻的内容区是空白、标签条没多出新标签——与 `thor-results/GATE-B/`
      的 `B8-after-plus1-top.png` 同一形状（基线就是这样），不是本卡引入的。
  - 关下屏再开：`settings put system dual_screen_display_mode 1` 后下屏全黑 7952 字节
    （`S4-dual-off.png`，md5 `195179bc…`，与 `thor-results/GATE-B/` 的 `B9-dual-off-bottom.png` 完全一致）；
    改回 0 后下屏回到「状态」标签且四组仍是展开态（`S4-dual-on.png`）。

## 造的数据与清理

- 「状态」标签需要有行才看得出真假：用 CLI 在仓库内 `artifacts/gate-b-fix-fixtures/<name>/` 下开了
  8 个 pi agent（6 个落到 `error` → 失败组有行，2 个 completed → 已完成组有行），另把其中一个工作区置顶
  得到「已置顶」分组；改动用的是下屏行尾 kebab 菜单。
- 结束时：8 个 agent 全部 `archive`，9 个 fixture 工作区 `workspace archive`，
  `artifacts/gate-b-fix-fixtures/` 目录删除，置顶已取消，草稿已退出（下屏回到「状态」标签）。
  `workspace ls` 只剩原有的 5 个（`work`、`Thor-paseo` 两个、`peach` 两个）。
- 设备设置：`stay_on_while_plugged_in` 测试期间临时设为 7，结束恢复 0（原值 0）；
  `dual_screen_display_mode` 结束为 0（原值 0）；没有加 `adb reverse`（`reverse --list` 为空）。
- 没有重启 daemon（全程用已连着的 daemon）。

## 验证记录

- `npm run typecheck`（`@getpaseo/app`，提交时 lefthook 也跑了全仓 typecheck）：通过。
- 逐文件 vitest（`packages/app` 下）：`more-tab-history-providers.test.tsx` 2 passed；
  `console-shell.test.tsx` 17 passed；`bottom-screen-providers.test.tsx` 1 passed；
  `more-tab.test.tsx` 11 passed；`more-tab-page-headers.test.tsx` 4 passed；`usage-tab.test.tsx` 5 passed。
- 反向验证（证明用例真的保护行为）：撤掉 `bottom-screen-providers.tsx` 或
  `console-tabbar.tsx`+`segmented-control.tsx` 的改动后，新用例分别报
  `useAddHost requires AddHostProvider` 和 `expected 'git' to be null`。
- `npm run lint -- <改动文件>`、`npm run format:files -- <改动文件>`、`git diff --check`：干净。

## 留给下一张卡的观测（本卡未改）

1. 下屏「状态」标签里点行尾 kebab，弹出的菜单画在**上屏**（本次截到 `top` 屏的菜单，可用但位置不对）——
   行内菜单没有走 `BOTTOM_PORTAL_HOST`。属于浮层归属，不在本卡三项里。
2. 「更多 → 历史」在窄窗口里行内容横向溢出（`just now` 被裁掉），是上游 `AgentList` 布局，同一张卡里没动。
