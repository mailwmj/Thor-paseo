# Thor-paseo 总体计划

> 维护者：总设计师（Claude）。执行：codex（GPT-6.1 Terra）、agy（Antigravity / Gemini 3.8 Flash）。
> 本文件是唯一的计划与决策来源。执行者不得自行改变这里的决策；有异议写进报告，由总设计师裁决。

## 目标

把 Paseo 现有 Android 客户端（Expo 57 / RN 0.86 / Fabric）改造成充分利用 AYN Thor 双屏的版本。
主场景：**离开电脑时盯着 agent 跑，并随时回复、指挥 agent。**

## 设计原则

1. **上屏是舞台（看），下屏是控制台（选、批、说）。** 下屏选择，上屏呈现。下屏不承载需要阅读的长内容。
2. **注意力优先。** 下屏默认回答"哪个 agent 需要我"：等待权限、已完成、出错。
3. **输入以语音为主，键盘为辅。** 打字时 IME 会占满下屏，草稿必须在上屏可见。
4. **实体键可完成主流程。** 不碰屏也能切 agent、滚动、批准/拒绝、按住说话。
5. **非双屏即原版。** 检测不到 Thor 下屏时，行为与上游 Paseo 完全一致。

## 信息架构

```
上屏（舞台）                      下屏（控制台，单一模式）
- agent 对话（默认）              ① 总览：所有 workspace 的 agent + 状态
- diff（由下屏"更改"选中）        ② 当前 agent：回复区 / 语音 / 快捷回复 / 停止 / 模式
- 文件（由下屏"文件"选中）        ③ 更改：改动文件列表
- 待批准请求的详情                ④ 文件：文件树
- 输入中的草稿                    ⑤ 权限请求（抢占）：A 允许 / B 拒绝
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

## 技术主线

同一 ReactHost（同一 JS 运行时）内，在 Android `Presentation`（下屏窗口）中再挂一个 RN Surface。
两块屏共享 Zustand store 和 DaemonClient；第二个 Surface 需自建 Provider 树、不使用 Expo Router。
退路：下屏使用原生 Compose，经事件桥与 JS store 通信。**第 1 阶段的结果决定走哪条。**

## 阶段与验收

| 阶段 | 内容 | 验收标准 | 状态 |
|---|---|---|---|
| 0 | fork 落地、工具链、编译原版 debug APK、装到 Thor | Thor 上原版能连 daemon 并对话 | 进行中 |
| 1 | 真机诊断：显示器角色、第二 RN Surface + 共享 store、按键、IME、焦点、合盖/关屏恢复 | research 文档第 7 节表格全部有真机结果；路线 B/A 裁决 | 未开始 |
| 2 | 双屏骨架：`dual-screen-store`、`useDualScreen()`、单屏回退 | 下屏操作驱动上屏；关下屏回到原版布局 | 未开始 |
| 3 | MVP：上屏对话；下屏总览 + 回复 + 停止 | 只用 Thor 完成"看进度 → 回复 → 停止" | 未开始 |
| 4 | 权限与注意力：下屏审批卡、A/B、震动/通知 | 只握 Thor 即可处理所有权限请求 | 未开始 |
| 5 | 更改与文件：下屏导航、上屏复用 diff/file 面板 | 下屏选文件，上屏显示 diff/源码 | 未开始 |
| 6 | 实体键全局焦点导航（跨屏） | 主流程不碰屏可完成 | 未开始 |
| 7 | 语音按住说话、上屏草稿、120Hz、生命周期打磨 | 真机长时间使用无黑屏/崩溃/明显掉帧 | 未开始 |
| 8 | 持续同步上游 | 定期 rebase 无大面积冲突 | 持续 |

## 决策记录

- 2026-11-07：改造上游 Android 端，不重写。理由：业务层（session-store / runtime / timeline）与 UI 解耦可复用；重写需移植约 440 种消息和 Noise 加密中继。
- 2026-11-07：上屏 = 舞台，下屏 = 控制台；"更改/文件"的内容显示在上屏，下屏只做导航。
- 2026-11-07：真机在家、开发在公司，采用"测试单 → 家里 agent 执行 → 回传结果"的异步流程；T0 只靠 adb 和官方 Paseo，可以立刻开测。
- 2026-11-07：PoC 直接在 Paseo fork 内做（真实 RN 0.86/Fabric 环境），不另做独立诊断 APK。
