# Thor-paseo 总体计划

> 维护者：总设计师（Claude）。执行：codex（GPT-6.1 Terra）、agy（Antigravity / Gemini 3.8 Flash）。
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

## 信息架构

```
上屏（舞台）                      下屏（控制台，单一模式）
- agent 对话，全宽，不带侧栏（默认）① 总览：所有 workspace 的 agent + 状态
- diff（由下屏"更改"选中）        ② 当前 agent：回复区 / 语音 / 快捷回复 / 停止 / 模式
- 文件（由下屏"文件"选中）        ③ 更改：改动文件列表
- 待批准请求的详情                ④ 文件：文件树
                                  ⑤ 权限请求（抢占）：A 允许 / B 拒绝
```

实体键草案（第 1 阶段测出真实 keyCode 后定稿）：L1/R1 切 agent，右摇杆滚上屏，十字键在下屏列表中移动，
A 确认/允许，B 返回/拒绝，X 按住说话，Start 新建 agent。

## 工程约束

- 基于 fork 改造：`main` = upstream/main + Thor 提交。`upstream` = getpaseo/paseo。
- Thor 代码隔离在 `packages/app/modules/paseo-dual-display/`（原生）和 `packages/app/src/dual-screen/`（TS）。
  对上游文件只做薄挂接，便于 rebase。
- 遵守上游 `AGENTS.md` / `CLAUDE.md` / `docs/` 中的约定。
- 未经用户同意不得 `git push`。

## 真机测试流程（Thor 在用户家里，开发机在公司）

1. 公司（本仓库）：总设计师写测试单 `docs/thor/device-tests/Tn-*.md`；codex 产出**自带 JS bundle 的 APK**（不依赖 Metro），连同 sha256 一起交付。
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

同一 ReactHost（同一 JS 运行时）内，在 Android `Presentation`（下屏窗口）中再挂一个 RN Surface。
两块屏共享 Zustand store 和 DaemonClient；第二个 Surface 需自建 Provider 树、不使用 Expo Router。
退路：下屏使用原生 Compose，经事件桥与 JS store 通信。**第 1 阶段的结果决定走哪条。**

**下屏窗口和焦点（T0-G 之后的决定，取代 T0 之后的版本）**：照搬 DraStic、Azahar、melonDS 在 Thor 上的做法：下屏是 `ty=PRESENTATION` 窗口，平时带 `NOT_FOCUSABLE | NOT_TOUCH_MODAL | FULLSCREEN`，`setCancelable(false)`。这样触摸下屏不会抢走焦点，实体键始终进上屏的 Activity，按 B 也不会关掉下屏。**只有在下屏输入框获得焦点的那段时间**，才临时去掉 `NOT_FOCUSABLE`，让键盘在下屏弹出；输入框失去焦点或发送之后，立刻恢复 `NOT_FOCUSABLE`，焦点回到上屏。实体键统一由上屏 Activity 交给 JS 按键路由；在输入状态下，Presentation 收到的手柄键也转给同一个路由。

**选定下屏**：在 `DisplayManager.DISPLAY_CATEGORY_PRESENTATION` 的结果里选不是 `DEFAULT_DISPLAY` 的内置屏。不写死 id 4，只拿它做验证。下屏 OFF 或不存在时，界面回到原版单屏布局。

## 阶段与验收

| 阶段 | 内容 | 验收标准 | 状态 |
|---|---|---|---|
| 0 | fork 落地；APK 改在家里电脑编译（公司电脑编译时被拖垮过） | 家里能按 BUILD.md 编出 APK 并装到 Thor | 进行中 |
| T0 | 真机基线测试 | `thor-results/T0/` | ✅ 完成（含 G） |
| 1 | 真机诊断：显示器角色、第二 RN Surface + 共享 store、按键、IME、焦点、合盖/关屏恢复 | research 文档第 7 节表格全部有真机结果；路线 B/A 裁决 | 未开始 |
| 2 | 双屏骨架：`dual-screen-store`、`useDualScreen()`、单屏回退 | 下屏操作驱动上屏；关下屏回到原版布局 | 未开始 |
| 3 | MVP：上屏对话；下屏总览 + 回复 + 停止 | 只用 Thor 完成"看进度 → 回复 → 停止" | 未开始 |
| 4 | 权限与注意力：下屏审批卡、A/B、震动/通知 | 只握 Thor 即可处理所有权限请求 | 未开始 |
| 5 | 更改与文件：下屏导航、上屏复用 diff/file 面板 | 下屏选文件，上屏显示 diff/源码 | 未开始 |
| 6 | 实体键全局焦点导航（跨屏） | 主流程不碰屏可完成 | 未开始 |
| 7 | 语音按住说话、上屏草稿、120Hz、生命周期打磨 | 真机长时间使用无黑屏/崩溃/明显掉帧 | 未开始 |
| 8 | 持续同步上游 | 定期 rebase 无大面积冲突 | 持续 |

## 分支约定（11-08）

- `main`：只放文档（docs/thor）和原型（prototypes/）。
- `thor`：**代码集成分支**，起点是 `p1-tools`（双屏 PoC、F1 输入修复、快速迭代工具）。第 2 阶段的每张卡都从 `origin/thor` 切出 `p2-xx-*` 分支，开工时先 `git merge origin/main` 拿到最新文档，完成并通过后合回 `thor`。
- 原来的 F1b、F2、F3 不再单独做：F1b 的拼音浮层并入 P2-01，其余输入细节并入 P2-06 和 P2-07；返回键卡死和补发 DOWN 的配对问题并入 P2-13；F2（隔离和生命周期）并入 P2-02；F3（Portal 诊断）并入 P2-01。

## 决策记录

- 2026-11-07：改造上游 Android 端，不重写。理由：业务层（session-store / runtime / timeline）与 UI 解耦可复用；重写需移植约 440 种消息和 Noise 加密中继。
- 2026-11-07：上屏 = 舞台，下屏 = 控制台；"更改/文件"的内容显示在上屏，下屏只做导航。
- 2026-11-07：真机在家、开发在公司，采用"测试单 → 家里 agent 执行 → 回传结果"的异步流程；T0 只靠 adb 和官方 Paseo，可以立刻开测。
- 2026-11-07（T0 后）：回复框从"上屏输入、下屏弹键盘"改为**在下屏输入**，因为键盘跟随输入框所在的屏幕。按键改为统一入口，下屏 Presentation 默认可以获得焦点。
- 2026-11-08（P1.5 后）：**方案 A 成立**，下屏 Presentation 从创建起就可获得焦点，作为第 2 阶段的输入方案。独立验收中键盘弹出、快速连点、上下屏来回切换都稳定，没有 ANR。剩下的缺陷拆成 F1（输入和按键）、F2（隔离和生命周期）、F3（Portal 诊断）三张卡。
- 2026-11-08（P1 验收后）：放弃"下屏平时不可获得焦点、输入时重建窗口"的输入方案（独立验收 Q3 FAIL 并出现 ANR；审查的 B2、B3、I5 也源于它）。先做 P1.5 实验，验证方案 A：下屏 Presentation 从创建起就可获得焦点，按键由两个窗口统一转发（`docs/thor/specs/P1.5-focus-experiment.md`）。方案 A 不成立时再评估方案 B（单独的输入窗口）。
- 2026-11-07（T0-G 后）：下屏 Presentation **默认不可获得焦点**，只在输入时临时可获得焦点（DraStic、Azahar、melonDS 三个应用都是 NOT_FOCUSABLE 的 Presentation，焦点不随触摸转移）。`ime_fixed=1` 会把键盘钉到上屏，对我们没用；`screen_focus_lock` 是"Home 和 Back 跟随焦点锁定"，与我们无关。
- 2026-11-07：公司电脑不再编译 APK（编译时整机挂掉过），编译和装机都在家里电脑完成。
- 2026-11-07：PoC 直接在 Paseo fork 内做（真实 RN 0.86/Fabric 环境），不另做独立诊断 APK。
