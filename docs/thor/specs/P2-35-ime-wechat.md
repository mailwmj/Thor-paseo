# P2-35 微信输入法在下屏的适配（调研 + 方案定稿）

> 交办对象：**Sol 6.1 xhigh**（`codex/gpt-6.1-sol` + `xhigh`，`full-access`）
> 交办日期：2026-11-13　｜　交办人：总设计师
> 任务性质：**调研 + 方案定稿**。本轮**不写产品代码**，产出证据、机制结论和候选方案，由总设计师裁决后再开实现卡。
> 现状数据来源：2026-11-13 在真机（Thor）上用 adb 做的实测，原始截图在 `thor-results/ime/`。

---

## 【角色】

你是这个双屏项目的原生/输入法方向的调研员。你要回答的不是"能不能改代码"，而是"**微信输入法在下屏的布局和 insets 到底由谁决定、我们有多少可控手段**"，并把结论写成可裁决的方案对比。

## 【隐私和边界】

- 只在仓库目录内工作；不扫描仓库以外的目录。
- 不使用桌面或屏幕操控类工具。
- 回复和文件里不写：IP、网络配置、用户名、仓库以外的绝对路径、环境变量的值、设备序列号、adb 地址。提到路径只写仓库内的相对路径。
- 缺工具或缺信息就问用户，不要自己去硬盘上找。
- 改任何设备设置（`settings put`、`wm`、`ime set`、`appops` 等）前**先记录原值**，收尾必须恢复并**再次读取验证已恢复**。恢复不出来就停下来报告。

## 【背景】

### 必读文件

| 文件                                                                                                     | 读它的原因                                                                         |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `docs/thor/PLAN.md`                                                                                      | 设计原则 3「在下屏输入」、T0 真机事实、决策记录里关于 IME 的条目                   |
| `docs/thor/device-tests/T0-baseline.md` 的 E 节                                                          | 之前对 IME 的基线测法                                                              |
| `docs/thor/notes/secondary-surface.md` 第 7.3 节                                                         | 焦点 / NOT_FOCUSABLE / IME 的早期分析（部分结论已被 P1.5 推翻，注意看 PLAN）       |
| `docs/thor/BUILD.md`                                                                                     | 编译和装机的脚本（本轮不需要编译，但真机验证可能要重装现有 APK）                   |
| `docs/thor/agents/lesson.md`                                                                             | 派活经验：`screencap -d 4` 会出 0 字节、厂商设置项踩坑、失败证据要留在 `attempts/` |
| `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/BottomScreenHost.kt` | 下屏 IME 相关代码全在这里                                                          |
| `packages/app/src/dual-screen/dual-screen-store.ts`                                                      | JS 侧消费 IME inset 的地方                                                         |

### 分支和工作区

- 2026-11-14 起仓库只有 **`main` 一条主线**（`thor` 已合并进 `main` 并删除）。开工从 `origin/main` 切 `p2-35-ime`，开工前 `git pull`；`main` 里已经同时有全部代码和文档，不用再合别的分支拿资料。
- 工作树：本卡在 `.thor-tmp/` 下的独立工作树里做（分支 `p2-35-ime`），不碰主工作区；主工作区里其他卡未提交的改动一律不要动、不要 stash、不要提交。
- 只提交你自己新建的文档/脚本/证据；`git add` 逐个文件写，不用 `git add -A`。

### 已经定下的决策（不要推翻）

1. 下屏输入区用 Paseo 原版 composer（P2-06 已完成），输入框在**下屏**，键盘跟输入框所在的屏弹出。
2. 下屏 Presentation 从创建起就可获得焦点（方案 A），`softInputMode=adjust=nothing`（窗口属性里是 `sim={adjust=nothing forwardNavigation}`，`ty=PRESENTATION`）。
3. 下屏窗口的 IME inset 由 `BottomScreenHost.publishImeInsets()` 通过一个 0 尺寸探针 View 测出来再发给 JS，JS 用 `useBottomImeInset()` 消费。
4. 下屏禁用全屏输入模式：`EditorInfo.IME_FLAG_NO_EXTRACT_UI`（`BottomScreenHost.kt` 的 331–337 行），因为 Gboard 忽略 `disableFullscreenUI`。

### 用户新加的硬约束（2026-11-13）

**必须继续用微信输入法做默认输入法，因为要用它的语音识别（键盘工具栏的「语音输入」）。**"换成 Gboard"不是可接受方案——Gboard 只作为对照基线。任何方案都要回答一句：**它会不会影响微信输入法的语音输入能不能用**。

---

## 【现状事实】（本次实测，全部有证据）

### 设备与显示器

- Thor，Android 13。上屏 displayId 0，1920×1080，369dpi（832×468dp）。下屏 displayId 4（`Screen-2`，带 `FLAG_PRESENTATION`），1240×1080，369dpi（**538×468dp**）。
- 下屏的 Screencap 必须用**物理 display id**（`dumpsys SurfaceFlinger --display-id` 拿），`screencap -d 4` 会输出 0 字节。
- 默认输入法 `com.tencent.wetype/.plugin.hld.WxHldService`（微信输入法 4.0.1，targetSdk 36，RN + Kotlin，**非 debuggable**，`run-as` 用不了）。Gboard 也在设备上。

### 微信输入法的两种形态（同一块下屏、同一个输入框）

|              | 悬浮模式                                                                                                                      | 停靠模式                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 窗口结构     | 主窗口 `ty=INPUT_METHOD` fillxfill **＋子窗口** `PopupWindow`（`ty=APPLICATION_ATTACHED_DIALOG`，911×757，`gr=BOTTOM START`） | 只有一个 `InputMethod` 窗口          |
| 窗口 attrs   | `(0,0)(fillxfill) gr=BOTTOM`                                                                                                  | 同左                                 |
| `mImeHeight` | **112**                                                                                                                       | **667**                              |
| IME insets   | `ITYPE_IME frame=[0,968][1240,1080]`                                                                                          | `ITYPE_IME frame=[0,413][1240,1080]` |
| 观感         | 手机布局的圆角卡片，可拖动、可收起，视觉正常但**盖住 composer**                                                               | 整宽，但走「左右分体」布局，见下     |

- 上屏（display 0）用同一个输入法也是悬浮卡，卡片尺寸**一模一样 911×757**（位置不同）。→ **悬浮是 IME 自己的模式，跟副屏无关。**
- Gboard 在下屏停靠的对照数据：`mImeHeight=603`，`ITYPE_IME frame=[0,477][1240,1080]`，单窗口、整宽贴底。证据 `thor-results/ime/d4_gboard2.png`。

### 停靠模式下的真实观感问题（本卡要解决的第 1 号问题）

微信输入法把 538dp 宽的屏幕当成宽屏平板，启用**左右分体**布局，而且分栏算法有 bug：每行按"前 5 键 + 后 5 键"切，非 10 键的行会重复中间键。

```
Q W E R T | Y U I O P     ✅ 10 键，切对了
A S D F G | G H J K L     ❌ 9 键 → 中间的 G 渲染两次
⇧ Z X C V | V B N M ⌫     ❌ 7 键 → V 渲染两次
```

证据 `thor-results/ime/look_d4.png`。在系统设置的输入框里停靠时更糟：左半边变成一整块白色空网格（`thor-results/ime/kb_step4.png`）。

### 已经试过、确认没用的手段

- 键盘工具栏左上角 **P 图标 → 面板**：第 2 页「键盘调节」、第 3 页「单手模式」都是**置灰不可点**（点了 `mImeHeight` 不变）。第 2 页的「悬浮键盘」（绿色高亮）是悬浮/停靠的开关，证据 `thor-results/ime/kb_step3.png`。
- 键盘工具栏的**斜向双箭头图标**也是悬浮/停靠切换（停靠时在 (691,483)，悬浮卡里在 (775,403)）。
- 微信输入法 App 首页往下滚 → 设置 →「布局和显示」：只有候选字大小、全键盘/九宫格数字、上滑输入数字符号、表情键、九宫格侧边栏（`thor-results/ime/wset_layout.png`、`wset_layout2.png`）。**没有**分体/宽度/左右分栏开关。
- APK 字符串（`aapt2 dump strings`）：没有「分离 / 分屏 / 分体键盘 / 键盘宽度」这类项。有 `键盘布局`、`键盘高度调节` 两条字符串，但对应的是上面那些选项。
- 系统没有 help：`settings list system|secure` 里和键盘相关的只有 `ime_fixed=0`、`screen_focus_lock=0`、`default_input_method`、`enabled_input_methods`；厂商键是屏幕亮度/音量那几项。T0 已证 `ime_fixed=1` 是把键盘钉到**上屏**，对我们没用。

### 已知的一个不稳定现象（要在调研里复现/排除）

把「悬浮键盘」关掉（切到停靠）后，切换瞬间 logcat 里微信输入法抛过异常：

```
W System.err: at com.tencent.wetype.plugin.hld.model.N$U.invokeSuspend(ImeKeyboardSwitch.kt:133)
```

之后观察到：在系统设置的搜索框里停靠状态能保持（隐藏再弹出仍是 667），但回到 Paseo 下屏的 composer 又变回悬浮卡。**"这个开关是全局持久、还是按 App/会话记忆"没有定论**，需要复现确认——这直接决定"用户手点一次能不能一劳永逸"。

---

## 【目标】

一句话：**给出「微信输入法 + 下屏」的可落地最优解，并说明它能达到什么程度、代价是什么；如果做不到「整宽贴底 + insets 正确 + 语音可用」三者兼得，就明确写出三者之间的取舍和每个取舍的具体代价。**

## 【范围】

**要做**

- 查清微信输入法在宽屏上"分体 vs 单体"的判定依据，以及我们有哪些可控手段能改变它。
- 查清用户提到的社区做法：**有人用 Shizuku 解决了微信输入法在下屏的输入问题**（机制未知）。定性它到底动了什么。
- 给出 2–3 个候选方案（含 App 侧兜底方案），每个都要有：可行性证据、代价、对语音输入的影响、可逆性。

**不做**

- 不改 Paseo 的产品代码（这轮只调研 + 定方案）；不动上游文件；不写实现。
- 不 root、不刷机、不改输入法 APK、不反编译后重打包。
- 不做需要重启设备才能验证的持久改动（除非先在报告里向我申请）。
- 不替换默认输入法作为"解决方案"（只作对照）。
- 不写死 `displayId=4`。

---

## 【必须先答清的机制性问题】

按顺序答，每答一条就留证据。前一条没结论时不要跳到方案设计。

1. **判定依据**：微信输入法凭什么认为这块屏要分体？是 `Configuration.screenWidthDp` / `screenLayout` / `smallestScreenWidthDp`，还是 IME 自己窗口的宽度、物理尺寸、`uiMode`？
2. **可控性**：把下面这些变量单独改一个，布局会不会从"分体"变"单体"？哪些变量改了不会连带毁掉 Paseo 下屏的 UI？
   - `wm density -d 4 <v>`（改 dp 宽度）
   - `wm size -d 4 <WxH>`（改像素宽度；注意可能有黑边/letterbox）
   - 上下屏的分辨率/方向组合
3. **insets 语义**：为什么悬浮卡的 `mImeHeight` 是 112？这个 112 是 IME 自报的"工具栏高度"，还是系统给浮层算的 hint？能不能从 IME 侧拿到真实卡片的可见高度？（App 侧目前只能拿到 112，导致 composer 被遮。）
4. **Shizuku 线索定性**：社区那个做法属于下面哪一类？逐条去验，别猜。
   - A：用 shell 权限改显示参数（`wm size/density`），让 IME 走手机布局。
   - B：改 Thor 固件的系统设置项（`ime_fixed`、`screen_focus_lock`、`dual_screen_display_mode`、或其他厂商键）。
   - C：用 shell 权限操作输入法本身（`ime set` / `cmd input_method ime ...` / 杀 IME 进程 / 重启 input 服务）来规避分体布局。
   - D：Shizuku 只是用来给某个 App 授 `WRITE_SECURE_SETTINGS` 等权限，真正生效的还是某个设置项。
5. **切换的持久性**：悬浮↔停靠这个状态存在哪（全局 / 按 App / 按会话）？那个 `ImeKeyboardSwitch.kt:133` 的异常是不是"切了又被改回去"的原因？

**方法论要求**：Shizuku 等价于"把 `adb shell` 能做的事搬进设备里跑"。所以**所有假设先用 `adb shell` 验**，验出机制之后再评估"要不要在 App 里接 Shizuku"。不要为了验证先去搭 Shizuku 环境。

---

## 【步骤】

1. **复现基线（脚本化，别手抄）**
   - 写一个 `thor-results/P2-35-ime/repro.ps1`（或 `.sh`），一条命令采一组：`dumpsys window windows`（IME 窗口段）、`dumpsys window displays`（两块屏的 `mImeHeight` / `ITYPE_IME frame`）、`dumpsys input_method`（`mCurMethodId`、`mCurTokenDisplayId`、`mCurFocusedWindow`、`mShowRequested`）、`logcat -d | grep -E "PaseoDual|wetype"`、两张屏的 screencap（用物理 display id）。
   - 采 4 组：微信悬浮、微信停靠、Gboard 停靠、键盘隐藏。和 `thor-results/ime/` 里已有的数据对齐，确认是可复现的而不是当时的偶发。
2. **判定依据实验（正交，一组只改一个变量）**
   - `wm size -d 4` / `wm density -d 4` 各做 2–3 档，每档：拉起下屏键盘 → 采一组基线数据 + 截图 → 记录是否分体。
   - 每组前后都 `wm size -d 4 reset` / `wm density -d 4 reset`，并把 reset 后的读数写进报告。
   - 顺带记录：改密度后 Paseo 下屏 UI 变成什么样（这是方案代价的证据）。
3. **IME 侧日志证据**
   - `logcat -b all` 过滤 `wetype`，在切换悬浮/停靠、以及在不同宽度下弹键盘时各抓一次，找它判定分体/悬浮的日志和那个异常的完整堆栈。
4. **Thor 固件设置项排查**
   - 把 `settings list system/secure/global` 里疑似键（含 AYN/ODM 包 `com.odin.settings`、`com.odin.gameassistant` 里能查到的）列成表：key / 当前值 / 含义（能证实的才写）/ 改了之后的 IME 行为。
   - 逐项改、测、恢复。**每一项都要有"改前值 / 改后行为 / 已恢复并验证"三列。**
5. **Shizuku 线索定性**
   - 先在设备外找线索：`dumpsys package` 里是否装了 Shizuku 及版本；设备上有没有装过相关折腾 App（只看包名列表里和 shizuku/双屏相关的，不做全盘扫描）。
   - 然后按上面第 4 节的 A/B/C/D 逐条用 `adb shell` 试，写到"哪一条被证实/被排除 + 证据"。
   - 如果用户能提供那个社区做法的名字或截图，直接用；拿不到就明写"不能证实"，不要编。
6. **App 侧兜底方案的评估（不写代码，只做方案）**
   如果结论是"IME 布局不可控"，就针对下面每个方向写出：改哪、怎么改、代价、对语音输入的影响、能不能只在 Thor 双屏时生效。
   - a) composer 底部安全区 = `max(ime inset, 键盘可视高度估算)`，估算用下屏高度的一个比例而不是写死像素。
   - b) 键盘打开时 composer 贴顶（聊天 App 那种），彻底不依赖 inset 是否准确。
   - c) 允许全屏输入模式（去掉 `IME_FLAG_NO_EXTRACT_UI`），看微信输入法的全屏编辑面板在这块屏上是不是比分体键盘好——**这条要实测**，有截图才算。
7. **写结论**

---

## 【自查】

每完成一步就跑：

```bash
# 只改了文档/脚本时
npm run format:files -- <改过的文件>
LEFTHOOK=0 git commit -m "P2-35 调研：<这一步>"

# 证据目录结构
thor-results/P2-35-ime/
  SUMMARY.md
  repro.ps1
  baseline/{wechat-float,wechat-docked,gboard-docked,hidden}/
  wm-experiments/{size,density}/...
  settings/{before.json,after.json,table.md}
  attempts/            # 失败的尝试放这里，不要删
```

- 只提交你新建的文件；`git status` 里 P2-33 的那些改动一律不要动。
- 收尾必须给出"设备设置已恢复"的**读数证据**（`wm size -d 4`、`wm density -d 4`、`settings get` 的当前值）。

## 【验收】

| #   | 检查项                                                                                                 | 证据要求                                                 |
| --- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| V1  | 4 组基线数据可复现，且和 `thor-results/ime/` 的旧数据对得上（有差异要写清差异）                        | `baseline/*` 的 dumpsys 片段 + 截图 + 一张对比表         |
| V2  | 判定依据有结论：写出微信输入法依据哪个量决定分体，以及对应的日志/实验证据                              | 每个变量一组"改前/改后"截图 + 窗口数据；结论要有反例说明 |
| V3  | 每档 `wm` 实验都记录了原值、执行命令、观察结果，并且已 `reset` 并验证                                  | `wm-experiments/` + reset 后的读数                       |
| V4  | Thor 固件设置项调查表（含"无法证实"的项明确标注）                                                      | `settings/table.md`                                      |
| V5  | Shizuku 线索定性：A/B/C/D 哪条被证实、哪条被排除，证据是什么；拿不到就写"不能证实"+"需要什么才能证实"  | 命令行/日志/截图                                         |
| V6  | 候选方案对比表：至少 2 个方案，每个写可行证据、代价、对语音输入的影响、可逆性、是否需要 App 接 Shizuku | `SUMMARY.md` 的表格                                      |
| V7  | 一句话结论：下屏能否做到"整宽贴底 + insets 正确 + 语音可用"；不能的话最优折中是什么                    | `SUMMARY.md` 开头                                        |
| V8  | 设备已恢复原状                                                                                         | 恢复后的 `wm size/density`、`settings` 读数 + 两块屏截图 |

## 【停止条件】

- 同一个问题用 **3 种不同的**思路都解决不了就停下报告：现象、原始错误输出、试过的做法和各自结果、你的判断。
- 不准为了让结果"通过"去改验收标准、跳过检查、删失败证据。
- 不准为了验证去 root、刷机、改 IME APK。
- 每一轮结束都要说明：完成了什么、没完成什么、为什么。不准悄无声息地结束。

## 【交付】

- 分支 `p2-35-ime`，小步提交（每步一个提交，信息前缀 `P2-35 调研：`）。
- 报告 `thor-results/P2-35-ime/SUMMARY.md`，结构：
  1. **一句话结论**（V7）
  2. 现状复现表（V1）
  3. 判定依据与可控变量（V2、V3）
  4. 厂商设置与 Shizuku 线索定性（V4、V5）
  5. 方案对比表（V6）
  6. 设备恢复证据（V8）
  7. 未解问题 + 需要总设计师裁决的点
- 最后一条回复里写：分支、提交号、V1–V8 的勾选状态、不可逆或未恢复的操作（应为空）、下一步建议。
