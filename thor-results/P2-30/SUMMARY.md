# P2-30 · Thor 实体手柄：真机诊断与键位改造

分支 `p2-30-pad-hw`（基于 `origin/thor` = `ad7940c9f`），提交 `bf95144cb` 原生、`2d3b02e0b` 键位、
`8e772494d` 项目页/菜单/连发修正、`781b5a421` 焦点订阅与输入框修正，附证据与诊断脚本。

## 根因

Thor 手柄的十字键在键布局里是 `axis 0x10 HAT_X` / `axis 0x11 HAT_Y`，内核只发 `EV_ABS ABS_HAT0X/0Y`。
Android 把它变成带 `AXIS_HAT_X/0Y` 的 **motion 事件**（source `0x1000010` JOYSTICK），永远不合成
`KEYCODE_DPAD_*`，所以 `dispatchKeyEvent` 从来看不到十字键，而 `dispatchGenericMotionEvent` 只读右摇杆的
`RZ/Z/Y`：原生不 emit、JS 收不到、焦点环不动。adb 注入走的是 `Virtual` 设备 + `deviceId < 0` 那条分支，
所以之前一直看起来是好的。同一处还查出：设备已有 `RZ` 时 `AXIS_Y`（左摇杆）仍在候选里，L3 和左摇杆推到底
都会滚上屏。

## 修法

- `GamepadHat`：HAT 读数按边沿转成 `DPAD_*` 按下/抬起（对角取位移大的轴），按住 400ms 后每 120ms
  重复；按键日志带 `source=`、`hat=`。`GamepadStick.axesFor`：有 `RZ`/`Z` 时不再读 `AXIS_Y`。
- 键位表新增 `bottom-tab`、`open-on-top`；←→ 按标签栏顺序循环，Y 只在有该动作的行上执行。
- 焦点：`+`/`⋮` 不再是停靠点；停靠点只订阅**自己的布尔值**（此前每个订阅整个快照，一次按键整页
  重渲染——"项目页卡、输入页不卡"就是这个）；tab 页的输入区不再进光标。上游只做薄接入
  `sidebar-workspace-list.tsx`（带 `THOR(p2-30)`），没有新增对 `@/dual-screen` 的静态 import。

## 新键位表

| 键      | 下屏空闲（无键盘、无卡片/sheet/菜单、非终端直通）                                                            | 其他情形                                            |
| ------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| ← →     | 下屏标签循环：输入→项目→状态→用量→更多→输入                                                                  | 卡片/sheet 内移光标；终端直通发方向键；菜单里不动作 |
| ↑ ↓     | 移动下屏焦点环（不落到 `+`/`⋮`/输入框）                                                                      | 同上                                                |
| A       | 按下焦点环所在元素；按住 0.5s（`ROW_MENU_HOLD_MS`）打开该行的 ⋮ 菜单（项目行、workspace 行、提醒行、状态行） | 审批卡：允许                                        |
| B       | 键盘 → 菜单 → 会话页 → 更多子页，一层层退                                                                    | 审批卡：拒绝                                        |
| X       | 聚焦下屏输入                                                                                                 | 终端直通发 Tab                                      |
| Y       | 焦点在支持"上屏打开"的行（提醒行、状态行）时执行该动作，其他行无动作                                         | 终端直通发 Ctrl+C                                   |
| L1 / R1 | 上屏标签 上/下一个                                                                                           | 同                                                  |
| L2 / R2 | 工作区 上/下一个（按"项目"页顺序）                                                                           | 同                                                  |
| Select  | 回到上一个看过的上屏标签；Start：新 agent 草稿                                                               | 同                                                  |
| L3      | 终端直通开关（只在有终端时有效）                                                                             | —                                                   |
| 右摇杆  | 上屏滚动；卡片/菜单/审批卡弹出时不滚                                                                         | —                                                   |
| 左摇杆  | 不动作（只在有 `RZ`/`Z` 轴的设备上成立：`GamepadStick.axesFor` 只有存在该轴时才排除 `AXIS_Y`）               | —                                                   |

## 验收

- [x] `keys-before.txt`：修复前每个实体键的 keycode/source/display/JS 收到与否（含原始按键行摘录）。
- [x] `keys-after.txt`：最终包上走到的项（十字键四方向含按住连发、A、Y、右摇杆、左摇杆不滚），
      每项带 `device=Odin Controller` 原生行和 JS 行。
- [ ] **未完成**：B、L1/R1、L2/R2、Select/Start、长按 A 菜单、状态页 Y 在**最终包**上没有实体按键证据
      ——设备 23:47 关机后 `adb devices` 一直为空。它们原生识别在基线包上验证过、键位映射有单元测试。
- [x] 新测试：`key-table.test.ts`（←→ 两端循环、卡片/sheet/菜单/终端/键盘时不变、Y 在提醒行/状态行、
      其他行无动作）、`thor-key-host.test.tsx`、`focus-store.test.ts`、`thor-focus-scope.test.tsx`
      （`enabled:false` 不进光标、只有拿到/失去光标的停靠点重渲染）、`console-workspaces-tab.test.tsx`、
      `GamepadHatTest`、`GamepadStickTest`。修复前失败样本：`key-table.test.ts` 的 "walks the lower
      tab bar …" 解析不到 `nextConsoleTabId`（mock 缺导出）。
- [x] 冷启动、双屏渲染：23:39 装机后 `mounted=true visible=true displayOn=true`；crash/ANR 未复测。

**产物**：`build-poc.ps1` 于 23:38 产出 `artifacts/paseo-dogfood-arm64.apk`，sha256
`925963a645f240d69f8518550eb5fa694041d69d5c74f0ea84c70bd1ff1e752f`，提交 `781b5a421`，设备上校验一致。
**`artifacts/p2-30.apk` 没生成**：00:10 另一个会话在同一工作区重跑构建，把
`artifacts/paseo-dogfood-arm64.apk` 覆盖成它自己的包（现 sha `97fa16114a66…`）；我的产物只剩设备上那一份，
而设备已关机。补这个文件需要设备回来 `adb pull`，或在没有并发构建时按 `781b5a421` 重编一次。
