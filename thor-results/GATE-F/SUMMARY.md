# 关口 F：v0.3.1 真机验收（R-01～R-03、R2-03）

分支 `gate-f-device`，基线 `origin/ux-v2`（`21588fbb2`）。卡片：
[`docs/thor/specs/GATE-F-v031.md`](../../../docs/thor/specs/GATE-F-v031.md)。
截图：[`docs/thor/ux-v2/shots-gate-f/`](../../../docs/thor/ux-v2/shots-gate-f/)。

| 项                           | 结论                                                       |
| ---------------------------- | ---------------------------------------------------------- |
| F1 R-01 输入区静止时一行     | **通过**（尾部圆在基线包里缺失，本关口修了，见第 1、7 节） |
| F2 R-02 更多子页不显示输入区 | 通过                                                       |
| F3 R-03 关下屏侧边栏收起     | 通过                                                       |
| F4 R2-03 提交确认            | 通过（首个焦点、←→、A 提交、B 关闭、按钮靠右，五项全过）   |
| F5 冒烟                      | 通过（含问答卡手点 + 手柄一轮、终端直通 `echo thor`）      |

**包**：`build-poc.ps1` 编的 release 包。设备上 `base.apk` = `artifacts/paseo-dogfood-arm64.apk` =
`artifacts/thor-v0.3.1.apk`，三份 sha256 全部是
`c6f9a1fd1a602d612c43727b676589044a93b4ef027b26453897ac6a968fe5e6`（提交 `21588fbb2` +
本次 `11db8257f` 的工作区内容；APK 里内联的诊断 revision 是编译时的 HEAD `21588fbb2`）。
所有结论和截图都来自这个包。

没有重启 daemon、没有改 daemon 配置、没有跑 CLI onboarding、没有动
`artifacts/thor-v0.2.0.apk`（`d927770…`）和 `artifacts/thor-v0.3.0.apk`（`76225c8…`）。

## 0. 检查

- 改动的产品代码只有 2 个文件 + 1 个测试（第 7 节），提交 `11db8257f`，pre-commit 的
  format / lint / typecheck 全绿（15.6 秒）。
- 跑过的测试：`npx vitest run src/composer src/dual-screen/composer --project=unit` → 47 文件 / 357 条全过；
  改动的 `presentation.test.tsx` 单独 4 条；`single-line.test.ts` 6 条。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright 浏览器）、e2e、全量测试。
- 设备：`logcat -b crash -c` 在装最终包之后清过一次（14:0x），之后没有再清，最后统一读（第 6 节）。

## 1. F1 · R-01 输入区静止时收成一行

外框边框色 `#ececf0`，在 `x=600` 一列上逐行量（`thor-results/GATE-E/tools/probe.mjs`）。

| 状态                        | 外框上沿 → 下沿（px） | 高度  | 结论                          | 证据                                       |
| --------------------------- | --------------------- | ----- | ----------------------------- | ------------------------------------------ |
| 静止（输入页，空闲 agent）  | 933 → 1060            | 128px | 56dp 目标 129px，±3px 内 通过 | `01-input-idle-bottom.png`                 |
| 点输入框 / 按 X 后          | 822 → 1060            | 239px | 展开、工具行出现 通过         | `01c-composer-expanded-bottom.png`         |
| 有草稿文字（按 B 收键盘后） | 822 → 1060            | 239px | 保持展开 通过                 | `01d-draft-stays-expanded-bottom.png`      |
| agent 运行中                | 933 → 1060            | 128px | 停止圆在、可点 通过           | `01e-running-stop-bottom.png`              |
| 问答卡在场                  | 932 → 1060            | 129px | 仍是单行 通过                 | `16-conversation-question-card-bottom.png` |

- **尾部圆**：基线包里静止态是空的（代码上 `PrimaryAction` 在「无内容 + 空闲」时解析成 `none`，
  不渲染；工具栏那一行在单行形态里本来就不渲染，所以上游的语音圆也一起没了）。第 7 节的修复把上游
  工具栏尾部那组节点交给单行形态，静止态因此出现 36dp 语音圆，ink 形态与工具栏里一致。
- 展开没有动画（同一帧内切换）；`01c` 里工具行是 `+ / DeepSeek Flash (tk)… Max / 环 / 麦克风 / 语音圆`。
- agent 运行中点单行里的红圆：那一次 agent 在第 17 秒被中断，正文截断在半句。

## 2. F2 · R-02 更多子页不显示输入区

五页（文件、Git、主机、历史、计划）逐个进：dock 整块不渲染，内容铺到屏幕底，
`07e` 回到「更多」根页时普通 dock 回来（822 → 1060）。

- **Git 页操作条贴近屏幕底**：上边线 y=960，操作条高 `THOR_BOTTOM.actionBarHeight` = 44dp = 101.5px，
  下沿 = 1061.5 → 屏幕底 1080 之间是 18px = **8dp**（`THOR_BOTTOM.dockBottomSpacing`）。
  操作条底色和页面同为白色，这条边看不出来，结论来自"上边线 + 常量高度"的算术，不是肉眼。
- **X**：文件页按 X，dock 从底部挂回来，光标在占位文字左侧（截图里能看到插入符），键盘弹起。
- **B**：键盘收起后 dock 消失，文件页留在原地（页面没被重挂载，`ConsoleShell` 不闪）。
- 离开子页恢复：见 `07e`。

## 3. F3 · R-03 关下屏时侧边栏保持收起

`settings put system dual_screen_display_mode 1` → 等 8 秒：上屏没有左侧栏，标签条从最左边开始
（`24-top-single-no-sidebar.png`）。点左上开关手动打开侧栏，等 6 秒再拍，`x=600..740` 这一列
（侧栏右边缘）的深色像素数两次都是 980，侧栏没被重新折叠（`24b`）。改回 `0` → 等 9 秒：
回到双屏布局，侧栏仍不挂载，标签在左（`24c`）。

`24b` 里侧栏会露出真实项目名和一条旧 agent 标题，已涂黑。

## 4. F4 · R2-03 提交确认

先在 `ledger-core` 里造了一处改动（`README.md`，`+2 -0`），Git 页 → 「提交」。

| 验收项                       | 实测                                                             | 结论 | 证据                                 |
| ---------------------------- | ---------------------------------------------------------------- | ---- | ------------------------------------ |
| 两个按钮靠右、「取消」无底色 | `Ⓑ 取消` ghost + `Ⓐ 提交` 绿，都贴在右边                         | 通过 | `08-more-git-commit-sheet-*.png`     |
| 首个焦点是「Ⓐ 提交」         | 打开面板后按 ↓，环紧贴「Ⓐ 提交」（不是面板背后的按钮，也不是 ×） | 通过 | `27e-focus-commit-accept-bottom.png` |
| ← 到「Ⓑ 取消」               | 环移到 ghost「取消」上                                           | 通过 | `27g-focus-commit-cancel-bottom.png` |
| → 回到「Ⓐ 提交」             | 环回到「Ⓐ 提交」                                                 | 通过 | 同 27e                               |
| A 提交                       | `9a219f8 Update files`，面板关闭，顶部「已提交」，改动 +0 -0     | 通过 | `27j-commit-submitted-bottom.png`    |
| B 关闭不提交                 | 再改一处、打开面板按 B：面板关掉，`git log` 仍是 `9a219f8`       | 通过 | 无截图（`git log` 是证据）           |

第一次按 A 失败过一次：`ledger-core` 这个假仓库没有 git 身份，`git commit` 报
`Author identity unknown`。那是造数据的问题，不是 App 的——在假仓库里配了 `Demo Agent
<demo@example.invalid>` 后重试即成功。报错弹窗里带出本机用户名和主机名，没有进截图。

## 5. F5 · 冒烟

| 项                       | 实测                                                                                                                                                                          | 结论 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 冷启动停在「输入」       | `am force-stop` 后冷启动落在「输入」页                                                                                                                                        | 通过 |
| 下屏对话打开和回复       | 对话页发 `Reply with OK only` → agent 回 `OK`；发送瞬间 dock 外框 822 → 1060（展开）                                                                                          | 通过 |
| 问答卡（手点 + 手柄）    | 手点第 2 个选项（实心 + 整行高亮 + 「Ⓐ 提交」可用）→ ↓ 走遍 4 个选项和「其他…」→ ← 到「Ⓑ 关闭」→ → 回「Ⓐ 提交」→ A；agent 日志收到 `1 次`，回「已提问，你的选择是：**1 次**」 | 通过 |
| 「+」开草稿再关掉        | 上屏开出 `新建 Agent @ harbor-web-featur…`（项目 / 分支 / provider / 导入会话），点 × 关掉回到原标签                                                                          | 通过 |
| 终端直通                 | 上屏「+ → Terminal」开出 cmd 标签，下屏键区 + 「输入命令」发 `echo thor`，上屏打印 `thor`                                                                                     | 通过 |
| 关下屏再开               | 见第 3 节；开回来后下屏 dock 933 → 1060，工具行完整                                                                                                                           | 通过 |
| 键盘开关三次输入区回原位 | 三次「点输入框 → B」循环，每次收完键盘外框上沿都是 932/933，一次没漂                                                                                                          | 通过 |
| crash 缓冲区 / ANR       | 见第 6 节                                                                                                                                                                     | 通过 |

问答卡的交互细节（R2-06 的两条，顺带重验）：

- ↓ 从「Ⓐ 提交」往下走：选项 1 → 2 → 3 → 4 → 「其他…」→「Ⓐ 提交」，每一站环都完整、目标整行可见。
- ← 在「Ⓐ 提交」上到「Ⓑ 关闭」，→ 回去（`27g-focus-question-close-bottom.png`、`27i-*`）。
- 环在 1 秒内不操作就会自己消失（不是这次的验收项，但截图时踩到过两次：等 2 秒再截图就是空的了）。
- 第一次触发问答卡时，下屏停在「项目」页，卡没出现（agent 在「等你回答」，但界面没抢过来）；
  打开该 agent 的对话页后再触发才正常。这是"卡只在对话页里画"的既定行为，不是缺陷。

## 6. crash 缓冲区 / ANR

```
$ adb shell logcat -b crash -d | wc -l
0
$ adb shell ls /data/anr
anr_2026-11-09-09-18-27-957
anr_2026-11-09-09-18-33-005
```

`/data/anr` 里只有 2026-11-09 那两份旧文件，本次会话没有新 ANR。

## 7. 顺手修复（R-01 的尾部圆）

**问题**：静止的单行 dock 只有占位文字，尾部空空。卡片 R-01 写的是「占位文字（一行）+ 尾部圆
（发送 / 停止 / 语音，按上游逻辑）」。

**根因**：`composer/input/presentation.tsx` 的单行分支只渲染传进来的 `send`，也就是
`PrimaryAction`；而 `PrimaryAction` 的 kind 由 `resolvePrimaryActionKind` 决定——空输入、agent 空闲
时是 `none`，于是什么都不画。上游的语音圆在工具栏那一行的尾部（`voiceModeContent`），而单行形态
本来就不渲染工具栏，所以它也跟着没了。发送（有文字）和停止（运行中）两种状态本来是好的，
只有"静止"这一种缺。

**改法**（2 个文件 + 1 个测试，都在上游 `composer/input/` 里，带 `// THOR(ux-v2 R-01)`）：

- `input.tsx`：新增 `singleLineTrailing`（`useMemo`）——`primaryActionKind === "none"` 且
  `voiceModeContent != null` 时用它，否则用 `sendButton`；作为新 prop 传给 Presentation。
  `sendButton` 本身已经覆盖"有文字 → 发送"和"运行中 → 停止"。
- `presentation.tsx`：单行分支渲染 `singleLineTrailing ?? send`（默认仍是 `send`，别的调用方不变）。
- `presentation.test.tsx`：两条新用例——单行形态使用 dock 给的尾部节点、完整布局里不渲染它。

**验证**：`01-input-idle-bottom.png`（静止，尾部 36dp 语音圆）、`01c`（展开后工具行里同样的圆）、
`01e`（运行中变成停止圆）、`16`（卡片在场时圆仍在）。改完重编了 release 包，第 1～5 节的所有
截图都来自改后的包。

**偏离**：没有把工具行的其他控件（`+`、模型胶囊、麦克风、上下文环）搬进单行——卡片明确说这些隐藏，
只留尾部一个圆。

## 8. 发现但没修的

1. **按 X 有时只展开、不弹键盘**：冷启动后第一次按 X，dock 展开、工具行出来了，但键盘没弹；
   紧接着按 B 也没有收回（输入框仍是聚焦态）。点一下输入框就恢复正常，之后再复现不了。只遇到一次，
   没有抓到规律，也不在 F1/F2 的验收项里（F2 的子页里 X 每次都弹键盘）。
2. **「项目」页的 agent 行偶发点不开**：同一坐标连点两次都不进对话页，改用「输入」页的同一行就能进。
   遇到两次，中间隔着别的操作，没能定位。
3. **按 B 关掉对话页时下屏闪一帧黑屏 + 底部噪点**，下一次截图就恢复，没有崩溃、crash 缓冲区仍 0 行。
4. **状态/项目页里还有上一轮留下的工作区**（`.thor-tmp/r2-03-fix/data/harbor-web` 等，目录已经不存在），
   在「文件」「Git」页会报 `ENOENT`，在「项目」页显示成只有分支名的空行。这些不是我造的，没有动。
5. **设备中途掉过一次线**：14:03 前后 `adb devices` 空了约 3 分钟，设备自己回来，期间 App 进程存活、
   状态保留（提交面板还开着）。照片里 08/27e 之前那次截图因此作废，重拍了。

## 9. 收尾

- 上屏切回原有工作区（`Thor-paseo · gate-f-device`），下屏停在「输入」页、dock 正常。
- 造的 3 个 agent（`harbor-web demo agent 2`、`harbor-web-feature demo agent`、`ledger-core demo agent`）
  用 `paseo archive` 归档；3 个工作区随之为空。
- 假数据仓库留在 `.thor-tmp/ux-data/`（本关口的测试数据，和上一轮同一批）；临时目录
  `.thor-tmp/gate-f/` 已删；`adb reverse` 已清空。
- 设备设置：`screen_off_timeout` 1800000 → **60000**（原值）、`dual_screen_display_mode` 全程最后回到 **0**
  （原值）、输入法语言 QWERTY → **拼音**（原值）。`wm density` / `wm size` / 旋转都没动过。
- `artifacts/thor-v0.3.1.apk` 与设备 `base.apk`、`artifacts/paseo-dogfood-arm64.apk` sha256 逐字相同
  （`c6f9a1fd…`）。

## 10. 提交

| 提交        | 内容                                                       |
| ----------- | ---------------------------------------------------------- |
| `11db8257f` | R-01 单行输入区的尾部圆（`composer/input/` 2 文件 + 测试） |
| 本文件所在  | 交付说明 + `docs/thor/ux-v2/shots-gate-f/` 截图            |
