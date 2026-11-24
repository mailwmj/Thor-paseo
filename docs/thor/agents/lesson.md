# 派活经验

> 只留仍然有效的经验，按主题归类，括号里是首次出现的日期。已写进 [DISPATCH.md](DISPATCH.md) 或 `team-lead` skill 的规则不在这里重复。原始逐条记录见 `git log -- docs/thor/agents/lesson.md`。新经验追加到对应小节。

## 模型

- 模型脾性和 Paseo 派活的通用经验已移到 `team-lead` skill 的 `references/models.md`（11-23）。这里只记 Thor 特有的。

## 任务卡写法

- 真机卡合并前用 Haiku 只读审计上游文件的门控，约 3 分钟（11-11）。
- 焦点、摇杆、原生 IME 卡走"实现 → Sol 只读审查 → 修复 → 家里注入验证"；卡里写死常量（如 IME 标志）前先查源码（11-21）。
- 焦点和导航测试必须走真实入口，不准在测试里手动补 provider；组装测试用真实的上层宿主，追状态 owner 的生命周期（React key、重挂载）（11-09、11-16）。
- 核对卡写"逐个控件追到最底层"；核对给出的改法由协调者裁决后再写进修复卡（11-09）。
- 上游文件只经由 `src/dual-*.ts(x)` 用 Thor 代码：由 `packages/app/src/thor-checks/dual-screen-import-boundary.test.ts` 守着（11-09，P2-49）。
- 审查卡写明依赖所在目录（app 依赖在 `packages/app/node_modules/`）；第一轮不完整就针对缺项补一轮，不重开会话（11-08）。
- 引用规格时贴要点或写 `git show origin/main:<路径>`，功能分支上可能没有最新文档（11-08、11-13）。
- 原型一律交付单文件 HTML（CSS、JS 内嵌）：Paseo 的 HTML 预览不加载相对路径资源（11-08）。截图要求每张配一句画面描述，协调者亲自逐条对照设计条款看图（11-08）。
- 设计定稿前可以让 Sol 扮演具体用户画像走查原型，不给它我们的讨论记录（11-08）。

## 真机和构建

- 300ms 级的界面动画在 Thor 上截不到（截图一次 0.3–0.7s，下屏 `screenrecord` 录不到画面）：给动画路径加一行 `dualLog` 决策日志，用日志判定是否播放（11-24，P2-60b）。
- 下屏物理 320dpi，但 RN 的 `DisplayMetricsHolder`/`PixelUtil`/文字测量是进程级、只取 Display 0（369）；下屏 surface 若按 Presentation context 的 320 布局，文字会按 369 测量而被截断。系统会在窗口创建后补发一套 369 配置，但不保证（下屏 off/on 后可能不再补发）。看下屏截图时先核 `bottom metrics hook` 的 dpi（11-24，P2-59）。
- dev-loop 编的 debug 包带 dev-client：冷启动的 `paseo://` 深链落到 `DevLauncherActivity`，到不了应用 JS；验深链冷启动用 `build-poc.ps1` 的包。Thor 上 `uiautomator dump` 对 RN 界面返回 null root，界面文字判据用截图加 logcat（11-24，P2-53）。
- `smoke.ps1 shots` 的同画面判定会被状态栏时钟跨分钟、光标闪烁、设备自动熄屏打破：要判 INVALID 的步骤连续快速截，必要时先关自动熄屏（11-24，P2-51）。
- 真机卡：编完立刻复制成 `artifacts/<卡名>.apk` 并记 sha256，公共文件名会被并发构建覆盖；原始日志和截图一产生就放进 `thor-results/<卡>/raw/`，整理只复制不删（11-13）。
- 截图后和同屏上一张比对 SHA-256、相同就判证据无效：由 `smoke.ps1 shots` 守着（11-09，P2-51）；仍需先在必然可见的变化上验证截图手段。`screencap -d` 要用物理 display id（11-08）。
- 长输出重定向到文件再 tail/grep，不把大文件和截图反复读进对话（pi 进程曾 ENOMEM）；不要 `… | tee log`，编完管道不退出会挂到超时，用重定向加 `< /dev/null`（11-14、11-20）。
- 接手上个会话的残留时，第 0 步先提交报告、切回 `main`，不删未提交文件（11-14）。
- 失败尝试的证据放 `attempts/` 保留；改过的系统属性恢复成原值，包括"未设置"（11-08）。
- 静态核对连续两轮找不到根因，立刻上真机加日志（11-09）。
- 改到 `*.android.*` 或原生桥的卡，合并前至少编一次 APK 冷启动冒烟：带平台后缀的文件按基名导入同族文件会被 Metro 解析成自己（11-09）。
- 展开 unistyles `StyleSheet` 常量：由 lint 规则 `paseo(no-unistyles-style-spread)` 守着（11-09，P2-49）。
- `EXPO_PUBLIC_*` 在 Metro 转换时写死，切换开关前清 Metro 缓存（11-08）。
- 编包约 8 分钟，增量和 `-Full` 差不多，耗时在 release 打包本身（11-20）。worktree 里编 release 包会超 Windows MAX_PATH，编包只在主工作区（11-15）。
- Kotlin 换行：由根 `.gitattributes`（`*.kt`、`*.kts` 为 LF）守着（11-08，P2-49）。
- keytool 生成的 PKCS12 只认一个口令；外部命令的 stderr 在 PS 5.1 `ErrorActionPreference=Stop` 下变成终止错误，临时放宽并看 `$LASTEXITCODE`；`smoke.ps1 crash -Package` 不按包过滤，另外 grep 包名（11-20）。
- 注入 R3 用 `KEYCODE_BUTTON_THUMBR`；手柄设置页捕获 5 秒超时，进入捕获后 1 秒内注入；`pad-diag.ps1` 遇到 `.state/pad-diag.json` 残留状态会不可用（11-20）。
- Thor 上 `adb shell` 每条要几分钟时，直接请用户重启 Thor（11-08）。
- `MainActivity` 的 `configChanges` 覆盖旋转、深色模式和字体，adb 触发不了 Activity 重建；生命周期测试用冷启动和杀进程覆盖（11-08）。

## 测试和提交

- jsdom 测试的渲染根要挂到 `document.body` 并在 `finally`/`afterEach` 移除：没挂上时 `focus()` 不改 `document.activeElement`，`focusWithRetries` 会在卸载后继续排帧，jsdom 拆除后报 `requestAnimationFrame is not defined`。不要改全局 setup 的 rAF（会改所有 jsdom 测试的时序）（11-24，P2-54）。
- app 的测试用 `cd packages/app && npx vitest run <文件> --bail=1`（11-09）。从仓库根跑也受支持（上游 `vitest-environment.test.ts` 保障，所以没做成"根目录拦截"检查）；根配置已排除 `.thor-tmp/**`（P2-49）。
- 文档提交直接走正常提交钩子（`lefthook.yml` 的 `typecheck` 已限定代码/JSON 文件，只跑 `format` 自动拦截格式漂移），无需 `LEFTHOOK=0`（11-09、11-23）。
- 建新 worktree 直接用 `scripts/thor/init-worktree.sh <分支名> [基线]`（自动启用 `mise` shims 匹配 `.tool-versions` 的 Node 22.20 / npm 10、在 `.thor-tmp/` 建目录、跑 `npm ci && npm run build:app-deps` 并把共享 git 钩子恢复指向主工作区；不改锁文件）；需要用到 enriched-markdown 时再补 tree-sitter grammars（11-08、11-15、11-23）。

## Paseo 和远程会话

- 等待远程会话默认靠 Paseo 完成通知，不开定时轮询；确需定时检查时建 `claude/claude-haiku-5-5` 的 Paseo schedule（运行期间保持静默），收到通知后立刻删掉，不在协调者里跑心跳（11-09、11-11）。

- 家里工作区找不到时，把卡发给已有的家里会话或问用户，不用 `list_workspaces` 去翻（会列出别的工作区，违反隐私准则）（11-20）。
- 在 Paseo App 里配对的连接 daemon 用不了，要 `paseo daemon pair` 加 `paseo host add`（11-07）。
