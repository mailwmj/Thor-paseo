# P2-14 右摇杆滚动上屏，十字键焦点收尾

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`thor-v0.3.1`）。依据：`docs/thor/design/P2-UX.md` 第 4 节（`origin/main`）。十字键焦点已由 S-12、R1-01～04、R1-03、R2-03 做完（`dual-screen/focus/`、`keys/key-table.ts`）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑。用户不在家，造数据自己来，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`，只在双屏/Thor 构建下生效；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；不对 unistyles 的 `StyleSheet` 常量做展开或读取。UI 不加解释性文字，尺寸取 `THOR_BOTTOM` 常量（`docs/thor/design/ux-v2/cards.md` 第 0 节和 `review-round1.md` 第 2 节的字号规则）。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`，提交不跳过钩子。

【并行】纯 JS，不编包、不碰设备（真机由另一个会话占用），在仓库内的 worktree `.thor-tmp/<分支名>` 里做，`node_modules` 用 junction 指向主工作区。

【分支】从 `origin/thor` 新建 `p2-14-right-stick`。

【要做的】

1. 先确认 P1.6 的原生层是否把右摇杆（`AXIS_Z`/`AXIS_RZ` 或厂商映射）送到 JS；没有的话只做 JS 侧并在 SUMMARY 写明原生需要什么（交给真机会话补）。
2. 右摇杆上下滚动**上屏当前标签**（会话时间线、文件预览、终端回滚区），速度随摇杆偏移量线性变化，带死区；松开即停。走 `key-table` 的优先级：审批卡和弹层在场时不滚上屏。
3. 原版有滚动句柄却没接焦点滚动的下屏列表（文件树、Git 列表、历史，S-12 记录的缺口）：能用公开的滚动接口就接上十字键滚动，必须改上游组件内部结构的就不做，写明。
4. 测试：摇杆值到滚动速度的纯函数（死区、方向、上限）；优先级（卡片在场时不滚）。

【交付】`thor-results/P2-14/SUMMARY.md`，提交并 push。回复不超过 8 行。
