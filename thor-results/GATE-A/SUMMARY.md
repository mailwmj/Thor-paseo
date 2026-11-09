# 关口 A 真机验收（第三轮：先把证据手段校准）

- 结果分支：`gate-a`；第 1 轮在 `attempts/round1/`，第 2 轮在 `attempts/round2/`
- 被测 APK：`a3876ef4f`（hotfix + `origin/thor` `1854a73a7`），sha256 `9cb803451ee4b1e9b9b328359cf1b652cd30256ab19fb234f909608950af05fc`
- 对照包：`8950c34d8` 的开关关闭包，sha256 `8f12cd923faeebb07f6c9a9a902e1d92a97496e52b4c8f25fd06c39ccd2d5cd0`
- 结论：**仍不通过，但第 2 轮有三处结论要改**：下屏截图没坏、上屏点得动、
  A9 的"标签跳到审批"是待审批请求引起的而不是开关引起的。

## 1. 下屏截图可靠性（已校准）

- 方法：`screencap -p -d <SurfaceFlinger display id>`（下屏 `4630946482288158084`，上屏
  `4630946441858561667`），配合 `adb pull`；`input` 用的是**数字** display id（0 / 4）。
- 验证：在下屏依次点 Git / 首页 / 工作区，每次立刻截图比 md5，三次都变
  （`0af26e10 → 6ed4b101 → f57df12e → fabe15fa`）；关下屏面板时截到全黑 7952 字节
  （`195179bc`），再打开回到关之前的同一 hash。细节见 `evidence/verify-bottom-screenshots.txt`。
- 结论：截图可靠，下屏界面也在正常刷新。第 2 轮那批同 hash 图的原因分别是：点在了 pill 行下方、
  界面确实没变、以及 `keyevent HOME` 在双屏下没生效。
- 上屏不能用 hash 判断"有没有反应"：上屏有时间/耗时文字每秒在变。

## 2. 上屏点击（第 2 轮结论作废）

- 双屏包 **能** 接收 adb 点击：`input -d 0 tap 420 70` 成功把标签切到 GA6 chat。
  但同一个标签条的可视位置（y≈52）点不动——命中区比画出来的位置低约 18px。
- 对照包单屏布局：`input -d 0 tap 815 203` 正常切换，标签条在 y≈203，状态栏不重叠。
- `dumpsys input`：display 0 与 display 4 各有一个 Paseo 窗口持有焦点、`FocusRequests` 都是 `OK`。
- 窗口 flags：上屏 MainActivity 与下屏 Presentation 都带 `LAYOUT_IN_SCREEN`；上屏标签条与状态栏
  重叠这一点只在双屏包出现（对照包不重叠）。证据：`evidence/top-tap-and-status-bar.txt`、
  `run3/DUAL-top-*`、`run3/CTL-*`。
- 遗留没解开的：问题是**上屏的问答表单选项行**仍然点不动（试了 x=130/200/300、
  y=655/665/672/683/690/700），提交按钮又在可视区以下，所以 A8 的"问答表单能用"没能完成。

## 3. 重测结果

| #   | 结果   | 本轮依据                                                                                                                                                                                                                              |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A6  | 不通过 | 模型、思考档位、"+" 都在**下屏**弹出可操作（`run3/A6-*-bottom.png`）；权限模式点了没有反应                                                                                                                                            |
| A8  | 不确定 | 3 轮问答请求：上屏每次切到该会话（`run3/A8-question-top.png`），下屏**没有**审批卡/抢占；问答表单只能显示、点不动、提交按钮在可视区外；允许/拒绝类审批仍然没有 provider 可造                                                          |
| A9  | 通过   | 3 轮关/开下屏：关时下屏全黑、上屏回原版布局且 composer 可打字；开回来两屏与关之前完全一致（下屏 hash 三次都是 `371baa84`），上屏没有跳到别的标签。第 2 轮"标签跳到 GA2"是当时有挂起的审批请求导致的                                   |
| A10 | 通过   | `am start -a android.intent.action.MAIN -c android.intent.category.HOME` 后两屏都回桌面（下屏 hash `9a9b3bfa`），再启动 app 下屏回来且标签不变；`input keyevent KEYCODE_HOME` 在双屏下不生效（记缺陷）。**合盖/开盖仍待用户回家补测** |
| A4  | 不通过 | 数据见第 4 项：surface 537.7×468.3dp，IME 261.5dp，可用高度还剩 206.8dp，composer 却仍被顶出屏幕                                                                                                                                      |
| A13 | 不确定 | ① 从另一个客户端放行/拒绝后，app 立刻清掉表单、没有残留或重复提交迹象（无"提交中"路径可验证）；② 本轮没有抢占可测；③ 开盖密度变化仍等合盖                                                                                             |

其余项沿用第 2 轮结论（A1/A2/A3/A7/A11 通过、A5 未测到、A12 通过），本轮没有发现与它们冲突的证据。

## 4. A4 键盘数据（补）

- 下屏 surface：537.7 × 468.3 dp（1240 × 1080 px @369dpi），键盘前后不变。
- IME：`ime inset generation=1 bottom=603 densityDpi=369` → `bottom ime hook 261.5dp`。
- 468.3 − 261.5 = 206.8 dp 的可见高度，composer 约 40 dp，本应放得下；实际标签栏与 composer
  都在屏幕上边缘之外，只剩白底 + 键盘（`run3/A4-ime-bottom.png`）。日志摘录见
  `evidence/A4-ime-data-r3.txt`。

## 5. 附带两项

- ① 状态栏压在标签栏上：双屏包特有。对照包单屏布局标签条在 y≈203、状态栏独立成条，不重叠
  （`run3/CTL-single-screen-top.png` vs `run3/DUAL-top-statusbar-overlap.png`）。
- ② relay：**没有** `adb reverse` 时 app 经 relay 连不上，界面停在配对时的旧快照，日志反复打
  `relay_e2ee_channel_error … message: 'WebSocket not open (readyState=2)'`；加
  `adb reverse tcp:6767 tcp:6767` 后 `bootstrap probe` 不再失败、数据变活。原文见
  `evidence/relay-without-adb-reverse.txt`（未排查网络）。收尾已 `adb reverse --remove-all`。

## 数据与边界

- 本轮又造了一次夹具（工作区 `gate-a-fixture` + `GA6 chat`、`GA2 question` 两个 pi/deepseek agent），
  存于 `artifacts/gate-a-fixture/`（临时 git 仓库，未提交）；结束后 agent 已归档、工作区已归档、
  目录已删除。用户已有的 agent/工作区全程只读。
- 设备设置：`dual_screen_display_mode` 结束时 0（原值 0）；`stay_on_while_plugged_in` 结束 0（原值 0）。
- 没有重启 daemon；没有改代码。
