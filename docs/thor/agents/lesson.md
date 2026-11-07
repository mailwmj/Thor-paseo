# 派活经验记录

> 按"模型 / 基础设施 / 流程"分类。每条写清日期、现象、证据、对以后的影响。新的放在最前面。

## 模型表现

| 日期 | 模型 / 会话 | 现象 | 以后怎么用 |
|---|---|---|---|
| 11-08 | Sol 6.1 xhigh（公司，只读审查） | 审查质量很高：3 条阻断、8 条重要、3 条建议，每条都有行号和后果；主动区分"代码能确定的"和"需要真机确认的"；指出了实现者自评里证据不足的地方（M6 的重建日志、mounted 日志不等于渲染成功） | 默认的代码审查员；任务卡里不给它看实现者的自评，效果好 |
| 11-08 | DeepSeek Flash max（pi，家里） | 只读准备阶段提出 4 个都是真问题的疑问（hardware-keyboard 的 `internal` 可见性、方向键拦截会影响外接键盘、`uiMode` 切换不会重建 Activity、计划文件缺失）；连续自主跑了 M0–M6，每步都附证据；自己发现了 Metro 缓存会把 `EXPO_PUBLIC_*` 固化进代码的坑 | 适合长时间按计划自主执行。缺点是对字面指令执行得过于死板：说"只读"它就连 `git pull` 也不敢做，指令里要写明允许做什么 |
| 11-08 | 同上 | 一个会话跑了 5 个多小时、编译了十几次 | 改成实现、验收、审查分会话（DISPATCH.md 第 5 节） |
| 11-07 | agy（Gemini 3.8 Flash） | 第一份调研里有 3 条标为"已验证"的结论是错的或编造的：不存在的 `ime_show_on_second`、thor-nova 识别上下屏的方式说错、Amethyst 根本没有用 Presentation | agy 的调研必须由 Haiku 对照源码核查；任务卡里要求每条结论附提交号、文件行号和原文 |
| 11-07 | agy（环境配置，家里） | 配好 Windows 原生工具链并编译成功，写出的文档没有泄露本机信息；第一次编译约 1 小时 | 适合配环境这类执行型任务 |
| 11-07 | Codex Sol（T0-G 会话，家里） | 找不到 adb 时，在用户目录和其他磁盘上递归搜索 adb.exe，还调用了桌面操控工具 | 任务卡必须限制"能访问哪里"，不能只限制"能写进回报的内容"；缺工具要让它问用户 |
| 11-07 | Codex Terra（家里第一次 P1） | 只跑了一条命令就结束了这一轮，没有任何产出 | 任务卡要求"不准悄无声息地结束一轮"；被唤醒后要检查它的活动记录，不能只看"已完成" |
| 11-07 | Haiku（Explore） | 核查结论准确，都给了行号和原文 | 作为默认的核查员 |
| 11-07 | DeepSeek（用户自己开的会话做 G 部分） | 结论和原始数据一致 | 可以用来做真机测试 |

## 基础设施

| 日期 | 现象 | 对策 |
|---|---|---|
| 11-08 | 新开的家里会话 PATH 里没有 adb 和 mise；上一个 agent 用的是仓库里未跟踪的 `artifacts/dev.ps1` 包装脚本 | 家里任务卡的【背景】里要写明 adb 的调用方式；以后考虑把这个包装脚本整理成受跟踪的文件 |
| 11-08 | 远程 agent 发起的权限请求或提问，`respond_to_permission` 处理不了（报 Unknown agent，它只能处理本机的） | 改用 `send_agent_prompt`（steer）回答，或者请用户在 App 里答 |
| 11-08 | 下屏 Presentation 原地去掉 `FLAG_NOT_FOCUSABLE` 后，输入法不认它（WM 报 `isInputMethodClientFocus: display ID mismatch`），pi 只能重建一个可获得焦点的下屏窗口，并在输入期间把上屏设成不可获得焦点 | 第 2 阶段之前要重新评估输入方案（见 PLAN 的待裁决事项） |
| 11-08 | 输入结束、焦点交还上屏后，`mTopFocusedDisplayId` 要等下一次触摸上屏才回到 0，程序没法直接改 | 同上 |
| 11-08 | `MainActivity` 的 `configChanges` 已包含旋转、深色模式和字体，"不保留活动"也没能让它在 HOME 后被销毁，Activity 重建无法用 adb 触发 | 生命周期测试改用冷启动和进程被杀来覆盖 |
| 11-08 | `screencap -d 4` 截出 0 字节，必须用物理 display id | 写进测试单 |
| 11-08 | 放开资源限制后，家里一次 PoC 编译约 7 分 38 秒；上游脚本写死 `--no-daemon --max-workers=2`，所以 Gradle daemon 用不上 | 暂时够用 |
| 11-08 | 公司电脑上的 Codex 在 `auto` 模式下，沙箱把 `.git` 设成只读，连 `git fetch` 都要人工批准 | 派只读审查前，总设计师先自己 fetch 好；或者在任务卡里说明"代码已经 fetch 好，不需要再 fetch" |
| 11-08 | 家里电脑 48GB / 2TB，之前误用了公司电脑的资源限制，拖慢了编译 | 家里编译不设限；只有公司电脑不能编译 |
| 11-08 | `EXPO_PUBLIC_*` 在 Metro 转换代码时就被写死，转换缓存不会因为环境变量变化而失效 | 切换 PoC 开关前先清掉 Metro 缓存 |
| 11-08 | Windows 上 `scripts/build-apk.mjs` 跑不了：npm、npx 需要 `shell: true`；系统设置 `NoDefaultCurrentDirectoryInExePath` 导致必须写 `.\gradlew.bat` | 已在 `p1-poc` 分支上做了只影响 win32 的兼容改动 |
| 11-08 | 上游 build-apk 写死了 `--max-workers=2` | 如果成为瓶颈，由总设计师决定是否改成可配置 |
| 11-07 | 公司电脑（20GB）在 Gradle 编译时整机重启 | 公司电脑永远不编译 |
| 11-07 | 上游 `build:apk` 写死了 `APP_VARIANT=production`，生成的包名和 Thor 上的官方版冲突 | 改成可以用环境变量覆盖；Thor 版用 `sh.paseo.debug` |
| 11-07 | 上游 lefthook 的 pre-commit 会跑全仓库的 typecheck，依赖没装好时提交会失败 | 只改文档的提交可以用 `LEFTHOOK=0` |
| 11-07 | `update_agent`、`list_models`、`list_providers` 只作用于本机 | 远程 agent 要换模型就新建；远程的模型 ID 问用户 |
| 11-07 | Paseo 的活动记录只在一条命令跑完时才更新 | 长时间没有更新不代表卡住了；用定时检查代替插话 |
| 11-07 | 在 Paseo App 里配对的连接，daemon 用不了 | 要用 `paseo daemon pair` 加 `paseo host add` 在 daemon 上注册 |

## 流程

| 日期 | 经验 |
|---|---|
| 11-08 | 实现者自己验收会有盲点；验收和审查要用新会话，并且不给它看实现者的结论 |
| 11-07 | 真机测试单要写清楚哪些步骤由 agent 做、哪些由人做，并预设好要回答的问题。T0 的数据质量很高，就是因为这样写 |
| 11-07 | 先用真机数据和成熟应用（DraStic、Azahar、melonDS）的做法来定架构，比推测可靠：下屏焦点的方案改过两次，第二次以真机证据为准 |
