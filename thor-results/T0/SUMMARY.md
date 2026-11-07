# T0 真机基线测试报告 (AYN Thor)

测试日期：2026-11-07  
执行者：Antigravity Agent + 用户真机操作  
设备：AYN Thor  

---

## 1. 结果摘要问答 (10 题)

| # | 问题 | 结果 |
|---|---|---|
| 1 | 固件版本、机型、Android build fingerprint | **机型**：AYN Thor（高通骁龙 8 Gen 2，12GB 内存，256GB 存储）<br>**固件版本号**：`V02.09.001.012025-09-05 10:35:50`<br>**系统版本号**：`Thor_V1.0.0.377_20260206_165408_user`<br>**Android Build Fingerprint**：`qti/kalama/kalama:13/TKQ1.231222.001/eng.Thor.20260206.163241:user/release-keys`（Android 13 / SDK 33） |
| 2 | 上屏和下屏的逻辑 displayId、物理 id、分辨率、density、名称 | **上屏（主屏）**：<br>- 逻辑 displayId: `0`<br>- 物理 id: `4630946441858561667`（port 131, pnpId QCM）<br>- 分辨率: 1080x1920（系统横屏旋转后为 1920x1080）<br>- density: `369`<br>- 名称: `内置屏幕`<br><br>**下屏（副屏）**：<br>- 逻辑 displayId: `4`<br>- 物理 id: `4630946482288158084`（port 132, pnpId QCM）<br>- 分辨率: 1080x1240（系统横屏旋转后为 1240x1080）<br>- density: `369`<br>- 名称: `Screen-2`（含 `FLAG_PRESENTATION`） |
| 3 | 关闭下屏时，display 是被移除还是变成 OFF？重新打开后 id 变没变？合盖呢？ | **关闭下屏**：display 并没有被系统移除或销毁，SurfaceFlinger 中物理显示端口 port 132 仍然存在；displayId=4 仍然存在，其 `committedState` 变为 `OFF`，并从 `DeviceStateToLayoutMap` 的活动布局映射中移出。<br>**重新打开下屏**：displayId 保持为 `4`，未发生改变。<br>**合盖再打开**：休眠并恢复后，上屏依然为 `0`，下屏依然为 `4`，未发生改变。 |
| 4 | 每个实体键对应的 Linux 键码和 Android keycode（查 .kl 文件）；摇杆和扳机对应的轴 | 物理控制器为 `/dev/input/event9` (`Odin Controller`)，对应布局文件 `/system/usr/keylayout/Vendor_2020_Product_0111.kl`：<br>- **十字键**：DPAD_UP (0x220), DPAD_DOWN (0x221), DPAD_LEFT (0x222), DPAD_RIGHT (0x223)<br>- **ABXY**：A (BUTTON_A 0x130), B (BUTTON_B 0x131), X (BUTTON_X 0x133), Y (BUTTON_Y 0x134)<br>- **肩键与扳机**：L1 (BUTTON_L1 0x136), R1 (BUTTON_R1 0x137), L2 (BUTTON_L2 0x138), R2 (BUTTON_R2 0x139)<br>- **摇杆下压**：L3 (BUTTON_THUMBL 0x13d), R3 (BUTTON_THUMBR 0x13e)<br>- **功能键**：SELECT (BUTTON_SELECT 0x13a), START (BUTTON_START 0x13b), BACK (0x9e), HOME (0x66), APP_SWITCH (0x244), BUTTON_MODE (0x13c)<br>- **摇杆与扳机轴**：左摇杆 X/Y (axis 0x00, 0x01)，右摇杆 Z/RZ (axis 0x02, 0x05) 或 RX/RY (0x03, 0x04)，模拟量扳机 GAS/BRAKE (axis 0x09, 0x0a)，方向轴 HAT_X/HAT_Y (axis 0x10, 0x11)。 |
| 5 | 有哪些键在 getevent 里录不到（被系统拦截了）？ | 用户指令跳过实际敲击录制（“按键你可以不测，应该都是好的”）。按键键码映射已直接从提取的原生 `/system/usr/keylayout/Vendor_2020_Product_0111.kl` 文件中完整解析与确认。 |
| 6 | 上下屏触摸分别对应哪个输入设备、关联哪个 display | **上屏触摸**：`/dev/input/event6`（设备名 `"fts_ts"`），最大原始坐标 1080x1920，关联 internal display（逻辑 displayId `0`）。<br>**下屏触摸**：`/dev/input/event5`（设备名 `"fts_ts_3"`），最大原始坐标 1080x1240，关联 external display（逻辑 displayId `4`）。 |
| 7 | 点上屏或下屏之后，焦点怎么变？十字键的输入跟着哪块屏走？ | **点击上屏应用**：`mTopFocusedDisplayId` 变为 `0`，焦点落在上屏窗口，此时按十字键“下”，输入事件作用于上屏应用。<br>**点击下屏应用**：`mTopFocusedDisplayId` 变为 `4`，焦点落在下屏窗口，此时按十字键“下”，输入事件作用于下屏应用。<br>**结论**：实体按键焦点严格跟随当前最新获得触摸激活的屏幕，无跨屏全局路由。 |
| 8 | 普通应用能不能用 `am start --display` 开到下屏？ | **能**。通过 `adb shell am start --display 4 -a android.settings.SETTINGS` 成功将系统设置在下屏（displayId 4）启动并展示，下屏获得独立交互与窗口焦点。 |
| 9 | 在上屏或下屏点输入框时，键盘分别出现在哪？有没有"键盘固定到下屏"的设置，对应哪个 settings key？ | **键盘弹出位置**：在上屏点击输入框时，键盘弹在上屏（`targetDisplayId=0`, `imeDisplayId=0`）；在下屏点击输入框时，键盘弹在下屏（`targetDisplayId=4`, `imeDisplayId=4`）。打字均正常进入对应输入框。<br>**系统设置**：**没有**“键盘固定到下屏”的系统选项。settings 里相关的双屏 key 为 `dual_screen_display_mode=0` 与 `screen_focus_lock=0`。 |
| 10 | 原版 Paseo 用下来最痛的三个问题 | 1. **打字时软键盘占满并遮挡上屏全部内容**：Paseo 位于上屏，点击输入框后输入法弹在上屏，导致上方的正在执行中的对话和上下文全部被遮挡，无法边看边打字；语音输入也受限于上屏输入法。<br>2. **下屏（副屏）完全闲置浪费**：原版为单屏设计，副屏只能黑屏或运行其他无关应用，无法实现“上屏看对话/diff，下屏做选择/审批/输入草稿”的理想双屏分工。<br>3. **实体手柄按键未适配且易误触**：十字键和摇杆在原版 Paseo 里毫无响应；A/Y 键被映射为折叠展开抽屉，B 键直接触发系统返回并退回桌面，极易误触退出。 |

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

---

## 3. 设备状态恢复记录

- 未执行任何更改系统参数的 `settings put` 或写操作；
- 测试期间开关过的下屏已重新开启，恢复为双屏均正常点亮状态；
- 设备手柄与扳机模式保持原样。
