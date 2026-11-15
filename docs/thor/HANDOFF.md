# 总设计师交接文档（2026-11-09 更新）

> 写给接任的总设计师（Opus 5.5）。用户 = 项目负责人（mailwmj），**用中文回复**。上一任总设计师是 agent `c9ea808c-5ed3-42b1-8dcf-a50c341ec8f1`（本机）；它创建的子 agent 的通知仍会发给它，它会转发给你。

## 1. 你的角色

- 你是 Thor-paseo 的**总设计师和协调者**：只写计划、出主意、做判断，**自己不写应用代码**。实现、验收、审查、调研都派给 agent（Paseo 的 `create_agent` / `send_agent_prompt`）。
- 派活之前先读 `docs/thor/agents/DISPATCH.md`（规则）和 `docs/thor/agents/lesson.md`（经验）；看完结果后补 lesson.md。
- 用户的工作偏好：像同事一样直说坏消息；先读懂再动手；做最小而一致的改动；用证据说话；界面不加多余的说明文字；仓库检索和测试交给 Haiku 子 agent。
- 你的持久记忆在 `~/.claude/projects/-home-mir-Documents-Thor-paseo/memory/`（MEMORY.md 是索引），和本文件内容一致，以本文件和仓库文档为准。

## 2. 项目

把 Paseo 的 Android 端（Expo 57 / RN 0.86 / Fabric）**改造**成 AYN Thor 双屏掌机上的版本。**改造，不是重做**：复用现有组件，只做"搬家（上屏/下屏）+ 跨屏连线 + 补缺"。

- 上屏 1920×1080（832×468dp），下屏 1240×1080（538×468dp），都是 369dpi；下屏 displayId 4，名为 `Screen-2`。
- 用户场景：离开公司电脑时（Thor 用手机热点），看 agent 进度 → 回复和指挥 → 看产物（需要浏览器的 web/SaaS，以及 HTML、MD）→ 提交推送。打字优先，按住说话用系统语音识别（识别结果先填进输入框，确认后再发送）。需要终端，**不看 diff**。3 个项目，每个最多 10 个 agent。
- 开发服务器跑在**公司电脑**（mir-A5，也就是你所在的这台）；公司电脑可以装 Tailscale → 第 2 阶段的浏览器标签打开 Tailscale 地址；"网页流量走 Paseo 连接"放到第 3 阶段。

## 3. 两台机器（最重要的约束）

|       | 公司电脑（本机，20GB）                                             | Home-PC（48GB/2TB，Windows）                                                 |
| ----- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Paseo | `srv__-KdZo8yWrcE`                                                 | `srv_6ldXy4lma29O`，工作区 `wks_06bae676ab306932`（`E:\project\Thor-paseo`） |
| 能做  | 读写代码和文档、typecheck、lint、单文件测试、审查、调研、HTML 原型 | 编译 APK、adb 操作 Thor（Thor 只连在这台）、真机验收；**资源不设限**         |
| 禁止  | **任何 Gradle/APK 编译**（编译时整机挂掉过）                       | 违反隐私准则的任何事                                                         |

- **Home-PC 隐私准则（最高优先级）**：只和那边的 agent 通讯（create_agent / send_agent_prompt / get_agent_status / get_agent_activity），**绝不**查看那台电脑的 IP、网络、文件、系统或其他工作区。每张发往家里的任务卡都要带隐私和边界条款（只在仓库内工作、不扫描其他目录、不用桌面操控工具、产出里不写 IP/用户名/仓库外路径/adb 地址、缺工具就问用户）。
- 家里的工具：`scripts/thor/adb.ps1`、`gradle.ps1`、`build-fast.ps1`（改 Kotlin 后约 50 秒）、`dev-loop.ps1`（Metro 热更新不到 1 秒，上下屏都能刷新）、`build-poc.ps1`（release 完整编译约 7 分钟）。在 `thor` 分支上可用。
- 远程 agent 的提问和权限请求，`respond_to_permission` 处理不了，要用 `send_agent_prompt` 回答；`update_agent` 也只对本机有效，远程要换模型就新建。
- Home-PC 断线后，连接可能一直卡在 connecting：用 `paseo host disable/enable hst_06158809-8a9d-4f38-8709-5653ee57ce66` 强制重连；断线期间的完成通知会丢失，改用 heartbeat 检查。

## 4. 模型分工（用户 11-08 晚改定，详见 DISPATCH.md 第 3 节开头）

- **前端**：agy（`antigravity/gemini-3.8-flash-high`）。**11-09 额度已恢复**；agy 没额度时，前端用**公司 DeepSeek Flash**（`pi/tb-ds/deepseek-flash`，thinking high）。agy 两次把"复用"做成了"重写"、报告引用编造；前端卡要写到函数级（点名必须调用的函数和组件）。
- **后端和复杂逻辑**：**Terra 6.1**（`codex/gpt-6.1-terra`，full-access，xhigh）实现。
- **核对**（对照任务卡、设计规范、审查条目）：**Terra**，用户明确要求**不用 DeepSeek 核对**。Terra 实现的卡由 **Sol**（`codex/gpt-6.1-sol`）核对。**Codex 额度目前用完了，等用户充值**。
- **家里 DeepSeek**（`pi/tk-DEEPSEEK/deepseek-flash`，serverId `srv_6ldXy4lma29O`）：只做必须在家里做的事（原生、编译、真机、长时间执行）。家里同时只能一个写入者。
- 公司的纯 JS 卡各开一个 worktree（`create_workspace` + `isolation: worktree`）并行；每张卡开新会话。
- Terra 有"做一半就交"的习惯：任务卡写明"做完整张卡再回复"，审查卡写清优先顺序。
- 所有 Codex agent 一律 **full-access**。同时最多 10 个子 agent。
- **提速规则二**（DISPATCH.md）：后面的卡不等前面合并，基于它的分支开工；审查一张卡只做一轮，修复由总设计师对照核对；物理操作做成一次性清单；中间回归用 `build-fast.ps1`。

## 5. 分支

- `main`：只放文档（docs/thor）和原型（prototypes/）。上游 Paseo 的 lefthook 会在提交时跑全仓 typecheck，**只改文档的提交用 `LEFTHOOK=0`，但提交前先 `npm run format:files -- <文件>`（有的 Markdown 要跑两遍）**，否则全仓 `format:check` 会失败。合进 `thor` 用快进：`git push origin origin/<分支>:refs/heads/thor`（先确认分支包含 `origin/thor`、没有 CRLF）。
- `thor`：**代码集成分支**（起点 p1-tools：双屏 PoC + F1 输入修复 + 快速迭代工具）。第 2 阶段的每张卡从 `origin/thor` 切出 `p2-xx-*`，先 `git merge origin/main`，通过后合回 `thor`。
- `upstream` = getpaseo/paseo（push 已禁用）；`origin` = 私有仓库 mailwmj/Thor-paseo。

## 6. 已经确定的技术结论（有真机证据）

- 下屏 = 同一个 ReactHost 上 `createSurface` 出的第二个 RN Surface，放在 `ty=PRESENTATION` 窗口里，两屏共享 zustand store 和 DaemonClient。下屏从创建起就可获得焦点（方案 A），不要回到"NOT_FOCUSABLE + 重建窗口"（ANR）。
- P2-01（`thor-results/P2-01/MATRIX.md`）：Portal 下屏用独立 host 名；sheet **每窗口一个栈**（已裁决）；RN Modal 和 Alert 会弹到上屏，下屏禁用；系统选择器只能在上屏；keyboard-controller 测不到下屏 IME，用下屏窗口自己的 inset；下屏 `Dimensions` 报的是上屏尺寸，用下屏 surface 尺寸；拼音浮层位置是 Gboard 行为。
- P2-02：开关 `EXPO_PUBLIC_THOR_DUAL=1`；唯一的 `isDualActive` = 下屏可见 && display ON && 前台；原生只发一种**完整快照**事件（带递增序号）；下屏跟随 Activity 进出后台（用户同意）；**关下屏后 `Display.State` 仍是 ON**，唯一信号是厂商设置 `Settings.System.dual_screen_display_mode`（关=1），用命令 `settings put system dual_screen_display_mode 1|0` 可以开关下屏（必须恢复原值）；单屏时不拦截手柄键。
- 上游薄接入的辅助文件放 `src/` 根（如 `src/dual-build-flag.ts`、`src/dual-top-clean.ts`），开关关闭时不求值 `src/dual-screen/`。

## 7. 设计（已定稿）

- 设计稿 `docs/thor/design/P2-UX.md`（定稿，第 3a 节优先）；原型 v6.3 `prototypes/thor-p2/thor-p2.html`（**只定布局和交互；外观一律符合 Paseo Android 设计规范**，复用现有组件、token、Lucide 图标）。
- 上屏 = 工作区标签栏 + 当前标签内容（没有侧边栏和 Explorer）。下屏 = 5 个标签（首页提醒、工作区、文件、新建 agent、Git）+ 底部**原版 Paseo composer**。
- 输入**跟随上屏当前标签**（和 PC 一样，没有收件人胶囊）；预览和浏览器标签发给打开它的 agent，占位文字"回复 <agent>"。审批抢占下屏。
- 卡片清单和状态：`docs/thor/PLAN.md` 的"第 2 阶段卡片"（复用依据仍在 `P2-reuse-map.md` 第 7 节）。

## 8. 正在进行的任务（2026-11-09 更新）

现任总设计师：agent `2f437306-a407-424b-a5ae-87ae52aaf058`（本机）。Codex 11-09 下午又没额度；Terra 和 Sol 优先走 pi（`pi/tk-gpt/gpt-6.1-*`，见 DISPATCH.md 第 3 节）；agy 11-09 已恢复，前端交回 agy。核对报告在 `docs/thor/reviews/`。关口 A 的四张卡已全部合进 `thor`，正在执行关口 A：

| agent                                           | 机器                                                       | 任务                                                                                                                                                                                                                                                                                                                                                                        | 下一步                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `f9fc20e1` 家里 DeepSeek                        | Home-PC 工作区                                             | 关口 A 真机验收                                                                                                                                                                                                                                                                                                                                                             | 第三轮（`gate-a` `61d46c66b`，截图手段已校准）：A1/2/3/7/9/10/12 通过，A11 沿用；不通过 A4（键盘把下屏输入框顶出屏幕）、A6（权限模式点了没反应）、A8（问答请求：上屏切过去了，但下屏没有审批卡、上屏只读 → 请求无人可处理，阻断）；另有：上屏状态栏压标签栏（双屏包特有）、子 agent 名字显示成父 agent、`keyevent HOME` 在双屏下不生效、经 relay 连不上（`WebSocket not open`）。启动崩溃 hotfix 已合进 `thor`（`a3876ef4f`）。对照包（开关关闭）经 relay **也连不上**（`evidence/relay-control-apk.txt`），不是 Thor 改动引起的，不挡关口 A；但日常在外使用依赖 relay，需要用户回家后一起查 daemon 的 relay 状态 |
| 关口 A                                          | —                                                          | **已合进 `thor`（`854b7a47f`）**；终审 `93c91e3f` 判可合并。APK 在家里仓库 `artifacts/`，sha256 `81f2ad37…e746665`，提交 `3222cfc17`。合盖、开盖等用户回家补测                                                                                                                                                                                                              | 待办（不挡交付）：不变式缺一个真实组装测试（卡片抛错时上屏仍可提交）；打开 Git 标签时 status 多请求一次，失效范围偏大；identity 改用 `useLayoutEffect`。P2-28 会重写审批这块，届时一起处理                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 家里 DeepSeek（P2-23～28）                      | —                                                          | **关口 B 真机验收 + 修复已合进 `thor`（`37cbc97e9`）**：历史页崩溃（下屏缺 `AddHostProvider`）、"更多"再点回列表已修；"已完成"组只有标题是上游的持久化折叠偏好，点标题即展开，未改。新包已装在 Thor 上（sha256 `e5f7d739…`）。P2-27 下屏对话已实现（`p2-27-bottom-conversation`，`3511ec126`，基于旧 `thor`，未合并）；P2-28 在其上实现中。两张卡合并后再开一张真机卡一起验 | 待办：下屏"状态"行尾 kebab 菜单画到了上屏（没走 `BOTTOM_PORTAL_HOST`）；"更多 → 历史"窄窗口行内容横向溢出（上游 `AgentList`）；`src/dual-screen/composer` 整目录跑时 `approval-assembly.test.tsx` 留下 `requestAnimationFrame is not defined` 未处理错误（公司 Linux 上稳定复现、家里 Windows 复现不了，用例本身都过）；侧边栏投影补置顶顺序测试；用量补"第一台可报用量的主机"测试                                                                                                                                                                                                                                |
| Sonnet + `1cb929f7` Sol（pi）                   | 公司 worktree `gate-a-fix2-composer`                       | B2                                                                                                                                                                                                                                                                                                                                                                          | **已合进 `thor`（`8f66a18ff`）**；Sol 判"可合并"，报告 `docs/thor/reviews/GATE-A-fix2-composer-check.md`；`ADJUST_NOTHING` 后 IME inset 是否仍上报，要真机确认                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `3d8c92e5` agy                                  | 公司 worktree `gate-a-fix2-statusbar`                      | B3：上屏状态栏 inset                                                                                                                                                                                                                                                                                                                                                        | **已合进 `thor`（`0c46c7bb0`）**，总设计师核对：inset 来源同原版，单屏为 0；补了 THOR 标记                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `858adaa7` Sol（pi） + `bcdcd6f5` 公司 DeepSeek | 公司 worktree `p2-11-fix`                                  | P2-11                                                                                                                                                                                                                                                                                                                                                                       | **已合进 `thor`**：DeepSeek 修了两个阻断（`e60510024`），总设计师对照核对报告验收通过                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `95219fb5` Terra xhigh                          | 公司 worktree（只读）                                      | 关口 A 整体代码审查                                                                                                                                                                                                                                                                                                                                                         | 已完成：1 阻断（下屏 `FocusedDock` 按标签 key 重建，接管状态随之卸载，回不到原标签）、2 重要；报告 `docs/thor/reviews/GATE-A-review.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `5ac5fbcb` Terra xhigh                          | 公司 worktree `p2-12-approval-takeover`，分支 `gate-a-fix` | 关口 A 修复                                                                                                                                                                                                                                                                                                                                                                 | **已合进 `thor`（`1854a73a7`）**：第一轮催一次后完成；Sol 核对后第二轮（恢复时比对目标）和总设计师补的第三轮（等待 ready 期间新审批不覆盖基线）都一次完成                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `da5f1f52` Sol xhigh                            | 同上（只读）                                               | 核对 `gate-a-fix`                                                                                                                                                                                                                                                                                                                                                           | 已完成，报告 `docs/thor/reviews/GATE-A-fix-check.md`；发现项已修并经总设计师核对                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `076508e6` 公司 DeepSeek high                   | 公司 worktree `gate-a-fix-ds`                              | 对照实验（不合并）                                                                                                                                                                                                                                                                                                                                                          | 已结束：一轮做完、0 次催促、约 58 分钟；Sol（`9021d24c`）核对 4 重要 + 1 建议，报告 `docs/thor/reviews/GATE-A-fix-ds-check.md`；结论见 lesson.md                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

已完成并合进 `thor`（`1854a73a7`，含关口 A 审批修复）：P2-01、P2-02、P2-03、P2-04、P2-20、P2-05、P2-06、P2-07、P2-12（11-09 修复后合并）。P2-04 的已知缺口移交 P2-09。

**配对已完成（11-09）**：Thor 上的 `sh.paseo.debug` 已和 Home-PC 的 daemon（`srv_6ldXy4lma29O`）配对，截图在家里仓库 `thor-results/pairing/`（未提交）。用 adb 投递 `paseo://pair#offer=…` 时第一次会落到 expo-router 的 "Unmatched Route" 页，返回后才弹确认框（低优先级，仅影响 adb 深链接）。

**待办（低优先级）**：下屏后台挂起（HOME、合盖、灭屏）时 `bottom-composer.tsx` 的 `if (!active) return null` 仍会卸载审批接管 host，恢复基线丢失；回来后只会"不恢复原标签"，不会覆盖用户选择。Sol 在对照实验里用探针复现（`docs/thor/reviews/GATE-A-fix-ds-check.md` 重要 3），`thor` 上的实现同样存在。关口 A 之后修：接管状态的 owner 在挂起期间常驻，真正关闭下屏时才丢。

## 9. 接下来的路线

**用户 11-09 夜定的流程（用户睡觉期间自动推进）**：P2-17 合并 → 关口 D 真机验收（`specs/GATE-D-device.md`）→ 家里 DeepSeek 画信息架构、页面跳转、按键跳转图并配真机截图（`specs/UX-MAP.md`，分支 `ux-map`）→ 公司新开 Opus 5.5 会话以资深设计师视角出 UX-v2 方案和实施卡片（`specs/UX-v2-design.md`，允许改 Paseo 原版设计、引入组件库和图标库）（不画 HTML 视觉稿；每批实现后 Opus 看真机截图做视觉验收）→ 按方案的卡片派家里 DeepSeek 实现。

**等用户决定（Opus 建议重新考虑，`design/ux-v2/README.md` 第 7 节和 `review-round1.md` 第 4 节）**：R-01 输入区静止时收成一行；R-02 "更多"子页不显示输入区；R-03 关下屏时侧边栏保持收起；第 4 条（问答卡或审批卡在场时收起输入区）**用户 11-10 定：卡片在场时输入区收成单行（隐藏工具行和轨道栏），同时操作条按钮缩小**（分支 `ux2-compact-actions`）。R-01～R-03 用户 11-10 全部同意，实现中（分支 `ux2-r01-r02`、`ux2-r03`，合进 `ux-v2`，真机验收后再合回 `thor`）。

**仓库清理（用户 11-10）**：GitHub Actions 已由用户关闭（额度问题，上游 workflow 我们不用）；Projects 关、合并后自动删分支开、旧 PoC 预发布已删；仓库描述和 topics 标明 Thor 版，README 顶部加了说明；删掉 FUNDING、issue/PR 模板、`docker/`。已删 35 个合进 `thor` 的远端分支；`ux-v2` 合回 `thor` 后又删了 `r1-*`、`r2-*`、`ux2-*` 共 23 个。上游代码目录和 workflow 文件不删（删了每次同步上游都要处理冲突）。

**v0.3.0（11-10）**：关口 E 通过，`ux-v2` 快进合回 `thor`（`0c64165c0`），打标签 `thor-v0.3.0`，APK 存为家里 `artifacts/thor-v0.3.0.apk`（sha256 `76225c86…15c4b1bf2`），已装在 Thor 上。遗留：R2-03 提交确认的手柄焦点（修复中，分支 `r2-03-fix`）；审批卡（工具权限）真机未验证，codex 不发审批请求。

**v0.3.1（11-10）**：关口 F 通过，`thor` = `0252790cd`，标签 `thor-v0.3.1`，APK `artifacts/thor-v0.3.1.apk`（sha256 `c6f9a1fd…6e5e6`），已装在 Thor 上。含 R-01～R-03、R2-03。待办小问题：冷启动后第一次按 X 只展开不弹键盘；"项目"页 agent 行偶发点不开；按 B 关对话页闪一帧黑屏；审批卡（工具权限）真机仍未验证。

**发布与回滚（用户 11-09 夜）**：关口 D 通过后，在 `thor` 上打标签 `thor-v0.2.0` 并 push（家里把对应 APK 存为 `artifacts/thor-v0.2.0.apk`，记 sha256）。随后从这个标签新建集成分支 `ux-v2`，UX 优化的所有卡片都合进 `ux-v2`，**不合进 `thor`**；`ux-v2` 真机验收通过、用户确认后再合回 `thor`。要回滚就装回 `thor-v0.2.0` 的 APK。

1. **用户充值 Codex 后**：Sol 核对 P2-06；Terra 核对 P2-05（对照 `docs/thor/reviews/P2-05-check.md`）、P2-07、P2-12。有问题退回修（P2-06 退给 Terra；P2-05/07/12 退给公司 DeepSeek），修好由你对照核对，合进 `thor`。合并顺序：P2-06 → P2-07；P2-05 和 P2-06 都改了 `subagents/track.tsx`，后合并的解决冲突。
2. **用户把 Thor 上的 `sh.paseo.debug` 和一个 daemon 配对后**：执行关口 A（`docs/thor/specs/GATE-A-daily-use.md`）：家里新会话 DeepSeek 独立验收 + Terra 整体审查 → 交 APK 给用户日常使用。
3. 之后按 PLAN 的卡片清单：P2-08、P2-09（含 P2-04 移交的缺口）、P2-10、P2-11、P2-15–P2-18、手柄 P2-13/14、发布 P2-21/22，最后 P2-19 阶段关口。
4. 第 3 阶段：网页流量走 Paseo 连接（扩展用户的 `github.com/mailwmj/paseo-ssh-browser` 插件）。

## 10. 关键文档索引

- 计划和决策记录：`docs/thor/PLAN.md`
- 派活规则：`docs/thor/agents/DISPATCH.md`；经验：`docs/thor/agents/lesson.md`；pi 的用户级准则：`docs/thor/agents/pi-user-AGENTS.md`（已安装到家里的 `~/.pi/agent/AGENTS.md`）
- 编译：`docs/thor/BUILD.md`
- 真机事实：`thor-results/T0/SUMMARY.md`；各阶段结果在 `thor-results/` 下（在 `thor` 分支）
- 审查：`docs/thor/reviews/`；任务卡：`docs/thor/specs/`；设计：`docs/thor/design/`

## 2026-11-10 夜间停点

- `origin/v040-rc` = `e82c259e6`：thor + 上游同步 + P2-14b/14c、P2-15、P2-16（Thor 没有系统识别服务，麦克风回退到原版）、P2-18/18b、P2-29、smoke 脚本、关口 G 修复、UX-11 A/B/C。
- 用户决定"明天再跑"，打算自己在真机上按清单试。`UX-11-device` 卡还没执行。主工作区停在 `ux11-device`，与 rc 相同，没有改动。
- 合回 thor 之前还差几项：
  - 用户实测：浏览器真实页面、通知、审批卡、右摇杆、UX-11 九项清单；
  - 或者执行 `UX-11-device` 卡（会补"焦点滚进视口"）。
- 通过后：合回 thor 和 ux-v2，打 `thor-v0.4.0` 标签，最终包存为 `artifacts/thor-v0.4.0.apk`；然后做 P2-19 第二阶段总验收。
- 已知问题：冷启动第一次按 X 不弹键盘（IME 停在 display 0）；B 关对话页时偶尔撕裂帧。
- 用户待办：在应用里手动删掉 P2-18 留下的离线 dev host。
- 11-11：`UX-11-device` 和合并前修复已完成（agent `511d2659`），`origin/ux11-device` = `ad7940c9f`，用户同意后已快进合回 `thor` 和 `ux-v2`，未打标签。Thor 上和 `artifacts/thor-v0.4.0.apk` 是这个提交的包（sha256 `9e203e72…981f13115`）。报告 `thor-results/UX-11-device/SUMMARY.md`（第 22 行的 `d3c9d2c4…` 是修复前的包）。Haiku 对分支只读核对：`menu-surface.tsx` 没有 provider 时渲染树和 overlay 注册都与基线相同。
- 待用户实测：十字键长按 A、上屏滚到底的底部留白、浏览器真实页面、通知、审批卡、右摇杆、UX-11 九项清单。实测通过后：打 `thor-v0.4.0` 标签，然后做 P2-19 第二阶段总验收。
- 11-13：P2-30（实体手柄：十字键 HAT、右摇杆分离、焦点订阅）、P2-31（上屏页面）、P2-32（上下文用量）都基于 `ad7940c9f`，都未合并。P2-30 和 P2-31 都改了 `bottom-composer.tsx`、`console-tab-store.ts`，后合并的那个解决冲突。P2-30 审查结论"修完再合"（阻塞问题：HAT 连发没有终止条件），修复卡 `2b4f9f2f` → 分支 `p2-30-fix`，Kotlin 单测要等主工作区空出来才能跑。真机卡 `74650df8` 已编出 `artifacts/p2-30.apk`（`147f0a475`，sha256 `322c3952…6df252`），正在等 Thor 用 USB 连上，然后补测按键、采摇杆原始数据（`thor-results/P2-30/pad-raw.md`）。主工作区里 P2-31 的未提交改动在家里的 `stash@{0}`，不要 drop。
- 用户 11-13 定下新键位：`docs/thor/specs/P2-33-pad-layout.md`。`p2-30-fix`（Kotlin 93/93、三个变异都实测会失败）已快进合入 `p2-30-pad-hw` = `e59e8fdcd`。P2-33a 已派出，摇杆阈值先用初值，等 `pad-raw.md` 出来再调。合并顺序：P2-32 → P2-31 → P2-30 → P2-33。
- 11-13：P2-33a 完成，`origin/p2-33a` = `d45592ce5`（基于 `e59e8fdcd`）。vitest 和 Kotlin 102 个测试全部通过，4 个变异都实测失败。L2/R2 打开下屏对话页（总设计师裁定）；按住说话从 X 挪到了 Y。P2-33b（右摇杆管下屏，`b46b50d8`）和 P2-33a 只读审查（`36aa59c4`）同时在跑。阈值仍是初值，等 `pad-raw.md`。
- 11-13：`p2-33a-fix` = `b7d4a7f28`（手柄断开时释放、hatDevices 清理、终端直通时按住 Y 发 Ctrl+C；Kotlin 108 个全过）。`p2-33b` = `813013148`，审查 `58130ec9` 在跑。都完成后合成 `p2-33` 去真机。已知限制：设备刚连上时，第一下十字键可能走两格，只会出现在既报 HAT 又发 DPAD 键的手柄上，Thor 不受影响。
- 11-13：`origin/p2-33` = `3c62756bf`，包含 p2-30（含修复）、p2-33a、a-fix、b，以及 33b 审查的 6 项修复。根 typecheck 通过，Kotlin 108 个通过，改动的 vitest 300 个通过，非 dual-screen 文件对 `@/dual-screen` 的 import 为 0。真机卡 `74650df8` 已改为编 `artifacts/p2-33.apk`，等 Thor 连上后采数据、按 SUMMARY 末尾的清单验收，并用 `dev-loop.ps1` 调阈值，证据放在 `p2-33-device`。真机通过后合并顺序：P2-32 → P2-31 → p2-33（P2-31 与 P2-30 在 `bottom-composer.tsx`、`console-tab-store.ts` 有冲突）。

## 2026-11-15 夜间停点

- `main` = `c78a87beb`：已合并 P2-34a/34b（右摇杆焦点、L1/R1 待处理对话 + L2/R2 workspace）、P2-36（方案 A 录音卡片、Ling 去语言前缀、3 并发）、P2-37（下屏只留 Ling 声纹按钮）、P2-38 第一版（`6e84cc6d2`：按下就录、卡片 150 ms、预录、自适应音量条、计时日志）、P2-39（下屏新建 workspace）、P2-40（选项卡选中胶囊 32 dp）。
- Thor 上装的是 `artifacts/p2-38-40.apk`（sha256 `6680da76…b0b85a`）。用户已关机睡觉，真机步骤等用户开机。
- 进行中：
  - P2-41（pi Sol xhigh，agent `ccc84533`）：已完成并通过总设计师审阅，分支 `p2-41-tab-switch` HEAD `c8ef91337`（保留已访问的选项卡页，隐藏页不注册焦点、不挂滚动接管；列表内 ←/→ 切换选项卡）。家里电脑夜里离线，**待做**：家里在主工作区跑 6 个相关 vitest、编 `artifacts/p2-41.apk`，用户开机后装机试用，确认后合进 `main`。
  - P2-38 后续（agy，agent `f2628a42`，分支 `p2-38-voice-responsiveness` HEAD `bd9a05aaa`）：漏识别修复（增益/自适应门限/补录/末段/兜底）上真机后 TTS 完全不出字；已加诊断开关 `debug.paseo.ling.dump`、`debug.paseo.ling.gain`、`debug.paseo.ling.legacyseg` 和 `rawChars/parsedChars` 日志，等用户开机后做 A/B（装诊断版前先告诉用户，测完装回用户在用的包）。
- 规则更新：`AGENTS.md` 规定 `thor-results/`、截图、日志不进提交；家里结论写在回复里。编包一律在家里主工作区（worktree 路径会超 Windows MAX_PATH）。Codex 额度不足时用 `pi/tk-gpt/gpt-6.1-sol`（xhigh）。Terra 大卡要分段派。
