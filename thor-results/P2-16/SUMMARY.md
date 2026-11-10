# P2-16：麦克风改用系统语音识别，长按 X 同效

基线 `origin/thor` (`d8b88ae90`)，分支 `p2-16-speech`，worktree `.thor-tmp/p2-16-speech`。
卡片要求：不编包、不碰设备（真机留给验收会话）。本卡执行期间未重启 daemon、未改 daemon 配置、未跑 CLI onboarding。

## 改动文件

### 原生（`packages/app/modules/paseo-dual-display/android`）

| 文件                                                     | 为什么                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.../dualdisplay/SpeechRecognitionSupport.kt`（新）      | 契约里 JS 关心的两条纯规则：请求语言（显式 tag 优先，否则跟随系统）与 `SpeechRecognizer.ERROR_*` → 一个错误码。不含 `SpeechRecognizer` 实例，可在 JVM 上断言。                                                                                                                                                                   |
| `.../dualdisplay/SpeechRecognition.kt`（新）             | 一次按住说话的会话：`start/stop/cancel/release`，只上报听到的结果，不决定文字去哪；每次会话结束销毁 recognizer，不长期占用麦克风。`RecognitionListener` 没有"结束"回调，所以 `onSpeechEnd` 在会话拆解处发出。                                                                                                                    |
| `.../dualdisplay/PaseoDualDisplayModule.kt`              | 新增事件 `onSpeechPartial/onSpeechResult/onSpeechError/onSpeechEnd`，方法 `startSpeech({locale?})`（AsyncFunction + Promise）、`stopSpeech()`、`cancelSpeech()`；`RECORD_AUDIO` 未授权时首次用 `appContext.permissions` 申请，拒绝给 `permission-denied`；`isRecognitionAvailable` 为假给 `no-service`；`OnDestroy` 里释放会话。 |
| `.../main/AndroidManifest.xml`                           | 声明 `RECORD_AUDIO`（app 的 `app.config.js` 已声明，这里让模块自洽；manifest 合并会去重）。                                                                                                                                                                                                                                      |
| `.../src/test/.../SpeechRecognitionSupportTest.kt`（新） | 上表两条纯规则的单测（9 例）。                                                                                                                                                                                                                                                                                                   |

错误码（native → JS）：`no-service`、`permission-denied`、`no-speech`、`network`、`audio`、`busy`、`unknown`（`detail` 保留 Android 原始编号）。

录音意图设置：`EXTRA_PARTIAL_RESULTS=true`、`EXTRA_LANGUAGE=<tag>`、`EXTRA_MAX_RESULTS=1`，并把 `EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS` / `POSSIBLY_COMPLETE_...` 设成 5 分钟、最小长度 500ms —— 结论由松手决定，不是由句子中间的停顿决定。

### JS 契约（`packages/app/src/dual-screen`）

| 文件                 | 为什么                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `native-contract.ts` | `SpeechErrorCode`、`SpeechStartOptions`、四个事件载荷、`SpeechHandlers`。                                                                                                                           |
| `native.android.ts`  | `isSpeechSupported()`（探测原生是否声明 `startSpeech`，同 P2-14 的 `subscribeGamepadStick` 做法）、`subscribeSpeech`（旧原生返回空订阅且不 `addListener`）、`startSpeech/stopSpeech/cancelSpeech`。 |
| `native.ts`          | 其它平台全部空实现。                                                                                                                                                                                |

### 会话与文字拼接

| 文件                                | 为什么                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `speech/speech-insertion.ts`（新）  | 纯函数：按下时记住光标前的 `prefix` 和之后的 `suffix`，部分结果替换、最终结果替换、文字落在光标处；一次会话里多个最终结果按顺序接续。                |
| `speech/speech-session.ts`（新）    | 单例会话 + 文本槽注册。麦克风和长按 X 走同一个会话；部分结果写进槽，出错只发一次错误码、**不动框里已有的文字**（包括已听到的半句），取消才恢复原样。 |
| `speech/speech-messages.ts`（新）   | 错误码 → i18n key。                                                                                                                                  |
| `speech/use-system-speech.ts`（新） | 谁在屏幕上谁注册文本槽；`press()` 抢下这一次按下，`resolveMicRecording()` 给按钮一个"录音中"状态。                                                   |

### 上游薄接入（各带 `// THOR(speech)`）

| 文件                                                                            | 为什么                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/dual-overlays.ts`                                                          | 条件 `require` 桥：`useSystemSpeech`、`resolveMicRecording`。开关关闭时 `press()` 返回 `false`，麦克风就是原来的听写。                                                                                                                                                                                 |
| `composer/input/input.tsx`                                                      | 六处 `THOR(speech)` 标记，行为只有四件事：注册文本槽（读 `valueRef`/`selectionRef`，写走既有 `replaceText`）、`isMicRecording` 取代原来的 `isDictating` 用在话筒样式/无障碍标签、`handleVoicePress` 先问系统识别（实时语音通话时让路）、识别可用时话筒可点。没有新增对 `@/dual-screen` 的静态 import。 |
| `src/contexts/toast-api-context.tsx`                                            | 新增 `useToastOptional()`：下屏输入框可能在没有 toast 宿主的树里渲染（单面板、测试），缺 toast 不该让输入框渲染失败。                                                                                                                                                                                  |
| `src/i18n/resources/*.ts`（9 个语言：en、zh-CN、ar、es、fr、ja、ko、pt-BR、ru） | `message.speech.{unavailable,permissionDenied,noSpeech,network}`，键集与插值校验通过。                                                                                                                                                                                                                 |

### 长按 X / 终端

| 文件                             | 为什么                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `keys/x-long-press.ts`（新）     | 三态（idle/held/talking）+ 注入定时器：X 按下先吃掉，350ms 到时才开识别；松手时若在说话就停，否则回退成"一次短按"。卡片（审批/问答）、弹层、卡片持有光标时不启动。 |
| `keys/thor-key-host.tsx`         | 按键入口先过 `pressHold`；`tap` 时用合成的按下事件走原来的 key table，因此短按行为不变（含终端里的 Tab）。                                                         |
| `composer/terminal-composer.tsx` | 终端行编辑器也注册文本槽：识别结果追加在已输入内容之后，不回车，顺带把粘住的 Ctrl 清掉。                                                                           |

行为要点：识别中左下角话筒用原版已有的录音状态（红色圆盘 + 方形图标，无新增说明文字）；再点一次话筒停止；识别结果不自动发送。

## 验证

| 检查                        | 命令                                                                                                                                                                               | 结果                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 新增单测                    | `npx vitest run --project unit src/dual-screen/speech src/dual-screen/keys/x-long-press.test.ts src/dual-screen/native-speech.test.ts src/dual-screen/keys/thor-key-host.test.tsx` | 通过（审查修复后的最终数字见下节）   |
| 双屏 + 上游 composer + i18n | `npx vitest run --project unit src/dual-screen src/composer src/i18n/resources.test.ts`                                                                                            | 116 文件 / 1029 例通过（审查修复后） |
| 类型检查                    | `cd packages/app && npx tsgo --noEmit`                                                                                                                                             | 无错误                               |
| lint                        | `npx oxlint`（全部改动文件）                                                                                                                                                       | 0 warning / 0 error                  |
| 格式                        | `npx oxfmt --check`（全部改动文件）                                                                                                                                                | 通过                                 |
| 空白字符                    | `git diff --check`                                                                                                                                                                 | 无输出                               |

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

---

## 审查修复（`origin/p2-16-review` 的 `REVIEW.md`）

审查对象是 `9d3fcd100`。下面每条都写改法、落在哪个文件、以及锁住它的测试。

### 必修

**实时语音通话时话筒不能被系统识别抢走**（`input.tsx:1705`、`use-system-speech.ts:46`）
`useSystemSpeech` 新增 `disabled` 入参，`MessageInput` 传 `isRealtimeVoiceForCurrentAgent`：通话进行中 `enabled` 为 `false`，`press()` 返回 `false`，`handleVoicePress` 于是走原版 `handleVoicePressImpl`（`voice.toggleMute()` / 退出通话），不会起第二路 `SpeechRecognizer`。话筒样式也回到上游：`isDictationStartEnabled || systemSpeech.enabled` 中后者为假，不再多一个可点状态。
测试：`speech/use-system-speech.test.tsx` 的 "hands the press back while a realtime voice call holds the microphone"（`enabled === false`、`press() === false`、不起会话、不注册文本槽）。

### 五条“可能坏”

1. **`press()` 丢掉“会话没起来”的答案**（`use-system-speech.ts:70`、`speech-session.ts:105`）
   - `press()` 的启动分支改成 `return startSpeechSession()`；停止分支仍返回 `true`。
   - `startSpeechSession()` 在 `isSpeechSupported()` 为假时直接 `false` 且**不再弹提示**（旧原生是“没有这个功能”，不是用户能处理的失败），话筒回到原版听写。
   - 原生 `startSpeech` 解析 `false`（无事件的那三条路径）现在按失败收尾：清 `run`、关掉录音态、报一次 `unknown`，下一次按下还能重新起会话。
   - Kotlin `createSpeechRecognizer` 抛异常时改为先发 `onSpeechError(unknown, "create-failed")` 再返回 `false`，所以即使 JS 的兜底没跑，也不会留下没有会话的红盘。
     测试：`use-system-speech.test.tsx` 的 "leaves the press to dictation when no session could start"、"starts the recognizer for the lower screen's own box"；`speech-session.test.ts` 的 "ends a session native refused to start, instead of leaving the mic on"、"reports a build without the recognizer instead of pretending to listen"（断言不再上报）。

2. **松手后、最终结果没回来时再按**（`speech-session.ts:105`、`x-long-press.ts:74`）
   会话新增 `stopping`：`stopSpeechSession()` 置位，`startSpeechSession()` 在 `stopping` 时返回 `false`。长按 X 于是回退成一次短按（可见的动作），而不是进 `talking` 对着一句不存在的话说。上一句的最终结果照旧插进框里，不丢字。
   测试：`speech-session.test.ts` 的 "does not hijack the session while the last sentence is still finishing"（第二句被拒、第一句仍落地、结束后能再起）。

3. **文本槽注销会抹掉刚识别的字**（`speech-session.ts:141`）
   删掉“恢复到按下前文字”的分支：`cancelSpeechSession()` 只 `cancelSpeech()` + 清状态，不再写框。已经吐出的部分结果、最终结果都留着；没吐过字时框本来就没变。
   测试：`speech-session.test.ts` 的 "keeps the words a cancelled session already wrote, and adds nothing"、"keeps the words when the box is unregistered after a result"。

4. **Kotlin `stop()` 没有兜底**（`SpeechRecognition.kt:80`）
   `stop()` 之后用主线程 `postDelayed` 起 4 秒看门狗（`STOP_TIMEOUT_MS`），到点直接 `finish()`（销毁 recognizer、发 `onSpeechEnd`）；`finish()` 里清掉看门狗，正常回调不重复收尾。
   测试：纯逻辑无可断言处（需要真机/引擎），依赖 `SpeechRecognitionSupportTest` 与静态核对；真机验收清单第 11 条专看这一条。

5. **切后台 / 关下屏不结束会话**（`PaseoDualDisplayModule.kt:169`）
   新增 `cancelSpeechWhenHidden()`，在 `publishSnapshot()` 开头判断：`foreground` 为假或下屏不亮（`bottomDisplayOn()`，含 vendor 面板开关）就 `speech?.cancel()`。这两个信号都在已有的快照路径上，不额外注册监听；`cancel()` 会走 `finish()` 发 `onSpeechEnd`，JS 侧自然收尾。
   测试：Kotlin 侧无法在本 worktree 执行；JS 侧的收尾由 `speech-session.test.ts` 的 "ends silently when the session was interrupted from outside" 覆盖。

### 建议

1. **`ERROR_CLIENT` 映射**（`SpeechRecognitionSupport.kt:47`）：新增 `interrupted` 码，`onError` 时只结束会话、不弹提示（切后台、被别的录音抢占都走这里）。其余 `ERROR_SERVER` / `ERROR_TOO_MANY_REQUESTS` 仍落 `unknown`。测试：`SpeechRecognitionSupportTest` 的 "an interrupted session has its own code so JS can stay quiet"（未执行，见文末）+ `speech-session.test.ts` 的 "ends silently when the session was interrupted from outside"。
2. **识别中打字被 partial 吞**（`speech-insertion.ts`、`speech-session.ts:156`）：新增纯函数 `resolveSpeechAnchor()`：下一次 partial 只替换会话自己写过的那段（按当前框里的位置与内容核对），框里其它文字——包括用户刚打的——留在原位；如果用户改在会话自己那一段里面，就改为在光标处插入、一个字符都不删。测试：`speech-insertion.test.ts` 的三条 `resolveSpeechAnchor` 用例 + `speech-session.test.ts` 的 "keeps what the user typed after its own words while it was listening"、"stops rewriting in place once the user edited inside its words"。
3. **`toast-api-context.tsx` 补标记**：`useToastOptional()` 的注释改为 `THOR(speech):` 开头。
4. **短按 X 改抬起触发**：原本就是这样实现的（`x-long-press.ts` 的 `tap` 在 up 时返回），审查只是提醒手感；顺带按审查建议把卡片/弹层/光标锁的路径改成按下即 `pass`——`blocksSpeechHold()` 在 down 时先判一次，被卡片接管的那一下不再延迟到抬手，X 在卡片里仍是“按下即动作”。按住途中卡片弹出，仍在 `fire()` 里再判一次，不开识别。测试：`x-long-press.test.ts` 的 "passes the press straight through …"（三条）与 "does not start when a card appears while the key is already held"。
5. **SUMMARY 计数**：本文件已改，i18n 是 9 个语言文件，`input.tsx` 是 6 处 `THOR(speech)` 标记。

### 本轮验证（修复后重跑）

| 检查                        | 命令                                                                                                                                                                                                                                   | 结果                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 改动相关单测                | `npx vitest run --project unit src/dual-screen/speech src/dual-screen/keys/x-long-press.test.ts src/dual-screen/keys/thor-key-host.test.tsx src/dual-screen/native-speech.test.ts src/dual-screen/composer/terminal-composer.test.tsx` | 7 文件 / 73 例通过     |
| 双屏 + 上游 composer + i18n | `npx vitest run --project unit src/dual-screen src/composer src/i18n/resources.test.ts`                                                                                                                                                | 116 文件 / 1029 例通过 |
| 类型检查                    | `cd packages/app && npx tsgo --noEmit`；根目录 `npm run typecheck`                                                                                                                                                                     | 无错误                 |
| lint / format / 空白        | `npx oxlint`、`npx oxfmt --check`（全部改动文件）、`git diff --check`                                                                                                                                                                  | 通过                   |

仍未验证：Kotlin 没有编译（worktree 无 `android/` 工程、卡要求不编包），`SpeechRecognitionSupportTest`（10 例）没有执行；新增的看门狗、`cancelSpeechWhenHidden()` 与 `ERROR_CLIENT` 映射都只有静态核对。真机验收在原清单外补三条：通话中按下屏话筒应静音/退出；快速“按住-松开-立刻再按住”第二句不能静默丢；说话中按 Home 再回来话筒不应还停在红盘、框里不应突然多出一段字。
