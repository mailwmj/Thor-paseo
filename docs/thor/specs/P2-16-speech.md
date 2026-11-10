# P2-16：麦克风改用系统语音识别，长按 X 同效

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`d8b88ae90`）。
> 依据：`docs/thor/design/P2-UX.md` 第 3 节"输入区""按住说话"（用户 11-08 已确认：识别结果填进输入框，不自动发送）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`。

【编译和真机】**本卡不编包、不碰设备**（真机被 P2-14c 占用，之后统一真机验收）。Kotlin 写好后靠单测和代码自查，真机问题留给验收会话。

【规范】上游文件只做薄接入，带 `// THOR(speech): …`，开关关闭时行为与上游一致；不新增上游对 `@/dual-screen` 的静态 import（走 `dual-overlays.ts` / `dual-build-mount.tsx` 的条件 require）。原生代码放在已有的 `modules/paseo-dual-display`，不新增 npm 原生依赖（确实需要的话先在 SUMMARY 里说明理由，不要装）。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/thor` 新建 `p2-16-speech`，worktree `.thor-tmp/p2-16-speech`，`node_modules` 用 junction。

【任务】

1. **原生**：在 `paseo-dual-display` 加 Android `SpeechRecognizer` 封装：`startSpeech({ locale? })`、`stopSpeech()`、`cancelSpeech()`，事件 `onSpeechPartial`、`onSpeechResult`、`onSpeechError`、`onSpeechEnd`。默认语言跟随系统，中文和英文都能识别。没有识别服务时（`isRecognitionAvailable` 为假）返回明确的错误码。录音权限 `RECORD_AUDIO`：第一次用时申请，拒绝后给错误码。
2. **JS**：`dual-screen/native-contract.ts` 加类型和订阅（旧原生模块没有这些事件时返回空订阅，照 P2-14 `subscribeGamepadStick` 的探测做法）。
3. **下屏输入区的麦克风**：双屏下点麦克风改走系统识别（不用 Paseo 自带听写），识别中显示原版已有的录音状态样式（不加说明文字）；部分结果实时写进输入框，最终结果替换部分结果，追加在光标处原有文字之后；不自动发送。再点一次停止。
4. **长按 X**：按住开始识别，松开停止；短按 X 仍是原来的聚焦输入框。终端标签下长按 X 识别结果填进终端输入框，同样不回车。卡片（审批、问答）或弹层在场时长按 X 不启动。
5. **出错**：无识别服务、无权限、无网络、没听到声音，各给一次轻提示（用原版已有的 toast），输入框文字不丢。
6. 测试：契约探测、结果拼接（部分→最终、光标处追加）、长按/短按区分、卡片在场不启动、出错不丢文字。

【交付】`thor-results/P2-16/SUMMARY.md`：改动文件、上游薄接入处、测试结果、真机验收需要看的步骤清单。提交并 push `p2-16-speech`。最后回复不超过 8 行。
