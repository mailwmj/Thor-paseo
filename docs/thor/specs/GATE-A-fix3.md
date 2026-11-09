# 关口 A 第三批：收尾审批修复、下屏 Git 按钮无反应

> 作者：总设计师（2026-11-09）。发给家里 DeepSeek（新会话）。基线：`origin/gate-a-diag-approval`（`4f5a114c8`，已合并 `thor` 的 B2、B3、P2-11，含审批覆盖层根因修复 `8a171f5e5`）。
> 依据：`thor-results/GATE-A-diag/SUMMARY.md`（该分支上）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。用户不在家，造数据自己来，不问用户；物理操作做不了的记为"待补测"。改过的设备设置结束时恢复原值。绝不重启 daemon。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；开关关闭行为与上游一致。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】在 `gate-a-diag-approval` 上继续（主工作区，因为要编包和真机）。

【任务（全部做完再回复）】

1. **删掉临时诊断日志**：去掉所有 `PaseoDual: approval` 前缀的日志，以及只为诊断加的代码；保留根因修复和回归测试。
2. **同类隐患**：在 `packages/app/src/dual-screen/` 和本分支改过的上游文件里，搜索 `absoluteFillObject`、`absoluteFill`，以及其他从 unistyles 的 `StyleSheet` 上读取常量的用法（例如 `hairlineWidth`）。判断每一处在 Nitro 运行时是否同样为 `undefined`（看 import 的来源：`react-native` 的 `StyleSheet` 没问题，`react-native-unistyles` 的有问题）。有问题的按同样方式修，并补测试。
3. **下屏 Git 标签：提交、推送、拉取点了没反应，也没有确认框**。用临时日志从按钮点击一路追到 `runConfirmedGitAction`、`confirmBottomDialog`、`BottomConfirmDialogHost` 和 sheet，看停在了哪一步。可能的原因：按钮被禁用、guard 没释放、确认框没有渲染（是不是同类的样式问题）、确认框渲染了但被盖住、action 不可用。找到根因后修复，补测试，重编 APK 验证：
   - 提交：确认框出现在下屏，内容是"仓库 · 分支 → 远端、文件数、提交信息自动生成"。取消后 `git status` 不变；确认后产生一个提交。
   - 推送、拉取：至少验证确认框出现、取消后没有任何写操作。夹具仓库如果没有远端，就建一个仓库内的本地 bare 仓库当远端，用完删除。
     完成后删掉这批临时日志。
4. **权限模式（A6）**：如果有 provider 可以用（Claude 或 Codex，被 429 限流的话间隔几分钟重试 2 次），就在下屏点权限模式，确认弹层出现、能切换。还是不行就记为未覆盖。
5. 最终 APK 冒烟：冷启动双屏；问答审批走一轮（卡片、提交、回到原标签）；键盘贴住输入框；状态栏不再压住标签；Git 提交走一轮；关下屏再开一次。全程无崩溃（看 crash 缓冲区）。

【交付】`thor-results/GATE-A-fix3/SUMMARY.md` 写清每项的结果、证据文件名、最终 APK 的 sha256 和对应提交号。提交并 push `gate-a-diag-approval`。最后回复不超过 12 行。
