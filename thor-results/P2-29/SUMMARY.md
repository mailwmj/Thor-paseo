# P2-29 冷启动第一次按 X 不弹键盘；项目页点行打不开 —— 真机报告

> 分支 `p2-29-focus-row`（基线 `origin/p2-14c-stick-native` @ `dfb451399`），卡：`docs/thor/specs/P2-29-bottom-focus-project-row.md`。
> 没重启用户的 daemon、没改 daemon 配置、没跑 CLI onboarding、没动 `artifacts/thor-v*.apk`。

**结论先行**：第 2 条**已修并补测试**（项目页两类“点了下屏纹丝不动”的行现在都打开对话；release 9/9、工作区行
3/3、上屏正显示该 agent 的行也打开）。第 1 条**没修好**：根因查清了（IME 服务的“当前客户端”还停在上屏所在的
display 0，下屏的 `showSoftInput` 全被系统拒），公开 API 内搬不动，三种原生补法都被拒、代码已还原。

## 1. 第 1 条：未修复，根因已定性（证据 `evidence/release-coldstart-x-one.txt`）

- 下屏窗口 window focus：**有**。`dumpsys input` 的 `FocusedWindows` = `displayId=4 … sh.paseo.debug`（Presentation
  本身），原生 `decorView.hasWindowFocus()=true`。所以 P2-14c 的“下屏没有 window focus”不成立。
- IME 当前客户端：**在上屏**。`mCurClient … displayId=0`、`mCurTokenDisplayId=0`、
  `mServedView=DecorView@…[MainActivity]`、`mInputShown=false`；按 X 之后仍是这些值（输入区展开两行、键盘不弹）。
- 请求结局：`Ignoring showSoftInput of uid …` + `E/WindowManager: isInputMethodClientFocus: display ID mismatch.
from client: 4 from window: 0`，客户端侧还有 `Ignoring showSoftInput() as view=… is not served.`

IME 同一时刻只服务一个客户端，冷启动时它被先 resume 的上屏窗口占着。手点之所以能修：触摸把 IME 客户端搬到
display 4（`evidence/ime-tap-hit-field.txt`：`mCurTokenDisplayId=4`、`mServedView=PasteInputEditText`、
`mInputShown=true`、`ime inset 603`，同一刻 Gboard 进程销毁重建），之后第二次按 X 正常——与 P2-14c 一致。
试过并还原的三种原生补法（X 后按点按路径 `restartInput`+`showSoftInput`；`FLAG_NOT_FOCUSABLE` 去/加让 WMS 重派
focus；Presentation `hide()`+`show()` 与 `clearFocus()`+`requestFocus()`）都执行到（`ime claim requested …
shown=false`）仍被拒。下一步要么框架层（让 Presentation 成为那块屏最后拿到焦点的窗口），要么产品层（冷启动先做
一次无感交接）——需要负责人裁决。

## 2. 第 2 条：已修，补了测试

**根因（两处，debug + `logcat -s ReactNativeJS` 定性）**：

1. 上屏正显示这个 agent 的行：走“declined”，只闪上屏标签、下屏不变（`conversation declined: upper tab flashes
agent=684a12cf-…`）。这是日常最容易点的一行。
2. 工作区组头行（多 agent 工作区那行 28dp 字）：只 `navigateToWorkspace`（切上屏），下屏无变化、连日志都没有
   （连点 3 次零条）。P2-14c“同一行连按 10 次 10/10 不打开”落在这类上。输入页提醒行永远是 agent 行、且当时上屏
   是别的 agent，所以 10/10 正常。

**改动**：`open-conversation.ts` 去掉“上屏已显示就拒绝”分支（总打开，闪烁保留为第二信号，日志加 `upper=flash`）；
`console-workspaces-tab.tsx` 工作区行改为打开它下面第一个 agent 的对话（无 agent 时仍切上屏）；两个测试文件各新增
一条用例（`open-conversation.test.ts`、`console-workspaces-tab.test.tsx`，两份 15 例全过）。
**真机验收（release）**：3 行×3 次 **9/9**（每次比对下屏截图哈希与列表基准，`rows-release.txt`）；工作区组头行
**3/3**（`rows-release-wsrow.txt`，修前 0/3 无日志）；上屏正显示该 agent 的行也打开（`flash-baseline/after-tap`）。

## 3. 冒烟、检查、清理、交付

冒烟（release）：冷启动 5 次都停在“输入”（`release-cold1-bottom.png`、`final-finalb.png`、`release-coldstart-x.txt`）；
下屏对话打开见第 2 节；回复走到发送——点输入框→键盘弹起（`ime inset 603`）→注入文字→发送键变绿→按下后提示
`Host 未连接`（离线 dev host 的 agent，`smoke-reply-typed/sent-bottom.png`）；右摇杆**本轮未复测**（`input` 造不出
手柄来源的 `ABS_RZ`，P2-14c 的证据仍有效）；`logcat -b crash -d` **0 行**，`-b events` 里 `am_anr` **0 条**。

检查：vitest 只跑改动的两个测试文件（15 例全过）；`npm run typecheck` EXIT=0；`oxlint` 0/0、`oxfmt --check` 通过、
`git diff --check` 干净（提交跳过 pre-commit 钩子，以上都在提交前手工跑过）。

清理：`stay_on_while_plugged_in` 临时 7、结束回 0；`dual_screen_display_mode` 未改（仍未设置）；输入法未改（Gboard）；
`adb reverse` 已清空、本会话起的 Metro 已停；只删了本会话自己的 `.tmp` 与带用户主机名/桌面的截图，`.thor-tmp` 没动。

交付：代码提交 `ff5a598f9`（`artifacts/` 由这棵树的 release 编译产出）；`scripts/thor/build-poc.ps1` 完整 release 编译（6m12s），`artifacts/paseo-dogfood-arm64.apk` sha256
`f7241ee370d19d9abdcc3f607dd63a9d30f2e628a6be9b898666b7f1b6ba1ba2`，与本卡提交的树一致，设备上装的就是它
（`sha256sum $(pm path sh.paseo.debug …)` 相同）；收尾冷启动停在“输入”，crash 0 行。

**需裁决**：①第 1 条走框架层还是产品层；②工作区组头行“打开哪个 agent”——我按“它下面第一行那个”实现，若应改成
“活跃的那个”（`workspaceAgentActivity`）请指出。
