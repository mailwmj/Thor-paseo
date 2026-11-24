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

| 卡            | 分支 / agent                                                   | 下一步                                                                                                                                                                                                                             |
| ------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-19         | 家里会话 `04bda2e0`（DeepSeek flash）                          | 暂停（11-24 用户）。重开时：让 `04bda2e0` 重开 logcat、冷启动、回 READY，再请用户照 [specs/P2-19-acceptance.md](specs/P2-19-acceptance.md) 按键。该会话在 App 里不可见（所属工作区已失效）                                         |
| P2-51 / P2-53 | 家里 `04bda2e0`（DeepSeek flash）                              | 两张都已合；家里实测 P2-51 截图检查（含注入假图）、P2-53 debug 包配对深链（冷启动/运行中），并装 lefthook。不需要用户按键                                                                                                          |
| P2-55         | 本机 agy Neon `1358579c`，`.thor-tmp/p2-55-dual-overlays-test` | 等完成通知 → Sol 审 → 合并                                                                                                                                                                                                         |
| P2-38         | `p2-38-voice-responsiveness` `bd9a05aaa`，agy（`f2628a42`）    | 漏识别修复上真机后完全不出字。分支上加了诊断开关 `debug.paseo.ling.dump` / `.gain` / `.legacyseg` 和 `rawChars/parsedChars` 日志，等用户开机做 A/B。卡：[specs/P2-38-voice-responsiveness.md](specs/P2-38-voice-responsiveness.md) |

### 已知问题（未修或未确认）

- 待复测：下屏后台挂起（HOME、合盖、灭屏）后审批接管 host 被卸载、回来不恢复原标签。原因 `bottom-composer.tsx` 的 `if (!active) return null` 已在 P2-17（`6dcb72816`）删掉，之后没有真机复测。
- 运行时 `src/utils/web-focus.ts` 的 `focusWithRetries` 没有取消句柄，卸载后最多再重试 1.5 秒（P2-54 审查发现；`src/composer/index.tsx` 约 1686 行丢弃了它返回的取消函数；只在测试里造成过问题）。
- **CI 没在跑**：仓库 GitHub Actions 自 11-15 起关闭，`ci.yml` 的 `app-tests` 没有运行记录；lefthook 的 pre-commit 只跑格式、lint、typecheck，pre-push 只跑 THOR 标记检查，都不跑 app 单测。P2-55 那个失败用例因此在 main 上挂了 9 天没人发现。用户 11-24 定：发版前跑全量（P2-56）；0.4.1 的发版前全量单测在 `6b70cd192` 上补跑，结果并入 P2-19。
- 冷启动后第一次聚焦输入框不弹键盘（IME 停在 display 0）；B 关对话页偶尔撕裂一帧。
- 经 relay 连接失败（原版包也一样），需要和用户一起查 daemon 的 relay 状态。
- 审批卡（工具权限）真机未验证：codex 不发审批请求。
- adb 投递 `paseo://pair#offer=…` 第一次会落到 "Unmatched Route" 页（P2-53 已合，待真机验证）。

## 4. 之后

1. P2-19 第 2 阶段总验收（用 0.4.1），按 [specs/P2-19-acceptance.md](specs/P2-19-acceptance.md) 一次做完，通过后问用户打 `thor-v0.4.1`。
2. P2-38 漏识别修复。
3. 第 3 阶段：网页流量走 Paseo 连接（扩展 `github.com/mailwmj/paseo-ssh-browser` 插件）。
