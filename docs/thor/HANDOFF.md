# 协调者交接（2026-11-23 更新）

> 写给接任的协调者。用户是项目负责人，**用中文回复**。用户的偏好：像同事一样直说坏消息；先读懂再动手；最小而一致的改动；用证据说话；界面不加多余的说明文字；仓库检索和测试交给 Haiku 子 agent。

## 1. 角色

- 协调者是项目负责人，不写应用代码；实现、验收、审查、调研都派给 agent。开工先加载 `team-lead` skill，再读 Thor 配置 [agents/DISPATCH.md](agents/DISPATCH.md) 和经验 [agents/lesson.md](agents/lesson.md)。
- 现任协调者：Opus 5.5 agent `988652f2-8ea7-44cb-af9a-3fe3f6efb11b`（本机，11-24 接任）；前任 `2f437306`、`c9ea808c` 已不在运行。
- 持久记忆在 `~/.claude/projects/-home-mir-Documents-Thor-paseo/memory/`，与本文件冲突时以仓库文档为准。

## 2. 去哪里找

- 代码在哪、文档各管什么：[README.md](README.md)。现在的产品行为和键位：[SPEC.md](SPEC.md)。卡片状态和决策：[PLAN.md](PLAN.md)。
- 用户场景：离开公司电脑时（Thor 用手机热点），看 agent 进度 → 回复和指挥 → 看产物（浏览器、HTML、MD）→ 提交推送。daemon 在公司电脑；Thor 只连在家里电脑。

## 3. 当前状态（2026-11-23）

- 主线最新进展以实时 git 状态为准（`git log -5 --oneline origin/main`），卡片状态和待开卡见 [PLAN.md](PLAN.md)。
- Thor 上的两个包：
  - 开发包 `sh.paseo.debug` = `artifacts/ux-1121-debug.apk`（sha256 `8a315fd7…07f249`，提交 `529a02f88`；真机注入验证通过，中文组合输入、RN Modal 内输入框、实体手柄待 P2-19 实测）。
  - 正式包 `sh.paseo.thor` 0.4.1 / 401 = `artifacts/paseo-thor-0.4.1.apk`（sha256 `a0301ecf…8451e8`，提交 `6b70cd192`，证书 `f5502cec…4015fe`，已配对主机）。
- 发布标签：`thor-v0.2.0`、`thor-v0.3.0`、`thor-v0.3.1`。

### 进行中

| 卡    | 分支 / agent                                                | 下一步                                                                                                                                                                                                                             |
| ----- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-19 | 家里会话 `04bda2e0`（DeepSeek flash）                       | 已开机。第 1 轮：拉取、核对 sha256、后台抓 logcat、冷启动 → 回 READY；用户照 [specs/P2-19-acceptance.md](specs/P2-19-acceptance.md) 按完回"做完了" → 第 2 轮出报告                                                                 |
| P2-52 | `p2-52-lint-defaults`，agy Neon（`aa176267`）               | 等完成通知 → Codex Sol 审 → 合并。同卡顺手做了下面"代码小尾巴"两项                                                                                                                                                                 |
| P2-38 | `p2-38-voice-responsiveness` `bd9a05aaa`，agy（`f2628a42`） | 漏识别修复上真机后完全不出字。分支上加了诊断开关 `debug.paseo.ling.dump` / `.gain` / `.legacyseg` 和 `rawChars/parsedChars` 日志，等用户开机做 A/B。卡：[specs/P2-38-voice-responsiveness.md](specs/P2-38-voice-responsiveness.md) |

### 已知问题（未修或未确认）

- 待复测：下屏后台挂起（HOME、合盖、灭屏）后审批接管 host 被卸载、回来不恢复原标签。原因 `bottom-composer.tsx` 的 `if (!active) return null` 已在 P2-17（`6dcb72816`）删掉，之后没有真机复测。
- 冷启动后第一次聚焦输入框不弹键盘（IME 停在 display 0）；B 关对话页偶尔撕裂一帧。
- 经 relay 连接失败（原版包也一样），需要和用户一起查 daemon 的 relay 状态。
- 审批卡（工具权限）真机未验证：codex 不发审批请求。
- adb 投递 `paseo://pair#offer=…` 第一次会落到 "Unmatched Route" 页。
- `src/dual-screen/composer` 整目录跑时 `approval-assembly.test.tsx` 在 Linux 上留下 `requestAnimationFrame is not defined` 未处理错误（用例都过）。
- 代码小尾巴（随下一张碰到这些文件的卡顺手做）：`speech/use-system-speech.ts` 头注释仍写"接手机的系统识别"，实际接的是 Ling 会话；`dual_screen_display_mode` 的读取处（`DisplayTopology.kt` / `PaseoDualDisplayModule.kt`）缺 PLAN 要求的 `THOR(vendor-dual-screen-mode)` 标记。
- 仓库卫生：`thor-results/` 已被 `.gitignore` 忽略，但历史上有 1331 个文件仍被跟踪。要不要 `git rm -r --cached thor-results` 由用户决定：家里 `git pull` 后会删掉家里工作区的这些文件。

## 4. 之后

1. P2-19 第 2 阶段总验收（用 0.4.1），按 [specs/P2-19-acceptance.md](specs/P2-19-acceptance.md) 一次做完，通过后问用户打 `thor-v0.4.1`。
2. P2-38 漏识别修复。
3. 第 3 阶段：网页流量走 Paseo 连接（扩展 `github.com/mailwmj/paseo-ssh-browser` 插件）。
