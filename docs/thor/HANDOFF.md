# 总设计师交接文档（2026-11-08）

> 写给接任的总设计师（Opus 5.5）。用户 = 项目负责人（mailwmj），**用中文回复**。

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
| Paseo | `srv__-KdZo8yWrcE`                                                 | `srv_6ldXy4lma29O`，工作区 `wks_595408d25c87609c`（`E:\project\Thor-paseo`） |
| 能做  | 读写代码和文档、typecheck、lint、单文件测试、审查、调研、HTML 原型 | 编译 APK、adb 操作 Thor（Thor 只连在这台）、真机验收；**资源不设限**         |
| 禁止  | **任何 Gradle/APK 编译**（编译时整机挂掉过）                       | 违反隐私准则的任何事                                                         |

- **Home-PC 隐私准则（最高优先级）**：只和那边的 agent 通讯（create_agent / send_agent_prompt / get_agent_status / get_agent_activity），**绝不**查看那台电脑的 IP、网络、文件、系统或其他工作区。每张发往家里的任务卡都要带隐私和边界条款（只在仓库内工作、不扫描其他目录、不用桌面操控工具、产出里不写 IP/用户名/仓库外路径/adb 地址、缺工具就问用户）。
- 家里的工具：`scripts/thor/adb.ps1`、`gradle.ps1`、`build-fast.ps1`（改 Kotlin 后约 50 秒）、`dev-loop.ps1`（Metro 热更新不到 1 秒，上下屏都能刷新）、`build-poc.ps1`（release 完整编译约 7 分钟）。在 `thor` 分支上可用。
- 远程 agent 的提问和权限请求，`respond_to_permission` 处理不了，要用 `send_agent_prompt` 回答；`update_agent` 也只对本机有效，远程要换模型就新建。
- Home-PC 断线后，连接可能一直卡在 connecting：用 `paseo host disable/enable hst_06158809-8a9d-4f38-8709-5653ee57ce66` 强制重连；断线期间的完成通知会丢失，改用 heartbeat 检查。

## 4. 模型分工（见 DISPATCH.md）

- 前端和原型：**agy**（`antigravity/gemini-3.8-flash-high`）。调研会编造，必须由 Haiku 核查；它的截图你要亲自看。
- 后端和原生：**Sol 6.1 xhigh**（`codex/gpt-6.1-sol`）。家里的 Codex 常被 429 限流：长任务交给 DeepSeek，Sol 只写短代码并边做边提交。
- 编译、真机、长时间执行：**DeepSeek Flash**（家里 `pi/tk-DEEPSEEK/deepseek-flash`；执行用 high，诊断用 max）。
- 代码审查：公司的 **Terra**（`codex/gpt-6.1-terra`，只读）。
- 所有 Codex agent 一律用 **full-access** 模式。同时最多 10 个子 agent。
- 验收按风险分级：只有架构决策、阶段关口、交给用户用的版本，才做"独立验收（新会话）+ 审查"；普通修复卡由实现者按严格证据规则自验。

## 5. 分支

- `main`：只放文档（docs/thor）和原型（prototypes/）。上游 Paseo 的 lefthook 会在提交时跑全仓 typecheck，**只改文档的提交用 `LEFTHOOK=0`**。
- `thor`：**代码集成分支**（起点 p1-tools：双屏 PoC + F1 输入修复 + 快速迭代工具）。第 2 阶段的每张卡从 `origin/thor` 切出 `p2-xx-*`，先 `git merge origin/main`，通过后合回 `thor`。
- `upstream` = getpaseo/paseo（push 已禁用）；`origin` = 私有仓库 mailwmj/Thor-paseo。

## 6. 已经确定的技术结论（有真机证据）

- 下屏 = 同一个 ReactHost 上 `createSurface` 出的第二个 RN Surface，放在 `ty=PRESENTATION` 窗口里，两屏共享 zustand store 和 DaemonClient。
- **下屏 Presentation 从创建起就可以获得焦点**（方案 A，P1.5 验证）：键盘在下屏弹出；两个窗口的手柄键都汇总到同一个路由；按 B 不会退出。不要回到"NOT_FOCUSABLE + 输入时重建窗口"的旧方案（ANR）。
- 已知遗留：拼音组词浮层出现在下屏最左边（放在 P2-01 的 O8 查）；发送后首键 DOWN 丢失已用补发 synthetic DOWN 兜底；Terra 对 F1 的审查（`docs/thor/reviews/P1.6-F1-code-review.md`）中的 6 条重要问题分散并入了 P2 的各张卡。

## 7. 设计（P2-UX）

- 设计稿：`docs/thor/design/P2-UX.md`（v1，加上第 3a 节"走查后的修订"）。
- 上屏 = 桌面版风格的工作区标签栏（agent 会话 / 终端 / MD、HTML 预览 / 浏览器 / +），L1/R1 切标签，Select 回到上一个标签。
- 下屏 = 一排紧凑的常驻标签：**首页**（默认：只有提醒条）、工作区、文件、新建 agent、Git；底部常驻输入区（收件人胶囊"→ 项目/agent"、输入框、按住说话、发送或停止；第二行是附件、模型和思考档位、权限模式、改动统计）。审批会抢占下屏。终端标签下，第二行换成 Paseo 的 2×6 特殊键栏；L3 切换直通模式（十字键 = 方向键、A = Enter、B = Esc、X = Tab、Y = Ctrl+C），直通时特殊键栏保持可用。
- 走查（`docs/thor/design/walkthrough-v5.md`）的核心结论：**每一次输入、每个预览、每个操作都必须绑定明确可见的对象**（草稿跟着 agent、预览标签绑定 agent、项目身份可见、新建 agent = 草稿标签）。
- 原型：`prototypes/thor-p2/thor-p2.html`（**单文件**，Paseo 的 HTML 预览不加载相对路径的资源）。v5 已提交；**v6 正在由 agy 做**（实现第 3a 节加修复原型 bug）。
- 复用地图：`docs/thor/design/P2-reuse-map.md`，第 7 节列出了 19 张 P2 卡（P2-01…P2-19）及其依赖顺序。

## 8. 正在进行的任务（2026-11-09 凌晨更新）

**Codex 额度用完了（Terra、Sol 都报 out of credits），等用户充值。agy 额度也用完了（约 126 小时后重置，即 11-14 左右），前端按用户规则改由公司 DeepSeek（`pi/tb-ds/deepseek-flash`）做。**

| agent                                            | 机器                                                                           | 任务                           | 下一步                                                                                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| （重做完成，待核对；DeepSeek 接手 agy 的半成品） | 公司 worktree `p2-05-bottom-workspaces`（`6d565d665`，已 push）                | P2-05 下屏工作区标签           | Codex 恢复后 Terra 核对修改部分（对照 `docs/thor/reviews/P2-05-check.md` 的 6 条）；和 P2-06 都改了 `subagents/track.tsx`，后合并的处理冲突         |
| （已完成，待核对）                               | 公司 worktree `p2-06-bottom-composer`（`609804fa4`）                           | P2-06 下屏输入区（Terra 实现） | Codex 恢复后由 Sol 核对（用户要求核对用 Codex，不用 DeepSeek）；核对卡片照 Sol 那次的提示词（重点：目标派生、异步归属、单一编辑器、键盘、单屏不变） |
| （已完成，待核对；DeepSeek 接手 agy 的半成品）   | 公司 worktree `p2-12-approval-takeover`（`d40a4241b`，已 push）                | P2-12 审批抢占                 | Codex 恢复后 Terra 核对（重点：mutation 唯一 owner、上屏只读、连点只响应一次、队列、恢复抢占前的标签、单屏不变）                                    |
| （已完成，待核对）                               | 公司 worktree `p2-07-bottom-overlays`（`bccf7e693`，基于 P2-06 分支，已 push） | P2-07 输入区弹层（DeepSeek）   | Codex 恢复后 Terra 核对；P2-06 核对后若有改动，合并一次。合并顺序：P2-06 → P2-07                                                                    |

已完成并合进 `thor`（`925f42cbe`）：P2-01、P2-02、P2-03、P2-04、P2-20。P2-04 的已知缺口移交 P2-09。

**需要用户做的**：给 Codex 充值；把 Thor 上的 `sh.paseo.debug` 和一个 daemon 配对一次（之后家里的 agent 才能做带真实工作区的真机验证，包括 P2-02 遗留的 V8）。

## 9. 接下来的路线

1. 处理完 v6 → 请用户体验并定稿设计（可能还要小改）。
2. P2-01 完成 → 审查 → 按结论写 P2-02（正式的双屏状态加单屏回退，并入 F2：PoC 开关隔离 B1、生命周期 I2–I6）、P2-03（跨 root 的 dispatcher 和编辑身份）。这三张是地基，可以在用户定稿 UI 之前推进。
3. 设计定稿后，再按复用地图推进 P2-04…P2-18，最后由 P2-19 做阶段关口验收。
4. 第 3 阶段：网页流量走 Paseo 连接（扩展用户自己写的 `github.com/mailwmj/paseo-ssh-browser` 插件）。

## 10. 关键文档索引

- 计划和决策记录：`docs/thor/PLAN.md`
- 派活规则：`docs/thor/agents/DISPATCH.md`；经验：`docs/thor/agents/lesson.md`；pi 的用户级准则：`docs/thor/agents/pi-user-AGENTS.md`（已安装到家里的 `~/.pi/agent/AGENTS.md`）
- 编译：`docs/thor/BUILD.md`
- 真机事实：`thor-results/T0/SUMMARY.md`；各阶段结果在 `thor-results/` 下（在 `thor` 分支）
- 审查：`docs/thor/reviews/`；任务卡：`docs/thor/specs/`；设计：`docs/thor/design/`
