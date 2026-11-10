# THOR-smoke-script：真机冒烟脚本，一次调用跑完

> 作者：总设计师（2026-11-10）。发给家里 Terra（新会话）。基线：`origin/thor`。
> 依据：`docs/thor/agents/DISPATCH.md` 第 8 节。实测一张真机卡约 110 次 adb 调用、52 次 sleep（约 15 分钟）；每次调用都要等模型一轮。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径（包括盘符路径）、环境变量的值、adb 地址。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。

【编译和真机】**不碰设备、不编包**：真机正被另一个会话占用。脚本只写，用 `-DryRun` 打印要执行的 adb 命令来自测。

【规范】放在 `scripts/thor/`，和已有的 `adb.ps1`、`dev-loop.ps1` 一样自己加载环境、通过 `adb.ps1` 调 adb。先读这些脚本和 `docs/thor/BUILD.md`，从 `origin/thor` 上已有的 `thor-results/*/SUMMARY.md`（GATE-E、GATE-F、P2-18）里找出真机会话反复手敲的 adb 序列，照它们做。不过度设计：PowerShell 函数加子命令，不引入新依赖。

【分支】从 `origin/thor` 新建 `thor-smoke-script`，worktree `.thor-tmp/thor-smoke-script`。

【任务】`scripts/thor/smoke.ps1`，子命令：

- `shots -Name <名字> -Out <目录>`：上下两块屏各截一张，存为 `<名字>-top.png`、`<名字>-bottom.png`。
- `crash`：输出 crash 缓冲区行数和 ANR 记录数；`crash -Clear` 清空。
- `cold`：强停应用、冷启动、等到下屏树挂上（按 logcat 里 `PaseoDual: bottom tree engaged=true` 或现有判据轮询，带超时），输出耗时。
- `keys <序列>`：一次发一串手柄或按键事件（例如 `"X,DPAD_DOWN,A,B"`），每个之间按需短暂停顿。
- `wait-log <正则> -Timeout <秒>`：轮询 logcat 直到匹配或超时，替代固定 sleep。
- `ime-en` / `ime-restore`：切到英文输入法、恢复原输入法（原值存在临时文件里）。
- `settings-save` / `settings-restore`：保存和恢复 `stay_on_while_plugged_in`、`screen_off_timeout`、`dual_screen_display_mode`。
- `apk-sha`：输出设备上已装 base.apk 的 sha256，以及 `artifacts/` 里指定 APK 的 sha256。

每个子命令都有 `-DryRun`。在 `docs/thor/BUILD.md` 的"快速迭代"一节加一小段用法（只列命令，不重复解释）。

【交付】提交并 push `thor-smoke-script`。回复不超过 6 行：子命令清单、DryRun 自测结果。
