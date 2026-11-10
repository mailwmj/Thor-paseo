# P2-16 独立审查：系统语音识别（Kotlin 未编译）

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话，审查者，不是实现者）。对象：`origin/p2-16-speech`（`9d3fcd100`），对比 `origin/thor`。
> 背景：实现会话没有编译 Kotlin，也没跑 Kotlin 单测。真机被别的会话占用，验收要等。本次的目的是在编包前把能静态看出来的问题找出来，减少真机返工。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不编包、不碰设备。

【分支】worktree `.thor-tmp/p2-16-review`（detach 到 `origin/p2-16-speech`），`node_modules` 用 junction。**不改实现代码**，只写报告。

【审查要点】

1. **Kotlin 能否编过**：逐行看 `modules/paseo-dual-display` 的新增和改动——import 是否齐、Expo Modules API 的写法和本模块已有代码是否一致（`Events(...)`、`AsyncFunction`、`Function`、`sendEvent`）、类型和可空性、`SpeechRecognizer` 必须在主线程创建和调用、`RecognitionListener` 全部回调都实现、权限申请走的是 Expo 的 permissions 接口还是自己写的（和模块里已有做法一致吗）。能跑的 Kotlin 单测或 Gradle 任务不要跑（不编包）。
2. **生命周期**：识别中切后台、关下屏、activity 重建、连续快速点两次、识别中再长按 X，会不会泄漏 recognizer 或回调到已销毁的 JS。
3. **JS**：结果拼接（部分→最终、光标处）、长按 350ms 判定和短按 X 是否互相干扰、卡片/弹层在场不启动、出错不丢字、旧原生模块下 `isSpeechSupported()` 为假时麦克风回到原版行为。
4. **上游薄接入**：`input.tsx`、`toast-api-context.tsx`、`dual-overlays.ts`、i18n：每处都带 `THOR(speech)`，开关关闭时行为与上游一致，没有新增上游对 `@/dual-screen` 的静态 import。
5. 对照 `docs/thor/specs/P2-16-speech.md`（`origin/main`）逐条核对是否做到。

【交付】`thor-results/P2-16-review/REVIEW.md`：按严重程度列问题（阻断编译 / 真机必坏 / 可能坏 / 建议），每条写文件和行号、原因、建议改法。提交到新分支 `p2-16-review` 并 push（只含报告）。最后回复不超过 8 行：第一行写"可以编包验收"或"先修再编，阻断项：…"。
