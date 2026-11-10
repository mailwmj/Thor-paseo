# P2-16 独立审查：系统语音识别

对象：`origin/p2-16-speech`（`9d3fcd100`），基线 `origin/thor`（`d8b88ae90`）。审查者没有改实现代码，没有编包、没有碰设备、没有跑 Gradle、没有重启 daemon。

**结论：先修再编包。** 阻断编译项为 0；有 1 条真机必坏（实时语音模式下话筒被抢）、5 条可能坏、4 条建议。下面每条都写文件:行号、现象、原因、建议改法；Kotlin 部分全部是静态核对，没有编译过（见文末"未验证"）。

---

## 一、阻断编译：无

逐行核对过 `modules/paseo-dual-display` 的新增和改动，没找到编不过的地方。核对依据是仓库里实际安装的 `expo-modules-core` 57.0.23 的源码，不是记忆：

| 用法                                                                               | 依据                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permissions.askForPermissions({...}, Manifest.permission.RECORD_AUDIO)`           | `expo/modules/interfaces/permissions/Permissions.java:59` 有 `askForPermissions(PermissionsResponseListener, String...)`；`PermissionsResponseListener` 是 `@FunctionalInterface`，Kotlin 隐式 SAM 转换可用；`vararg` 后的尾随逗号合法 |
| `result[...]?.status == PermissionsStatus.GRANTED`                                 | `PermissionsResponse.kt` 的 `status: PermissionsStatus`；`PermissionsStatus` 确实在 `expo.modules.interfaces.permissions`（`PermissionsStatus.java`）                                                                                  |
| `appContext.permissions`                                                           | `expo/modules/kotlin/AppContext.kt:215` `val permissions: Permissions?`                                                                                                                                                                |
| `AsyncFunction("startSpeech") { options: Map<String, Any?>, promise: Promise -> }` | `Promise` 在 `expo.modules.kotlin`（`Promise.kt:9`）；`ObjectDefinitionBuilder.kt:221` 的 `AsyncFunction` 支持尾部 promise 参数                                                                                                        |
| `Function("stopSpeech") { onMain { ... }; Unit }`                                  | 本模块已有同样写法（`stopKeepAlive`）；`onMain` 是 `private inline fun onMain(crossinline block: () -> Unit)`（`PaseoDualDisplayModule.kt:670`），lambda 末表达式 `Unit?` 会被 coerce 成 `Unit`                                        |
| `LOG_TAG`                                                                          | `DisplayTopology.kt:5` 是包内 top-level `internal const val`，新文件同包可直接用                                                                                                                                                       |
| `RecognitionListener`                                                              | 9 个回调（ready/begin/rms/buffer/end/error/partial/results/event）全部实现，签名可空性正确                                                                                                                                             |
| 主线程                                                                             | `createSpeechRecognizer`/`startListening`/`stopListening`/`cancel`/`destroy` 全部只经由 `onMain` 调到；`OnDestroy` 里的释放也在 main 上                                                                                                |
| `Events(...)` 与 `sendEvent`                                                       | 四个事件都注册了，名字与 JS `addListener` 一一对应，payload key（`text` / `code`+`detail`）与 `native-contract.ts` 对齐                                                                                                                |

`SpeechRecognitionSupportTest.kt` 只断言纯函数与 `SpeechRecognizer.ERROR_*` 常量（编译期常量，JVM 单测可内联），`build.gradle` 已有 `testImplementation 'junit:junit:4.13.2'`，写法与同目录 8 个已有测试一致。

---

## 二、真机必坏（1）

### 1. 实时语音模式下，下屏话筒被系统识别抢走 `packages/app/src/composer/input/input.tsx:1705-1717`

现象：只要输入框是下屏且非只读，`pressMic()`（`useSystemSpeech.press`）就返回 `true`，`handleVoicePressImpl` 里 `if (ctx.isRealtimeVoiceForCurrentAgent && ctx.voice) { ctx.voice.toggleMute(); return; }`（`input.tsx:1034-1037`）在下屏永远走不到。实时语音通话进行中按话筒：不会静音、也不会退出通话，而是又起一路 `SpeechRecognizer`，两路同时抢麦克风；用户没有办法从下屏把通话静音或停掉。

原因：`systemSpeech.enabled` 只看 `bottomSurface && !readOnly`（`dual-screen/speech/use-system-speech.ts:46`），没有把"实时语音正占着麦克风"算进去。

建议：在 `handleVoicePress` 里先让实时语音优先，例如
`if (!isRealtimeVoiceForCurrentAgent && pressMic()) return;`；
或者给 `useSystemSpeech` 加一个 `disabled` 入参、由调用方传 `isRealtimeVoiceForCurrentAgent`（顺带解决 `voice.isMuted` 的样式问题）。这样"听写/实时语音"归上游，"按住说话"才归系统识别。

---

## 三、可能坏（5）

### 2. `press()` 丢掉"会话没起来"的答案；原生解析 `false` 时没有任何事件收尾

`packages/app/src/dual-screen/speech/use-system-speech.ts:70-75`、`speech/speech-session.ts:105-132`

现象分两种：

**(a) 旧原生模块下麦克风没有回到原版行为。** `isSpeechSupported()` 为假时 `startSpeechSession()` 返回 `false` 并弹"语音识别不可用"，但 `press()` 末尾无条件 `return true`，`input.tsx` 的 `if (pressMic()) return;` 于是直接返回——原版听写再也起不来。卡片任务 3 要求"旧原生模块下 `isSpeechSupported()` 为假时麦克风回到原版行为"，这条没做到。`speech-session.test.ts:143-150` 只断言了"上报 no-service"，没断言 `press()` 的返回值，所以测试没兜住。

**(b) `startSpeech` 解析 `false` 而没有事件时，话筒永久停在录音态。** `startSpeechSession` 只处理了 `catch`（`speech-session.ts:125-130`），`resolve(false)` 被丢掉；而已经先 `setListening(true)`（`:121`）。能返回 `false` 且不发事件的路径有三条：`SpeechRecognition.kt:48`（已有会话在跑）、`:53-60`（`createSpeechRecognizer` 抛异常，`Log.w` 后直接 `return false`）、`PaseoDualDisplayModule.kt:427-431`（`reactContext` 为 null）。此后 `press()` → `stopSpeechSession()` → `stopSpeech()` 落在空会话上，没有任何回调来清状态：话筒一直是红盘，长按 X 也因为 `speech-session.ts:106` 的 `if (listening) return true` 永远进不了新会话，只能重启 app。

建议：`startSpeechSession` 里把 `false` 当失败处理——
`void startSpeech().then((ok) => { if (!ok && run === started) { run = null; setListening(false); current.reportError("unknown"); } })`；
`press()` 改成 `return startSpeechSession()`（"停止"分支仍返回 `true`）。再补一条 `press()` 的单测：原生不可用时返回 `false`。

### 3. 松手后、最终结果还没回来的窗口里再长按 X，这段话被静默丢掉

`packages/app/src/dual-screen/speech/speech-session.ts:105-107`、`keys/x-long-press.ts:70-79`

现象：`stopSpeechSession()` 只是 `stopSpeech()`，`listening` 要等 `onEnd` 才清零（引擎的最终结果一般 200–500ms 后才到）。这段时间里再按住 X：`startSpeechSession()` 因为 `listening` 为真直接 `return true`，`x-long-press.ts:74` 于是进入 `talking`——但没有任何原生会话在跑。用户对着它说的话既没插入也没提示，松手时 `stopSpeech()` 落在空会话上。

原因：会话只有一个布尔 `listening`，分不出"在听"和"已松手、等结果"。

建议：加 `stopping` 标记；`startSpeechSession()` 在 `stopping` 时返回 `false`（长按回退成短按，和"没有文本槽"一致），或者先 `cancelSpeech()` 再开新会话。

### 4. 文本槽注销会把刚识别出来的字抹掉

`packages/app/src/dual-screen/speech/speech-session.ts:141-151`、`speech/use-system-speech.ts:59-68`

现象：`cancelSpeechSession()` 无条件把文字恢复成按下前的 `origin`。可是 `onResult` 写完之后、`onEnd` 到之前，`run` 还在。如果这段窗口里下屏输入框卸载（切标签、关下屏），或者 `useEffect` 的依赖变了重跑 cleanup（`t` 是 i18n 的翻译函数，切语言/某些 i18next 配置下会换 identity），cleanup 会调 `cancelSpeechSession()`，把已经识别出来的那段话连同 `origin` 一起还原——用户看到的是"说了，字没了"。

建议：`SpeechRun` 加一个 `produced: boolean`（或直接看 `insertAt !== origin`），只有"这一句还没吐字"时才用 `origin` 恢复；已经吐出的部分结果保留。

### 5. Kotlin 侧没有兜底超时：引擎不回回调就永久占麦

`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/SpeechRecognition.kt:80-89`

现象：`stop()` 调完 `stopListening()` 就等引擎回调。OEM 引擎在"刚开始就松手""被其它录音打断"等情况下可能什么都不回，会话于是永远活着（`recognizer != null`）：麦克风一直被占、状态栏录音指示不消失；下一次 `start()` 在 `:48` 直接 `return false`，叠加上面第 2(b) 条就是永久卡死。

建议：`stop()` 后起一个看门狗（`mainHandler.postDelayed` + `finish()`，例如 3–5 秒），或者 `start()` 也加一个总时长上限。`cancel()` 已经立刻 `finish()`，可以把 `stop()` 缺的那半块补上。

### 6. 切后台 / 关下屏不会结束会话

`packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/PaseoDualDisplayModule.kt:169-176`

现象：会话只在模块 `OnDestroy` 和文本槽注销时释放。识别中按 Home、锁屏，或者关掉下屏而输入框没卸载：麦克风继续被占（状态栏录音指示还在），而安卓后台里引擎往往不再回调（见第 5 条），回来时状态是脏的——上一次识别的字可能在手松了就到的时刻突然插进输入框。

建议：模块已经有 `activityCallbacks`，在 `onActivityPaused` 里 `speech?.cancel()`（顺带解决"关下屏"）；或者 JS 侧听 `AppState` 变化后 `cancelSpeechSession()`。这一条和卡片生命周期 2 的"识别中切后台"直接相关，建议编包前就补上，别留给真机返工。

---

## 四、建议（4）

1. **错误码粒度** `SpeechRecognitionSupport.kt:47-54`：`ERROR_CLIENT`（被自己/其它会话打断，切后台、被别的录音抢占时很常见）、`ERROR_SERVER`、`ERROR_LANGUAGE_UNAVAILABLE`、`ERROR_TOO_MANY_REQUESTS` 都落到 `unknown` → 用户看到"语音识别不可用"。`ERROR_CLIENT` 静默处理（不计一次失败）更贴近真实原因，避免切后台回来莫名弹一句"不可用"。
2. **识别中继续打字会被吞** `speech/speech-session.ts:156-161`：`onPartial` 整段重写输入框，而 anchor 是按下瞬间的快照，所以识别中打的字会被下一次 partial 覆盖掉。要不要在识别中锁住输入是设计决定，但建议在真机验收清单里写一条，别当 bug 报。
3. **漏了一个 `THOR(speech)` 标记** `packages/app/src/contexts/toast-api-context.tsx:14-22`：新增的 `useToastOptional()` 只有普通文档注释，没有卡片要求的 `// THOR(speech): …`。这是本次唯一漏标的薄接入处，补一行注释即可。
4. **短按 X 的时机变了** `packages/app/src/dual-screen/keys/thor-key-host.tsx:158-172`、`keys/x-long-press.ts:85-103`：X 的按下被 hold 吃掉，卡片/弹层里 X 的动作从"按下触发"变成"抬起触发"（`tap` 用合成 down 走 key table）。行为等价，但按下到动效之间多了一次抬手，验收时留意手感；如果卡片里 X 是"允许/拒绝"这种要快的动作，可以考虑在 `blocksSpeechHold` 为真时直接 `pass` 而不是 `consume`。
5. **SUMMARY 的小差异**（可选，不影响行为）：`thor-results/P2-16/SUMMARY.md` 写"10 个语言"，实际改了 9 个 i18n 文件；写"`input.tsx` 只加四处"，实际有 6 个 `THOR(speech)` 标记。

---

## 五、已核对且没问题的点

- **事件契约**：`Events` 四项 = JS `addListener` 四项；`onSpeechEnd` 无 payload，JS 用 `handler: () => void` 对应；`detail` 是可选字段，Kotlin 始终带上不冲突。
- **结果语义**：`onResults` 里空结果不插入、但照样 `finish()`（`SpeechRecognition.kt:114-119`），所以"点了话筒又马上停"不会插空字符串，也不会漏 `onSpeechEnd`。
- **部分→最终、光标处**：`composeSpeechText` 用按下瞬间的 prefix/suffix，partial 互相替换，final 替换 partial，多段 final 靠 `advanceSpeechAnchor` 接续；`speech-insertion.test.ts` / `speech-session.test.ts` 断言的是行为不是实现。
- **出错不丢字**：`onError` 只清 `run`/`listening` 并上报一次，不动机器里的文字（含已听到的半句）；`speech-session.test.ts:106-124` 覆盖。
- **卡片/弹层不启动**：`blocksSpeechHold` 用 `approvalVisible`/`overlayVisible`/`focusTrapActive`。问答卡和审批卡走同一个 `useBottomApprovalStore`（`console/approval/bottom-approval-store.ts` 的 `useRequestCardShowing` 注释就是 "any request card"），所以"审批、问答"都覆盖到了。x-long-press 的三条测试分别锁了三个标志。
- **权限**：走的是 Expo 的 `appContext.permissions`，不是自己写的 Activity 回调，与工程做法一致（模块此前没有权限代码，没有可对照的旧写法）；`RECORD_AUDIO` 在 `app.config.js` 的两个 profile（fdroid / 默认）里都已声明，manifest 合并不会缺权限，`checkSelfPermission` 能拿到真实结果。
- **上游薄接入**：`input.tsx` 只 import `@/dual-overlays`；`toast-api-context.tsx` 和 i18n 文件没有新增 `@/dual-screen` import；`dual-overlays.ts` 是条件 `require`，`THOR_DUAL_ENABLED` 为假时 `useNoSystemSpeech().press()` 返回 `false`、`resolveMicRecording(dictating) === dictating`，与上游行为一致。`dual-overlays.test.ts` 把新桥接也纳入了"上游 import 白名单"断言。
- **i18n 键**：`message.speech.{unavailable,permissionDenied,noSpeech,network}` 在 `speech-messages.ts`、`en.ts`、`zh-CN.ts` 三处键名一致；`zh-CN.ts` 带 `TranslationResources` 类型，缺键会类型报错。
- **jest/vitest 契约探测**：`native-speech.test.ts` 的"旧原生模块"用例删掉了 `startSpeech` 再断言 `isSpeechSupported() === false`、空订阅、`startSpeech()` 解析 `false`、`stop/cancel` 不抛——与 `subscribeGamepadStick` 的探测做法一致。

---

## 六、未验证（本卡不允许）

- **Kotlin 没有编译**，`SpeechRecognitionSupportTest` 没有执行：worktree 里没有 `packages/app/android`（prebuild 产物）也没有 gradlew，本卡禁止编包。上面的"无阻断编译"是逐行静态核对结论，不是编译结果。
- **真机一行没验**：权限弹窗、`SpeechRecognizer` 实际的部分结果节奏、`stopListening()` 后的回调延迟、后台行为、OEM 引擎差异全部没看过。

## 七、真机验收要额外看的三条（在原 SUMMARY 清单之外）

1. 实时语音通话中按下屏话筒：应当是静音/退出（修好第 1 条之前，这里是"又起一路识别"）。
2. 快速"按住-松开-立刻再按住"：第二句应当进框，或者至少给一次提示，不能静默丢（第 3 条）。
3. 说话中按 Home 再回来：话筒不应还停在红盘，输入框不该在回来时突然多出一段字（第 6 条）。
