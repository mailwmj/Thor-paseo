# 派活规则（总设计师用）

> 总设计师：只写计划、出主意、做判断，自己不写代码。实现、验收、审查、调研都派给 agent。
> 每次派活前先看本文件和 [lesson.md](lesson.md)；派完活、看完结果，把新的经验补进 lesson.md。

## 1. 机器和边界

| 机器 | Paseo host | 能做 | 不能做 |
|---|---|---|---|
| 公司电脑（20GB） | 本机 `srv__-KdZo8yWrcE` | 读代码、写代码和文档、typecheck、lint、单个测试文件、代码审查、调研 | **任何 Gradle 或 APK 编译**（编译时整机挂掉过） |
| 家里电脑（48GB / 2TB，Windows） | `Home-PC` `srv_6ldXy4lma29O`，工作区 `wks_595408d25c87609c` | 编译 APK、adb 操作 Thor、真机验收；资源**不设限** | 违反隐私准则的任何事 |

**Home-PC 隐私准则（最高优先级）**：总设计师只和那边的 agent 通讯，不查看那台电脑的 IP、网络、文件、系统信息或其他工作区。发给家里 agent 的每张任务卡都要带上第 4 节的隐私条款。

## 2. 并发

- 同时最多 **10 个**子 agent，按需要开，不追求开满。
- **同一个工作目录里同一时间只能有一个 agent 改文件或编译。**需要并行写代码时，用 worktree 隔离（`create_workspace` 加 `isolation: worktree`），或者把任务拆到不同的机器上。
- 只读的任务（审查、调研、事实核查）可以随意并行。

## 3. 选模型

| 任务类型 | 首选 | 备选 | 备注 |
|---|---|---|---|
| 前端（RN、TSX 界面、样式、交互） | agy（`antigravity/gemini-3.8-flash-high`） | Sol | 用户的判断；产出要经过审查 |
| 后端或原生（Kotlin、协议、daemon、复杂逻辑） | Sol 6.1 xhigh（`codex/gpt-6.1-sol` + `xhigh`） | DeepSeek | |
| 量大但明确的执行、长时间自主跑里程碑、编译和真机验收 | DeepSeek Flash max（家里：`pi/tk-DEEPSEEK/deepseek-flash`；公司：`pi/tb-ds/deepseek-flash`） | Sol | 快；纪律好（见 lesson.md） |
| 事实核查、代码库检索 | Haiku（Explore 子 agent，只读） | | 要求给出文件行号和原文 |
| 调研 | agy 或 Sol | | agy 的调研**必须**经 Haiku 核查后才能采用 |
| 代码审查 | Terra（公司，只读，`codex/gpt-6.1-terra`） | Sol（公司） | 用户 11-08 指定；不能和实现者是同一个会话；不给它看实现者的自评 |

**所有 Codex agent 一律使用 `full-access` 模式**（用户 11-08 决定；auto-review 的沙箱会挡住 PowerShell 脚本、PATH 和 `git fetch`）。没有沙箱以后，边界全靠任务卡来守：公司电脑上的"禁止编译"、Home-PC 的隐私条款，每张卡都必须写明。

远程的 agent 不能用 `update_agent` 换模型，要换就新建一个。

## 4. 任务卡模板

每次派活都按这个模板写，缺一项就不发：

```
【角色】你是……（一句话）
【隐私和边界】（发给家里的任务必须带）只在仓库目录内工作；不扫描仓库以外的目录；不使用桌面或屏幕操控工具；
  回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；缺工具或缺信息就问用户。
【背景】必读文件（给出具体路径）；当前分支和提交号；已经做出的决策。
【目标】一句话说明完成后的状态。
【范围】要改的文件或目录；明确不做的事。
【步骤】编号的具体步骤，包括用哪个 API、照着哪个现有文件来写。
【自查】每一步完成后要运行的命令（typecheck、lint、单个测试、编译、adb 验证）。
【验收】可以勾选的清单，每一项都写明证据是什么、存到哪里。
【停止条件】同一项用 3 种不同思路都失败就停下报告；不准改验收标准，不准跳过检查。
【交付】分支、提交规范、结果文件路径、最后回复的格式。
```

**任务大小**：一张卡对应一个能独立验收的小结果，一般是一个里程碑或者更小。估计超过约 2 小时，或者会改动 5 个以上互不相关的文件，就拆开。

## 5. 流程：实现、验收、审查分开

1. **实现**：每个阶段新开一个会话。实现者自己按卡上的"自查"和"验收"做，结果写进 PROGRESS。
2. **独立验收**：新开一个会话，只给规格和验收清单，不给实现者的 PROGRESS 结论，用发布出来的产物从头再测一遍。结果写到 `thor-results/<编号>-verify/`。
3. **代码审查**：新开一个会话（公司的 Terra，只读），只审 diff。审查前总设计师先自己 `git fetch` 好，免得审查员卡在沙箱的批准上。重点看：正确性、生命周期是否对称、回调包装能否重复调用、是否泄漏、上游改动是否最小、类型是否干净。
4. **裁决**：总设计师对照三份结果，有出入的地方必须看原始证据才能定。

## 6. 通讯

- `send_agent_prompt` 默认用 steer。**对 agy，在它跑长命令（比如编译）时不要插话**，插话可能打断命令。
- 让 agent "只读等待"的时候，要明确允许它 `git pull --ff-only`，否则它会读到旧文件（见 lesson.md）。
- 远程 agent 的权限请求或提问，`respond_to_permission` 处理不了，要用 `send_agent_prompt` 回答。
- 家里的任务卡要写明编译方式：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File artifacts/poc-build.ps1`。Java 和 Gradle 也要通过 `artifacts/dev.ps1` 来调用，新开的会话 PATH 里没有 Java。这两个脚本目前**没有纳入版本管理**，以后要整理成受跟踪的 `scripts/thor/` 下的文件。
- 家里的任务卡要写明 adb 的调用方式：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File artifacts/dev.ps1 "adb ..."`，或者 `mise exec -- adb ...`。
- 家里 agent 的结果通过仓库传回（`thor-results/` 和代码分支），不通过回复内容传大段数据。
- 额度快用完时，用定时检查（heartbeat）或者公司的看门狗 agent 来唤醒总设计师。

## 7. 证据

- 没有证据，不准对用户说"通过"或"完成"。
- 调研结论必须带文件行号和原文；没有的就当作未验证。
- 用户的决定、模型的表现、基础设施的坑，都随时记进 lesson.md 或 PLAN.md 的决策记录。
