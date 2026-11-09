# P1.5 独立验收报告（下屏一直可以获得焦点）

> 验收人：独立验收 agent（未参与开发，只按规格测试，未改任何代码）。
> 依据：`docs/thor/specs/P1.5-focus-experiment.md`（A1–A11）、`docs/thor/PLAN.md`「技术主线」、`thor-results/T0/SUMMARY.md`。
> **未打开 `thor-results/P1.5/` 下任何文件。**

## 0. 前提与偏离（先读）

| 项              | 实际情况                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 分支 / 起点提交 | `p1-focus-a` @ `2fd1c8dbb`（`git pull --ff-only`：Already up to date）                                                                                                                                                                                                       |
| 规格文件位置    | **`docs/thor/specs/P1.5-focus-experiment.md` 在 `p1-focus-a` 上不存在**，只存在于 `origin/main` 的提交 `e400b2e9e`。本轮依据 `git show e400b2e9e:docs/thor/specs/P1.5-focus-experiment.md` 的原文执行。规格里引用的 `docs/thor/agents/DISPATCH.md` 第 6 节在本分支也不存在。 |
| APK             | `artifacts/paseo-dogfood-arm64.apk`，sha256 **`95266f1b6b0898d3b346a5ba7c29e7f1d01e947f21ae4ee0b235d71df92d377e`**（实测，与任务卡给的一致，见 `apk-sha256.txt`）                                                                                                            |
| 安装            | `adb install -r` → Success。**APK 的包名是 `sh.paseo.debug`**（versionName 0.15.3 / versionCode 15003），不是 `sh.paseo`；两个包都在，没有卸载任何包                                                                                                                         |
| 屏幕            | 上屏逻辑 displayId `0`、物理 id `4630946441858561667`；下屏逻辑 displayId `4`、物理 id `4630946482288158084`。截图一律用物理 id                                                                                                                                              |
| 坐标            | 下屏截图 1240×1080。测试点：输入框 `(400,928)`（键盘弹出后输入框上移到 `(400,428)`）、发送 `(1088,925)`／键盘弹出时 `(1088,440)`、下屏空白 `(200,800)`、上屏空白 `(150,400)`                                                                                                 |
| 按键注入        | `adb shell input keyevent`（不带 `-d`）落在当前获得焦点的屏：焦点在下屏时日志 `window=bottom`，在上屏时 `window=top`（实测，见 A6/A7）                                                                                                                                       |
| 屏幕常亮        | 开始时执行了 `svc power stayon true`。**没有先记录原值**，收尾已改成 `false`（`stay_on_while_plugged_in=0`），无法证明恢复成原值 —— 详见 `cleanup-prop.txt`                                                                                                                  |
| A11             | **跳过**：需要 Gradle/Android SDK 编译环境，任务卡要求跳过并注明。本轮没有跑任何单元测试                                                                                                                                                                                     |
| 未做            | 需要真人的项（真实手柄按键、中文输入、关/开下屏、合盖），按规格不在本轮范围                                                                                                                                                                                                  |

## 1. 结论汇总

| #   | 结论     | 一句话                                                                                                                                                        | 主要证据                                                                                                     |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| A1  | **PASS** | 下屏正常显示诊断页；`sh.paseo.debug` 的 `ty=PRESENTATION` 窗口 `fl=` 里**没有** `NOT_FOCUSABLE`                                                               | `A1-r{1,2,3}-bottom.png`、`A1-r{1,2,3}-window-flags.txt`                                                     |
| A2  | **PASS** | 点下屏输入框后 IME 在 display 4（`mCurTokenDisplayId=4`、client `displayId=4`）、`mShowRequested=true`；键盘画在下屏、普通键盘（非提取/全屏输入），输入框可见 | `A2-r{1,2,3}-bottom.png`、`A2-r*-ime.txt`、`A2-r*-ime-window.txt`                                            |
| A3  | **PASS** | `input text hello` 进下屏输入框；点发送后上屏浮标变 `sent: hello`、下屏输入框清空、键盘收起                                                                   | `A3-r*-typed-bottom.png`、`A3-r*-sent-top.png`、`A3-r*-sent-bottom.png`                                      |
| A4  | **PASS** | 输入框聚焦时 BUTTON_A、DPAD_DOWN 都记到 `window=bottom`（down+up 齐）；之后 `input text x` 仍能进输入框                                                       | `A4-r*-logcat.txt`、`A4-r*-typed-x-bottom.png`                                                               |
| A5  | **FAIL** | 发送后不触摸直接按键：**第一个键 DPAD_DOWN 的 `down` 丢失**，只剩 `action=up`（3/3 轮）；BUTTON_A 完整；无 ANR                                                | `A5-r*-logcat.txt`、`A5-r*-after-keys-bottom.png`                                                            |
| A6  | **PASS** | 点上屏空白后 BUTTON_A 记到 `window=top`，`mTopFocusedDisplayId=0`                                                                                             | `A6-r*-logcat.txt`、`A-round{1,2,3}.txt`（A6 段）                                                            |
| A7  | **PASS** | 点下屏空白后 BUTTON_A 记到 `window=bottom`，`mTopFocusedDisplayId=4`                                                                                          | `A7-r*-logcat.txt`、`A-round*.txt`（A7 段）                                                                  |
| A8  | **PASS** | 焦点在下屏按 BACK：日志 `back forwarded from bottom`，下屏窗口仍在、进程存活；上屏回到桌面。与"焦点在上屏按 BACK"表现一致（也回桌面、下屏仍在）               | `A8-r*-logcat.txt`、`A8top-r*-logcat.txt`、`A-round*.txt`（A8/A8top 段焦点 dump）                            |
| A9  | **PASS** | 焦点在下屏按 BUTTON_B：记到 `window=bottom`（down+up），下屏仍在，应用仍在前台，pid 不变                                                                      | `A9-r*-logcat.txt`、`A9-r*-top.png`                                                                          |
| A10 | **PASS** | A1–A9 三轮结果逐条一致；全程 `am_anr` 0 条、`logcat -b crash` 空、无 `am_proc_died`；每个进程下屏 surface 只挂载一次（`id=1 live=1`）                         | `A-round{1,2,3}.txt`、`A10-r*-anr-events.txt`、`A10-r*-crash.txt`、`final-anr-events.txt`、`final-crash.txt` |
| A11 | **未做** | 需要编译环境，按任务卡跳过                                                                                                                                    | —                                                                                                            |

一句话总评：**方案 A 成立**——键盘、打字、按键、BACK/B 四类行为都符合预期，A2/A4/A5 里 P1 的那些故障（键盘不出现、按键收不到、ANR 被杀、BACK 吞不掉）在本轮都没有复现。唯一的实质缺陷是 A5 那个"发送后第一个键丢 DOWN"。

## 2. A1–A10 逐项与三轮原始记录

### A1 启动布局 + 下屏窗口 flags —— PASS

```
Window #20 Window{cbe5c35 u0 sh.paseo.debug}:
  mDisplayId=4 ... ty=PRESENTATION
    fl=NOT_TOUCH_MODAL LAYOUT_IN_SCREEN FULLSCREEN LAYOUT_INSET_DECOR SPLIT_TOUCH HARDWARE_ACCELERATED DRAWS_SYSTEM_BAR_BACKGROUNDS
```

三轮的 `fl=` 都没有 `NOT_FOCUSABLE`（`A1-r1/r2/r3-window-flags.txt`）。下屏截图是诊断页（PaseoBottom… 标题、`displayId 4`、`1240x1080px`、`+1`、底部输入框）。

### A2 点下屏输入框 —— PASS

三轮完全一致：

| 观测                             | 值                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `mCurClient`                     | `ClientState{… displayId=4}`                                                       |
| `mCurTokenDisplayId`             | `4`                                                                                |
| `mShowRequested` / `mInputShown` | `true` / `true`                                                                    |
| IME 窗口                         | `mDisplayId=4`，`touchable region=SkRegion((0,477,1240,1080))`（只占下屏下半部分） |
| 截图                             | 键盘在下屏；输入框、发送按钮、上方的诊断页都在键盘之上可见 → 不是提取式/全屏输入   |

**异常（记录，不判失败）**：`dumpsys input_method` 里 `mInFullscreenMode=true`。与截图（普通键盘、应用内容可见、无提取编辑器）和 PaseoDual 日志 `ime no-extract applied field=ReactEditText` 相矛盾，三轮都是 true。这个字段的确切含义本轮没有查清，不能排除是框架对副屏 IME 的判定，建议后续单独确认。

### A3 输入 hello + 发送 —— PASS

`input text hello` 后下屏输入框显示 `hello`；点发送后上屏右侧浮标变成 `sent: hello`，下屏输入框回到占位符「底部输入」，键盘收起、布局回到未 pan 状态。三轮一致。

### A4 输入框聚焦时的按键 —— PASS

```
10:27:13.375 key BUTTON_A  action=down window=bottom
10:27:13.378 key BUTTON_A  action=up   window=bottom
10:27:15.070 key DPAD_DOWN action=down window=bottom
10:27:15.072 key DPAD_DOWN action=up   window=bottom
```

之后 `input text x` 能把 `x` 打进输入框（`A4-r*-typed-x-bottom.png`，输入框里只剩 `x`，因为发送已清空）。三轮一致。

### A5 发送后不触摸直接按键 —— FAIL

三轮同一现象：

```
10:27:27.029 ime no-extract applied field=ReactEditText
10:27:27.029 ime client claimed field=ReactEditText show=false
10:27:27.032 key DPAD_DOWN action=up   window=bottom      ← 只有 up，没有 down
10:27:28.765 key BUTTON_A  action=down window=bottom
10:27:28.767 key BUTTON_A  action=up   window=bottom
```

- `DPAD_DOWN` 的 `ACTION_DOWN` 三天三次全部丢失；下屏页面上的 JS 按键列表同样只有 `DPAD_DOWN up`（`A5-r*-after-keys-bottom.png`）。
- 紧接着的 BUTTON_A 完整。
- **没有 ANR**，进程存活，这是与 P1 最大的区别。
- 判定：规格要求「这两个键必须收到」，实际只收到半个事件，因此判 FAIL；同一缺陷在 E5 的另一种场景下没有出现（见第 3 节），说明它跟"发送/失焦"这次状态迁移绑定，而不是跟"跨屏焦点变化"绑定。

### A6 / A7 焦点跟着触摸走 —— PASS

| 项                                   | 三轮结果                                             |
| ------------------------------------ | ---------------------------------------------------- |
| A6 点上屏空白 `(150,400)` → BUTTON_A | `window=top`（down+up），`mTopFocusedDisplayId=0`    |
| A7 点下屏空白 `(200,800)` → BUTTON_A | `window=bottom`（down+up），`mTopFocusedDisplayId=4` |

### A8 焦点在下屏按 BACK —— PASS（两种焦点表现一致）

| 场景                               | PaseoDual 日志                                     | 之后 display 0 的 `mCurrentFocus` | 下屏 PRESENTATION 窗口 | pid  |
| ---------------------------------- | -------------------------------------------------- | --------------------------------- | ---------------------- | ---- |
| 焦点在下屏时 BACK（A8，三轮）      | `back forwarded from bottom topWindowFocused=true` | Launcher（回到桌面）              | 仍在（1 个）           | 存活 |
| 焦点在上屏时 BACK（A8 对照，三轮） | 无（键直接进 Activity）                            | Launcher（回到桌面）              | 仍在（1 个）           | 存活 |

两种情况都是**回到桌面**（不是应用内返回），下屏窗口都不消失，进程都不死 → 与规格要求「行为和焦点在上屏时一致、下屏不能被关掉」相符。
附带记录：应用退到后台后，下屏仍显示诊断页（Presentation 不随 Activity 一起退）。

### A9 焦点在下屏按 BUTTON_B —— PASS

```
key BUTTON_B action=down window=bottom
key BUTTON_B action=up   window=bottom
```

之后下屏窗口数 1、pid 不变、上屏焦点仍是 `sh.paseo.debug/.MainActivity`（`A9-r*-top.png` 可见欢迎页）。三轮一致。

### A10 三轮一致性与稳定性 —— PASS

- `A-round1/2/3.txt` 逐条一致：A1 无 `NOT_FOCUSABLE`；A2 的 IME 都在 display 4；A4 两个键都 `window=bottom`；A5 都是"丢 down"；A6 top / A7 bottom；A8 两场景都回桌面；A9 bottom。
- `am_anr`：**0**（`A10-r*-anr-events.txt`、`final-anr-events.txt`）。
- `logcat -b crash -d`：**空**（`A10-r*-crash.txt`、`final-crash.txt`）。
- `am_proc_died`（`sh.paseo.debug`）：0。
- 每个进程下屏 surface 只挂载一次：`surface mounted id=1 live=1 displayId=4`（见 `full-logcat.txt` 统计），没有 P1 那种 150ms 一次的反复重挂载。

## 3. 补测 E1–E5

### E1 键盘已开时再点输入框（挪光标）—— 三轮：键盘保持、文字还在

| 轮次 | 点后 `mShowRequested`/`mInputShown` | IME display | 输入框内容               |
| ---- | ----------------------------------- | ----------- | ------------------------ |
| 1    | true / true                         | 4           | `hello` 仍在，光标在框内 |
| 2    | true / true                         | 4           | `hello` 仍在             |
| 3    | true / true                         | 4           | `hello` 仍在             |

证据：`E1-r*-ime.txt`、`E1-r*-typed-bottom.png`、`E1-r*-retap-bottom.png`。

### E2 快速连点输入框 5 次（约 100ms）—— 三轮：键盘最终打开，无重挂载、无 ANR

| 轮次 | 最终键盘           | IME 日志                                 | ANR / 进程   |
| ---- | ------------------ | ---------------------------------------- | ------------ |
| 1    | 打开，在 display 4 | 只有 2 条 `ime client claimed show=true` | 0 / pid 不变 |
| 2    | 打开，在 display 4 | 同上                                     | 0 / pid 不变 |
| 3    | 打开，在 display 4 | 同上                                     | 0 / pid 不变 |

- 没有 `surface mounted` 新行，说明没有重挂载/闪烁式重建。
- **注意（测试方法带来的现象）**：第 1、3 轮输入框里多出了一个大写字母（`R` / `D`）。原因是第一次点击后键盘弹出、输入框上移（`adjust=pan`），后面几次固定坐标的点击落在了键盘按键上。这是注入方式的副产物，不是应用打字逻辑的问题；第 2 轮输入框仍是占位符。记录在此以免误读 `E2-r1-bottom.png`、`E2-r3-bottom.png`。

### E3 点下屏输入框 → 点上屏空白 → 再点下屏输入框 —— 三轮：每次都在下屏弹出

| 步骤              | `mShowRequested` / `mInputShown` | IME client displayId / token displayId |
| ----------------- | -------------------------------- | -------------------------------------- |
| 1. 点下屏输入框   | true / true                      | 4 / 4                                  |
| 2. 点上屏空白     | **false / false**（键盘收起）    | 4 / 4                                  |
| 3. 再点下屏输入框 | true / true                      | 4 / 4                                  |

三轮完全一致（`E3-r*-step{1,2,3}-ime.txt` 与同名截图）。

### E4 输入 hello 不发送 → HOME → 重新启动（只记录）

| 轮次 | 进程                                                | 重新启动后有焦点/键盘  | 下屏输入框内容                                                                                                 |
| ---- | --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1    | 存活（pid 不变，`am start` 只是把已有实例提到前台） | 键盘打开、在 display 4 | **占位符（空）**；IME 候选栏是组合态 `hello`，并且在输入框左侧外面（x<110）画出一个 `hello` 文本块 —— 渲染错位 |
| 2    | 存活                                                | 键盘打开、在 display 4 | `hello` 仍在框内                                                                                               |
| 3    | 存活                                                | 键盘打开、在 display 4 | 同第 1 轮（占位符 + 框外 `hello` 文本块）                                                                      |

附带记录：按 HOME 后上屏回桌面，**下屏仍显示诊断页并保留键盘**（`E4-r*-home-bottom.png`）。三轮结果不一致（1、3 丢字，2 保留），仅记录不判对错。

### E5 焦点变化后第一个 DOWN 是否丢失

方法：点一次屏 → `logcat -c` → 注入一次 `keyevent 96`(BUTTON_A) → 抓 PaseoDual 日志，看有没有 `action=down` / `action=up`。每轮上屏 5 次、下屏 5 次。

第 1 轮原始记录（第 2、3 轮逐行相同，见 `E5-r{1,2,3}-logcat.txt`）：

| 次  | 点上屏后               | 点下屏后                  |
| --- | ---------------------- | ------------------------- |
| 1   | down=1 up=1 window=top | down=1 up=1 window=bottom |
| 2   | down=1 up=1 window=top | down=1 up=1 window=bottom |
| 3   | down=1 up=1 window=top | down=1 up=1 window=bottom |
| 4   | down=1 up=1 window=top | down=1 up=1 window=bottom |
| 5   | down=1 up=1 window=top | down=1 up=1 window=bottom |

**丢失比例：上屏 0/15，下屏 0/15，合计 0/30 = 0%。**

结论：**"跨屏点一下再按第一个键丢 DOWN"这个特征在本版本上不存在**（T1 报告过的"每个进程第一个 ACTION_DOWN 丢日志"也没有复现：A4 里每个新进程的第一个键就是完整的 down+up）。但 **A5 场景（发送/失焦之后第一个键）三次全部丢 DOWN**，是另一个触发条件，仍未修掉。

## 4. 与规格不一致 / 需要人决定的地方

1. **A5：发送后第一个按键的 `ACTION_DOWN` 丢失**（3/3）。规格要求"必须收到"，实际 JS 侧只看到 `up`。后果是按键路由可能执行"只抬手"的分支。**需要修**，或至少明确这种行为可接受。
2. **`mInFullscreenMode=true`**（A2，3/3）：与截图和 `ime no-extract` 日志矛盾，含义未查清。
3. **规格文件不在分支上**：`docs/thor/specs/P1.5-focus-experiment.md` 只存在于 `origin/main`；规格引用的 `docs/thor/agents/DISPATCH.md` 也不存在。仓库状态与任务卡描述不一致，建议把规格合回 `p1-focus-a`。
4. **E4 三轮不一致**：HOME 再回来后，下屏输入框有时保留 `hello`、有时被清空，并且清空时会在输入框左外侧画出一个 `hello` 文本块（渲染错位）。规格只要求记录，但这是肉眼可见的缺陷。
5. **BACK 的语义**：焦点在下屏按 BACK 与焦点在上屏按 BACK 一样**回到桌面**（不是应用内返回），下屏窗口不关。符合规格，但要注意这不是"应用内返回"。
6. **键盘弹出后输入框会整体上移**（`adjust=pan`）：固定坐标的连续点击会打到键盘上（E2 出现的 `R`/`D`）。对真实手指操作没有影响，仅影响自动化注入。

## 5. 环境变量与收尾

- `log.tag.InputMethodManager`：测试开始时是 `INFO`（开发者留下的），结束时已清空，`getprop` 无输出（`cleanup-prop.txt`）。
- `svc power stayon`：开始时设为 `true`（未记录原值），结束时设回 `false`，`stay_on_while_plugged_in=0`。
- 设备上 `sh.paseo` 与 `sh.paseo.debug` 两个包都在；本轮没有卸载任何包。

## 6. 证据文件清单

| 文件                                                                             | 内容                                                                             |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `apk-sha256.txt`                                                                 | APK 的 sha256、大小、安装结果、包名/版本                                         |
| `cleanup-prop.txt`                                                               | `log.tag.InputMethodManager` 清空与确认；`svc power stayon` 的处理               |
| `A-round{1,2,3}.txt`                                                             | 每轮 A1–A9 的全流程原始记录（命令、设备时间、日志、焦点、窗口数）                |
| `A1-r{1,2,3}-{top,bottom}.png` / `A1-r{1,2,3}-window-flags.txt`                  | A1 截图与下屏 PRESENTATION 窗口块                                                |
| `A2-r{1,2,3}-ime.txt` / `A2-r{1,2,3}-ime-window.txt` / `A2-r{1,2,3}-bottom.png`  | A2 的 `dumpsys input_method`、IME 窗口块、截图                                   |
| `A3-r{1,2,3}-{typed,sent}-{top,bottom}.png`                                      | A3 输入前后两张屏                                                                |
| `A4-r{1,2,3}-logcat.txt` / `A4-r{1,2,3}-typed-x-*.png`                           | A4 按键日志与"文字没被吃掉"                                                      |
| `A5-r{1,2,3}-logcat.txt` / `A5-r{1,2,3}-after-{send,keys}-*.png`                 | A5 关键证据（丢 down）                                                           |
| `A6/A7-r{1,2,3}-logcat.txt`、`A8/A8top/A9-r{1,2,3}-logcat.txt` + 同名 png        | A6–A9 日志与截图                                                                 |
| `A10-r{1,2,3}-{anr-events,crash}.txt`、`final-anr-events.txt`、`final-crash.txt` | ANR / 崩溃缓冲区                                                                 |
| `E-round{1,2,3}.txt`                                                             | 每轮 E1–E5 的全流程原始记录                                                      |
| `E1-r*-ime.txt`、`E1-r*-{typed,retap}-*.png`                                     | E1                                                                               |
| `E2-r*-{ime.txt,logcat.txt,anr.txt,bottom.png}`                                  | E2                                                                               |
| `E3-r*-step{1,2,3}-{ime.txt,*.png}`                                              | E3                                                                               |
| `E4-r*-{before-home,home,relaunch}-*.png`、`E4-r*-ime.txt`                       | E4                                                                               |
| `E5-r{1,2,3}-logcat.txt`                                                         | E5 每次注入的原始日志（30 段）                                                   |
| `full-logcat.txt`                                                                | 全程 `adb logcat -v time -s PaseoDual:*` 连续抓取（每次 `logcat -c` 处会有截断） |
| `tools/{d,shot,round,extras}.sh`                                                 | 本轮使用的 adb 包装与流程脚本（只调用 adb，不改项目代码）                        |
