# 关口 C：下屏对话 + 审批不切上屏，真机验收

- 分支 `gate-c-device`，基线 `origin/thor`（`41c9e674e`，含 P2-27、P2-28 和关口 B 修复）。
- 只验收，**没有改任何代码**：本分支上唯一的提交就是本报告和 `evidence/`。
- APK：`scripts/thor/build-poc.ps1` 完整编译（357 s）→ `artifacts/paseo-dogfood-arm64.apk`，
  sha256 `c1b71a180140c02ab8cbc37b2834f0d98d1c4cdf01407f99f20bfeb8e2a36f22`；设备上 `pm path sh.paseo.debug`
  指向的 base.apk sha256 与之一致（`install -r`，保留数据）。`00-APK.txt`
- 设备：Thor，上屏物理 display 0、下屏物理 display 4；截图 `screencap -d <物理 id>` 上下屏分开截，
  下屏点击 `input -d 4`。两屏截图都是 **1920×1080 / 1240×1080 原图**，未裁剪。
- 结论：**C1 / C2 / C3 / C5 / C10 / C11 通过；C4 / C6 / C7 / C8 部分通过；C9 不通过。**
  一句话根因在下屏审批卡：题卡的正文被压成 0 高度、题面选项看不见也滚不动，卡片的
  「关闭 / 提交」落在 composer 停靠区下面，**点不动**——所以任何一次问答审批都没法在下屏答完。

| #   | 结果     | 一句话                                                                                |
| --- | -------- | ------------------------------------------------------------------------------------- |
| C1  | 通过     | 项目 / 状态 / 输入三个入口都在下屏打开对方对话页，上屏三对截图逐像素相同              |
| C2  | 通过     | 点上屏当前 agent 不开对话页；上屏标签闪一下，录屏抽帧里看得见（很淡）                 |
| C3  | 通过     | 打开停在最新一条、只给最近 20 条、工具调用折叠；上屏没开过的 agent 首屏空白 ≈ 2.15 s  |
| C4  | 部分通过 | 回复进的是对话里的 agent、占位文字跟随后恢复；但**键盘弹起后看不到最后一条消息**      |
| C5  | 通过     | 「↑ 上屏打开」切上屏并回到进入前的标签；「‹」返回同样是进入前的标签                   |
| C6  | 部分通过 | 弹层先被关掉、卡在页内、上屏逐像素不变；「提交后回到进入前页面」只能靠 CLI 结清才验到 |
| C7  | 部分通过 | 「1/2」序号、处理完自动切到下一位、全部处理完回进入前页面都实测；提交同样受阻         |
| C8  | 部分通过 | 上屏原版卡只读（无「关闭 / 提交」）、题面完整；「只能在下屏提交」做不到（见 C9）      |
| C9  | 不通过   | 题卡正文 0 高度：选项不可见、滚不动；「提交」被 composer 改动胶囊压住且点击无效       |
| C10 | 通过     | 冷启动停在输入、更多→历史能进能回、「+」开草稿、关下屏再开、crash 0 行、无 ANR        |
| C11 | 通过     | 双屏同时流式；上屏 90 分位 32 ms、下屏 90 分位略差，gfxinfo janky 9.62%               |

---

## C1 三个入口：通过

**做法**：上屏停在某个 agent 的标签（并让它滚到列表中间位置），下屏从三个入口各点一次**另一个** agent。

1. **项目**：下屏「项目」→ `alpha` 组里的 `GATEC-ALPHA 对话样本` 行（`C1a-1-projects-list.png`）→ 下屏打开
   ALPHA 的对话页（页头「‹」/ agent 名 /「↑ 上屏打开」），标签仍是「项目」；上屏完全不动
   （`C1a-2-top-before.png` → `C1a-3-top-after.png`，见 `C1-top-unchanged-diff.txt`）。
2. **状态**：下屏「状态」→ 待查看组里 HOTEL 那一行（`C1b-1-status-list.png`）→ 打开 HOTEL 的对话页，
   标签仍是「状态」（`C1b-4-bottom-conversation.png`）；上屏不动（`C1b-2/3-top-*.png`）。
3. **输入**：下屏「输入」→ `foxtrot · GATEC-FOXTROT 审批丙` 提醒（`C1c-1-input-reminders.png`）→
   打开 FOXTROT 的对话页，标签仍是「输入」（`C1c-4-bottom-conversation.png`）；上屏不动（`C1c-2/3-top-*.png`）。

**证据**：三对上下屏截图 + `C1-top-unchanged-diff.txt`。上屏三对都是「状态栏以下逐像素相同」
（1920×1080，只忽略顶部 110 px 状态栏），即标签和滚动位置都没动。

## C2 点的是上屏当前 agent：通过

**做法**：把 HOTEL 用「↑ 上屏打开」放到上屏（`C2-1-top-tab-before.png`），下屏「状态」里点同一个 agent
的那一行（`C2-2-status-list-before-tap.png` 的 H 行），同时对上屏 `screenrecord --display-id` 录 8 s。

- 下屏**没有**打开对话页，列表原样（`C2-3-after-tap-no-conversation.png`）。
- 录屏整段只有 5 帧（screenrecord 只在画面变化时出帧）。标签胶囊填充：第 1 帧 `(244,244,244)`，
  第 2、3 帧 `(228,227,230)`，第 4、5 帧回到 `(244,244,244)`（`C2-flash-chip-pixels.txt`，`C2-4/5/6-*.png`，
  原始录屏 `C2-7-flash-recording.mp4`）。
- **闪烁看得出来，但很淡**：只是把胶囊底色从 `surface2` 压到 `surface3`，差值 16 级灰（244→228）。
  在 1080p 上肉眼能察觉，但不像"强调"那样跳出来。只测了一次点击（复现同一步即可再看到）。

## C3 对话页内容：通过

- **自动滚到最新一条**：打开 JULIET 时停在最新一轮（`C3-3-opens-at-newest.png`），ALPHA 也一样
  （`C1a-4-bottom-conversation.png`）。
- **只显示最近 20 条**：给 JULIET 灌了 12 轮（每轮「用户一句 + 回复一句」）＝ 24 条。下屏对话页
  滚到最上面，最老的一条是**第 3 条**（`C3-4-bottom-oldest-is-msg-3.png`）；同一 agent 在上屏打开后
  滚到最上面，最老的是**第 1 条**（`C3-5-top-oldest-is-msg-1.png`）。第 1、2 条在下屏就是没有，
  正好 10 轮 × 2 条 = 20 条。
- **工具调用折叠**：ALPHA 那条 bash 调用在下屏显示为一行「运行了 1 个命令」，没有展开
  （`C1a-4-bottom-conversation.png`）。
- **首屏空白**：打开上屏从没打开过的 agent（GATEC-CHARLIE）时录下屏 8 s。
  帧 70（t=3.01 s）对话页已经打开、页头在、消息列表**全空**（`C3-1-never-opened-empty-t3.01s.png`）；
  帧 94（t=5.16 s）第一条消息才出现（`C3-2-never-opened-content-t5.16s.png`）。
  **空白约 2.15 秒**（`C3-never-opened-blank-window.txt`）。

## C4 回复：部分通过

- 占位文字：对话页打开时是「回复 GATEC-ALPHA 对话样本」（`C1a-4-bottom-conversation.png`）；在下屏输入并
  发送后（`C4-3-typed-in-conversation.png`、`C4-4-sent.png`），消息进了**对话里的 agent**：下屏出现了它的
  回复（`C4-5-reply-in-conversation-agent.png`），而**上屏当时那个标签的 agent（`P2-25 check`）日志里
  一条都没有**（`C4-reply-target.txt`，grep 命中 0）。
- 返回（「‹」）后占位文字恢复跟随上屏（`C4-6-placeholder-follows-top-after-back.png`）。
- **不通过的一项：键盘弹起时看不到最后一条消息。** 两次独立复现（`C4-1-keyboard-last-message-hidden.png`、
  `C4-2-keyboard-repro.png`）：输入框获得焦点、键盘弹起后整块界面被上推约一个键盘高度，页头和下屏标签栏
  一起移出屏幕，消息列表只剩最下面一行的上半截，最后一条消息读不到，键盘上方只有 composer 的改动胶囊和
  输入框。键盘收起后一切正常，说明不是数据问题（`C4-keyboard-note.txt`）。

## C5 「↑ 上屏打开」/「‹」返回：通过

- 下屏在 FOXTROT 对话页时点「↑ 上屏打开」：上屏切到 FOXTROT 工作区并打开它的标签
  （`C5-1-top-before.png` → `C5-2-top-after-open-on-top.png`），下屏回到进入前的「输入」标签，占位文字改为
  跟随上屏代理（`C5-3-bottom-returned-to-entered-tab.png`）。
- 「‹」返回在 C1a/C1b/C1c 各验一次，都是回到进入前的标签（`C1a-4` → `C4-6`、`C1b-4` → `C1b-1`、`C1c-4` → 输入）。

## C6 审批，上屏不动：部分通过

**做法**：上屏停在 GATEC-HOTEL 的标签、消息列表滚到旧位置；下屏先打开模型选择弹层
（`C6-1-model-sheet-open.png`），另一个 agent（GATEC-ECHO）发起问答审批。

- **通过**：弹层被关掉、下屏打开 ECHO 的对话页、审批卡在**页内**（消息列表下方、输入区上方）
  （`C6-2-after-arrival-sheet-closed-card-in-page.png`）；上屏与到达前**逐像素相同**
  （`C6-3-top-unchanged.png`，`C6-top-unchanged-diff.txt`：「IDENTICAL below y=110」）。
- **没验到的**：卡片上的「提交」点不动（见 C9），所以「提交后回到进入前的下屏页面」只能改成用
  `paseo permit deny` 结清后观察——结清后下屏确实回到进入前的「输入」标签
  （`C6-4-after-resolved-restored-page.png`）。**提交这一步本身在真机上没跑通。**
- 补充观测（先踩到过的顺序问题）：如果下屏**已经**有一条未处理的请求、页面已经打开，此时再打开模型滑层，
  下一条请求到达时弹层不会被关——下屏还停在弹层上，新卡被压在下面（`C6-5-request-arrived-sheet-still-open.png`，
  与 `C6-1-model-sheet-open.png` 逐像素相同）。上面那条通过结论是在**干净状态（没有未处理请求）**下测的。

## C7 审批排队：部分通过

- 两个 agent 先后发起（同一批里有两条待处理）：卡头右侧出现 **「1/2」** 序号
  （`C7-1-two-pending-1of2.png`、`C7-2-one-of-two-badge-crop.png`），当前卡还是先到的 HOTEL。
- 处理完第 1 条后下屏**自动切**到第 2 个请求方 DELTA 的对话页（序号消失）（`C7-3-auto-advanced-to-second.png`）。
- 两条都结清后回到进入前的「输入」标签（`C7-4-after-all-restored.png`）。
- **同样没验到的**：两条都是 `paseo permit deny` 结清的，不是点卡片上的按钮（`C7-approval-order.txt`）。

## C8 上屏开着同一个 agent：部分通过

- 用 GOLF 发起一道 4 选项、每个选项带 25 字说明的问答，下屏接管后点「↑ 上屏打开」，上屏就是请求方。
- **通过**：上屏的原版卡是只读的——题面、4 个选项、「其他…」输入框都在，**没有「关闭 / 提交」**
  （`C8-1-top-readonly-card-no-actions.png`；同一张卡的底部圆角在屏幕内，后面没有任何按钮行）。
- **没做到的**：「只能在下屏提交」这条只能写到"下屏有按钮"为止——下屏那张卡上按钮点不动（见 C9），
  所以真机上没法只用下屏答完。

## C9 卡片排版：不通过

**现象**：下屏审批卡只剩「标题行 + 按钮行」，**题卡正文高度为 0**：题面、选项、「其他…」框全部看不见，
也滚不动。按钮行被画在 composer 停靠区的位置上，被改动胶囊（`+407.8k -1k`）压住，**点「关闭」和「提交」
都没有反应**（`paseo permit ls` 里请求仍在待处理）。

**证据**：

- 同一张卡在两个屏上的对比：上屏完整（`C8-1-top-readonly-card-no-actions.png`），下屏被压扁
  （`C8-2-bottom-card-collapsed.png`、`C9-1-bottom-card-crop.png`、`C9-2-bottom-page-with-tall-card.png`）。
- 两次不同数据的复现：hotel 的 3 选项 + 「其他…」和 golf 的 4 选项（每个选项 25 字以上）都一样塌。
- 点按钮无反应：`C8-3-before-taps.png` → `C8-4-after-taps-still-pending.png`；在卡上滑也不动
  （`C8-5-after-card-scroll-no-change.png`，像素差异只在消息区的计时文字）。
- 第一次踩到：我要求 10 个选项，pi 的单题上限是 4 个，于是 agent 反问了一个 3 选项的元问题
  （`C9-2-bottom-page-with-tall-card.png`、`C9-1-bottom-card-crop.png`）——同样塌，说明和选项数量无关。

**复现步骤**：

1. 上屏停在任意 agent 的标签；`paseo send <agent> '请立刻调用 ask_user_question …'` 让它发起问答审批。
2. 下屏自动打开请求方的对话页，卡在页内 —— 只看得到「<项目> · <agent 名>」标题和半截按钮，选项看不见。
3. 点「关闭」/「提交」：无反应；在卡片区域上下滑：消息列表不动，卡片也不动。

**看到的两处代码位置**（只记录，没有改）：

- `src/dual-screen/console/approval/approval-takeover-card.tsx:85-91` 的 `pinned` / `pinnedCard`（`flex: 1, minHeight: 0`）
  套在 `.card`（`flexShrink: 1`、无高度）里，外层是页面里自动高度的列；`src/components/question-form-card.tsx:816-823`
  的 `pinnedContainer` / `pinnedScroll` 也是 `flex: 1`。父级没有确定高度时，`flex: 1` 的子项高度为 0，
  正好对上「标题 + 0 高度正文 + 按钮」的形态。
- 按钮行落在 composer 上：`src/dual-screen/composer/bottom-composer.tsx:143` 用 `showReservedInputArea={false}`
  把 `ConsoleShell` 交给 `ComposerDock`，composer 是浮在内容之上的层；卡是页面最后一个元素，于是按钮正好
  被压在 composer 的手势区里。这个位置点击会被 composer 吃掉（同一位置点模型药丸能开出弹层）。

**顺带影响的卡片**：C6、C7、C8 的"提交"全都是这一条卡住的；它们的其余部分都正常。

## C10 冒烟：通过

- 冷启动：`am force-stop` → `am start`，等 25 s，下屏停在「输入」并列出 3 条提醒 + 「+7」
  （`C10-1-cold-start-top.png`、`C10-2-cold-start-bottom-input.png`）。
- 「更多 → 历史」：进得去（`C10-3-more-tab.png`、`C10-4-history-loading.png`、
  `C10-5-history-loaded-hostname-redacted.png`，主机名已涂黑），「‹」回到入口列表
  （`C10-6-history-back-to-list.png`，与 `C10-3` 同一画面）。
- 「+」开草稿：下屏切到「输入」并进入新 agent 输入态（`C10-7-plus-draft-bottom.png`），上屏多出一个空的
  「新建 Agen…」标签（`C10-8-plus-draft-top.png`，未填写，与 GATE-B 记录的形态一致）；关掉后回到原来的标签
  （`C10-9-draft-closed.png`）。
- 关下屏再开：`dual_screen_display_mode=1` → 下屏全黑 7952 字节（`C10-10-dual-off.png`）；改回 0 → 下屏
  回到「输入」标签（`C10-11-dual-on-restored.png`）。
- **crash 缓冲区全程 0 行，`am_anr` 0 次**，进程 pid 稳定（`C10-crash-anr.txt`；开始前已 `logcat -b crash -c`）。

## C11 双屏流式：通过

上屏 stop 在 GOLF 的对话、下屏打开 HOTEL 的对话页，同时给两个 agent 发「连续输出 40 行」，
两屏同时各录 14 s（`C11-top-recording.mp4`、`C11-bottom-recording.mp4`），流式正文两屏都在滚
（`C11-1-top-streaming-frame.png`、`C11-2-bottom-streaming-frame.png`）。

- `dumpsys gfxinfo sh.paseo.debug`（录制前 reset）合计 717 帧：**janky 69 帧 = 9.62%**，
  50 分位 8 ms / 90 分位 32 ms / 95 分位 40 ms / 99 分位 53 ms，丢 vsync 3 次
  （`C11-gfxinfo-raw.txt`）。
- 帧间隔（流式窗口 4–13 s）：上屏均值 19.6 ms、>33 ms 占 6.6%；下屏均值 34.1 ms、>33 ms 占 21.9%
  （`C11-frame-pacing.txt`）。**肉眼观感**：上屏滚动顺；下屏对话页在正文快速追加时能看出比上屏钝一档，
  但没有卡死或长停（最大间隔 220 ms，出现在一次整屏重排）。

---

## 造的数据与清理

- 造了 10 个 pi agent（alpha/bravo/charlie/delta/echo/foxtrot/golf/hotel/india/juliet），每个在
  `artifacts/gate-c-fixtures/<name>/` 目录里一个独立的本地工作区；JULIET 灌了 12 轮用于 20 条上限，
  HOTEL/GOLF/ECHO/DELTA 用来发起问答审批。
- 结束时：10 个 agent 全部 `archive`，11 个工作区（含 1 个早先误建的）`workspace archive`，
  `artifacts/gate-c-fixtures/` 已删除，`workspace ls` 回到原有的 5 个（`work`、`Thor-paseo` 两个、`peach` 两个）。
- 空草稿标签已关。**注意**：用 CLI 归档"上屏当前打开的那个工作区"后，上屏掉到「Workspace 不可用」
  页；点它的「返回」进了首页，`force-stop` + 重启也仍然恢复那个已归档的工作区。最后从下屏「项目」
  打开一个**原有**工作区的 agent 再「↑ 上屏打开」，上屏才回到正常状态（现在停在一个 peach 会话上，
  不是关卡开始时的 `P2-25 check` 标签）。这是归档数据带来的界面后效，不是本卡代码的问题。
- 设备设置：`stay_on_while_plugged_in` 测试期间临时 7，结束恢复 **0**（原值 0）；
  `dual_screen_display_mode` 结束 **0**（原值 0）；**没有加过 `adb reverse`**（`reverse --list` 为空）。
- 仓库内临时目录 `.thor-tmp/` 已删除；**没有重启 daemon**（全程用已连着的那个）。

## 待补测 / 没验到的

1. C6、C7、C8 的「点卡片提交」在真机上跑不通（C9 的原因），所以这三条的提交路径只能算"部分通过"。
   要真验一遍提交，得先修 C9。
2. C4 的「键盘弹起时至少能看到最后一条消息」不通过；修好后需要复测。
3. 本次没有拍屏/录屏之外的手工操作能力（用户不在家），所有点击都是 `input -d 4 tap/swipe`。
