# 关口 G 修复：语音识别服务、网址输入框、补验通知和审批

分支 `gate-g-fix`（基线 `origin/gate-g-device`，`2f1cedde2`）。卡片：[`docs/thor/specs/GATE-G-fix.md`](../../../docs/thor/specs/GATE-G-fix.md)，
截图 [`shots/`](shots/)。

**结论：不可以发 v0.4.0。阻断项：G5/G6 真机没验（本轮没起 debug 包和本地 dev daemon）；G3 真实页面加载没验成。**

| 项                 | 结论                                                                  |
| ------------------ | --------------------------------------------------------------------- |
| 1 语音（G2）       | **通过**：设备没有识别器，麦克风回到 `isSpeechSupported()` 为假的老路 |
| 2 网址输入框（G3） | **部分**：输入框位置已修；真实页面加载待用户实测                      |
| 3 G5 / G6          | **待用户实测**：本轮没起 debug 包和本地 dev daemon                    |
| 4 G4 项目页        | **通过**（两行 agent + 工作区行各点 2 次）                            |
| 5 release 冒烟     | **通过**                                                              |

**包**：`artifacts/thor-v0.4.0.apk`（= `artifacts/paseo-dogfood-arm64.apk`），sha256 `0cf3c53d1d20b1e790ede4a1ed4a6e34aea80cdcd5dbd03bb917e81cfdb3c9be`，由提交 `c5dde9db7` 的树编出。

## 1. 语音（通过）

- `cmd package query-services -a android.speech.RecognitionService` → `No services found`；`pm list packages` 里没有
  任何 `speech|voice|tts|recogn` 包，`com.google.android.quicksearchbox`、`com.google.android.tts` 都不在
  （`evidence/speech-services.txt`）。按卡走"确实没有"：新增原生 `isSpeechAvailable()`，JS 的 `isSpeechSupported()` 改成
  "build 声明了识别器 **且** 设备有识别器"，为假时麦克风回退到 P2-16 之前的听写路径、长按 X 不启动识别、短按不变
  （`native-speech.test.ts` 加了用例；顺手补了模块 manifest 的 `<queries>`，Android 11+ 不声明就看不见识别服务）。
- 真机：点话筒（`shots/g2-mic-press-bottom.png`）没有录音态也没有 toast；`input keyevent --longpress KEYCODE_BUTTON_X` 在
  日志里走完 down/repeat/up（约 430ms），speech 日志 0 行（`evidence/speech-longpress-x.txt`）。"说一句填进输入框"这台设备上做不了，待用户实测。

## 2. 网址输入框（部分）

- 原因：整块下屏 surface 被 `KeyboardTranslateView` 上移，页面内容跟着走，输入框原本在页面上部，于是被顶出可视区
  （`shots/g3-url-before-fix-bottom.png`）。改法：`open-url-prompt.tsx` 把输入框挪到页面底部；`bottom-composer.tsx` 在
  这一页收起 dock（与"更多"子页同一套 `pageHidesDock`）。键盘弹起后输入框贴在键盘上方（`shots/g3-url-keyboard-bottom.png`）。
- **真实页面加载没验成**：输入法在 `:` 后自动补空格，字段只得到 `localhost: 6799`，校验按设计拒绝
  （`shots/g3-url-opened-bottom.png`）；输入框用点击移动不了光标（方向键被手柄键路由吃掉），删不掉那个空格。拆字输入、
  `keyevent` 注入数字、先插主机名后插端口都试过；上屏开出了浏览器标签（`shots/g3-url-opened-top.png`）但页面没加载，卡 15 分钟以上。

## 3. G5 / G6（待用户实测）

release 包连不上仓库内 dev daemon（GATE-G 已记），按卡该改用 `dev-loop.ps1` 的 debug 包加本地 dev daemon 补验。两次 release 编译
（6m56s、6m26s）加前面的验证已超出 1 小时预算，没起 Metro 和 dev daemon，**三类通知、同一 agent 连点三次、审批卡、"允许"与
手柄 A/B/十字键都没实测**，不写"通过"。

## 4. G4 项目页（通过）

- agent 行 P2-18 E3 error、P2-18 Z error 各点 2 次都打开下屏对话页（`shots/g4-agent-row1-bottom.png`、
  `g4-agent-row2-bottom.png`）；工作区行 `p2-18-notifications` 点 2 次打开它最近活动的顶层 agent
  （`shots/g4-workspace-row-bottom.png`）。
- 项目组头 `work 18` 点 2 次没有反应（`shots/g4-project-header-noop-bottom.png`）：纯标签 `View`，没有 press handler。按卡
  把"工作区组头行"理解为工作区行，这条通过；若指项目组头，那它不通过。

## 5. 检查、冒烟与收尾

- 冒烟：冷启动停在"输入"（`shots/g7-cold-bottom.png`）；点一行打开下屏对话（`shots/g7-conv-bottom.png`）；`crash` 0 行、`am_anr`
  0 条、`versionName=0.15.4`、`lastUpdateTime=2026-11-10 22:23:30`（`evidence/smoke.txt`）。
- 检查：`@getpaseo/app` typecheck 0 错；改动文件 oxlint 0/0、oxfmt 与 `git diff --check` 干净。只跑了改动的测试
  （`native-speech.test.ts`、`console-shell.test.tsx`、`src/dual-screen/composer`，82 条全过）；全量单测、e2e、`*.browser.test.*`
  没跑。`smoke.ps1` 本轮跑不通（`adb.ps1` 点号引入 `env.ps1` 报 `CallDepthOverflow`），同样命令直接用 `adb` 跑，与本卡无关。
- 设备设置没动（`stay_on_while_plugged_in=0`、`screen_off_timeout=60000`、`dual_screen_display_mode=null`、输入法一直是
  `com.google.android.inputmethod.latin`）。`adb reverse` 已清空，本机静态服务已停，本会话临时目录已删，`.thor-tmp` 没动；用户
  daemon 没重启、配置没改、没跑 CLI onboarding，没为测试在应用里加 host。
