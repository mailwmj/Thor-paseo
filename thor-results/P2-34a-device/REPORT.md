# P2-34a 真机验收报告（右摇杆与焦点）

- 被测提交：`17914669f`（`origin/p2-34a-stick-focus`，基于 `origin/main` `52b84cbde`）
- APK：`artifacts/p2-34a.apk`，sha256 `24c196192adefbf1048f12132c8b3cb719f568c4da931d2e81ac134fef726f74`；
  设备安装包 sha256 同一值（`pm path` + `sha256sum` 核对），包名 `sh.paseo.debug`，versionName 0.15.4。
- 编译/注入：本机无 PowerShell 7，用 `mise env` 导出仓库工具链后在 bash 跑 `npm run build:apk:arm64`（退出码 0）；
  按键用 `input keyevent`，十字键用 `sendevent ABS_HAT0Y(17)`，右摇杆用 `sendevent ABS_RZ(5) ±32000`
  （`tools/device.sh`），手柄事件到达应用见 `logs/V1a-inp-during-logcat.txt`。
- 取证：上下屏成对截图 + logcat，操作后按条件轮询采集。证据图在 `redacted/`（主机别名区已涂黑），日志在 `logs/`。
- 前置事实：`input` 页仍只有 3 行 + “还有 N 条”（14 条提醒时“还有 11 条”），4 个停止点一屏放得下，
  推杆不滚动（`redacted/BASE-inp-2-release-bottom.png`）。按任务要求改在放不下的 `状态` 列表上测同样的规则，
  V1–V6 在该页完成；提醒页本身用“推杆后按 A”原样复现了用户的操作序列（V2 第一条证据）。

## 结果

| 项  | 结果                        | 证据                                                                                                                                                                                                                                        |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | PASS                        | `redacted/V1a-inp-during-bottom.png`（提醒页）、`redacted/V1c-mid-1-bottom.png`（滚动中）、`redacted/V8b-5s-end-bottom.png`（松开后）：过程中与松开后环都在完全可见行上                                                                     |
| V2  | PASS                        | `redacted/V2a-inp-open-bottom.png`：环在 `longrec v4 33045e6e` 行，按 A 打开同名对话；`redacted/V2b-st-open-bottom.png`：环在 `…scheduled task schedule time` 行，按 A 打开对应对话                                                         |
| V3  | PASS                        | `redacted/V3c-up-mid-release-bottom.png`：向上滚后环在视口最下面完整可见的“运行中”行（下一行被 dock 裁掉）                                                                                                                                  |
| V4  | PASS                        | `redacted/V4b-down-after-bottom.png`：摇杆停下后 ↓ 从“运行中”行移到下一行 `p2-34a-stick-focus`，列表轻滚，未跳回顶部                                                                                                                        |
| V5  | PASS                        | `redacted/V5b-dpad-x12-bottom.png`：12 次 ↓ 后列表自动滚动，环始终可见并落在 `a-share-abnormal` 行                                                                                                                                          |
| V6  | PASS                        | `redacted/V6b-stick-from-tabbar-release-bottom.png`：焦点在 tab bar 时推杆，环进入列表第一个完整可见行                                                                                                                                      |
| V7  | FAIL（X）/ 其余 PASS        | `redacted/V7c-body-during-bottom.png`、`redacted/V7f-body-mid-bottom.png`（正文滚到中间环隐藏，可接受）、`redacted/V7g-b-return-bottom.png`（B 返回来源页）、`redacted/V7d-x-voice-bottom.png` + `redacted/V7d-x-voice-top.png`（X 的行为） |
| V8  | PASS                        | `logs/V8-gfxinfo.txt`、`logs/V8b-gfxinfo.txt`、`redacted/V8b-5s-end-bottom.png`                                                                                                                                                             |
| V9  | PASS（触摸）/ N/A（审批卡） | `redacted/V9c-before-tap-bottom.png` → `redacted/V9c-after-tap-row3-bottom.png`（点第 3 行 `longrec v3 88862869 crm` 打开同名对话）                                                                                                         |

## FAIL 项：V7 的 X

现象：正文滚到中间后按 X，没有聚焦语音输入，而是执行 P2-33 的“上屏打开”——对话搬到上屏、下屏对话页关闭
（`redacted/V7d-x-voice-bottom.png`、`redacted/V7d-x-voice-top.png`）；复现：打开任一对话 → 推杆滚正文到中间 → 按 X。
判定：与本卡规格“X 聚焦语音输入”不一致；该键位是既有实现，不是本卡引入的回归。同轮 B 能返回来源列表、
L1/R1 无卡死、无崩溃（进程 pid 不变，`logs/crash-buffer.txt` 为空）。

## V7 已知风险点（正文滚到中间后按 ↓）

**未复现**。正文滚到中间（环按预期隐藏）后按 ↓ 与再按一次 ↓：时间线位置不变、没有跳回顶部，焦点落到下屏
回复框（`redacted/V7c-body-then-DOWN-bottom.png`、`redacted/V7f-after-DOWN-bottom.png`）。

## V8 流畅度

5 秒连续推杆两次：1588 帧 / janky 5（0.31%）/ 90th 18ms / 99th 23ms；1641 帧 / janky 5（0.30%）/ 90th 19ms / 99th 25ms
（`logs/V8-gfxinfo.txt`、`logs/V8b-gfxinfo.txt`）。滚动中间帧与结束帧焦点环都在可见行，未见停顿掉帧，主观判断不卡。

## 其它真机观察（不在本卡验收项）

1. 提醒页没有“完整提醒列表”，“还有 N 条”仍进 `status`；`状态` 页 workspace 行按 A 打开的是 workspace 最近 agent，
   曾出现与行副标题不同的对话（`redacted/V7b-open-running-bottom.png`）。两者分别是 P2-34 第一/第三阶段的工作。
2. 对话页按 B 返回后列表回到顶部，未恢复原行焦点（`redacted/V7g-b-return-bottom.png`）。
3. 行 ⋮ 菜单（弹层）打开时推摇杆，焦点环消失且不回到弹层内（`redacted/V9d-longpress-menu2-bottom.png`、
   `redacted/V9e-sheet-stick-down-bottom.png`），与“弹层占据下屏时只在弹层内的停止点中选择”不符，属 P2-33 旧行为。
   审批卡/问题卡在测试时间内造不出来，V9 的卡片部分记 N/A。

## 用户原始问题（下屏 input 页推杆后按 A 没反应）

- 修复前（测试前设备上的包，sha256 `48d65094e62196fc41d9c33d30ab0d052f437b349cc7150ffaeefbf1a30e6ce6`）：推杆后没有
  焦点环，按 A 页面无变化（`redacted/BASE-inp-2-release-bottom.png`、`redacted/BASE-inp-3-after-A-bottom.png`）。
- 修复后：推杆后环落在可见行，按 A 打开该行对话（V2a）。**判定已修复。**
- 收尾：设备已装回上述测试前 release 包；`stay_on_while_plugged_in` 恢复 0、`screen_off_timeout` 60000、
  输入法未改、`font_scale` 1.0、`wm size/density` 未改；未入库涂黑前的原始 PNG（副标题含主机别名）。
