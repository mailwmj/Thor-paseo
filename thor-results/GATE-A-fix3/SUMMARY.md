# 关口 A 第三批：收尾审批修复、下屏 Git 按钮无反应

- 分支：`gate-a-diag-approval`（基线 `4f5a114c8`）
- 提交：`5b0820b8c`（删诊断日志）、`3f7a8eaf9`（下屏 Git 动作行修复 + 测试）、`3222cfc17`（`absoluteFillObject` 说明更正）
- 最终 APK：`artifacts/GATE-A-fix3-3222cfc17.apk`，sha256
  `81f2ad37f0ac8e0f401d1694811ac66f7a181af975053cae8b05737cce746665`，对应提交 `3222cfc17`
  （`scripts/thor/build-poc.ps1` 完整编译，7m06s；之后没有再改被跟踪的代码）
- 设备：Thor，Android 13；上屏 display 0（1920×1080），下屏 display 4（537.7×468.3dp @369dpi）
- 证据目录：`thor-results/GATE-A-fix3/evidence/`

## 1. 删掉临时诊断日志：已完成

`console-shell.tsx` 的两处 `onLayout` 探针、`approval-takeover-host.tsx` 的 sync/render 去重日志与
零尺寸探针 View、`use-bottom-owns-request.ts` 的 mounted/unmounted 两行，全部删除（`5b0820b8c`）。
根因修复（`8a171f5e5`）和回归测试保持原样，`src/dual-screen/console` 的 63 个用例仍全过。
日志里 `PaseoDual` 前缀只留在连接层和 composer 的常规度量，它们不是诊断代码。

## 2. 同类隐患：`packages/app/src/dual-screen/` 与本分支改过的上游文件都没有别的实例

- `dual-screen/` 下已经没有读取 `StyleSheet.absoluteFillObject` / `absoluteFill` / `hairlineWidth`
  的地方（只剩注释）；本分支唯一改过的上游文件 `components/question-form-card.tsx` 也没有。
- 顺手更正了结论：`undefined` **不是** unistyles 的 Nitro 层丢的，而是 React Native 0.86 删掉了
  `absoluteFillObject`（`node_modules/react-native/Libraries/StyleSheet/StyleSheetExports.js` 只导出
  `absoluteFill`），unistyles 在 `specs/StyleSheet/index.js` 里把 RN 的值抄过去，所以**不管从哪个
  模块 import 都是 `undefined`**。同一处抄过去的 `absoluteFill`、`flatten`、`compose` 都正常
  （上屏 `retained-panel.tsx`、`floating.tsx` 一直在用，没有崩）。注释已按这个事实改写（`3222cfc17`）。
- 范围外但同源的实例：`packages/app/src/file-panels/loading.tsx:23` 仍然 `...StyleSheet.absoluteFillObject`
  （上游文件，不在双屏路径上，本卡没改）。建议下一张卡顺手换成 `absoluteFill`。

## 3. 下屏 Git 提交/推送/拉取点了没反应：已找到根因并修复

**停在哪一步**：`onPress` 之前。诊断版 APK 上，夹具由 shell 改动后点「提交」，logcat 里**一条
`gitdiag` 日志都没有**，仓库也没有写入（`evidence/01-bug-before-fix-commit-dead-bottom.png`）。
按钮是 disabled，`runConfirmedGitAction` 从头到尾没被调用——所以不是 `guard`、不是确认框没渲染、
也不是 sheet 被盖住。

**为什么 disabled**：动作行来自 `gitActions`（`useGitActionsController` 用 checkout status 构建），
`提交` 只有在策略把它当 `primary` 时才有（`getPrimaryActionId` 只在 `hasUncommittedChanges` 时返回
`commit`）。`findGitAction` 返回 null 时 `GitActionButton` 渲染 `disabled={!action}`：没有图标、
没有提示、按下去什么都不发生。而 status 是**推送驱动**的（`staleTime: Infinity`，`refetchOnMount`
只在显式失效后重取），改动文件列表却是订阅式、会自己刷新。仓库被别的客户端改过、又没有
`checkout_status_update` 推送时，两者就分叉：下面看到改动，上面的按钮是死的。
像素对照（动作行 `(20,145)-(660,235)`）：上一轮报告里那张截图 Commit 底色
`(203,219,210)`，我在干净仓库上复现出的同一态 `(203,219,210)` 且**差异像素 0**
（`evidence/00-clean-status-commit-dead-bottom.png`）；修复后同场景是 `(59,114,78)`
（`evidence/02-after-fix-commit-enabled-bottom.png`）。
推送/拉取那套夹具没有远端，走的是 `unavailableMessage` 分支：直接执行、只出一条 toast、
不弹确认框——所以三个按钮事后看都是「没反应，也没有确认框」。

**修法**：`console-git-tab.tsx` 在标签挂载时（每次打开）失效该 checkout 的 git 查询，让三个按钮
按标签正在显示的内容决策；标签一直开着时，如果改动列表有文件而 status 仍说「干净」，再请求一次
status（每个列表长度只请求一次，status 一直答「干净」也不会循环）。用 `// THOR(console-git-refresh)`
标注。

**测试**：`console-git-tab.test.tsx` 新增 2 条（挂载刷新；列表与 status 分叉时补一次）。整文件 18 条通过；
把两处刷新去掉后这 2 条失败，恢复后重新通过。

**真机（最终 APK）**：

- 提交：标签显示 `main`、`全部更改 +4 -0`（`evidence/16-final-git-tab-bottom.png`）；点「提交」下屏弹出
  确认框，内容 `work · main → origin/main` / `1 个文件有改动` / `提交信息自动生成`
  （`evidence/17-final-commit-confirm-bottom.png`）；取消→无变化；确认→夹具多一个提交
  `3d98e75 Update files`，工作区变干净（`evidence/18-final-after-commit-bottom.png`）。
- 推送：确认框 `work · main → origin/main`（`evidence/19-final-push-confirm-bottom.png`）；取消后
  仓库内 bare 远端的 `refs/heads/main` 仍是 `2c7fbe3`。
- 拉取：给 bare 远端造了一个本地没有的提交（本地落后 1）后点「拉取」，确认框出现
  （`evidence/22-pull-confirm-bottom.png`）；取消后本地 HEAD 仍是 `3d98e75`、仍落后 1，没有写入。
  在此之前分支是最新时点「拉取」得到的是 toast「无法 pull，因为此分支已是最新」
  （`evidence/06-pull-unavailable-bottom.png`），那是 action 自己的 unavailable 分支。

**仍未解决（不在本卡范围，已记录）**：通过 app 提交成功后，改动列表不刷新——status 侧收到了更新
（按钮随即变灰），但 `checkoutDiff` 订阅不会因为提交重发快照，所以列表还停在提交前
（`evidence/04-after-commit-bottom.png`、`18-final-after-commit-bottom.png`）。上屏用的是同一套订阅，
怀疑是上游/daemon 行为，本卡没有改。

## 4. A6 权限模式：已覆盖（用 codex）

上屏切到 codex agent（`FIX3-A6`，`AvailableModes: auto (Default Permissions), auto-review, full-access`）
后，下屏 composer 的模型药丸打开模型 sheet，里面有「模型 / Thinking / **Mode: Default permissions** / Plan」；
点 Mode 在下屏弹出模式列表（`evidence/09-a6-mode-list-bottom.png`），选 Auto-review 后
`paseo agent inspect` 读到 `Mode auto`——切换生效。切换时的一次抖动是连接问题不是 A6 缺陷：
客户端报了 `DaemonConnectionError: Liveness check timed out (15000ms)`（服务端已生效、回执丢了，
当时设备没有 `adb reverse`），所以 sheet 上那行值没跟着刷新（`evidence/10-a6-mode-row-after-select-bottom.png`）。
详见 `evidence/git-tap-logcat.txt` 第 3 节。

## 5. 最终 APK 冒烟：全部通过，crash 缓冲区为空

- 冷启动双屏：`am force-stop` 后启动，两屏都起来，上屏回到上次的标签、下屏回首页
  （`evidence/07-coldstart-top.png`、`08-coldstart-bottom.png`）。
- 问答审批一轮：pi agent（`FIX3-ASK2`）发起 `选哪个颜色？` → 下屏卡片盖住整个内容区
  （`evidence/11-approval-card-bottom.png`）→ 选 red 后「提交」可点（`12-approval-selected-bottom.png`）
  → 提交后 `PendingPermissions` 变空、agent 转 idle，下屏回首页、上屏回原来的 `FIX3-A6` 标签
  （`13-approval-after-submit-bottom.png`、`14-approval-after-submit-top.png`）。
- 键盘贴住输入框：下屏窗口仍是 `sim={adjust=nothing forwardNavigation} ty=PRESENTATION`，键盘上沿
  y≈477，composer 底边 ≈440，中间没有缝也没有被顶出屏幕（`evidence/15-keyboard-bottom.png`）。
- 状态栏不再压住标签：上屏标签条在状态栏下方（`07-coldstart-top.png`、`14-approval-after-submit-top.png`）。
- Git 提交走一轮：见第 3 节的最终 APK 三条。
- 关下屏再开：`dual_screen_display_mode` 1 → 下屏全黑（7952 字节，`evidence/20-bottom-off.png`）；
  改回 0 → 下屏回到关之前的 Git 标签（`evidence/21-bottom-on.png`）。
- 崩溃：`logcat -b crash` 从冷启动前清空到收尾全程为空。

## 数据与边界

- 夹具：仓库内临时目录（未提交）+ 工作区 `wks_2f222aceb738c13b` 和 5 个 agent
  （`FIX3-GIT`/`FIX3-A6`/`FIX3-ASK`/`FIX3-ASK2`/`FIX3-PULL`），全部用本仓库的 CLI 造；
  远端是夹具目录里的本地 bare 仓库。结束后 agent 全部归档、工作区已从列表消失、夹具目录删除。
- 设备设置：`stay_on_while_plugged_in` 结束 0（原值 0，测试期间临时设 3）、
  `dual_screen_display_mode` 结束 0（原值 0）、`adb reverse` 已清空。
- 没有重启 daemon；用户自己的 agent / 工作区全程只读。
