# 派活配置（协调者用）

> 方法见 `team-lead` skill（源码 https://github.com/mailwmj/team-lead ，协调者会话开工先加载）：角色、每件活的流程、任务卡模板、风险分级、方案双出、审查和"纠正变检查"都以 skill 为准。本文件只放 Thor 的配置，和 skill 冲突时以本文件为准。项目经验见 [lesson.md](lesson.md)。

## 0. 先问清单

- **要问用户**（用户 11-23 定）：打发布标签；往 Thor 装正式包 `sh.paseo.thor`；改产品方向或用户可见的交互规则；删除分支以外的数据；新建或轮换密钥。
- **不用问**：开卡、选模型、技术选型、修复和小功能；文档和代码合并到 `main` 并推送 origin；装 debug 包做验证。
- 协调者不写应用代码（用户 11-07 定，11-23 重申）。

## 1. 机器和边界

| 机器                            | Paseo host                                                                                                              | 能做                                                      | 不能做                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| 公司电脑（20GB，Linux）         | 本机 `srv__-KdZo8yWrcE`                                                                                                 | 读写代码和文档、typecheck、lint、单个测试文件、审查、调研 | **任何 Gradle 或 APK 编译**（编译时整机挂掉过） |
| 家里电脑（48GB / 2TB，Windows） | `Home-PC` `srv_6ldXy4lma29O`，工作区 `wks_06bae676ab306932`（11-20 报过 not found，找不到时发给已有的家里会话或问用户） | 编译 APK、adb 操作 Thor、真机验收；资源不设限             | 违反隐私准则的任何事                            |

**Home-PC 隐私准则（最高优先级）**：协调者只和那边的 agent 通讯（`create_agent` / `send_agent_prompt` / `get_agent_status` / `get_agent_activity`），不查看那台电脑的 IP、网络、文件、系统信息或其他工作区。发给家里的每张卡都带第 5 节的隐私条款。

- Home-PC 断线后连接可能卡在 connecting：`paseo host disable/enable hst_06158809-8a9d-4f38-8709-5653ee57ce66` 强制重连；断线期间的完成通知会丢，手动查一次状态。

## 2. 并发和工作目录

- 同时最多 10 个子 agent，按需要开。
- 并行写代码用仓库内 worktree `.thor-tmp/<卡名>`，各用自己的分支，在 worktree 里 `npm ci`，不用 junction 借主工作区的 `node_modules`。
- **编包一律在家里主工作区**（worktree 路径会超 Windows MAX_PATH），同一时间只能一个。

## 3. 模型分派

| 活的类型                                                       | 首选                                                | 换线                                                                                                 |
| -------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 界面、布局、样式、文案                                         | agy Hydrogen `antigravity/gemini-4-hydrogen-xhigh`  | Codex Sol                                                                                            |
| 逻辑、状态、焦点和摇杆、原生桥和 Kotlin、IME、Ling、脚本和检查 | Codex Sol `codex/gpt-6.2-sol`，xhigh                | pi Sol `pi/tk-gpt/gpt-6.1-sol`，xhigh（另一条额度线）；再换 Codex Terra `codex/gpt-6.1-terra`，xhigh |
| 编译、真机验收、长时间执行                                     | 家里 DeepSeek `pi/tk-DEEPSEEK/deepseek-flash`，high | —                                                                                                    |
| 核对和审查                                                     | Sol；Sol 实现的卡由 Terra 审                        | —                                                                                                    |
| 事实核查、代码检索                                             | Haiku 子 agent                                      | —                                                                                                    |
| 方案双出的第二份、界面文案和交互顾问                           | agy Neon `antigravity/gemini-4-neon-xhigh`          | agy Hydrogen                                                                                         |

- 实现按任务类型分派（用户 11-23 定，取代 11-16 的单一顺序）。首选没额度或连续失败时换线。
- 审查推理档位默认 high，第 4 节的敏感区域用 xhigh。
- Codex 和 agy 一律 `full-access`（用户 11-23 确认），pi 不传 `modeId`；边界全靠任务卡来守。

## 4. 阻断项和敏感区域

- **阻断项**：只有说得出触发路径的以下问题才挡合并：崩溃或启动失败；单屏模式（未开 `EXPO_PUBLIC_THOR_DUAL`）的行为被改变；Ling 密钥泄露或丢失、录音和识别结果出错；设置、主机或会话数据丢失；正式包的签名、包名或版本出错；违反 Home-PC 隐私准则。
- **敏感区域**（轻量卡也要审查，审查用 xhigh）：原生生命周期、焦点、IME、Ling、并发、签名和发布脚本。

## 5. 卡片附加条款

- 发给家里的卡带隐私条款原文：

  ```
  【隐私和边界】只在仓库目录内工作；不扫描仓库以外的目录；不使用桌面或屏幕操控工具；
    回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；缺工具或缺信息就问用户。
  ```

- 【背景】先给 `docs/thor/README.md` 的代码地图位置。【交付】写明 `thor-results/` 不提交。
- 【收尾】写这一句：只删本会话自己建的临时文件和目录，绝不删 `.thor-tmp` 本身或别的会话的 worktree。
- 家里的卡写明脚本调用方式：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/thor/<脚本>.ps1`（家里会话没有 pwsh 7，用户 11-20 同意用 5.1）；长命令只重定向到文件，不用 `| tee`。
- 派给 Terra 的卡加一句：可以直接用 `scripts/thor/*.ps1`，它们清缓存、用 JDK/SDK、写系统临时目录都算正常构建；遇到疑问按最合理的做法推进并记进 SUMMARY，不要停下来问。
- 真机卡原样写进："调试和中间回归用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro 热更新）；改了 Kotlin 用 `build-fast.ps1`；`build-poc.ps1` 只在最终证据时编一次，并在结束前装回 release 包。" 改布局的纯 JS 卡交付前在真机热更新下截一张图。
- 物理操作：agent 先持续抓日志，用户按清单一次做完，最后回一句"做完了"；能用命令代替的（如开关下屏）先自动化；真机步骤写成脚本一次跑完，等待用轮询条件，不用固定 sleep。
- 装诊断包前先告诉用户，测完装回用户在用的包。
- 界面文案和交互顾问除了 skill 要求的材料，再给 `docs/thor/DESIGN.md`。

## 6. 决策记录

- 用户的决定写进 [PLAN.md](../PLAN.md) 的决策记录；模型脾性写进 `team-lead` skill 的 `references/models.md`；Thor 的坑写进 [lesson.md](lesson.md)。
