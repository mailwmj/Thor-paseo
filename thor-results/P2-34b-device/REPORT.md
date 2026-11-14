# P2-34b 肩键互换真机验收报告

- 被测提交：`84cb59e68`（`origin/p2-34b-shoulder-swap`，基于 `origin/main`，已含 P2-34a）。
- APK：`artifacts/p2-34b.apk`，sha256 `a52c036fa6f042cbd5b5f04a92431dd8e2eefac6015f6c1bff75a3f78ea2b071`；
  设备内 `pm path` + `sha256sum` 同一值，包名 `sh.paseo.debug`，versionName 0.15.4（`logs/build-and-install.txt`）。
- 注入方式：`adb shell input keyevent KEYCODE_BUTTON_{L1,R1,L2,R2,A,R3}`（按键）；十字键用
  `sendevent ABS_HAT0X/0Y`；右摇杆用 `sendevent` 的 `ABS_RZ(5) ±32000`（`tools/device.sh`）。
- 取证方式：每次按键前清 logcat，按键后按条件轮询抓上下屏成对截图 + logcat；原始文件在 `raw/`
  （含主机名/项目名，被仓库 `.gitignore` 忽略，不入库），入库图在 `redacted/`（主机名、邮箱、URL 里的 org、
  非本仓库项目名已涂黑）。按键→打开对话的完整序列见 `logs/key-sequence.txt`。
- 数据：设备本来就有 14 条待处理提醒，分布在 2 个 workspace（`wks_4c0d…` 与 `wks_c70a…`），够用；3 个探针 agent 为 S4 而造，用完已删除。

| 项  | 结果                | 证据                                                                                                                                                                                     |
| --- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | PASS                | `redacted/S1-input-page-rows.png`（input 页 3 行）→ `redacted/S1-r1-opened-first-row.png`（R1 打开第 1 行同名对话）；`logs/key-sequence.txt` #20（input 页 R1→列表首条）、#21（input 页 L1→列表末条） |
| S2  | PASS                | `logs/key-sequence.txt` #1–#18：14 条互不重复、按列表顺序、横跨两个 workspace；#15 从末条回到首条（首尾循环），#16 继续第 2 条；`redacted/S2-r1-wrap-to-first.png`、`redacted/S2-l1-wrap-to-last.png` |
| S3  | PASS                | `redacted/S3-top-screen-tabs.png`、`logs/s3-workspace-steps.txt`：R2 三次前进到 3 个不同 workspace，L2 两次原路退回；全程下屏没有 conversation open |
| S4  | N/A（审批卡）/ PASS（问题卡补充） | 造不出审批卡，试过 3 次（`logs/s4-approval-card-attempts.txt`）。用问题卡（同一 takeover 上下文）取证：卡在场时 L2/R2 上屏不动、卡片不被关（`redacted/S4-card-survives-l2-r2.png`、`redacted/S4-top-unmoved-l2-r2.png`），L1/R1 仍跳到其他待处理对话（`redacted/S4-card-jump-l1-r1.png`、`logs/key-sequence.txt` #22–#23），请求未被回答（探针 agent 的 `PendingPermissions` 仍为 1） |
| S5  | 无法测              | 见下方「无法测」                                                                                                              |
| S6  | PASS                | `redacted/S6-stick-focus-then-A.png`：`状态` 页推右摇杆后焦点环落在完整可见行，按 A 打开该行对话；另一次（推杆向上）同样成立，`logs/key-sequence.txt` #19 |

## 无法测：S5（没有待处理对话时按 L1/R1）

设备上现有 14+ 条待处理提醒，**按键不会消费它们**：连续 18 次 L1/R1 后徽标一直是 14（`raw/s2-r1-15-wrap-after-bottom.png`），
列表始终在 14 条里循环，所以按不出「空列表」。要把列表清空，只能把用户这 14 条提醒逐条标记已读或归档
（不可逆地改用户数据），或断网让所有 host 掉线（会改网络配置）。两件事都不在验收员权限内，因此记「无法测」，
未做任何降级验证。代码上 `key-table.ts` 的 `reminderIntent` 在计数为 0 时返回 `none`，但这是读代码，不算真机证据。

## 键位互换的三条附带观察

1. 16 次 L1/R1 期间上屏一直停在原 workspace（例如 `raw/s2-r1-14-after-top.png` 与 `raw/s1-1-after-top.png` 相同），
   说明 workspace 已经不在 L1/R1 上。
2. 4 次 L2/R2 期间没有出现 `PaseoDual: conversation open`，下屏对话页没变，说明 L2/R2 只剩 workspace 切换。
3. 卡片在场时 L1/R1 换了下屏对话但卡片仍盖在下面，B 能关掉卡片并让请求变为已处理。

## 收尾

- 设备已装回测试前的包 `48d65094e62196fc41d9c33d30ab0d052f437b349cc7150ffaeefbf1a30e6ce6`。
- `stay_on_while_plugged_in` 恢复 0、`screen_off_timeout` 恢复 60000，输入法、`font_scale`、`wm size/density` 未改。
- 探针 agent 已删除；本会话建的临时目录只留在 `.thor-tmp/p2-34b-device/`（未入库）。
