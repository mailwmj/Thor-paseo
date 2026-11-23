# 派活经验

> 只留仍然有效的经验，按主题归类，括号里是首次出现的日期。已写进 [DISPATCH.md](DISPATCH.md) 或 `team-lead` skill 的规则不在这里重复。原始逐条记录见 `git log -- docs/thor/agents/lesson.md`。新经验追加到对应小节。

## 模型

- 模型脾性和 Paseo 派活的通用经验已移到 `team-lead` skill 的 `references/models.md`（11-23）。这里只记 Thor 特有的。

## 任务卡写法

- 真机卡合并前用 Haiku 只读审计上游文件的门控，约 3 分钟（11-11）。
- 焦点、摇杆、原生 IME 卡走"实现 → Sol 只读审查 → 修复 → 家里注入验证"；卡里写死常量（如 IME 标志）前先查源码（11-21）。
- 焦点和导航测试必须走真实入口，不准在测试里手动补 provider；组装测试用真实的上层宿主，追状态 owner 的生命周期（React key、重挂载）（11-09、11-16）。
- 核对卡写"逐个控件追到最底层"；核对给出的改法由协调者裁决后再写进修复卡（11-09）。
- 每张核对卡加机械检查：`git diff <基点>..<分支> -- packages/app/src` 里非 `dual-screen/`、非测试文件新增的 `from "@/dual-screen` 必须为零（11-09）。
- 审查卡写明依赖所在目录（app 依赖在 `packages/app/node_modules/`）；第一轮不完整就针对缺项补一轮，不重开会话（11-08）。
- 引用规格时贴要点或写 `git show origin/main:<路径>`，功能分支上可能没有最新文档（11-08、11-13）。
- 原型一律交付单文件 HTML（CSS、JS 内嵌）：Paseo 的 HTML 预览不加载相对路径资源（11-08）。截图要求每张配一句画面描述，协调者亲自逐条对照设计条款看图（11-08）。
- 设计定稿前可以让 Sol 扮演具体用户画像走查原型，不给它我们的讨论记录（11-08）。

## 真机和构建

- 真机卡：编完立刻复制成 `artifacts/<卡名>.apk` 并记 sha256，公共文件名会被并发构建覆盖；原始日志和截图一产生就放进 `thor-results/<卡>/raw/`，整理只复制不删（11-13）。
- 截图后和上一张比对 hash，相同就判证据无效；先在必然可见的变化上验证截图手段（11-09）。`screencap -d` 要用物理 display id（11-08）。
- 长输出重定向到文件再 tail/grep，不把大文件和截图反复读进对话（pi 进程曾 ENOMEM）；不要 `… | tee log`，编完管道不退出会挂到超时，用重定向加 `< /dev/null`（11-14、11-20）。
- 接手上个会话的残留时，第 0 步先提交报告、切回 `main`，不删未提交文件（11-14）。
- 失败尝试的证据放 `attempts/` 保留；改过的系统属性恢复成原值，包括"未设置"（11-08）。
- 静态核对连续两轮找不到根因，立刻上真机加日志（11-09）。
- 改到 `*.android.*` 或原生桥的卡，合并前至少编一次 APK 冷启动冒烟：带平台后缀的文件按基名导入同族文件会被 Metro 解析成自己（11-09）。
- 不要展开 unistyles `StyleSheet` 上的常量（`absoluteFillObject` 等）：真机上是 Nitro 对象，值为 `undefined`，测试 mock 里却有（11-09）。
- `EXPO_PUBLIC_*` 在 Metro 转换时写死，切换开关前清 Metro 缓存（11-08）。
- 编包约 8 分钟，增量和 `-Full` 差不多，耗时在 release 打包本身（11-20）。worktree 里编 release 包会超 Windows MAX_PATH，编包只在主工作区（11-15）。
- 家里 Windows 工作树会把 Kotlin 写成 CRLF：设 `core.autocrlf input`，合并前 `git show <分支>:<文件> | grep -c $'\r$'`（11-08）。
- keytool 生成的 PKCS12 只认一个口令；外部命令的 stderr 在 PS 5.1 `ErrorActionPreference=Stop` 下变成终止错误，临时放宽并看 `$LASTEXITCODE`；`smoke.ps1 crash -Package` 不按包过滤，另外 grep 包名（11-20）。
- 注入 R3 用 `KEYCODE_BUTTON_THUMBR`；手柄设置页捕获 5 秒超时，进入捕获后 1 秒内注入；`pad-diag.ps1` 遇到 `.state/pad-diag.json` 残留状态会不可用（11-20）。
- Thor 上 `adb shell` 每条要几分钟时，直接请用户重启 Thor（11-08）。
- `MainActivity` 的 `configChanges` 覆盖旋转、深色模式和字体，adb 触发不了 Activity 重建；生命周期测试用冷启动和杀进程覆盖（11-08）。

## 测试和提交

- app 的测试一律 `cd packages/app && npx vitest run <文件> --bail=1`；在仓库根跑不会加载 app 的 vitest 配置（11-09）。
- 只改文档的提交先 `npm run format:files -- <文件>`（oxfmt 偶尔要跑两遍才稳定），再 `LEFTHOOK=0` 提交（11-09）。
- worktree 里 `npm ci` 后还要 `npm run build:app-deps`，并补 enriched-markdown 的 tree-sitter grammars（11-15）。
- 系统 npm 版本不对时用仓库 `.tool-versions` 指定的 Node，不改锁文件（11-08、11-16）。

## Paseo 和远程会话

- 家里工作区找不到时，把卡发给已有的家里会话或问用户，不用 `list_workspaces` 去翻（会列出别的工作区，违反隐私准则）（11-20）。
- 在 Paseo App 里配对的连接 daemon 用不了，要 `paseo daemon pair` 加 `paseo host add`（11-07）。
