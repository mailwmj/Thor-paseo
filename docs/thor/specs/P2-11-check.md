# P2-11 核对（Sol）

> 作者：总设计师（2026-11-09）。发给 `pi/tk-gpt/gpt-6.1-sol`，xhigh。实现者是另一个模型。只核对一轮（提速规则二）。

【角色】你是 Thor-paseo 的代码核对员，只读核对 P2-11 下屏 Git 标签。

【边界】公司电脑：禁止任何 Gradle/APK 编译，不启动 Metro、模拟器、daemon，不跑全量测试；vitest 只在 `packages/app` 下逐文件跑（`cd packages/app && npx vitest run <file> --bail=1`）。不修改仓库文件，不提交，不 push；探针放 /tmp。

【背景】分支 `p2-11-git-console`（先 `git fetch origin`，HEAD 应为 `4dad66c8c` 或更新），范围 `git diff origin/thor...origin/p2-11-git-console -- packages`。必读：`docs/thor/specs/P2-11-git-console.md`、`docs/thor/design/P2-reuse-map.md` 表格 L4–L8 行和第 83、85 行。先看代码得出结论，最后再看 `thor-results/P2-11/SUMMARY.md`。

【核对项（全部做完再回复）】

1. **路由剥离**：`useGitActionsController` 是否真的不读路由；`useGitActions` 这个 wrapper 和原版是否逐行等价（记忆工作区的写入、selection 的来源）；所有原调用方是否不受影响。
2. **`ChangesSurface` 拆分**：路由 wrapper 加 `ControlledChangesSurface` 后，原版上屏的行为是否不变；`hideGitActions` 是否只在下屏生效；文件树工具栏里的"打开 diff"之类入口在下屏会走到哪里，会不会在上屏打开 diff 标签或者落进隐藏的 Explorer。
3. **确认**：提交、推送、拉取三条路径确认前零写操作；取消后停在 Git 标签；pending 期间不能重复触发；失败可见。确认框是否只在下屏弹出（`confirmBottomDialog`，下屏走 sheet）。
4. **胶囊**：`showBottomGitTab` 开关关闭时是否为空操作（写一个开关关闭的探针测试）；单屏时胶囊行为和原版一致。
5. **测试有效性**：至少做一次反向验证，例如去掉确认这一步，确认测试会失败。看 `bottom-screen-providers.test.tsx` 在 `origin/thor` 基线上是否本来就失败。
6. **规范**：上游文件只做薄接入，带 `THOR(git-console)` 标记；非 `src/dual-screen/`、非测试文件新增的 `from "@/dual-screen` 为零；没有重写已有组件，没有 `useUnistyles()`，没有加说明文字。

【报告】写到 `/tmp/thor-checks/P2-11-check.md`：开头一行结论（可合并 / 必须修改），每条标 阻断 / 重要 / 建议，带 文件:行号 + 原文 + 具体改法。

【交付】最后回复不超过 6 行。
