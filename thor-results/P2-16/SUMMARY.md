# P2-16：麦克风改用系统语音识别，长按 X 同效

基线 `origin/thor` (`d8b88ae90`)，分支 `p2-16-speech`，worktree `.thor-tmp/p2-16-speech`。
卡片要求：不编包、不碰设备（真机留给验收会话）。本卡执行期间未重启 daemon、未改 daemon 配置、未跑 CLI onboarding。

## 改动文件

### 原生（`packages/app/modules/paseo-dual-display/android`）

| 文件 | 为什么 |
| --- | --- |
| `.../dualdisplay/SpeechRecognitionSupport.kt`（新） | 契约里 JS 关心的两条纯规则：请求语言（显式 tag 优先，否则跟随系统）与 `SpeechRecognizer.ERROR_*` → 一个错误码。不含 `SpeechRecognizer` 实例，可在 JVM 上断言。 |
| `.../dualdisplay/SpeechRecognition.kt`（新） | 一次按住说话的会话：`start/stop/cancel/release`，只上报听到的结果，不决定文字去哪；每次会话结束销毁 recognizer，不长期占用麦克风。`RecognitionListener` 没有"结束"回调，所以 `onSpeechEnd` 在会话拆解处发出。 |
| `.../dualdisplay/PaseoDualDisplayModule.kt` | 新增事件 `onSpeechPartial/onSpeechResult/onSpeechError/onSpeechEnd`，方法 `startSpeech({locale?})`（AsyncFunction + Promise）、`stopSpeech()`、`cancelSpeech()`；`RECORD_AUDIO` 未授权时首次用 `appContext.permissions` 申请，拒绝给 `permission-denied`；`isRecognitionAvailable` 为假给 `no-service`；`OnDestroy` 里释放会话。 |
| `.../main/AndroidManifest.xml` | 声明 `RECORD_AUDIO`（app 的 `app.config.js` 已声明，这里让模块自洽；manifest 合并会去重）。 |
| `.../src/test/.../SpeechRecognitionSupportTest.kt`（新） | 上表两条纯规则的单测（9 例）。 |

错误码（native → JS）：`no-service`、`permission-denied`、`no-speech`、`network`、`audio`、`busy`、`unknown`（`detail` 保留 Android 原始编号）。

录音意图设置：`EXTRA_PARTIAL_RESULTS=true`、`EXTRA_LANGUAGE=<tag>`、`EXTRA_MAX_RESULTS=1`，并把 `EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS` / `POSSIBLY_COMPLETE_...` 设成 5 分钟、最小长度 500ms —— 结论由松手决定，不是由句子中间的停顿决定。

### JS 契约（`packages/app/src/dual-screen`）

| 文件 | 为什么 |
| --- | --- |
| `native-contract.ts` | `SpeechErrorCode`、`SpeechStartOptions`、四个事件载荷、`SpeechHandlers`。 |
| `native.android.ts` | `isSpeechSupported()`（探测原生是否声明 `startSpeech`，同 P2-14 的 `subscribeGamepadStick` 做法）、`subscribeSpeech`（旧原生返回空订阅且不 `addListener`）、`startSpeech/stopSpeech/cancelSpeech`。 |
| `native.ts` | 其它平台全部空实现。 |

### 会话与文字拼接

| 文件 | 为什么 |
| --- | --- |
| `speech/speech-insertion.ts`（新） | 纯函数：按下时记住光标前的 `prefix` 和之后的 `suffix`，部分结果替换、最终结果替换、文字落在光标处；一次会话里多个最终结果按顺序接续。 |
| `speech/speech-session.ts`（新） | 单例会话 + 文本槽注册。麦克风和长按 X 走同一个会话；部分结果写进槽，出错只发一次错误码、**不动框里已有的文字**（包括已听到的半句），取消才恢复原样。 |
| `speech/speech-messages.ts`（新） | 错误码 → i18n key。 |
| `speech/use-system-speech.ts`（新） | 谁在屏幕上谁注册文本槽；`press()` 抢下这一次按下，`resolveMicRecording()` 给按钮一个"录音中"状态。 |

### 上游薄接入（各带 `// THOR(speech)`）

| 文件 | 为什么 |
| --- | --- |
| `src/dual-overlays.ts` | 条件 `require` 桥：`useSystemSpeech`、`resolveMicRecording`。开关关闭时 `press()` 返回 `false`，麦克风就是原来的听写。 |
| `composer/input/input.tsx` | 只加四处：注册文本槽（读 `valueRef`/`selectionRef`，写走既有 `replaceText`）、`isMicRecording` 取代原来的 `isDictating` 用在话筒样式/无障碍标签、`handleVoicePress` 先问系统识别、识别可用时话筒可点。没有新增对 `@/dual-screen` 的静态 import。 |
| `src/contexts/toast-api-context.tsx` | 新增 `useToastOptional()`：下屏输入框可能在没有 toast 宿主的树里渲染（单面板、测试），缺 toast 不该让输入框渲染失败。 |
| `src/i18n/resources/*.ts`（10 个语言） | `message.speech.{unavailable,permissionDenied,noSpeech,network}`，键集与插值校验通过。 |

### 长按 X / 终端

| 文件 | 为什么 |
| --- | --- |
| `keys/x-long-press.ts`（新） | 三态（idle/held/talking）+ 注入定时器：X 按下先吃掉，350ms 到时才开识别；松手时若在说话就停，否则回退成"一次短按"。卡片（审批/问答）、弹层、卡片持有光标时不启动。 |
| `keys/thor-key-host.tsx` | 按键入口先过 `pressHold`；`tap` 时用合成的按下事件走原来的 key table，因此短按行为不变（含终端里的 Tab）。 |
| `composer/terminal-composer.tsx` | 终端行编辑器也注册文本槽：识别结果追加在已输入内容之后，不回车，顺带把粘住的 Ctrl 清掉。 |

行为要点：识别中左下角话筒用原版已有的录音状态（红色圆盘 + 方形图标，无新增说明文字）；再点一次话筒停止；识别结果不自动发送。

## 验证

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 新增单测（26 例） | `npx vitest run --project unit src/dual-screen/speech src/dual-screen/keys/x-long-press.test.ts src/dual-screen/native-speech.test.ts` | 通过 |
| 双屏全量单测 | `npx vitest run --project unit src/dual-screen` | 79 文件 / 684 例通过 |
| 上游 composer + i18n + 双屏 | `npx vitest run --project unit src/composer src/i18n/resources.test.ts src/dual-screen` | 115 文件 / 1010 例通过 |
| 类型检查 | `cd packages/app && npx tsgo --noEmit` | 无错误 |
| lint | `npx oxlint`（全部改动文件） | 0 warning / 0 error |
| 格式 | `npx oxfmt --check`（全部改动文件） | 通过 |
| 空白字符 | `git diff --check` | 无输出 |

测试覆盖：契约探测（旧原生 → 空订阅 + `isSpeechSupported() === false` + `startSpeech()` 解析 `false`）、部分→最终替换、光标处追加、短按/长按区分、卡片/弹层/光标锁在场不启动、"出错不丢文字"（含保留已听到的半句）、取消恢复、无文本槽不启动。

未验证（本卡不允许）：Kotlin 没有编译过 —— 本 worktree 没有 `packages/app/android`（prebuild 产物）也没有 gradlew，且卡片要求不编包；`SpeechRecognitionSupportTest` 同理未执行。真机行为、权限弹窗、真实识别引擎的部分结果节奏全部留给验收会话。

## 真机验收需要看的步骤

1. 双屏、上屏是某个 agent：下屏输入框先输入 "回我一下：" 并把光标放到末尾 → 点话筒 → 说话（中文、英文各一次）→ 说完再点话筒结束：文字应出现在光标处，原有文字不丢，不自动发送。
2. 同上，但把光标放在已有文字中间再说一句话：插入点在光标处，光标后的原文仍在。
3. 长按 X 说话、说一半松手：识别在按住约 0.35 秒后开始（话筒变红盘），松手结束；短按 X 仍然只是聚焦输入框（键盘弹出）。
4. 终端标签：长按 X 说一条命令，结果只进入下屏行编辑器、不回车；短按 X 仍是 Tab（透传开启时）。
5. 审批卡/问答卡在场时长按 X：不应开始识别；弹层在场时同样。
6. 第一次点话筒会弹录音权限；允许后正常，拒绝后出现一次"语音识别需要麦克风权限"提示且框里文字不丢。之后再点应还能量到提示（系统对话框是否再次弹出由系统决定）。
7. 飞行模式（无网络）点话筒说话：出现一次"语音识别需要网络"提示，框里文字不丢。
8. 不发声直接结束：出现一次"没有听到声音"提示。
9. 关闭下屏（单屏）时：话筒回到原版听写行为，X 的行为与改动前一致（开关关闭时行为与上游一致）。
10. 识别过程中拔掉下屏/切到别的 agent：会话应被取消，不残留麦克风占用（系统状态栏录音指示消失）。
