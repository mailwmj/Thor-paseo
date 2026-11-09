# 关口 B 真机验收：下屏标签重排（P2-23～26）

- 分支 `gate-b-device`，基线提交 `f6a6e31b9`（`origin/thor`）
- 被测 APK：`artifacts/paseo-dogfood-arm64.apk`，sha256 `4dc15cf0ab5a096a8a9fb92fa18cfd6487d89f7ca0c657ee38cf39f1b1d0af01`，
  完整编译 401.1 秒（`scripts/thor/build-poc.ps1`），`packages/app` 生成工程 `applicationId=sh.paseo.debug`。
  设备上 `pm path sh.paseo.debug` 指向的 base.apk sha256 与上值一致。
- 证据全部在 `thor-results/GATE-B/evidence/`；截图方法同关口 A（`screencap -d <display id>`，上屏/下屏分别取 display id，
  下屏点击用 `input -d 4`）。每次截图都与上一张比 md5，相同的判为无效重拍。
- 结论：**7 项通过、2 项部分通过、2 项不通过**。阻断问题是「更多 → 历史」崩溃（B6、B10）。

| #   | 结果     | 一句话                                                                                             |
| --- | -------- | -------------------------------------------------------------------------------------------------- |
| B1  | 通过     | 冷启动停在「输入」，5 个标签 + 右端「+」齐全                                                       |
| B2  | 部分通过 | 提醒只列需处理的、点击切「状态」且上屏不动、无提醒时为空；「等待审批」那类提醒行被审批卡遮住看不到 |
| B3  | 通过     | 项目 → agent 行，点 agent 上屏切过去，当前项高亮                                                   |
| B4  | 部分通过 | 四组标题都在、点行上屏切换、当前项高亮、与侧边栏分组偏好无关；但「已完成」组看不到行               |
| B5  | 通过     | 显示上屏工作区所在主机的用量（有数据，不是空状态）                                                 |
| B6  | 不通过   | 文件 / Git / 主机 / 计划 / 搜索 / 设置都能进能回；**「历史」点进去必崩**                           |
| B7  | 部分通过 | 胶囊直达「更多 → Git」；在 Git 子页点「更多」标签回不到列表                                        |
| B8  | 通过     | 「+」在上屏新开草稿，连点两次得到两个不同草稿                                                      |
| B9  | 通过     | 问答审批两轮（卡片、选项、提交、回原标签）；键盘贴输入框；状态栏不压标签；关下屏再开标签保持       |
| B10 | 不通过   | crash 缓冲区有 1 条 `sh.paseo.debug` 崩溃；无 ANR                                                  |

## 造的数据（已清理）

- 工作区 `GB fixture`（`gate-b-fixture` 项目，pin 过一次，已取消）与工作区 `GB fail fixture`（`gate-b-fail` 项目），
  都是仓库内 `artifacts/` 下的临时 git 仓库；前者有 1 个已暂存的新文件和 1 个未暂存的改动，用来测 Git 子页。
- agent：GB1（完成）、GB2（长任务 running→完成）、GB3 / GB7 / GB9 / GB10（pi 的 `ask_user_question`，用来造审批）、
  GB4 / GB5（model 不存在 → error，用来造「失败」）、GB6（完成未读）、GB8（顶层 agent，用来测项目/状态标签的 agent 行）。
  后 6 个开始时是子 agent（CLI 把调用方认成了父 agent），因此先在 `PASEO_AGENT_ID` 未设置的情况下重建了 GB8，之后 GB9 / GB10 也是顶层。
- 结束时：GB1～GB10 全部 archived；两个 fixture 工作区 archived；`artifacts/gate-b-fixture`、`artifacts/gate-b-fail` 目录删除。

## B1 标签栏

**通过。** 冷启动（`am force-stop sh.paseo.debug` → `am start -n sh.paseo.debug/.MainActivity`）后下屏停在「输入」，
标签从左到右是 输入 / 项目 / 状态 / 用量 / 更多，最右端是「+」。

- 证据：`B1-cold2-bottom.png`（下屏）、`B1-cold2-top.png`（上屏）。
- 复现：force-stop 后启动，等约 14 秒截下屏。

## B2 输入标签

**部分通过。**

- 提醒只列需要处理的：造出「失败」（GB5，红点 + 错误摘要）和「刚完成未读」（GB6、GB7，绿点 +「待查看」）后，
  「输入」标签按「项目 · agent」列出这三行；正在运行的 GB2 不出现。证据 `B2-reminders-bottom.png`、`B2-after-close-bottom.png`。
- 点一条提醒：下屏切到「状态」标签，上屏不动。证据 `B2-before-tap-top.png` / `B2-after-tap-top.png`（上屏内容与标签未变）、
  `B2-after-tap-bottom.png`（下屏已到「状态」）。
- 没有提醒时内容区为空，不放说明文字：把最后一条 attention 清掉后 `B2-empty-bottom.png`。
- **看不到「等待审批」那一行**：有挂起审批时下屏内容区被审批卡整块占住（`B2-takeover-question-bottom.png`），
  提醒行在卡片后面。只能间接看到它被计入提醒数：同一时刻标签上的提醒计数从 2 变 3，即 failed + attention + needs_input。

## B3 项目标签

**通过。** 项目分组（`gate-b-fixture`、`gate-b-fail`）下面是工作区行，工作区行下面挂 agent 行。

- 证据：`B3-projects-bottom.png`（项目 → 行）、`B3-project-agent-rows-bottom.png`（agent 行「GB8 top agent」+「待查看」角标）、
  `B3-after-tap-agent-bottom.png` / `B3-after-tap-agent-top.png`（点 agent 行：下屏该行高亮，上屏切到该 agent 的标签并高亮）。
- 列表可滚动：`B3-project-scrolled-bottom.png`。
- 复现：下屏点「项目」→ 点某个工作区行展开的 agent 行。

## B4 状态标签

**部分通过。**

- 四组标题都在不同时刻出现过：已置顶和运行中（`B4-status-scrolled-bottom.png`）、
  失败（`B2-after-tap-bottom.png`，第一次切到「状态」时）、已完成（`B4-status-done-group-bottom.png`）。
- 点行：下屏该行高亮，上屏切到该工作区/agent。证据 `B4-after-tap-row-bottom.png`、`B4-after-tap-row-top.png`
  （点「GB fail fixture」后上屏打开 GB7 的会话）。
- 与侧边栏分组偏好无关：用命令中心（「搜索」入口）把侧边栏切到「按状态分组」（`B4-group-command2-top.png` 证明它当时给出的是「按项目分组」，
  即偏好确实被改过），再回「状态」标签，仍是状态分组（`B4-status-after-pref-change-bottom.png`），最后改回「按项目分组」。
- **问题：**「已完成」组只出现标题，组里没有任何行，且列表已到底、继续上滑不动
  （`B4-status-done-group-bottom.png`、`B4-status-done-group-bottom2.png`、`B4-status-scroll-probe.png` 三张连拍，内容不再移动）。
  当时 `GB fail fixture` 是 idle 且已读，理应落在「已完成」。同一现象在后来的 `B4-status-full-bottom.png` 里也出现过
  （只剩「已置顶」「待查看」两组，运行中的 `gate-b-device` 也不见了）。这是观测记录，原因未查。

## B5 用量标签

**通过。** 点「用量」显示上屏工作区所在主机的用量界面：Codex 卡片（不可用 + 「Pi: 登录已于 43 天前过期」+「尚无成功更新」）和
DeepSeek 卡片，是原版的 usage surface，不是空状态。

- 证据：`B5-usage-bottom.png`（账号邮箱已涂黑）。

## B6 更多

**不通过（历史入口崩溃），其余 6 个入口通过。**

- 入口顺序：文件、Git、Hosts、历史、搜索、计划、设置（`B6-more-list-bottom.png`、`B6-more-list-scrolled-bottom.png`）。
- 文件：`B6-files-page-bottom.png`；点一个文件在上屏主区域打开新标签（`B6-file-open-top.png`，内容是 `clear.mjs`）；返回 `B6-files-back-bottom.png`。
- Git：`B6-git-page-bottom.png`；点 Commit 后确认框在下屏（`B6-git-commit-confirm-bottom.png`，
  内容「gate-b-fixture · master / 7 个文件有改动 / 提交信息自动生成」）；点「取消」后 fixture 仓库 `git log` 仍是 `16f9109`、
  `git status` 一字未变，下屏回到 Git 页且截图 hash 与打开前相同（`B6-git-after-cancel-bottom.png`）。
- 主机：`B6-hosts-page-bottom.png`（主机名已涂黑）；点主机条目与返回未见异常。
- **历史：崩溃。** 点「历史」后 app 进程直接退出，下屏变桌面（`B6-history-page-bottom.png`）。
  crash 缓冲区：`Error: useAddHost requires AddHostProvider`，调用栈 `SessionsScreenContent → useImportSession → useHostChooser → useAddHost`，
  见 `B6-history-crash-buffer.txt`。
- 搜索：在上屏打开命令中心（`B6-search-top.png`），BACK 关闭后回到原标签、进程仍在（`B6-search-back-top.png`）。
- 计划：在下屏打开原版空状态（`B6-schedules-page-bottom.png`），返回正常。
- 设置：在上屏打开原版设置页（`B6-settings-top.png`），此时下屏输入区退化为空 dock（`B6-settings-bottom.png`）；
  点「返回」回原标签（`B6-settings-back-top.png`）。

## B7 胶囊

**部分通过。**

- 改动统计胶囊（`+406.8k -1k`）显示在输入区上方：`B7-pill-visible-bottom.png`。
- 点它直达「更多 → Git」：`B7-pill-opened-git-bottom.png`（标签停在「更多」，页面是 Git）。
- **不通过的一半：** 在 Git 子页点「更多」标签不会回到入口列表（`B7-more-tab-back-to-list-bottom.png` 与点之前是同一页）；
  先切到「状态」再点「更多」才会回到列表（`B7-more-switch-shows-list-bottom.png`）。
  原因从代码可以直接看出来：标签栏用 `SegmentedControl` 的 `onValueChange`，值没变就不回调，`setActiveTab` 不会被调用，
  `moreSubpage` 也就不会被清空。

## B8 「+」

**通过。**

- 点下屏「+」：上屏新开一个草稿标签，下屏切到「输入」并进入新 agent 输入状态
  （`B8-after-plus1-top.png`、`B8-after-plus1-bottom.png`，底部是「新 agent 的第一条指令…」+ 启动按钮 + 「导入会话」）。
- 连点两次：上屏标签条末端并排出现两个独立的「新建 Agent」草稿标签，各自带关闭 ×，后一个是当前标签
  （`B8-tabstrip-end-top.png`）。

## B9 回归

**通过。**

- 问答审批第 1 轮（原始标签「输入」）：请求到达时下屏被卡片抢占、上屏切到请求方
  （`B9-before-request-bottom.png`、`B9-takeover-bottom.png`、`B9-takeover-top.png`）；选 alpha 后提交按钮可用
  （`B9-question-selected-bottom.png`）；提交后卡片消失、下屏回到「输入」并出现一条「待查看」提醒、上屏离开该 agent
  （`B9-after-submit2-bottom.png`、`B9-after-submit2-top.png`）。
- 第 2 轮（原始标签「状态」）：抢占时标签栏仍显示「状态」为当前标签（`B9-round2-takeover-bottom.png`），
  提交后回到「状态」（`B9-round2-after-submit-bottom.png`），上屏同样回到抢占前（`B9-round2-after-submit-top.png`）。
- 键盘贴输入框：键盘弹起时输入框正好压在键盘上方（`B9-before-request-bottom.png`、`B8-draftA-bottom.png`）。
- 状态栏不压标签：上屏状态栏在 y≈30、标签条在 y≈102，两者不重叠（`B1-cold2-top.png`、`B8-tabstrip-end-top.png`）；
  下屏整块是 Presentation，没有状态栏。
- 关下屏再开：`settings put system dual_screen_display_mode 1` 后下屏全黑 7952 字节（`B9-dual-off-bottom.png`，md5 `195179bc…`），
  改回 0 后下屏回到「状态」标签、内容与关之前同一个标签（`B9-dual-on-bottom.png`）。上屏未受影响（`B9-dual-off-top.png`、`B9-dual-on-top.png`）。

## B10 稳定性

**不通过。**

- crash 缓冲区全程只有 1 条崩溃：`FATAL EXCEPTION: mqt_v_native` / `Process: sh.paseo.debug` /
  `JavascriptException: Error: useAddHost requires AddHostProvider`，时间 `18:43:02`，就是我点「更多 → 历史」那次。
  证据 `B10-crash-and-anr.txt`、`B6-history-crash-buffer.txt`。
- ANR：events 缓冲区里 `am_anr` 计数为 0。
- 崩溃后重新 `am start` 可以正常进入（`B6-restart-bottom.png`），数据与连接都恢复。

## 边界与收尾

- 只在仓库目录内操作；没有查网络、没有用桌面/屏幕操控工具；没有重启 daemon（全程用已连着的本机 daemon）。
- 设备设置：`dual_screen_display_mode` 结束为 0（原值 0）；`stay_on_while_plugged_in` 测试期间临时设为 7，结束恢复 0（原值 0）；
  `adb reverse` 测试前添加、结束 `--remove-all`。
- 遗留：上屏标签条末端还有两个空的「新建 Agent」草稿标签。用 adb 点标签上的 × 没命中（关口 A 记过：标签条命中区比画出来的位置低约 18px），
  留给用户手动关掉。
- 没有改任何代码。`git status` 除 `thor-results/GATE-B/` 外干净。
