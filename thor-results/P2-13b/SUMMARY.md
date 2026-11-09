# P2-13b 按键整合 —— 实现报告

> 分支 `p2-13b-keys-integration`（基线 `origin/thor` @ `440db65cb`），worktree `.thor-tmp/p2-13b`。
> 依据：`docs/thor/specs/P2-13b-keys-integration.md`、`docs/thor/design/P2-UX.md` §4、
> `thor-results/P2-13.md` §5、`thor-results/P2-10/SUMMARY.md`。
> 未编包、未碰设备、未重启 daemon；`node_modules` 是 junction（未入库）。
> **本报告的所有结论都来自单元测试与静态检查，真机项在第 6 节单列。**

## 1. 改动列表

新增（`packages/app/src/dual-screen/keys/`）：

| 文件                                 | 作用                                                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `terminal-pass-through-mode.ts`      | L3 开关的模块级状态（`getEnabled` / `toggle` / `reset`），默认开启；`createTerminalPassThroughMode()` 给测试独立实例 |
| `terminal-pass-through-mode.test.ts` | 4 个用例：默认开启、两次 toggle、reset 回默认、实例互相独立                                                          |

修改：

| 文件                               | 改动                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys/key-table.ts`                | **唯一键位表**新增 `DPAD_UP/DOWN/LEFT/RIGHT`、`BUTTON_THUMBL`(L3)；新增两个 intent `terminal-key`（带 target + 输入键）和 `toggle-terminal-pass-through`；上下文新增 `terminal`（下屏编辑器正在打字的终端，或 null）与 `terminalPassThrough`；优先级改为**审批卡 > 弹层 > 终端直通 > 自由屏**；P2-10 的手柄→终端映射（A=Enter、B=Esc、X=Tab、Y=Ctrl+C、十字键=方向键）搬到这里，用 `switch` 穷举、无类型断言；L1/R1/L2/R2/Select/Start 在终端下仍走自由屏逻辑；L3 在终端下永远是 toggle，没有终端时是 `none`；十字键在非终端上下文仍返回 `null`（交给系统，与 P2-13 一致） |
| `keys/apply-intent.ts`             | 两个新处理函数 `terminalKey(target, input)`、`toggleTerminalPassThrough()` 的一一映射                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `keys/thor-key-host.tsx`           | 仍然是唯一的 `subscribeGamepadKey` 订阅者；新增 `readTerminalTarget()`（可视工作区 + 布局 + 下屏对话页判定，与 `BottomComposerScreen` 同源：对话页优先，所以对话页打开时 B 是"关对话页"而不是给终端发 Esc）；`readContext()` 带上终端与开关；新增 `resetPassThroughWhenTerminalChanges()`：终端身份（`serverId + terminalId` 字符串）变化时 `reset()`，实现"离开终端标签后恢复默认"；`newAgent` 改为调用与 "+" 共用的入口（见下）                                                                                                                                          |
| `composer/terminal-composer.tsx`   | **删掉自己的 `subscribeGamepadKey` 订阅**（一次按键被两边各处理一次的问题在这里消除），保留键栏、粘滞 Ctrl、整行发送；留一行注释说明手柄走 `dual-screen/keys`                                                                                                                                                                                                                                                                                                                                                                                                              |
| `composer/terminal-input-model.ts` | 删掉 `GAMEPAD_TERMINAL_KEYS` / `resolveGamepadTerminalInput`（P2-10 的映射已移入键位表），头注释指向新位置                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `console/open-new-agent-draft.ts`  | 新增 `startNewAgentFromConsole(selection \| null)`：先 `closeConversation()`，有工作区 → `startNewAgentDraft`，没有 → `openNewAgentPicker()`                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `console/console-tabbar.tsx`       | `AddAgentButton` 的 `handlePress` 收敛成一行 `startNewAgentFromConsole(selection)`，与 Start 同一个函数，不再各写一份                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

**规范自检**

- 上游文件只做了薄接入：本卡改动的上游文件只有 `composer/terminal-composer.tsx`（Thor 新文件，非上游）、`console/console-tabbar.tsx`（Thor 文件）、`console/open-new-agent-draft.ts`（Thor 文件）；**没有改任何上游文件**，也没有新增上游对 `@/dual-screen` 的静态 import。
- 带平台后缀的文件没有按基名导入同族文件（`subscribeGamepadKey` 已从 terminal-composer 移除）。
- 开关关闭（单屏）时 `ThorKeyHost` 不存在，行为与上游一致。
- 没有新增 UI 文案；终端直通没有任何可见开关（P2-UX §4 只要求实体键）。

### 1.1 一次按键只有一个处理者（第 1 条要求）

`grep -rn "subscribeGamepadKey" packages/app/src` 现在只有 `dual-screen/keys/thor-key-host.tsx` 一处订阅（`native.ts` / `native.android.ts` 是定义）。

### 1.2 与 P2-10 的一处差异（需要裁决）

P2-10 的终端直通只接受 `window === "bottom"` 的按住；并进键位表后**不再区分上下屏窗口**——P2-13 的整张表本来就不看 `window`（上屏窗口按 L1 也切标签）。含义：上屏窗口聚焦、上屏当前标签是终端时，手柄 A 也会给终端发 Enter。如果要求保留"只有下屏窗口的按键才直通"，需要给 `ThorKeyContext` 加 `window` 并在这个分支里过滤，改动很小，等裁决。

## 2. 测试（逐文件，`packages/app` 下 `npx vitest run --project unit <file>`）

| 测试文件                                                  | 用例 | 结果 | 覆盖与本卡要求的对应关系                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | ---- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/dual-screen/keys/key-table.test.ts`                  | 24   | PASS | 键表完整性（15 个 id，含十字键与 L3）；`BUTTON_THUMBL`→L3、`DPAD_UP`→`dpad-up`、`BUTTON_MODE` 忽略；**终端标签下按 B 只得到 `terminal-key{Escape}`**、A/X/Y/十字键的映射与 P2-10 一致；L1/R1/L2/R2/Select/Start 在终端下仍走导航；L3 两种状态下都是 toggle；关闭直通后 A→`none`、X→聚焦输入、Y→回输入、B→逐级返回、十字键→`null`；审批卡与弹层在终端之上仍优先；B 在 **3×32 种上下文**里都只能落在收层/拒绝/给终端发 Esc 上                                                                   |
| `src/dual-screen/keys/apply-intent.test.ts`               | 17   | PASS | 新增两个 intent 只命中自己的处理函数（含 `terminal-key` 的 target 与输入键透传）                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/dual-screen/keys/terminal-pass-through-mode.test.ts` | 4    | PASS | L3 开关的默认值、toggle、reset、实例隔离                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/dual-screen/keys/thor-key-host.test.tsx`             | 19   | PASS | 订阅/退订；L1/R1、L2/R2、Select；**Start 调用与 "+" 共用的入口（有工作区传 selection、无工作区传 null）**；X/Y；B 的三层；**终端标签下 A/Y 把键发给 `terminalSurfaceInput` 的 `{serverId, terminalId}`**；**终端下按 B 只发 Esc，不收键盘/不关弹层/不关对话页/不切工作区**；终端下 L1 仍切标签；**L3 关闭后 B 恢复逐级返回、再按 L3 恢复直通**；**换到别的标签再回到同一个终端后，L3 的静音被重置（默认直通）**；审批卡在场时终端在下面也只走审批；弹层在场时导航键全哑；UP/重复/未绑定键忽略 |
| `src/dual-screen/composer/terminal-composer.test.tsx`     | 6    | PASS | 键栏、粘滞 Ctrl、整行发送、尺寸不变、pane 卸载后停投；**新增"不订阅手柄"：`subscribeGamepadKey` 调用次数为 0**（旧的那条"forwards the pad"用例删除，行为已移到键位表）                                                                                                                                                                                                                                                                                                                        |
| `src/dual-screen/composer/terminal-input-model.test.ts`   | 5    | PASS | 键栏与粘滞 Ctrl（原手柄映射用例移到 `key-table.test.ts`）                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/dual-screen/console/open-new-agent-draft.test.ts`    | 5    | PASS | 原有草稿 id 分配；**新增共用入口：关掉对话页 + 开草稿并落到"输入"标签；无工作区时不开草稿、打开工作区选择并把对话页关掉**                                                                                                                                                                                                                                                                                                                                                                     |

回归（`--project unit`，均 exit 0）：

- `src/dual-screen/composer`（整目录）：**11 files / 51 tests，退出码 0**（跑 3 次 + 并行 3 进程压测 + 冷依赖缓存各一次，见第 5 节）。
- `src/dual-screen/keys src/dual-screen/console src/dual-screen/composer`：42 files / 351 tests。
- `src/dual-screen`：52 files / 397 tests。
- `src/dual-screen src/composer`：84 files / 662 tests。

**测试表达业务意图的自检（做过三次反向验证，全部恢复原样）**

| 人为破坏                                                       | 失败用例                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 去掉"终端变化时 reset L3 开关"的 effect                        | `starts the next terminal from the default even after L3 muted this one` |
| 去掉 `resolveThorKeyIntent` 里的终端分支（直通失去优先级）     | 6 个（键位表 3 个 + key-host 3 个）                                      |
| 给 `terminal-composer.tsx` 加回一个 `subscribeGamepadKey` 订阅 | `leaves the pad to the one key host, so a press never lands twice`       |

## 3. typecheck / lint / format

| 检查          | 命令                                  | 结果                                     |
| ------------- | ------------------------------------- | ---------------------------------------- |
| typecheck     | `npx tsgo --noEmit`（`packages/app`） | exit 0，无输出                           |
| lint          | `npx oxlint <本次改动的 15 个文件>`   | 0 warnings / 0 errors                    |
| format        | `npx oxfmt --check <同上>`            | All matched files use the correct format |
| 空白/冲突标记 | `git diff --check`                    | 无输出                                   |

## 4. 需要真机确认的点（本卡未验证）

1. 实体手柄的 L3（`KEYCODE_BUTTON_THUMBL`）是否真的到 JS：`GamepadKeys.isGamepadKey` 走的是 `KeyEvent.isGamepadButton` 白名单，P1.6 只用 `adb shell input` 验过（P2-13 第 6 节同款遗留）。
2. 终端标签下按 B 只发 Esc 时软键盘不收起（jsdom 无法验证）；同时确认 `Esc` 在应用光标键/kitty/win32 模式下编码正确（沿用 P2-10 的编码器，本卡未改）。
3. L3 关闭直通后，十字键交回系统导航，下屏的焦点是否真的能移动（原生 `GamepadKeys` 只在手柄来源上认领十字键）。
4. 1.2 的窗口取舍：上屏窗口聚焦时按 A 也会给终端发 Enter，是否符合手感。
5. 审批卡在场且上屏停在终端时，A/B 只作用于审批卡，Esc 不会漏到终端。
6. Start：下屏对话页打开时先关页再开草稿；上屏没有工作区时打开工作区选择（选择器本身仍走 P2-08 的流程）。
7. 终端直通与物理键盘混用：物理字符键仍进下屏输入框（P2-10 的路径未改），手柄键走键位表，二者是否互相干扰。

## 5. 第 3 条（`approval-assembly.test.tsx` 的未处理错误）：**未复现，未改代码**

卡上说跑 `src/dual-screen/composer` 会有一个 `ReferenceError: requestAnimationFrame is not defined`（`src/utils/web-focus.ts`），用例全过但 vitest 退出码 1。在基线和本次改动后都没能复现，证据如下（全部在本 worktree 内、`packages/app` 下）：

| 尝试                                                                                                                                          | 结果                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 基线（未改动）`npx vitest run --project unit src/dual-screen/composer` ×3                                                                     | 3/3 exit 0，输出里没有该错误                                       |
| 基线 `approval-assembly.test.tsx` 单独跑 ×6                                                                                                   | 6/6 exit 0                                                         |
| 基线 `--maxWorkers=8`、以及 3 个进程并行压测                                                                                                  | 全部 exit 0                                                        |
| 冷依赖缓存（临时 config，`cacheDir` 指到新目录）跑整个目录                                                                                    | exit 0                                                             |
| **临时给 `src/utils/web-focus.ts` 加日志**（`focusWithRetries` 每次进入/tick/取消/超时），跑整个 `src/dual-screen/composer` 与 `src/composer` | **两处都是 0 次调用**——这个目录里的用例根本不会走到 `web-focus.ts` |
| **临时给 `vitest.setup.ts` 加计数器**（结束时报告仍在等待的 `setTimeout`/`requestAnimationFrame` 句柄），跑整个目录                           | 每个文件结束时待处理句柄都是 0                                     |

两次临时插桩都已 `git checkout` 还原，工作区里没有残留（`git status` 只有本卡的 15 个文件）。

结论与请求：按现有证据，这个目录的用例不残留定时器、也不触发 `focusWithRetries`，所以我没有按卡去"清理某个测试的定时器"——那样只能写出没有依据的改动。我**没有改 `web-focus.ts` 的运行时行为**，也没有往测试里加猜测性的清理。如果这条在别的机器/CI 上再现，请给出完整的 stderr（哪个测试文件、错误前后几行），我按那份输出定位；目前它不构成本目录退出码非 0 的风险（第 2 节已连续多次验证 exit 0）。
