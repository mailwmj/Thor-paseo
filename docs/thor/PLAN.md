# Thor-paseo 总体计划

> 维护者：总设计师（Claude）。执行者和模型分工见 [agents/DISPATCH.md](agents/DISPATCH.md)。
> 本文件是唯一的计划与决策来源。执行者不得自行改变这里的决策；有异议写进报告，由总设计师裁决。

## 目标

把 Paseo 现有 Android 客户端（Expo 57 / RN 0.86 / Fabric）改造成充分利用 AYN Thor 双屏的版本。
主场景：**离开电脑时盯着 agent 跑，并随时回复、指挥 agent。**

## 项目定位（用户 11-08 明确）

**本项目是改造 Paseo Android，不是重做。**Paseo Android 已经有的功能（对话、终端和特殊键栏、MD/HTML 预览、工作区标签、侧边栏状态、文件树、Git 操作、输入框里的模型、思考档位和模式、审批卡片），一律复用现有组件。我们的工作只有三类：**搬家**（放到上屏或下屏）、**重新连线**（跨屏协作）、**补缺**（Android 版确实没有的：双屏模块、手柄导航、浏览器标签、按住说话、后台通知）。复用地图见 `docs/thor/design/P2-reuse-map.md`。

## 设计原则

1. **上屏是舞台（看），下屏是控制台（选、批、说）。** 下屏选择，上屏呈现。下屏不承载需要阅读的长内容。
2. **注意力优先。** 下屏默认回答"哪个 agent 需要我"：等待权限、已完成、出错。
3. **在下屏输入，在上屏看。** 键盘会在输入框所在的屏幕弹出（T0 实测），所以回复框放在下屏，打字时上屏的对话始终可见。下屏输入框关闭全屏输入模式（Android `disableFullscreenUI`）。语音听写和键盘并列，作为同等的输入方式。
4. **实体键可完成主流程。** 不碰屏也能切 agent、滚动、批准/拒绝、按住说话。
5. **非双屏即原版。** 检测不到 Thor 下屏时，行为与上游 Paseo 完全一致。

## 信息架构和实体键

以 [design/P2-UX.md](design/P2-UX.md) 为准（第 3、3a、4 节）：上屏是桌面版风格的工作区标签页，下屏是"首页提醒 + 常驻输入区 + 工具标签"。

## 工程约束

- 基于 fork 改造：`main` = upstream/main + Thor 提交。`upstream` = getpaseo/paseo。
- Thor 代码隔离在 `packages/app/modules/paseo-dual-display/`（原生）和 `packages/app/src/dual-screen/`（TS）。
  对上游文件只做薄挂接，便于 rebase。
- 遵守上游 `AGENTS.md` / `CLAUDE.md` / `docs/` 中的约定。
- 未经用户同意不得 `git push`。

## 真机测试流程（Thor 在用户家里，开发机在公司）

1. 公司（本仓库）：总设计师写测试单或任务卡。APK 一律在家里编译（`scripts/thor/`，见 [BUILD.md](BUILD.md)），证据写明 sha256 和提交号。
2. 家里：用户的 agent 拿到测试单和 APK，用 adb 加上人工操作执行，结果放进 `thor-results/Tn/`（原始文件加 `SUMMARY.md`）。
3. 回传：结果交回给总设计师，由总设计师裁决下一步。
4. 测试单要写成家里的 agent 能独立执行的样子：标明哪步是【agent】、哪步是【人工】，给出完整命令，并预设好要回答的问题。
5. 诊断类功能要尽量自动记录，写到文件或 logcat 里，减少人工观察。

## T0 真机事实（2026-11-07，固件 V02.09.001，Android 13）

- 上屏：displayId 0，1920×1080，369dpi（832×468dp）。下屏：displayId 4，名为 `Screen-2`，带 `FLAG_PRESENTATION`，1240×1080，369dpi（538×468dp）。
- 关掉下屏时，display **不会被移除**，只是状态变成 OFF；重新打开下屏、合盖再打开之后，id 都不变。所以要监听 display 的**状态**变化，不能只监听增减。
- 实体键的焦点跟着最后一次被触摸的屏幕走（`mTopFocusedDisplayId`）。手柄是 `Odin Controller`，键位表是 `Vendor_2020_Product_0111.kl`。
- 键盘在输入框所在的屏幕弹出。系统里有 `ime_fixed` 和 `screen_focus_lock` 两个设置项（默认 0），可能对应"键盘固定"和"焦点锁定"，含义还没证实。设计不能依赖它们。
- 原版 Paseo 的问题：上屏横屏时 Gboard 进入全屏输入模式，挡住全部对话；下屏闲置；十字键和摇杆不起作用；按 B 会退回桌面。

## 技术主线

同一 ReactHost（同一 JS 运行时）内，在 Android `Presentation`（下屏窗口，`ty=PRESENTATION`）中再挂一个 RN Surface。两块屏共享 Zustand store 和 DaemonClient；第二个 Surface 自建 Provider 树、不使用 Expo Router。第 1 阶段已在真机上验证这条路线，原生 Compose 的退路不再需要。

**下屏窗口和焦点（方案 A，P1.5 验证）**：下屏 Presentation 从创建起就可以获得焦点，`setCancelable(false)`。键盘在下屏输入框所在的屏幕弹出；两个窗口收到的手柄键都转给同一个 JS 按键路由；按 B 不会关掉下屏或退出应用。不要回到"平时 NOT_FOCUSABLE、输入时去掉或重建窗口"的旧方案：它在独立验收中 ANR（见决策记录）。

**选定下屏**：在 `DisplayManager.DISPLAY_CATEGORY_PRESENTATION` 的结果里选不是 `DEFAULT_DISPLAY` 的内置屏。不写死 id 4，只拿它做验证。下屏 OFF 或不存在时，界面回到原版单屏布局。

## 阶段与验收

| 阶段 | 内容                                                                                   | 验收标准                               | 状态              |
| ---- | -------------------------------------------------------------------------------------- | -------------------------------------- | ----------------- |
| 0    | fork 落地；APK 在家里电脑编译                                                          | 家里能按 BUILD.md 编出 APK 并装到 Thor | ✅                |
| T0   | 真机基线测试                                                                           | `thor-results/T0/`                     | ✅（含 G）        |
| 1    | 双屏 PoC：第二 RN Surface + 共享 store、按键、IME、焦点（P1、P1.5、F1、快速迭代工具）  | 方案 A 在独立验收中成立                | ✅（`thor` 分支） |
| 2    | 按 P2-UX 改造：P2-01…P2-19（[design/P2-reuse-map.md](design/P2-reuse-map.md) 第 7 节） | P2-19 阶段关口的独立验收和审查         | 进行中（P2-01）   |
| 3    | 网页流量走 Paseo 连接（扩展 `paseo-ssh-browser` 插件）                                 | 待定                                   | 未开始            |
| —    | 持续同步上游                                                                           | 定期合并无大面积冲突                   | 持续              |

## 分支约定（11-08）

- `main`：只放文档（docs/thor）和原型（prototypes/）。
- `thor`：**代码集成分支**，起点是 `p1-tools`（双屏 PoC、F1 输入修复、快速迭代工具）。第 2 阶段的每张卡都从 `origin/thor` 切出 `p2-xx-*` 分支，开工时先 `git merge origin/main` 拿到最新文档，完成并通过后合回 `thor`。
- 原来的 F1b、F2、F3 不再单独做：F1b 的拼音浮层并入 P2-01，其余输入细节并入 P2-06 和 P2-07；返回键卡死和补发 DOWN 的配对问题并入 P2-13；F2（隔离和生命周期）并入 P2-02；F3（Portal 诊断）并入 P2-01。

## 决策记录

- 2026-11-08（P2-01 O2）：双屏模式下允许**每个窗口一个 gorhom modal 栈**，作为对上游"全应用一个栈"（`docs/floating-panels.md`）的例外。原因：gorhom 把 modal 渲染进 provider 所在的 React 树，跨 RN root 共用一个栈时，sheet 只能画在上屏。上游要的"sheet 里打开的 sheet 叠在上面"在每个窗口内部仍然成立。条件：下屏 root 只多挂一个 `BottomSheetModalProvider`，sheet 仍走 `IsolatedBottomSheetModal`；sheet 不跨窗口 present；手柄 A、B、Back 先交给下屏栈，其次上屏栈（P2-07、P2-13 实现）；代码处标 `THOR(per-window-sheet-stack)`；单屏时与上游一致。
- 2026-11-08（用户同意）：应用退到后台时，下屏跟随 Activity 隐藏，把下屏还给系统；回到前台时恢复，当前标签和草稿不丢。后台保持连接由前台服务（P2-17）负责，不靠下屏窗口。见 `specs/P2-02-dual-state-fallback.md` 的 L6。
- 2026-11-07：改造上游 Android 端，不重写。理由：业务层（session-store / runtime / timeline）与 UI 解耦可复用；重写需移植约 440 种消息和 Noise 加密中继。
- 2026-11-07：上屏 = 舞台，下屏 = 控制台；"更改/文件"的内容显示在上屏，下屏只做导航。
- 2026-11-07：真机在家、开发在公司，采用"测试单 → 家里 agent 执行 → 回传结果"的异步流程；T0 只靠 adb 和官方 Paseo，可以立刻开测。
- 2026-11-07（T0 后）：回复框从"上屏输入、下屏弹键盘"改为**在下屏输入**，因为键盘跟随输入框所在的屏幕。按键改为统一入口，下屏 Presentation 默认可以获得焦点。
- 2026-11-08（P1.5 后）：**方案 A 成立**，下屏 Presentation 从创建起就可获得焦点，作为第 2 阶段的输入方案。独立验收中键盘弹出、快速连点、上下屏来回切换都稳定，没有 ANR。剩下的缺陷拆成 F1（输入和按键）、F2（隔离和生命周期）、F3（Portal 诊断）三张卡。
- 2026-11-08（P1 验收后）：放弃"下屏平时不可获得焦点、输入时重建窗口"的输入方案（独立验收 Q3 FAIL 并出现 ANR；审查的 B2、B3、I5 也源于它）。先做 P1.5 实验，验证方案 A：下屏 Presentation 从创建起就可获得焦点，按键由两个窗口统一转发（`docs/thor/specs/P1.5-focus-experiment.md`）。方案 A 不成立时再评估方案 B（单独的输入窗口）。
- 2026-11-07（T0-G 后）：下屏 Presentation **默认不可获得焦点**，只在输入时临时可获得焦点（DraStic、Azahar、melonDS 三个应用都是 NOT_FOCUSABLE 的 Presentation，焦点不随触摸转移）。`ime_fixed=1` 会把键盘钉到上屏，对我们没用；`screen_focus_lock` 是"Home 和 Back 跟随焦点锁定"，与我们无关。
- 2026-11-07：公司电脑不再编译 APK（编译时整机挂掉过），编译和装机都在家里电脑完成。
- 2026-11-07：PoC 直接在 Paseo fork 内做（真实 RN 0.86/Fabric 环境），不另做独立诊断 APK。
