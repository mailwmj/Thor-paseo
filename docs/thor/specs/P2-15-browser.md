# P2-15：上屏浏览器标签

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`d8b88ae90`）。
> 依据：`docs/thor/design/P2-UX.md` 第 3 节（上屏标签、D2 预览绑定、D4 输入跟随）和"网页产物"一节（第 2 阶段：原生 WebView 直接打开 Thor 能访问的地址，Tailscale 或局域网）；`thor-results/GATE-D-fix/SUMMARY.md` 第 4 项（服务入口先隐藏，留给本卡）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；测试和示例里的地址用造的（例如 `http://devbox.example.ts.net:3000`）。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【编译和真机】**本卡不编包、不碰设备**（真机被别的会话占用，之后统一真机验收）。

【规范】用仓库已有的 `react-native-webview`，不新增依赖。先读 `docs/expo-router.md` 和桌面版浏览器面板（`src/desktop/browser/pane/`，`index.tsx` 是 native 占位）：优先补上 native 实现，复用上游已有的浏览器标签类型和标签栏，而不是另造一套。上游文件只做薄接入，带 `// THOR(browser): …`，只在双屏下生效；不新增上游对 `@/dual-screen` 的静态 import。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/thor` 新建 `p2-15-browser`，worktree `.thor-tmp/p2-15-browser`，`node_modules` 用 junction。

【任务】

1. **上屏浏览器标签**：原生 WebView 打开 http/https 地址；标签标题用页面标题，没有就用主机名。顶部一条细地址行（只读显示 + 刷新、后退），不加说明文字。页面里的外链在本标签内打开；非 http(s) 协议交给系统。
2. **打开入口**：
   - 替换 `openBrowserTarget` 占位（`origin/thor` 里搜），让已有入口真的开浏览器标签；
   - 下屏"+"菜单和命令面板加"打开网址"：下屏弹出单行输入框，回车在上屏开标签；记住最近 5 个地址，作为候选；
   - 关口 D 修复时隐藏的"网页服务"入口：服务有非 `.localhost`、非 `127.0.0.1` 的可访问地址（`docs/service-proxy.md`）时恢复显示，点了开浏览器标签；拿不到就继续隐藏。
3. **绑定 agent（D2）**：打开时绑定当时的目标 agent，拿不到就绑定该工作区最近活动的顶层 agent（同关口 D 修复第 3 项的规则）；浏览器标签下，下屏输入发给绑定的 agent，占位文字"回复 <agent>"。
4. **右摇杆**：浏览器标签挂接 `useUpperScrollSink`（P2-14b），用 WebView `injectJavaScript("window.scrollBy(0, dy)")` 实现。
5. **手柄**：L1/R1 能切进切出浏览器标签；B 在浏览器标签内优先后退网页，没有历史时才按原有规则。
6. **出错**：加载失败显示一行错误和"重试"（用已有组件和文案风格）。
7. 测试：地址规范化（补 `http://`、拒绝空和非法）、最近地址去重和上限、绑定规则、B 键优先级、标题回落。

【交付】`thor-results/P2-15/SUMMARY.md`：改动文件、上游薄接入处、复用了上游哪些浏览器标签代码、测试结果、真机验收步骤清单。提交并 push `p2-15-browser`。最后回复不超过 8 行。
