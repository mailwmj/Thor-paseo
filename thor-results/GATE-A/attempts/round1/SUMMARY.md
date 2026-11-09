# 关口 A 真机验收（独立验收，只看证据）

- 分支：`gate-a`（从 `origin/thor` 的 `8950c34d8` 新开，带上未提交的 `thor-results/pairing/`）
- 被测代码：`8950c34d8`（含 P2-04/05/06/07/12/20）
- 设备：Thor，Android 13；上屏 display 0 `1920x1080@369dpi`，下屏 display 4（`Screen-2`）`1240x1080@369dpi`
- 结论：**不通过。** 双屏包（`EXPO_PUBLIC_THOR_DUAL=1`）冷启动即崩溃，只有 RootErrorBoundary 错误页，
  A2–A10、A13 无法执行；对照包（开关关闭）能正常启动。根因已定位到编译后的模块图，见文末。

## 两个 APK

| 开关                      | 仓库内路径（未提交，`artifacts/` 被忽略） | sha256                                                             | 构建                                    |
| ------------------------- | ----------------------------------------- | ------------------------------------------------------------------ | --------------------------------------- |
| `EXPO_PUBLIC_THOR_DUAL=1` | `artifacts/GATE-A-dual-8950c34d8.apk`     | `2d448c3a280d2286981ae684a0ed379a8d173be6d2efd8111b610d7c9fe259f3` | `build-poc.ps1`，550.8s（Gradle 8m15s） |
| 开关未设（对照）          | `artifacts/GATE-A-nodual-8950c34d8.apk`   | `8f12cd923faeebb07f6c9a9a902e1d92a97496e52b4c8f25fd06c39ccd2d5cd0` | `build-poc.ps1 -NoDual`，331.2s         |

两个包装到 Thor 后都把 `/data/app` 里的 `base.apk` 拉回来核对了 sha256，与上表一致。
切换开关都由脚本清 Metro 缓存（`-NoDual` 另外删掉上一次的 JS 产物）；两次编译都没有改动被跟踪的文件。
细节：`evidence/build-info.txt`。

## 结果总览

| #   | 结果   | 说明                                                                            |
| --- | ------ | ------------------------------------------------------------------------------- |
| A1  | 不通过 | 冷启动崩溃，进不到双屏界面                                                      |
| A2  | 不确定 | 未执行：A1 崩，进不去界面                                                       |
| A3  | 不确定 | 未执行：同上（另外可见数据只有 1 个项目，见"测试数据"）                         |
| A4  | 不确定 | 未执行：同上                                                                    |
| A5  | 不确定 | 未执行：同上                                                                    |
| A6  | 不确定 | 未执行：同上                                                                    |
| A7  | 不确定 | 未执行：同上                                                                    |
| A8  | 不确定 | 未执行：同上                                                                    |
| A9  | 不确定 | 未执行：同上；双屏包关掉下屏后仍崩（见 `attempts/A1b-dual-panel-off.md`）       |
| A10 | 不确定 | 未执行：同上                                                                    |
| A11 | 通过   | 对照包正常启动，无下屏窗口、无 `PaseoDual` 日志（只验证到启动/侧边栏/主机切换） |
| A12 | 不通过 | 全程 6 条 `data_app_crash`，4 次 FATAL EXCEPTION                                |
| A13 | 不确定 | 未执行：A1 崩，三个边界都进不到                                                 |

## A1 看进度：不通过

通过标准：冷启动进入双屏；上屏只有标签栏和内容；下屏 5 个标签、默认首页。

实际：冷启动后 JS 立即抛异常，RootErrorBoundary 显示"Paseo 遇到了问题"，随后进程被
`Force finishing`，系统弹"Paseo Debug 屡次停止运行"。两屏都进不到 Paseo 界面
（下屏始终是厂商的 SecondaryDisplayLauncher）。

- 崩溃信息：`TypeError: Cannot read property 'surfaceVisible' of undefined`
- 抛出位置：`useDualActive` → `computeDualActive(state.dual)`，`state.dual` 是 `undefined`
- 复现步骤（4 次全部复现，其中 1 次在下屏关闭状态下）：
  1. `adb install -r artifacts/GATE-A-dual-8950c34d8.apk`
  2. `adb shell am force-stop sh.paseo.debug`
  3. `adb shell input keyevent KEYCODE_WAKEUP`
  4. `adb shell am start -n sh.paseo.debug/.MainActivity`
- 证据：
  - `evidence/A1-coldstart-crash-logcat.txt`（JS 栈 + 4 次 FATAL EXCEPTION 头部）
  - `evidence/A1-dual-error-screen-top.png`、`evidence/A1-dual-error-screen-bottom.png`（两屏截图）
  - `evidence/A1-dual-store-module-graph.txt`（根因证据）
  - `attempts/A1-coldstart-0917-logcat.txt`、`attempts/A1b-dual-panel-off-0919-logcat.txt`（原始日志切片）

## A2–A10、A13：不确定（未执行）

这 9 项全部要求在双屏界面里操作（提醒条、工作区标签、下屏输入框、预览、弹层、停止、审批、
单屏回退、合盖/后台、开盖瞬间）。双屏包只能停在错误页，这些界面一个都没出现，所以没有证据可判定
通过与不通过。没有为了"过得去"去改标准，也没有改代码绕过崩溃。

按要求本该把合盖/开盖、HOME、点屏幕的物理操作合并成一张清单交给用户，但双屏包进不到界面，
这些操作没有对象可测，所以没有发出清单，避免让用户做无效操作。

## A11 开关关闭：通过

对照包（`EXPO_PUBLIC_THOR_DUAL` 未设）装到 Thor 后：

- 正常启动，显示上游单屏界面：侧边栏（新建工作区/历史/搜索/计划/SSH 浏览器）、Workspaces 列表、
  空态卡片；点左下角主机按钮弹出主机列表（`srv_…` + Add host），点空白关闭——都是上游行为。
- `logcat` 该次启动的 709 行切片里 `PaseoDual` 命中 **0** 条。
- `dumpsys window displays`：display 4 的 `mCurrentFocus` 是厂商
  `SecondaryDisplayLauncher`，display 4 上没有任何 `sh.paseo.debug` 窗口。
- 证据：`evidence/A11-nodual-top.png`、`evidence/A11-nodual-sidebar-top.png`、
  `evidence/A11-nodual-host-switcher-top.png`、`evidence/A11-nodual-bottom-screen.png`、
  `evidence/A11-nodual-logcat-full-slice.txt`、`evidence/A11-nodual-dumpsys-window-displays.txt`

范围说明：只验证到"启动 + 侧边栏 + 主机切换 + 无下屏窗口 + 无 PaseoDual 日志"，没有拿对照包和上游版本
逐项回归对比其它功能。

## A12 稳定性：不通过

- `dumpsys dropbox --print` 里 2026-11-09 09:12–09:18 共有 6 条 `data_app_crash`（进程
  `sh.paseo.debug`），没有新的 `data_app_anr`。
- logcat crash 缓冲区有 4 条 `FATAL EXCEPTION: mqt_v_native`（PID 21891 / 22067 / 22476 / 22912），
  全部是同一个 `JavascriptException: TypeError: Cannot read property 'surfaceVisible' of undefined`。
- 证据：`evidence/A12-dropbox-crash-entries.txt`、`evidence/A12-crash-buffer.txt`

## 根因（已用构建产物证实，不是推断）

`packages/app/src/dual-screen/native.android.ts` 里写着
`import { IDLE_DUAL_STATE, ZERO_IME_INSET, ... } from "./native"`。Metro 的 Android 平台解析把
`./native` 解析成 `native.android.ts` **自己**，于是 `IDLE_DUAL_STATE` 在 Android 包里根本不存在。

用 `npx.cmd expo export --platform android --dev` 重新导出（与 Gradle 缓存无关）后的模块注册尾部：

```text
id=4576 deps=[953,4577,4578] path=src/dual-top-clean.ts
id=4578 deps=[953,4336,4579] path=src/dual-screen/dual-screen-store.ts
id=4579 deps=[4,4579]        path=src/dual-screen/native.android.ts
```

4579 依赖自己；整个 bundle 里没有 `src/dual-screen/native.ts`。所以
`dual-screen-store` 初始化时 `dual: IDLE_DUAL_STATE` 是 `undefined`，第一次
`useDualActive()` 读 `state.dual.surfaceVisible` 就抛异常。TypeScript 和 vitest 把 `./native`
解析成 `native.ts`，因此类型检查和单元测试都看不到这个问题。详见
`evidence/A1-dual-store-module-graph.txt`。

按验收规则只记录，没有改代码。

## 测试数据

这次能看到的 daemon 数据：1 个项目（`peach`）+ 2 个 agent，不满足验收卡"至少 2 个项目、各 2 个以上
agent，且能制造运行中/等待审批/失败/刚完成"。因为双屏包进不到界面，A2/A3 本来也无法执行，
所以没有为补数据再打扰用户；数据补齐后需要连同崩溃一起重测。

## 设备状态和边界

- `settings get system dual_screen_display_mode` 原值 `0`；测 A1b 时改成 `1`，测完已改回 `0`（已核对）。
- 结束时设备上装的是双屏包（sha256 与上表一致）；对照包是中途装过、后来换回来的。
- 没有改任何代码，没有改验收标准；只在仓库目录内操作，没有使用桌面/屏幕操控工具。
- 采集：整个过程有一份持续的 `adb logcat -b main,system,crash -v threadtime` 原始日志，抽取后的切片在
  `evidence/` 和 `attempts/`；原始大文件与 APK 在 `artifacts/`、`thor-results/GATE-A/build/`
  （两处都被 `.gitignore` 忽略：`/artifacts` 和 `build/`，所以没有提交）。
