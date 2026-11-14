# P2-36 真机验收报告（下屏语音浮层）

- 被测提交：`6c5ea32d2`（`origin/p2-36-voice-overlay`，基于 `origin/main` `ebfb0687e`）
- APK：`artifacts/p2-36.apk`，sha256 `b8290e93de991815d44c6a7f214673fb36918e12d1dc682d0ef6d7daafd9abda`；
  设备安装包同值（`pm path` + `sha256sum` 核对）。包名 `sh.paseo.debug`，versionName 0.15.4（15004），arm64-v8a。
- 编译：`npm run build:apk:arm64`（`APP_VARIANT=development`、`EXPO_PUBLIC_THOR_DUAL=1`，mise 导出工具链，等价 `scripts/thor/build-fast.ps1` 的关键变量）→ BUILD SUCCESSFUL in 11m 6s。
- JVM 单测：`./gradlew :paseo-dual-display:test` → BUILD SUCCESSFUL；15 个测试类 108 用例 0 失败，含 `LingSegmenterTest` 7/7（含音量节流用例）。
- JS 聚焦测试：`packages/app/vitest.config.ts` 下 5 个文件 99 用例通过；根 `vitest.config.ts` 缺 react-native-worklets 别名，`bottom-voice-overlay.test.tsx` 无法解析（配置问题，非本卡代码）。
- 注入方式：`sendevent` 写 `/dev/input/event9`（"Odin Controller"；`.kl` 里 0x130=A 0x131=B 0x133=X 0x134=Y 0x136=L1 0x137=R1 0x138=L2 0x139=R2）。
  按住 = 写 down → sleep → 写 up（`input keyevent --longpress` 的 down/up 时间戳相同，满足不了 350ms 的按住），右摇杆 = `ABS_RZ(5) ±32000`。
- 音频来源：Windows SAPI 中文语音（zh-CN Huihui）合成 WAV（6.35s / 9.13s，+12dB），电脑默认扬声器（54%，未改系统音量）在 Thor 旁播放。
  识别结果确实是该语音内容（"…那个分支合并到主…"），证明麦克风收到了这段音频。
- 证据：`redacted/`（主机别名、用户名、真实项目名已涂黑）；含原始名称的 `raw/` 只留在本机、未入库。

## 结果

| 项  | 结果             | 证据                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | PASS             | `redacted/v1-listen-overlay.png`：浮层盖住输入栏以上整块、输入栏（含麦克风/波形按钮）仍可见；`redacted/logs-haptics.txt`：开始时 amplitude 0.2745/60ms（Heavy），松手 0.1176/50ms（Light），opPkg=sh.paseo.debug                                                                                                                                                                                           |
| V2  | FAIL             | 聆听中浮层里**看不到音量条**：仪表区像素最低亮度 231（=底色），同组件在"识别中"态是可见的三个浅灰点（YMIN 208）：`redacted/v4-processing.png` vs `redacted/v1-listen-overlay.png`                                                                                                                                                                                                                          |
| V3  | FAIL             | 大字**看不见**：识别文字进的是输入框，浮层里大字区 YMIN 230/底色 231（文字占位存在——提示行比空转时上移约 100px，但肉眼不可见）：`redacted/v1-listen-overlay.png`、`redacted/v4-after-text-kept.png`                                                                                                                                                                                                        |
| V4  | PASS（2 次）     | `redacted/v4-processing.png`（松手后"识别中"）→ `redacted/v4-after-text-kept.png`（末段后浮层消失、文字留在输入框）；时间线仍是 `done` / `工作了 1m24s`，无新用户消息 → 未自动发送                                                                                                                                                                                                                         |
| V5  | PASS（2 次）     | `redacted/v5-no-speech-error.png`：浮层内红字"没有听到声音"；1.3s 时仍在、2.8s 时已消失（约 2s + 150ms 淡出）；logcat 无 toast（`grep -c toast` = 0），输入框已有文字保留                                                                                                                                                                                                                                  |
| V6  | FAIL（文案）     | `redacted/v6-mic-hold-hint.png`：同一个浮层、提示"再点一次结束" ✔；但下屏麦克风是**按住说话**（onPressIn 起 / onPressOut 停），单击会立刻开始并在 0.17s 后自行停止（`redacted/logs-ling-and-keys.txt` 的 V6a 段，2/2），"再点一次结束"与实际手势不符                                                                                                                                                       |
| V7  | PASS             | B→关闭对话、L1/R1→切 workspace、L2/R2→跳到待处理对话（`redacted/v7-l2-jump.png` 与无浮层对照 `redacted/v7-l2-jump-baseline.png` 一致）；只按 Y 并松手 3/3 出现 `ling speech stop requested`（另有 5 次同类观察）                                                                                                                                                                                           |
| V8  | 无法测           | 关 Wi-Fi+移动数据会先断开 daemon：输入框变"没有回复对象"、按住 Y 不启动录音（`redacted/v8-network-off-composer.png`，logcat 无 `ling speech started`）；adb（USB）未断。另试 http_proxy 指向死端口（Ling 仍成功）、iptables 只挡 Ling 域名（无 root）                                                                                                                                                      |
| V9  | FAIL（行为差异） | `redacted/v9-status-ring.png`：状态页推杆后环出现（3/3）；按 A 后在**上屏新建该行 workspace 的 Agent 标签页**（`redacted/v9-status-a-top-tab.png`，3/3），不是 P2-34a 记录的下屏打开该行对话。提醒页（输入）同样序列仍能下屏打开对话（`redacted/v9-input-ring.png` → `redacted/v9-input-a-open.png`，2/2）。该路径本卡未改动（`git diff --stat` 仅语音相关文件），需实现方判断是 main 上的变化还是有意取舍 |

## 失败项的现象与复现

1. **浮层白底 + 深色主题前景色**（导致 V2、V3）：深色主题应用里浮层表面是近白色（`#fafafa` 级），而大字/音量条用的是深色主题的 `foreground`（近白），只有
   `foregroundMuted`（提示行，"松开 Y 结束"）和 `statusDanger`（错误文案）看得见。复现：任一页面按住 Y 说话 → 输入框有字、浮层里什么都没有。
   疑似 `surface.backgroundColor` 没拿到深色主题值（深色 `surface1` 是 `#1E2120`，`packages/app/src/styles/theme.ts:462`）。
2. **`onSpeechLevel` 无法从 logcat 取证**：原生 `postLevel` 不打日志，logcat 只有 `ling speech started/stop requested`。只能给源码常量与单测：
   `Wav.LEVEL_INTERVAL_MS = 66L`（`LingAudio.kt:18`）→ 上限约 15.2 次/秒；取值 0..1（`Wav.rmsToLevel`，dB 映射，静音→0），`LingSegmenterTest` 覆盖节流（7/7 通过）。
   真机侧目前无法验证"跳动"，因为音量条不可见（失败 1）。
3. **V9 归属未定**：改动集不含焦点/A 路由，但真机结果与 P2-34a 报告的证据不同，需要实现方定位。

## 需要用户亲手确认

- 震动手感：开始 Heavy（amplitude 0.2745、60ms）、松手 Light（0.1176、50ms），是否"明显"/"够轻"只能人感受。
- 音量条灵敏度：修好白底/前景色之前无法评价。

## 收尾

- 设备已装回测试前 release 包，sha256 `48d65094e62196fc41d9c33d30ab0d052f437b349cc7150ffaeefbf1a30e6ce6`（核对一致）。
- 设备设置已恢复：`wifi_on=1`、`mobile_data=1`、`http_proxy=null`、`airplane_mode_on=0`；未改音量、输入法、屏幕超时、`wm size/density`。
- 未提交任何含主机名/用户名/真实项目名的原始文件；`raw/` 与录制片段留在本机。
