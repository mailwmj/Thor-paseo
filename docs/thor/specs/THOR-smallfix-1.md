# 小问题修复：首次 X 不弹键盘、项目行偶发点不开、B 关对话页闪黑

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`thor-v0.3.1`）。现象和证据在 `origin/thor` 的 `thor-results/GATE-F/SUMMARY.md`。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑。用户不在家，造数据自己来，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`，只在双屏/Thor 构建下生效；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；不对 unistyles 的 `StyleSheet` 常量做展开或读取。UI 不加解释性文字，尺寸取 `THOR_BOTTOM` 常量（`docs/thor/design/ux-v2/cards.md` 第 0 节和 `review-round1.md` 第 2 节的字号规则）。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`，提交不跳过钩子。

【并行】纯 JS，不编包、不碰设备（真机由另一个会话占用），在仓库内的 worktree `.thor-tmp/<分支名>` 里做，`node_modules` 用 junction 指向主工作区。

【分支】从 `origin/thor` 新建 `thor-smallfix-1`。

【要做的】（三个问题都先读代码找原因；原因确定才改，确定不了就在 SUMMARY 里写出推断和需要真机加什么日志）

1. 冷启动后第一次按 X：输入区展开但键盘不弹（之后不复现）。看 R-01 的单行 → 展开和 `bottomSurfaceFocus` 的时序：可能在展开后的编辑器挂载前就调用了 focus。
2. "项目"页 agent 行偶发点不开（两次）。看行的按下处理、对话页打开条件（同 agent 闪烁分支、缺 workspaceId 时的补齐）和手势冲突。
3. 按 B 关对话页时闪一帧黑屏。看关闭对话页到标签内容重新挂载之间是否有一帧空内容。
4. 每个修复补一条能在修复前失败的测试。

【交付】`thor-results/thor-smallfix-1/SUMMARY.md`，提交并 push。回复不超过 8 行。
