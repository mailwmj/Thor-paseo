# 协调者交接（2026-11-16 整理）

> 写给接任的协调者。用户是项目负责人，**用中文回复**。用户的偏好：像同事一样直说坏消息；先读懂再动手；最小而一致的改动；用证据说话；界面不加多余的说明文字；仓库检索和测试交给 Haiku 子 agent。

## 1. 角色

- 协调者只写计划、出主意、做判断，不写应用代码；实现、验收、审查、调研都派给 agent。规则见 [agents/DISPATCH.md](agents/DISPATCH.md)，经验见 [agents/lesson.md](agents/lesson.md)。
- 现任协调者：Opus 5.5 agent `2f437306-a407-424b-a5ae-87ae52aaf058`（本机）；前任 `c9ea808c` 会转发它创建的子 agent 的通知。
- 持久记忆在 `~/.claude/projects/-home-mir-Documents-Thor-paseo/memory/`，与本文件冲突时以仓库文档为准。

## 2. 去哪里找

- 代码在哪、文档各管什么：[README.md](README.md)。
- 现在的产品行为和键位：[SPEC.md](SPEC.md)。卡片状态和决策：[PLAN.md](PLAN.md)。
- 用户场景：离开公司电脑时（Thor 用手机热点），看 agent 进度 → 回复和指挥 → 看产物（浏览器、HTML、MD）→ 提交推送。daemon 在公司电脑；Thor 只连在家里电脑。

## 3. 当前状态（2026-11-15 夜停点）

- `main` 已合并 P2-34a/34b（右摇杆焦点、L1/R1 待处理对话、L2/R2 workspace）、P2-36（录音卡片、Ling 去语言前缀、3 并发）、P2-37（下屏只留 Ling 按钮）、P2-38 第一版（按下就录、预录、自适应音量条）、P2-39（下屏新建 workspace）、P2-40（选项卡选中胶囊 32dp）。11-16 合并 P2-41（列表内 ←/→ 切下屏标签、保留已访问标签页）：相关 7 个测试文件 194 个用例通过。11-16 合并 P2-42（手柄键位设置：A/B 交换、普通状态动作重绑、按住说话可挪键，设置 → 手柄）：相关 28 个测试文件 356 个用例通过。11-20 家里编出 `artifacts/p2-41-42.apk` 装上 Thor，注入按键跑完 a–h 全部符合预期（实体手柄未专门复测）。
- Thor 上装了两个包：日常开发包 `sh.paseo.debug` = `artifacts/ux-1121-debug.apk`（sha256 `8a315fd7…07f249`，提交 `529a02f88`）；正式包 `sh.paseo.thor` 0.4.1 / 401 = `artifacts/paseo-thor-0.4.1.apk`（sha256 `a0301ecf…8451e8`，提交 `6b70cd192`，证书 `f5502cec…4015fe`，由 0.4.0 原地升级，已配对主机）。11-21 凌晨合并 P2-45（上屏新建标签面板紧凑、双屏隐藏侧栏按钮）、P2-46（右摇杆到尽头后一次拨动移一格焦点）、P2-47（双屏输入框关闭输入法全屏编辑框，Kotlin）、P2-48（正式包版本单一来源 `packages/app/thor-release.json`），开发包真机注入验证全部通过；中文组合输入、RN Modal 内输入框未测。Thor 已于 02:17 关机。11-20 合并 P2-43（双屏上屏设置侧栏 320→200 dp，真机实测 461 px）。11-20 合并 P2-44（lint 复杂度）和 P2-21a（正式变体）；P2-21b 家里生成正式密钥，编出 `artifacts/paseo-thor-0.4.0.apk`（`sh.paseo.thor` 0.4.0 / 400，sha256 `72a25843…922b53`，证书 `CN=Paseo Thor`），已与开发包并存装在 Thor 上，等用户在正式包里配对主机、填 Ling 密钥后做 P2-19。
- 发布标签：`thor-v0.2.0`、`thor-v0.3.0`、`thor-v0.3.1`；`thor-v0.4.0` 还没打。

### 进行中

| 卡    | 分支 / agent                                                | 下一步                                                                                                                                                                                                                       |
| ----- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-38 | `p2-38-voice-responsiveness` `bd9a05aaa`，agy（`f2628a42`） | 漏识别修复上真机后完全不出字。已加诊断开关 `debug.paseo.ling.dump` / `.gain` / `.legacyseg` 和 `rawChars/parsedChars` 日志，等用户开机做 A/B。卡：[specs/P2-38-voice-responsiveness.md](specs/P2-38-voice-responsiveness.md) |

### 已知问题（未修或未确认）

- 下屏后台挂起（HOME、合盖、灭屏）时 `bottom-composer.tsx` 的 `if (!active) return null` 会卸载审批接管 host，回来后不恢复原标签。
- 冷启动后第一次聚焦输入框不弹键盘（IME 停在 display 0）；B 关对话页偶尔撕裂一帧。
- 经 relay 连接失败（原版包也一样），需要和用户一起查 daemon 的 relay 状态。
- 审批卡（工具权限）真机未验证：codex 不发审批请求。
- adb 投递 `paseo://pair#offer=…` 第一次会落到 "Unmatched Route" 页。
- `src/dual-screen/composer` 整目录跑时 `approval-assembly.test.tsx` 在 Linux 上留下 `requestAnimationFrame is not defined` 未处理错误（用例都过）。
- 仓库卫生：`thor-results/` 已被 `.gitignore` 忽略，但历史上有 1331 个文件仍被跟踪（约 126MB）。要不要 `git rm -r --cached thor-results` 由用户决定：家里 `git pull` 后会删掉家里工作区的这些文件。

## 4. 之后

1. P2-38 修好后打 `thor-v0.4.0`，做 P2-19 第二阶段总验收。
2. P2-21 正式包名和签名：用户 11-10 定为等功能全部完成再做。
3. 第 3 阶段：网页流量走 Paseo 连接（扩展 `github.com/mailwmj/paseo-ssh-browser` 插件）。
