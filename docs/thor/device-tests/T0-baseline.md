# T0 真机基线测试（只用 adb + 官方 Paseo，不需要我们的 APK）

> 执行者：家里电脑上的 agent（下称【agent】）+ 用户本人（下称【人工】）。
> 目的：在写任何双屏代码前，拿到 Thor 的显示器、输入、焦点、IME 的真实数据，并体验原版 Paseo 在 Thor 上的问题。
> 原则：**只记录事实，不做推断**。看不到、测不了的写"未测"及原因。所有原始输出都保存为文件。

## 准备

- 【人工】Thor：开发者选项 → 打开 USB 调试（或无线调试），用 USB 连上家里电脑，授权调试。
- 【agent】确认 `adb devices -l` 只有 Thor 一台。下面所有命令都在结果目录 `thor-results/T0/` 里运行，输出存到对应文件。
- 【agent】隐私：`settings list` 的输出要先删掉 `android_id`、`bluetooth_address`、`bluetooth_name`、Wi-Fi SSID 这几类值，再交回。

## A. 设备身份

```bash
adb shell getprop ro.build.fingerprint        > A-fingerprint.txt
adb shell getprop ro.build.display.id        >> A-fingerprint.txt
adb shell getprop ro.product.model           >> A-fingerprint.txt
adb shell getprop ro.build.version.release   >> A-fingerprint.txt
adb shell getprop ro.build.version.sdk       >> A-fingerprint.txt
adb shell getprop | grep -i -E 'ayn|thor|odin|display|lcd' > A-props-filtered.txt
```

【人工】在系统设置"关于"里抄下固件版本号和机型（Lite/Base/Pro/Max），写进 SUMMARY。

## B. 显示器（上下屏都亮着）

```bash
adb shell dumpsys display                      > B1-dumpsys-display.txt
adb shell dumpsys SurfaceFlinger --display-id  > B1-sf-display-ids.txt
adb shell dumpsys window displays              > B1-window-displays.txt
```

【agent】从 B1 里找出所有逻辑 displayId（`mDisplayId=`），对每个 id 执行：

```bash
adb shell wm size -d <id>; adb shell wm density -d <id>
```

存为 `B2-wm-<id>.txt`。
【agent】对 `B1-sf-display-ids.txt` 里的每个物理 display id 截图：

```bash
adb shell screencap -d <physicalId> -p /sdcard/t0-<physicalId>.png && adb pull /sdcard/t0-<physicalId>.png
```

【人工】看截图，确认哪个 id 是上屏、哪个是下屏。

**状态切换**（每做一步，都重新导出一次 `dumpsys display` 和 `dumpsys window displays`，文件名加后缀）：

1. 【人工】用 AYN 的快捷开关**关闭下屏** → 后缀 `-bottom-off`
2. 【人工】**重新打开下屏** → 后缀 `-bottom-on`
3. 【人工】**合盖 10 秒再打开**（合盖前开始抓日志）→ 后缀 `-lid-reopen`
   ```bash
   adb logcat -b events -b main -b system -c && adb logcat -b events -b main -b system > B3-lid-logcat.txt
   # 合盖、再打开后，按 Ctrl-C 停止
   ```
   重点记录：下屏关闭时，这个 display 是被**移除**了，还是只是**状态变成 OFF**？重新打开后 displayId 有没有变？

## C. 输入设备与按键映射

```bash
adb shell getevent -lp     > C1-getevent-devices.txt
adb shell dumpsys input    > C1-dumpsys-input.txt
```

【agent】从 `C1-dumpsys-input.txt` 里找出所有 `KeyLayoutFile:` 和 `KeyCharacterMapFile:` 路径，用 `adb pull` 拉到 `C1-kl/` 目录。

**按键顺序录制**：

```bash
adb shell getevent -lt > C2-keys-raw.txt     # 开始录制，按完后 Ctrl-C
```

【人工】按以下顺序逐个按键，**每个键按下后停 2 秒**：
十字键 上 下 左 右 → A → B → X → Y → L1 → R1 → L2 → R2 → L3 → R3 → Start → Select → 返回键 → AYN 菜单键 → 音量+ → 音量-（**不要按 Home 键和电源键**）。
然后：左摇杆转一圈 → 右摇杆转一圈 → L2 慢慢按到底再松开 → R2 同样操作。

如果系统设置里有**手柄布局模式**（Xbox / Nintendo 等）或**扳机模式**（Analog / Digital / Both），每切一种就重录一次 A/B/X/Y、L2、R2，文件名注明模式。

**触摸屏归属**：

```bash
adb shell getevent -lt > C3-touch-raw.txt
```

【人工】先点上屏中央 3 下，停 3 秒，再点下屏中央 3 下。
【agent】说明上下屏分别对应哪个 `/dev/input/eventN`、哪个设备名，以及 `C1-dumpsys-input.txt` 里每个触摸设备关联的是哪个 display。

## D. 焦点与多显示器启动

【agent】用 B 里确认的下屏逻辑 displayId 执行：

```bash
adb shell am start --display <bottomId> -a android.settings.SETTINGS
```

记录能不能在下屏打开（输出存 `D1-launch-bottom.txt`，【人工】确认设置界面实际出现在哪块屏）。

然后上屏和下屏各开一个应用（比如上屏是浏览器，下屏是设置），做两种操作：

1. 【人工】点一下上屏的应用 → 【agent】执行
   `adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|mTopFocusedDisplayId"`，结果存 `D2-focus-after-top.txt`
2. 【人工】点一下下屏的应用 → 同样执行，结果存 `D2-focus-after-bottom.txt`
3. 每次点完后，【人工】按一下十字键"下"，观察**哪块屏的应用**有反应，记在 SUMMARY 里。

## E. 软键盘（IME）

```bash
adb shell settings get secure default_input_method > E1-ime.txt
adb shell ime list -s                               >> E1-ime.txt
adb shell settings list system  > E2-settings-system.txt
adb shell settings list secure  > E2-settings-secure.txt
adb shell settings list global  > E2-settings-global.txt
```

（先按"准备"里的要求脱敏，再看 E2 里有没有和 AYN、屏幕、键盘相关的 key，摘出来写进 SUMMARY。）

1. 【人工】在**上屏**应用里点一个输入框 → 键盘出现在哪块屏？打的字进了哪个输入框？
   【agent】`adb shell dumpsys input_method > E3-ime-top.txt`
2. 【人工】在**下屏**应用里点一个输入框 → 同样观察 → 结果存 `E3-ime-bottom.txt`
3. 如果系统里有"键盘固定到下屏"之类的设置，【人工】开、关各测一遍 1 和 2。

## F. 官方原版 Paseo 在 Thor 上的表现（体验记录）

【agent】从 Paseo 官方渠道（GitHub Releases 的 APK 或应用商店）安装正式版 Paseo，连接家里电脑的 Paseo daemon。
【人工】按这个流程用一遍，每一步记下哪里顺手、哪里别扭：

1. 连接 daemon（用扫码还是手动输入？在 Thor 上方便吗？）
2. 打开一个正在运行的 agent，看对话。应用开在哪块屏？
3. 回复一句话：键盘出现在哪？输入时还看得见对话吗？
4. 用语音听写回复一次（如果有）
5. 处理一次权限请求（如果能触发）
6. 查看 diff 和文件
7. 实体键（十字键、A/B、摇杆）在 Paseo 里有没有作用？
8. 用 Thor 的"屏幕切换"把 Paseo 换到下屏，再换回来，记录发生了什么。

每一步截两块屏的图，用 B 里的 `screencap -d` 命令，存为 `F-<步骤号>-<id>.png`。

## G. 参考应用：DraStic 等双屏模拟器的窗口结构

目的：DraStic（Thor 版）已经做到"触摸下屏时实体键照常有效"。我们要看它在系统层面是怎么做的：下屏用的是 Presentation 还是第二个 Activity，窗口带哪些 flag，焦点落在哪。
对 Thor 上**已安装**的每个双屏模拟器都做一遍：DraStic 必做；如果装了 Azahar、melonDS 等也一起测。未安装的不要额外安装。文件名前缀用应用名。

1. 【人工】打开 DraStic，进入任意游戏，确认上下屏都有画面。
2. 【agent】
   ```bash
   adb shell dumpsys window windows                 > G-drastic-1-windows.txt
   adb shell dumpsys activity activities            > G-drastic-1-activities.txt
   adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|mTopFocusedDisplayId" > G-drastic-1-focus.txt
   adb shell dumpsys input | grep -i -E "focus"     > G-drastic-1-input-focus.txt
   ```
   从 `G-drastic-1-windows.txt` 里找出属于该应用包名的**每一个**窗口，列出它的 displayId、`ty=`（窗口类型，比如 APPLICATION 或 PRESENTATION / PRIVATE_PRESENTATION）、`fl=`（重点看有没有 NOT_FOCUSABLE）、是否可见、所属 Activity。
3. 【人工】在下屏点几下（游戏里有下屏触摸操作的地方），然后马上按十字键和 A 键 → 游戏有没有反应？
   【agent】再抓一次焦点 → `G-drastic-2-focus.txt`
4. 【人工】在 DraStic 里按 B 键或返回键：下屏画面会不会消失？
5. 【人工】看一下 DraStic 的设置里有没有和屏幕布局相关的选项（上下屏交换、单屏或双屏、下屏显示什么），截图保存为 `G-drastic-settings-*.png`，并描述这些选项的交互方式。
6. 【人工】DraStic 里如果有需要输入文字的地方（比如金手指搜索、存档命名），点一下：键盘弹在哪块屏？

## 交回格式

目录 `thor-results/T0/`：包括上面所有原始文件，以及一份 `SUMMARY.md`，必须回答下面全部问题（不知道就写"未测"和原因）：

| #   | 问题                                                                                                                                                     | 结果 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | 固件版本、机型、Android build fingerprint                                                                                                                |      |
| 2   | 上屏和下屏的逻辑 displayId、物理 id、分辨率、density、名称                                                                                               |      |
| 3   | 关闭下屏时，display 是被移除还是变成 OFF？重新打开后 id 变没变？合盖呢？                                                                                 |      |
| 4   | 每个实体键对应的 Linux 键码和 Android keycode（查 .kl 文件）；摇杆和扳机对应的轴                                                                         |      |
| 5   | 有哪些键在 getevent 里录不到（被系统拦截了）？                                                                                                           |      |
| 6   | 上下屏触摸分别对应哪个输入设备、关联哪个 display                                                                                                         |      |
| 7   | 点上屏或下屏之后，焦点怎么变？十字键的输入跟着哪块屏走？                                                                                                 |      |
| 8   | 普通应用能不能用 `am start --display` 开到下屏？                                                                                                         |      |
| 9   | 在上屏或下屏点输入框时，键盘分别出现在哪？有没有"键盘固定到下屏"的设置，对应哪个 settings key？                                                          |      |
| 10  | 原版 Paseo 用下来最痛的三个问题                                                                                                                          |      |
| 11  | 每个参考模拟器：下屏是 Presentation 还是 Activity？窗口类型和 flags（有没有 NOT_FOCUSABLE）？触摸下屏后实体键还有效吗？按 B 会不会关掉下屏？键盘弹在哪？ |      |
| 12  | 参考模拟器里，屏幕布局相关设置的交互方式（附截图）                                                                                                       |      |

交回方式：提交到仓库并 push，或者打包成 zip 发给用户，由用户转交给总设计师。
