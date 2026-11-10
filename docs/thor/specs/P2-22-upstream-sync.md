# P2-22：同步上游 Paseo 的流程，并做第一次同步演练

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`d8b88ae90`）。
> 背景：Thor-paseo 是 Paseo 的 fork，`upstream` 远端指向原版仓库（禁止推送）。Thor 改动集中在 `packages/app/src/dual-screen/`、`modules/paseo-dual-display/`、`scripts/thor/`、`docs/thor/`，上游文件里的改动都带 `// THOR(<主题>): …` 标记。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。**绝不推送到 `upstream`**；不推 `thor`、`main`、`ux-v2`。

【编译和真机】不编包、不碰设备。

【分支】worktree `.thor-tmp/p2-22-upstream-sync`，`node_modules` 用 junction。

【任务】

1. **盘点**：`git fetch upstream`；算出 `origin/thor` 与 `upstream/main` 的分叉点、上游新增提交数；列出 Thor 改过的上游文件（排除上面四个 Thor 目录），每个文件的 THOR 标记数；找出没带 THOR 标记的上游改动（应为 0，有就列出来）。
2. **演练**：从 `origin/thor` 新建 `sync-upstream-<日期>`，合并 `upstream/main`（merge，不 rebase，保留 Thor 历史）。解决冲突的原则：上游逻辑为准，Thor 的薄接入重新挂上；冲突大到要改 Thor 设计的，停下来记录，不硬改。合完跑全仓 typecheck、Thor 相关测试（`src/dual-screen` 逐目录、带 THOR 标记的上游文件对应的测试逐文件），记录失败。推这个分支到 origin。
3. **写流程**：`docs/thor/UPSTREAM-SYNC.md`（在 `sync-upstream-<日期>` 分支上）：节奏建议（例如上游每次发稳定版后）、步骤（盘点脚本 → 合并 → 冲突原则 → 检查清单 → 真机冒烟清单 → 合回 thor 的条件）、常见冲突点（从这次演练里来）。
4. **脚本**：`scripts/thor/upstream-report.sh`（或 `.mjs`）：输出第 1 条的盘点结果，以后每次同步先跑它。

【交付】`thor-results/P2-22/SUMMARY.md`（在演练分支）：上游领先多少提交、冲突文件和处理方式、检查结果、是否建议合回 thor（需要真机冒烟的写清单）。最后回复不超过 8 行。
