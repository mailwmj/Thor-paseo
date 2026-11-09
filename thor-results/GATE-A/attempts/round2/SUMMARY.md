# 关口 A 真机验收（第二轮：修完启动崩溃后）

- 结果分支：`gate-a`（第一轮结果在 `attempts/round1/`）
- 修复分支：`gate-a-hotfix`，提交 `c2809fd6e`、`c4b0c9344`，合并 `origin/thor` 后的 `a3876ef4f`
- 被测 APK 的提交：`a3876ef4f`（= hotfix + `origin/thor` 的 `1854a73a7`，含审批接管修复）
- 设备：Thor，Android 13；上屏 display 0，下屏 display 4（`Screen-2`）
- 结论：**仍不通过。** 启动崩溃已修复，A1/A2/A3/A7/A10/A11/A12 通过；A4、A6、A9 不通过；
  A5、A8、A13 因"上屏不接收 adb 注入点击"和"没有能弹工具审批的 provider"没能完整执行。

## 修复与两个提交

1. `c2809fd6e`：把 `IDLE_DUAL_STATE`/`ZERO_IME_INSET` 和共享类型移到不带平台后缀、也不叫
   `native` 的 `packages/app/src/dual-screen/native-contract.ts`；`native.ts` 与 `native.android.ts`
   都从它导入，`native.ts` 再 re-export。
2. `c4b0c9344`：**只改导入不够**。`dual-screen-store.ts` 是从 `./native` 取常量的，Android 上解析到
   `native.android.ts`，而它当时只导入、不导出，仓库仍然读到 `undefined`，第一版热修编出来的包照样
   冷启动崩溃（APK `9b46a9c7…`，设备实测）。补上 `export * from "./native-contract"` 后才真正修好。
   guard 测试也扩到检查两个平台文件都 re-export。

## 第 2 项：为什么会走到 fallback

在修复前的包上，JS **根本没走到 `getDualSnapshot()`**：崩溃前的每次冷启动日志里都没有
`PaseoDual: state snapshot` 这一行（该行在 `connectDualScreenState()` 里打印），说明崩溃发生在
`dual-screen-store` 模块求值时（`dual: IDLE_DUAL_STATE` 本身就是 `undefined`），不是 fallback 分支。

修好以后冷启动实测 `getState()` 的原始返回（临时日志，未提交）：

```text
PaseoDual: getState raw {"sequence":4,"reason":"ime","dual":{...},"metrics":{...},"ime":{...}}
```

原生在 `enable()` 后就会发布带 `dual` 的完整快照。而 Kotlin 侧 `publishedSnapshot` 初始值是
`emptyMap()`（`PaseoDualDisplayModule.kt:53`），也就是**第一次 publish 之前** `getState()` 确实没有
`dual`；那是 fallback 要兜的正常情况，不是原生 bug。

## 数据怎么造的（已全部清理）

- 夹具项目：仓库内 `artifacts/gate-a-fixture/`（临时 git 仓库，未提交），注册为工作区
  `gate-a-fixture`（`wks_7978509f1620ef03`）。第二个项目 `peach` 本来就有 2 个 agent，只读不动。
- 用 `paseo` CLI（`packages/cli`，连本机已配对的 daemon）建 fixture agent，全部 `pi/tk-deepseek/deepseek-flash`：
  - `GA1 running`：执行 `sleep 1800`，用于 A7。
  - `GA2 question`：让它用 `ask_user_question` 工具提问，形成"需要输入"的待处理请求。
  - `GA3 failed`：用 `codex`（`gpt-6.1-sol`）建，因 429 Too Many Requests 进 `error` 状态。
  - `GA4 completed`：一句话问答，答完不去看它，保持"待查看"。
  - `GA5 parent` + 子 agent `reply-hi`：让它用 Paseo 工具自己创建一个子 agent，子 agent 真实出现在列表里。
  - 允许/拒绝类**工具审批**：没有可用的 provider（pi 默认自动放行，codex 被 429 限流），
    只能用问答类请求替代 → **允许/拒绝未覆盖**。
- 收尾：3 个待处理请求被 deny、6 个 fixture agent 归档、夹具工作区归档、`artifacts/gate-a-fixture/` 删除。

## 结果

| #   | 结果   | 说明                                                                                                                                        |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | 通过   | 冷启动进双屏；上屏无侧边栏/Explorer；下屏 5 个标签、默认首页                                                                                |
| A2  | 通过   | 提醒条显示"项目 · agent"，点一条上屏切到该会话，处理后提醒消失                                                                              |
| A3  | 通过   | 列出项目/agent，需要处理的在前，当前项高亮，子 agent 可见并可只在上屏打开（provider 子 agent 未覆盖）                                       |
| A4  | 不通过 | 下屏键盘弹出后输入框和标签栏都被顶出屏幕（不贴键盘）；送达与投递正确                                                                        |
| A5  | 不确定 | 上屏点不开预览：adb 注入的点击在上屏无效，见下文                                                                                            |
| A6  | 不通过 | 下屏 composer 的模型/思考/“+”点了都没反应，没有弹层                                                                                         |
| A7  | 通过   | 对运行中的 `GA1` 点下屏停止，daemon 侧状态变 idle；对等待提问的 agent 会失败（见缺陷 3）                                                    |
| A8  | 不确定 | 问答类请求不会抢占下屏也不切上屏；允许/拒绝类审批无 provider；审批表单在上屏且上屏不接收点击                                                |
| A9  | 不通过 | 3 轮关/开下屏：布局回退、composer 回上屏可打字、回双屏、标签都在、草稿按 tab 保留；但每轮回来后上屏选中的都是待审批的 GA2（已知跨标签问题） |
| A10 | 通过   | HOME 再回来：下屏恢复、标签和草稿都在；**合盖/开盖待用户回家后补测**                                                                        |
| A11 | 通过   | 沿用第一轮对照包结果（`evidence/A11-*`，同一提交族，开关关闭行为未被本轮改动触及）                                                          |
| A12 | 通过   | 本轮全程 crash 缓冲区里 `sh.paseo.debug` 0 条、dropbox 无新 crash/ANR                                                                       |
| A13 | 不确定 | ① 从另一个客户端放行后未见重复提交，但读数不足以下结论；② 无抢占可测；③ 开盖密度变化待补测                                                  |

## 缺陷与观察（照实记录，未改代码）

1. **A4 下屏键盘把整个下屏内容顶出屏幕**：IME 高度上报正确（`ime inset bottom=603 densityPx=369` →
   `bottom ime hook 261.5dp`），但键盘弹出后标签栏与输入框都不在可视区，只剩白底 + 键盘。
   关掉键盘后输入框立刻回到原位、草稿在。证据：`evidence/run2/A4-ime-*.png`、`A4-ime-inset-log.txt`。
2. **上屏不接收 adb 注入的触摸**：`input tap`、`input -d <上屏 id> tap` 打在标签栏/单选按钮上都没有任何反应；
   下屏（`input -d 4 tap`）正常。所以 A5/A8 里需要"在上屏点开预览、点允许/拒绝"的步骤没法用 adb 完成。
3. **对等待用户输入的 agent 点停止会失败**：提示
   `Cannot stop agent … because its active run cancellation was not acknowledged`，agent 仍是 running。
4. **子 agent 标签下输入框的目标名显示成父 agent**：占位文字与"已送达 ✓"旁的 chip 写的是 `GA5 parent`，
   实际投递对象是 `reply-hi`（`paseo logs` 确认）。A4 的"消息到了正确的 agent"满足，但文案不一致。
5. **下屏 composer 的模型/思考/“+”点了没有反应**（3 次尝试，间隔 2–3 秒），未见弹层。
6. **app 与 daemon 的连接**：本轮开始时 app 只有配对时的旧快照（只显示 `peach`，relay E2EE 通道
   `WebSocket not open` 反复报错）。用 `adb reverse tcp:6767 tcp:6767` 让 app 的 `localhost:6767`
   探测成功后即连上本机 daemon，数据变活。收尾已 `adb reverse --remove-all`。

## 边界

- 只在仓库目录内操作；没有重启 daemon；用户已有的 agent/工作区只读，未发送、未停止、未归档。
- 设备设置：`stay_on_while_plugged_in` 原值 0，测试期间设为 2，已改回 0；
  `dual_screen_display_mode` 原值 0，测试期间多次切换，结束时为 0。
- APK 与原始日志在 `artifacts/`、`thor-results/GATE-A/build/`（两处都被 `.gitignore` 忽略）。
