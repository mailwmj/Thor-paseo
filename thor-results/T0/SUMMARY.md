# T0 真机基线测试报告 (AYN Thor)

测试日期：2026-11-07（A–F 节）／2026-11-08（G 节与系统 settings 含义补测）  
执行者：Antigravity Agent + 用户真机操作（G 节由 agent 通过 adb 驱动，仅实体键与触摸效果由用户实测确认）  
设备：AYN Thor

---

## 1. 结果摘要问答 (12 题)

| #   | 问题                                                                                                                                                     | 结果                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 固件版本、机型、Android build fingerprint                                                                                                                | **机型**：AYN Thor（高通骁龙 8 Gen 2，12GB 内存，256GB 存储）<br>**固件版本号**：`V02.09.001.012025-09-05 10:35:50`<br>**系统版本号**：`Thor_V1.0.0.377_20260206_165408_user`<br>**Android Build Fingerprint**：`qti/kalama/kalama:13/TKQ1.231222.001/eng.Thor.20260206.163241:user/release-keys`（Android 13 / SDK 33）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2   | 上屏和下屏的逻辑 displayId、物理 id、分辨率、density、名称                                                                                               | **上屏（主屏）**：<br>- 逻辑 displayId: `0`<br>- 物理 id: `4630946441858561667`（port 131, pnpId QCM）<br>- 分辨率: 1080x1920（系统横屏旋转后为 1920x1080）<br>- density: `369`<br>- 名称: `内置屏幕`<br><br>**下屏（副屏）**：<br>- 逻辑 displayId: `4`<br>- 物理 id: `4630946482288158084`（port 132, pnpId QCM）<br>- 分辨率: 1080x1240（系统横屏旋转后为 1240x1080）<br>- density: `369`<br>- 名称: `Screen-2`（含 `FLAG_PRESENTATION`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 3   | 关闭下屏时，display 是被移除还是变成 OFF？重新打开后 id 变没变？合盖呢？                                                                                 | **关闭下屏**：display 并没有被系统移除或销毁，SurfaceFlinger 中物理显示端口 port 132 仍然存在；displayId=4 仍然存在，其 `committedState` 变为 `OFF`，并从 `DeviceStateToLayoutMap` 的活动布局映射中移出。<br>**重新打开下屏**：displayId 保持为 `4`，未发生改变。<br>**合盖再打开**：休眠并恢复后，上屏依然为 `0`，下屏依然为 `4`，未发生改变。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 4   | 每个实体键对应的 Linux 键码和 Android keycode（查 .kl 文件）；摇杆和扳机对应的轴                                                                         | 物理控制器为 `/dev/input/event9` (`Odin Controller`)，对应布局文件 `/system/usr/keylayout/Vendor_2020_Product_0111.kl`：<br>- **十字键**：DPAD_UP (0x220), DPAD_DOWN (0x221), DPAD_LEFT (0x222), DPAD_RIGHT (0x223)<br>- **ABXY**：A (BUTTON_A 0x130), B (BUTTON_B 0x131), X (BUTTON_X 0x133), Y (BUTTON_Y 0x134)<br>- **肩键与扳机**：L1 (BUTTON_L1 0x136), R1 (BUTTON_R1 0x137), L2 (BUTTON_L2 0x138), R2 (BUTTON_R2 0x139)<br>- **摇杆下压**：L3 (BUTTON_THUMBL 0x13d), R3 (BUTTON_THUMBR 0x13e)<br>- **功能键**：SELECT (BUTTON_SELECT 0x13a), START (BUTTON_START 0x13b), BACK (0x9e), HOME (0x66), APP_SWITCH (0x244), BUTTON_MODE (0x13c)<br>- **摇杆与扳机轴**：左摇杆 X/Y (axis 0x00, 0x01)，右摇杆 Z/RZ (axis 0x02, 0x05) 或 RX/RY (0x03, 0x04)，模拟量扳机 GAS/BRAKE (axis 0x09, 0x0a)，方向轴 HAT_X/HAT_Y (axis 0x10, 0x11)。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 5   | 有哪些键在 getevent 里录不到（被系统拦截了）？                                                                                                           | 用户指令跳过实际敲击录制（“按键你可以不测，应该都是好的”）。按键键码映射已直接从提取的原生 `/system/usr/keylayout/Vendor_2020_Product_0111.kl` 文件中完整解析与确认。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 6   | 上下屏触摸分别对应哪个输入设备、关联哪个 display                                                                                                         | **上屏触摸**：`/dev/input/event6`（设备名 `"fts_ts"`），最大原始坐标 1080x1920，关联 internal display（逻辑 displayId `0`）。<br>**下屏触摸**：`/dev/input/event5`（设备名 `"fts_ts_3"`），最大原始坐标 1080x1240，关联 external display（逻辑 displayId `4`）。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 7   | 点上屏或下屏之后，焦点怎么变？十字键的输入跟着哪块屏走？                                                                                                 | **点击上屏应用**：`mTopFocusedDisplayId` 变为 `0`，焦点落在上屏窗口，此时按十字键“下”，输入事件作用于上屏应用。<br>**点击下屏应用**：`mTopFocusedDisplayId` 变为 `4`，焦点落在下屏窗口，此时按十字键“下”，输入事件作用于下屏应用。<br>**结论**：实体按键焦点严格跟随当前最新获得触摸激活的屏幕，无跨屏全局路由。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 8   | 普通应用能不能用 `am start --display` 开到下屏？                                                                                                         | **能**。通过 `adb shell am start --display 4 -a android.settings.SETTINGS` 成功将系统设置在下屏（displayId 4）启动并展示，下屏获得独立交互与窗口焦点。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 9   | 在上屏或下屏点输入框时，键盘分别出现在哪？有没有"键盘固定到下屏"的设置，对应哪个 settings key？                                                          | **键盘弹出位置**：在上屏点击输入框时，键盘弹在上屏（`targetDisplayId=0`, `imeDisplayId=0`）；在下屏点击输入框时，键盘弹在下屏（`targetDisplayId=4`, `imeDisplayId=4`）。打字均正常进入对应输入框。<br>**系统设置**：**没有**“键盘固定到下屏”的系统选项。settings 里相关的双屏 key 为 `dual_screen_display_mode=0` 与 `screen_focus_lock=0`。<br>**补充（G 节）**：`Settings.System` 里确实有 `ime_fixed`（输入法固定）与 `ime_show_on_second` 两个 framework 级 key，但它们全机无 UI 入口，且行为是“把键盘固定到上屏”（实测），不是“固定到下屏”，详见第 5 节。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 10  | 原版 Paseo 用下来最痛的三个问题                                                                                                                          | 1. **打字时软键盘占满并遮挡上屏全部内容**：Paseo 位于上屏，点击输入框后输入法弹在上屏，导致上方的正在执行中的对话和上下文全部被遮挡，无法边看边打字；语音输入也受限于上屏输入法。<br>2. **下屏（副屏）完全闲置浪费**：原版为单屏设计，副屏只能黑屏或运行其他无关应用，无法实现“上屏看对话/diff，下屏做选择/审批/输入草稿”的理想双屏分工。<br>3. **实体手柄按键未适配且易误触**：十字键和摇杆在原版 Paseo 里毫无响应；A/Y 键被映射为折叠展开抽屉，B 键直接触发系统返回并退回桌面，极易误触退出。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 11  | 每个参考模拟器：下屏是 Presentation 还是 Activity？窗口类型和 flags（有没有 NOT_FOCUSABLE）？触摸下屏后实体键还有效吗？按 B 会不会关掉下屏？键盘弹在哪？ | **三个模拟器（DraStic / Azahar Plus / melonDS nightly）用的是同一套做法：下屏 = `ty=PRESENTATION` 的独立 `Window`（窗口类型码 2037，即 TYPE_PRESENTATION），不是第二个 Activity；flags 恒含 `NOT_FOCUSABLE` + `NOT_TOUCH_MODAL`**（因此它永远不抢焦点，触摸又能直达它自己的 input channel）。详见第 4 节原文行。<br>详细答案：<br>- **DraStic（必测，已实测）**：下屏是 Presentation（`mToken=WindowToken{64fc437 type=2037}`），`fl=NOT_FOCUSABLE NOT_TOUCH_MODAL KEEP_SCREEN_ON ...`；触摸下屏后**实体键依旧有效**（用户实测：点下屏有反应，紧接着按十字键 + A 键也有反应）；按 **B 键下屏画面不消失**（窗口 id 与焦点前后一致）；**键盘弹在上屏**（`Window #12 InputMethod` 的 `mDisplayId=0`，`imeInputTarget in display# 0`）。<br>- **Azahar Plus（已实测）**：下屏 Presentation（`type=2037`），`fl=NOT_FOCUSABLE NOT_TOUCH_MODAL LAYOUT_IN_SCREEN ...`（无 KEEP_SCREEN_ON）；按下屏可达应用（点一次下屏让游戏从菜单进入正文），注入的 gamepad 源方向键/A 键也照常进入游戏；**按 Back 不关下屏**，而是弹出游戏内浮层菜单，下屏继续出画；键盘（App 内搜索框）弹在**上屏**（`imeInputTarget in display# 0`）。<br>- **melonDS nightly（已实测）**：下屏 Presentation（`type=2037`），`fl=NOT_FOCUSABLE NOT_TOUCH_MODAL ...`；`dumpsys input` 里该窗口 `inputConfig=NOT_FOCUSABLE`、`touchableRegion` 覆盖整个下屏，触摸由它自己接收，而 `FocusedDisplayId: 0` 保持不变；**按 Back 不关下屏**，弹出游戏内菜单；键盘**未测**（游戏内没找到文本输入框，只有作弊码/存档这类菜单，没有弹键盘的位置）。 |
| 12  | 参考模拟器里，屏幕布局相关设置的交互方式（附截图）                                                                                                       | 三家都不是靠系统设置，而是各自 App 内的“布局预设 / 布局编辑器”。<br>- **DraStic**：游戏菜单（菜单键唤出）→「选择屏幕布局」→ 弹出居中模态列表，5 个预设：横屏模式 1:1 / 横屏模式 x:1 / 竖屏模式 1:1（带锁图标，只读）/ 横屏模式 单屏 / 横屏模式 全屏，点一行即切换；每行右侧铅笔进入「选择要编辑的布局方案」，可对各预设做可视化拖拽编辑；另一入口「编辑屏幕布局和虚拟按键」。<br>另在「选项 → 视频设置」里有双屏专属项：「强制上屏为主屏」开关（当前关）、「输出屏幕」= 下屏、「视频输出模式」= 按比例模式、「视频输出边框」= 14%。<br>- **Azahar Plus**：游戏中按 Back 唤出浮层菜单 →「屏幕布局」单选：大屏幕 / **单个屏幕（当前）** / 并排屏幕 / 混合式屏幕 / 原始 / 自定义布局；同一菜单还有独立的「纵向屏幕布局」。<br>- **melonDS nightly**：游戏中按 Back 唤出菜单 →「双屏预设」对话框：禁用（手动布局）/ **内屏在上，外屏在下（当前）** / 内屏在下，外屏在上，下面还有两个开关「保持DS宽高比」（开）、「整数倍缩放（仅限预设）」（关）；另有「屏幕」子菜单做单项调整。<br>截图见 `G-drastic-settings-*.png`、`G-azahar-settings-*.png`、`G-melonds-settings-*.png`。                                                                                                                                                                                                                                                                                                                                                                                                                            |

---

## 2. 原始文件清单

- **设备身份 (A)**:
  - `A-fingerprint.txt`: 包含 build fingerprint, display.id, product.model, release, sdk
  - `A-props-filtered.txt`: 过滤包含 ayn/thor/odin/display/lcd 的所有系统属性
- **显示器配置与状态切换 (B)**:
  - `B1-dumpsys-display.txt`: 默认状态下的 DisplayManager dump
  - `B1-sf-display-ids.txt`: SurfaceFlinger 物理 display id 映射
  - `B1-window-displays.txt`: WindowManager 逻辑显示屏状态
  - `B2-wm-0.txt`: 上屏分辨率 (1080x1920) 与 density (369)
  - `B2-wm-4.txt`: 下屏分辨率 (1080x1240) 与 density (369)
  - `t0-4630946441858561667.png`: 上屏初始截屏 (1920x1080)
  - `t0-4630946482288158084.png`: 下屏初始截屏 (1240x1080)
  - `B1-dumpsys-display-bottom-off.txt`: 关闭下屏后的 DisplayManager dump
  - `B1-window-displays-bottom-off.txt`: 关闭下屏后的 WindowManager dump
  - `B1-sf-display-ids-bottom-off.txt`: 关闭下屏后的 SurfaceFlinger display id
  - `B1-dumpsys-display-bottom-on.txt`: 重新开启下屏后的 DisplayManager dump
  - `B1-window-displays-bottom-on.txt`: 重新开启下屏后的 WindowManager dump
  - `B1-sf-display-ids-bottom-on.txt`: 重新开启下屏后的 SurfaceFlinger display id
  - `B3-lid-logcat.txt`: 合盖 10 秒再打开期间捕获的系统完整日志
  - `B1-dumpsys-display-lid-reopen.txt`: 重新开盖后的 DisplayManager dump
  - `B1-window-displays-lid-reopen.txt`: 重新开盖后的 WindowManager dump
- **输入设备与触摸 (C)**:
  - `C1-getevent-devices.txt`: 所有输入设备的 eventN、名称与能力集
  - `C1-dumpsys-input.txt`: InputManager dump，包含 viewport 与设备映射
  - `C1-kl/`: 从机器提取的全部按键映射文件（包含关键手柄映射 `Vendor_2020_Product_0111.kl`）
  - `C2-keys-raw.txt`: 按键测试说明记录
  - `C3-touch-raw.txt`: 上下屏中心连续点击捕获的原始 getevent 流
- **多显示器启动与焦点 (D)**:
  - `D1-launch-bottom.txt`: 向下屏启动 Settings 产生的结果
  - `D2-focus-after-top.txt`: 点击上屏后窗口焦点与顶级显示屏 dump
  - `D2-focus-after-bottom.txt`: 点击下屏后窗口焦点与顶级显示屏 dump
- **软键盘与 IME (E)**:
  - `E1-ime.txt`: 默认输入法与输入法列表 (Gboard LatinIME)
  - `E2-settings-system.txt`: 脱敏后的 Settings.System
  - `E2-settings-secure.txt`: 脱敏后的 Settings.Secure
  - `E2-settings-global.txt`: 脱敏后的 Settings.Global
  - `E3-ime-top.txt`: 上屏输入框激活时的 InputMethodManager dump
  - `E3-ime-bottom.txt`: 下屏输入框激活时的 InputMethodManager dump
- **官方 Paseo 实际体验与各步骤截屏 (F)**:
  - `F-1-*.png`: 步骤 1 (连接 daemon) 双屏截屏
  - `F-2-*.png`: 步骤 2 (打开运行中 agent 对话) 双屏截屏
  - `F-3-*.png`: 步骤 3 (点击回复、键盘弹起遮挡) 双屏截屏
  - `F-4-*.png`: 步骤 4 (语音输入尝试) 双屏截屏
  - `F-5-*.png`: 步骤 5 (权限审批观察) 双屏截屏
  - `F-6-*.png`: 步骤 6 (查看 diff/文件树) 双屏截屏
  - `F-7-*.png`: 步骤 7 (实体按键操作) 双屏截屏
  - `F-8-*.png`: 步骤 8 (屏幕切换尝试) 双屏截屏
- **参考模拟器窗口结构 (G)**：
  - `G-drastic-1-windows.txt` / `G-drastic-1-activities.txt` / `G-drastic-1-focus.txt` / `G-drastic-1-input-focus.txt`: DraStic 运行游戏时的窗口、Activity 与焦点状态
  - `G-drastic-2-focus.txt` / `G-drastic-2-input-focus.txt`: 点下屏 + 按十字键/A 之后的焦点状态（与步骤 1 完全一致）
  - `G-drastic-3-b-after-focus.txt`: 按 B 键之后的焦点与下屏窗口状态
  - `G-drastic-4-windows-ime.txt` / `G-drastic-4-ime.txt`: DraStic 金手指名称输入框激活时的窗口与 IME dump
  - `G-drastic-settings-1-menu.png` / `-1b-menu-bottomscreen.png`: 游戏菜单（含选屏布局入口）与同刻下屏画面
  - `G-drastic-settings-2-layout.png` / `-2b-edit-layout.png`: 「选择屏幕布局」与「选择要编辑的布局方案」列表
  - `G-drastic-settings-3-video-output-screen.png` / `-4-video-top.png` / `-5-video-bottom.png`: 视频设置里的双屏相关项（强制上屏为主屏 / 输出屏幕 / 视频输出模式）
  - `G-drastic-settings-6-cheat-keyboard.png`: 金手指输入框激活时键盘弹在上屏
  - `G-azahar-1-windows.txt`: Azahar Plus 运行游戏时的窗口 dump（下屏 Presentation）
  - `G-azahar-2-windows-list.txt`: Azahar 仅停留在游戏列表时的窗口 dump（此时下屏没有 Presentation）
  - `G-azahar-3-windows-ime.txt` / `G-azahar-3-ime-keyboard.png`: Azahar 搜索框激活时的 IME 位置
  - `G-azahar-settings-1-menu.png` / `-2-layout-menu.png`: 游戏内浮层菜单与屏幕布局单选列表
  - `G-azahar-menu.png` / `G-azahar-screen-top.png` / `G-azahar-screen-bottom.png`: 游戏中双屏画面（下屏是整个模拟画面的镜像）
  - `G-melonds-1-windows.txt` / `G-melonds-2-focus-after-bottomtap.txt`: melonDS 运行游戏时的窗口 dump、点下屏后的焦点
  - `G-melonds-screen-top.png` / `-screen-top-internal.png` / `-screen-bottom.png`: melonDS 上屏（DS 上屏）与下屏（DS 下屏）画面
  - `G-melonds-settings-1-menu.png` / `-2-dualscreen-preset.png`: 游戏内菜单与「双屏预设」对话框
- **ime_fixed / screen_focus_lock 验证 (G-settings-\*)**：
  - `G-settings-1-windows-ime_fixed=0.txt` / `-1-ime_fixed=0-bottom.png`: ime_fixed=0 时，下屏输入框聚焦，键盘弹在**下屏**（`mDisplayId=4`）
  - `G-settings-2-windows-ime_fixed=1.txt` / `-2-ime_fixed=1-top.png` / `-2-ime_fixed=1-bottom.png`: ime_fixed=1 时，同一个下屏输入框，键盘改为渲染在**上屏**（`mDisplayId=0`），输入的文字仍进下屏输入框
  - `G-settings-3-windows-ime_fixed=0-restored.txt` / `-3-ime_fixed=0-restored-bottom.png`: 改回 0 后，键盘重新弹在下屏

---

## 3. 设备状态恢复记录

- 除了下文明确记录的 `ime_fixed` 临时验证以外，未做任何系统参数写操作；
- `ime_fixed` 曾临时置 1 做行为验证，**已改回 0**，并在改动前后各读一次确认值为 `0`；`screen_focus_lock` 全程未改（始终保持 `0`）；
- 三个参考模拟器（DraStic / Azahar Plus / melonDS nightly）测完后已 `force-stop`，设备停在桌面；
- 测试期间开关过的下屏已重新开启，恢复为双屏均正常点亮状态；
- 设备手柄与扳机模式保持原样。

---

## 4. G 节：参考模拟器的窗口原文证据

> 三个模拟器都是：**下屏用 `Presentation`（不是第二个 Activity）**，并且都带 `NOT_FOCUSABLE` + `NOT_TOUCH_MODAL`。下面是各个 dump 里的原文行，便于对照。

### 4.1 DraStic（`com.dsemu.drastic`）

包名属于 DraStic 的窗口一共 **3 个**：

1）上屏：运行中的游戏 Activity（displayId=0）——`G-drastic-1-windows.txt`

```
Window #13 Window{5a7a709 u0 com.dsemu.drastic/com.dsemu.drastic.DraSticEmuActivity}:
    mDisplayId=0 rootTaskId=72 mSession=Session{59ba7ef 21955:u0a10123} mClient=android.os.BinderProxy@172d010
    mAttrs={(0,0)(fillxfill) sim={adjust=pan forwardNavigation} ty=BASE_APPLICATION fmt=TRANSLUCENT wanim=0x10302fd
      fl=DIM_BEHIND KEEP_SCREEN_ON LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS
      vsysui=HIDE_NAVIGATION FULLSCREEN IMMERSIVE_STICKY
    mActivityRecord=ActivityRecord{9c68e2d u0 com.dsemu.drastic/.DraSticEmuActivity} t72}
    isVisible=true
```

2）上屏：已被暂停、无 surface 的旧 Activity（displayId=0）

```
Window #14 Window{ba527a6 u0 com.dsemu.drastic/com.dsemu.drastic.DraSticActivity}:
    mDisplayId=0 rootTaskId=72 ...
    mAttrs={(0,0)(fillxfill) sim={adjust=pan} ty=BASE_APPLICATION wanim=0x10302fd
      fl=KEEP_SCREEN_ON LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS
    mHasSurface=false isReadyForDisplay()=false
    isVisible=false
```

3）下屏：`Presentation`（displayId=4）——**这是关键**

```
Window #22 Window{e36eed1 u0 com.dsemu.drastic}:
    mDisplayId=4 rootTaskId=52 mSession=Session{59ba7ef 21955:u0a10123} mClient=android.os.BinderProxy@866b9f8
    mOwnerUid=10123 showForAllUsers=false package=com.dsemu.drastic appop=NONE
    mAttrs={(0,0)(fillxfill) gr=FILL CENTER sim={adjust=pan forwardNavigation} ty=PRESENTATION fmt=TRANSLUCENT wanim=0x10302f7
      fl=NOT_FOCUSABLE NOT_TOUCH_MODAL KEEP_SCREEN_ON LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED
    Requested w=1240 h=1080
    mBaseLayer=31000 mSubLayer=0    mToken=WindowToken{64fc437 type=2037 android.os.BinderProxy@3528c3f}
    mViewVisibility=0x0 mHaveFrame=true mObscured=false
    mHasSurface=true isReadyForDisplay()=true
    isVisible=true
```

要点：`ty=PRESENTATION`、`mToken` 的类型码 `2037`（TYPE_PRESENTATION）、没有 `mActivityRecord`（所以不是 Activity 的窗口）、`fl` 里同时有 **NOT_FOCUSABLE** 和 **NOT_TOUCH_MODAL**、且带 `KEEP_SCREEN_ON`。

焦点（`G-drastic-1-focus.txt`，两台 display 各一行 `mCurrentFocus`）：

```
mCurrentFocus=Window{a3c0ca5 u0 com.android.launcher3/com.android.launcher3.secondarydisplay.SecondaryDisplayLauncher}
mFocusedApp=ActivityRecord{eb8e01f u0 com.android.launcher3/.secondarydisplay.SecondaryDisplayLauncher} t53}
mCurrentFocus=Window{5a7a709 u0 com.dsemu.drastic/com.dsemu.drastic.DraSticEmuActivity}
mFocusedApp=ActivityRecord{9c68e2d u0 com.dsemu.drastic/.DraSticEmuActivity} t72}
mTopFocusedDisplayId=0
```

即：display 4 上**有焦点的是它底下的 SecondaryDisplayLauncher**，DraStic 的 Presentation 不参与焦点竞争。

输入侧（`G-drastic-1-input-focus.txt`）：

```
FocusedDisplayId: 0
1: name='e36eed1 com.dsemu.drastic', id=1963, displayId=4, inputConfig=NOT_FOCUSABLE, alpha=1.00, frame=[0,0][1080,1240], ... touchableRegion=[0,0][1080,1240], ownerPid=21955, ownerUid=10123
0: name='[Gesture Monitor] swipe-up', id=109, displayId=0, inputConfig=NOT_FOCUSABLE | TRUSTED_OVERLAY | SPY, ...
```

即：它有自己的 input channel、可触摸区域覆盖整个下屏，但 `inputConfig` 只有 `NOT_FOCUSABLE`，所以按键焦点永远留在 display 0。

触摸 + 实体键（用户实测）：点下屏几下后马上按十字键和 A 键，**两者游戏都有反应**；随后抓的焦点 dump（`G-drastic-2-focus.txt` / `G-drastic-2-input-focus.txt`）与点之前**逐行一致**（仍是 `mTopFocusedDisplayId=0`、`FocusedDisplayId: 0`）。

按 B 键（`G-drastic-3-b-after-focus.txt`）：焦点与窗口都没变，下屏窗口仍是同一个 `Window{e36eed1}`（`ty=PRESENTATION`），**下屏画面没有消失**，也没有回到桌面。

键盘（`G-drastic-4-windows-ime.txt`）：游戏内「自定义金手指 → 添加金手指」点名称输入框，键盘弹在上屏：

```
Window #12 Window{687791d u0 InputMethod}:
    mDisplayId=0 ... mOwnerUid=10077 ... package=com.google.android.inputmethod.latin
    mAttrs={(0,0)(fillxfill) gr=BOTTOM CENTER_VERTICAL sim={adjust=resize} ty=INPUT_METHOD ...
    isVisible=true
imeLayeringTarget in display# 0 Window{6942dbe u0 com.dsemu.drastic/com.dsemu.drastic.ui.CheatEditor}
imeInputTarget in display# 0 Window{6942dbe u0 com.dsemu.drastic/com.dsemu.drastic.ui.CheatEditor}
```

同一刻下屏的 Presentation 依然 `isVisible=true`（键盘弹起、甚至换了 Activity，下屏照旧出画）。

另一个值得记的现象：DraStic 切到后台后，它的 Presentation 窗口（`e36eed1`）并没有被销毁，在 Azahar / melonDS 的 dump 里依然以 `ty=PRESENTATION`、`isVisible=true` 存在（见 `G-azahar-1-windows.txt` 的 `Window #25`、`G-melonds-1-windows.txt` 的 `Window #26`），直到进程被 `force-stop` 才消失。

### 4.2 Azahar Plus（`io.github.azaharplus.android`）

运行游戏时属于该包的窗口共 3 个：上屏 `EmulationActivity`（displayId=0，`ty=BASE_APPLICATION`，`fl=KEEP_SCREEN_ON LAYOUT_IN_SCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS`）、被隐藏的 `MainActivity`（`mHasSurface=false isVisible=false`）、以及下屏 Presentation：

```
Window #24 Window{c3abae3 u0 io.github.azaharplus.android}:
    mDisplayId=4 rootTaskId=52 mSession=Session{4fa1360 23618:u0a10122} mClient=android.os.BinderProxy@13cc312
    mAttrs={(0,0)(fillxfill) gr=FILL CENTER sim={adjust=pan forwardNavigation} ty=PRESENTATION fmt=TRANSLUCENT wanim=0x10302fd
      fl=NOT_FOCUSABLE NOT_TOUCH_MODAL LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS
    Requested w=1240 h=1080
    mBaseLayer=31000 mSubLayer=0    mToken=WindowToken{6054b99 type=2037 android.os.BinderProxy@c734cc8}
    mHasSurface=true isReadyForDisplay()=true
    isVisible=true
```

与 DraStic 的差别：flags 里没有 `KEEP_SCREEN_ON`；内容不是“第二屏”，而是**整个模拟画面的镜像**（`G-azahar-screen-top.png` 与 `G-azahar-screen-bottom.png` 画的是同一幅上下叠放的 3DS 画面，只是一个带上屏虚拟按键覆盖层、一个不带）。

在「游戏列表」时（`G-azahar-2-windows-list.txt`）该包只有 displayId=0 的 `MainActivity` **一个窗口，没有 Presentation** —— 说明下屏 Presentation 是进入模拟时才创建的。

交互实测：在下屏点一次（`input -d 4 tap`）就让游戏从「从头开始」菜单进入正文，说明下屏窗口触摸可用；注入 gamepad 源的十字键 / A 也能让游戏推进；按 Back **不关下屏**，而是弹出游戏内浮层菜单（`G-azahar-settings-1-menu.png`），下屏继续出画。键盘位置见 `G-azahar-3-windows-ime.txt`：`imeInputTarget in display# 0`、`Window{...InputMethod}` `mDisplayId=0`。

### 4.3 melonDS nightly（`me.magnum.melonds.nightly`）

运行游戏时属于该包的窗口共 3 个：`EmulatorActivity`（displayId=0，`fl=KEEP_SCREEN_ON LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED TRANSLUCENT_NAVIGATION DRAWS_SYSTEM_BAR_BACKGROUNDS`，`vsysui=LAYOUT_STABLE LAYOUT_HIDE_NAVIGATION IMMERSIVE_STICKY`）、被隐藏的 `RomListActivity`、以及下屏 Presentation：

```
Window #25 Window{ea3d36 u0 me.magnum.melonds.nightly}:
    mDisplayId=4 rootTaskId=52 mSession=Session{6a0fa2e 25181:u0a10124} mClient=android.os.BinderProxy@f185ed1
    mAttrs={(0,0)(fillxfill) gr=FILL CENTER sim={adjust=pan forwardNavigation} ty=PRESENTATION fmt=TRANSLUCENT wanim=0x10302fd
      fl=NOT_FOCUSABLE NOT_TOUCH_MODAL LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS
    Requested w=1240 h=1080
    mBaseLayer=31000 mSubLayer=0    mToken=WindowToken{4edada4 type=2037 android.os.BinderProxy@8a9490c}
    mHasSurface=true isReadyForDisplay()=true
    isVisible=true
```

内容：**真正的一屏一个画面**——`G-melonds-screen-top.png` 是 DS 上屏，`G-melonds-screen-bottom.png` 是 DS 下屏（对应「双屏预设 = 内屏在上，外屏在下」）。

输入侧（点过下屏之后抓的 `dumpsys input`）：

```
FocusedDisplayId: 0
1: name='ea3d36 me.magnum.melonds.nightly', id=2323, displayId=4, inputConfig=NOT_FOCUSABLE, alpha=1.00, frame=[0,0][1080,1240], ... touchableRegion=[0,0][1080,1240], ownerPid=25181, ownerUid=10124
```

点下屏后焦点仍是 `mTopFocusedDisplayId=0` / `FocusedDisplayId: 0`（`G-melonds-2-focus-after-bottomtap.txt`）。按 Back **不关下屏**，弹出游戏内菜单（`G-melonds-settings-1-menu.png`）。该模拟器游戏内没有找到会弹键盘的文本输入框，故键盘位置**未测**。

---

## 5. `ime_fixed` / `screen_focus_lock` 是什么

两个 key 都在 `Settings.System`（`E2-settings-system.txt` 里都能找到），实测前后取值：

| key                 | 命名空间 | 实测值                  | 有无界面开关                                                                                                                                                                                                                                                              |
| ------------------- | -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ime_fixed`         | system   | `0`（验证后已恢复为 0） | **没有**。全机 `/system/app`、`/system/priv-app`、`/system_ext`、`/product` 下的 APK 里都搜不到 `ime_fixed` 这个字串，只有 `framework.jar` / `services.jar` 引用它；Thor 设置（`com.odin.settings`）里也没有对应项。同族的 `ime_show_on_second` 当前为 `null`（未设置）。 |
| `screen_focus_lock` | system   | `0`（全程未改）         | **有**。Thor 设置（`com.odin.settings`，包内同时含 `screen_focus_lock` / `enable_system_key_focus_lock` / `exclude_key_focus_app` 三个 key）里对应 **「Home和Back跟随焦点锁定」**，当前为关闭；同页还有「排除按键聚焦应用」。                                             |

### 5.1 `ime_fixed`（输入法固定到某块屏）

**是什么**：一个 framework 级开关，把输入法窗口硬钉在指定的那块屏上，而不再“跟着输入框所在的屏跑”。

**实测（可复现，`G-settings-1..3-*`）**：

1. `ime_fixed=0`：把系统设置启动到**下屏**（display 4），点搜索框 → 键盘弹在**下屏**，dump 里 `Window{...InputMethod}` 的 `mDisplayId=4`、`imeInputTarget in display# 4`（`G-settings-1-windows-ime_fixed=0.txt`）。
2. 置 `ime_fixed=1`：同一个下屏输入框聚焦 → 键盘改到**上屏**渲染（`mDisplayId=0`、`isVisible=true`，`G-settings-2-windows-ime_fixed=1-top.png` 能看到键盘盖在上屏），而下屏只剩输入框（`-bottom.png`）；此时敲字（`input text`）文字**仍然进到下屏那个输入框**里。
3. 提示：改完值需要让输入法进程重启才生效（本次是 `am force-stop` 输入法后重新唤出才观察到迁移；只 `put` 值不会搬动已显示的 IME 窗口）。
4. 已改回 `0`，并重新确认键盘回到下屏、`settings get system ime_fixed` 输出 `0`。

**对我们的意义**：这正是“上屏看内容、下屏打字、键盘不挡上屏”的反向实现——它把键盘从下屏搬到上屏，会挡上屏；我们要的是键盘留在下屏、上屏保持可见，所以不能直接复用这个开关，但它证明 framework 里存在“按屏固定 IME”的能力与对应入口。

### 5.2 `screen_focus_lock`（Home/Back 是否跟随焦点锁定）

**是什么**（按 Thor 设置里的同义界面项 + 同族 key 推断，本项按要求**未改动**验证）：控制 Home / Back 这类系统按键是否“锁定到当前焦点所在的那块屏”。为 `0` 时按键固定由主屏（display 0）的焦点窗口处理；为 `1` 时按键跟随最近获得焦点/触摸的那块屏，即哪块屏在焦点就把 Home/Back 发给哪块屏的应用。

**现状**：值为 `0`；Thor 设置里「Home和Back跟随焦点锁定」开关处于关闭状态。

---
