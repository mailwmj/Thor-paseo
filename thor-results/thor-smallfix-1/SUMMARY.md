# 小问题修复：首次 X 不弹键盘、项目行偶发点不开、B 关对话页闪黑

卡片：[`docs/thor/specs/THOR-smallfix-1.md`](../../../docs/thor/specs/THOR-smallfix-1.md)。分支 `thor-smallfix-1`
（从 `origin/thor` `0252790cd` 新建），工作树 `.thor-tmp/thor-smallfix-1`，`node_modules` 用 junction
指向主工作区。全程纯 JS：**没编包**（`artifacts/thor-v*.apk` 一个字节没动）、**没碰设备**、
没重启 daemon、没改 daemon 配置、没跑 CLI onboarding。

| 问题                    | 结论                                                                 | 证据                                        |
| ----------------------- | -------------------------------------------------------------------- | ------------------------------------------- |
| 1 首次 X 不弹键盘       | **已修**（下屏编辑器入口 + 一次重试）                                | 第 1 节；测试修复前会失败                   |
| 2 项目页 agent 行点不开 | **未定位根因**，不改行为；三个出口各补一行日志                       | 第 2 节；下一步一次真机 logcat 就能定性     |
| 3 B 关对话页闪一帧黑    | **推断为窗口/表面层**，JS 内容层已排除（有测试锁住）；补了时间戳日志 | 第 3 节；判读方法和需要的真机证据都在那一节 |

## 1. 首次 X 不弹键盘 —— 已修

**根因（有仓内证据）。** 冷启动时下屏的 `ReactEditText` 在窗口创建那一刻就拿到了 view focus，
而 IME 还没认领这个窗口：

- `thor-results/P1.6-F1/attempts/diag-touch-coldstart.txt`：挂载后
  `diag focus old=null new=ReactEditText`，同一批读数里 `imeVisible=false`、`isActive=true`、
  `acceptingText=true`，一直到点一下屏幕才变 `imeVisible=true`。
- `packages/app/modules/paseo-dual-display/android/.../BottomScreenHost.kt:201-206` 的注释写了同一件事
  （"the field can hold view focus from the moment the window is created"），点按路径因此要做
  `restartInput` + `showSoftInput`，再 `decorView.post` 重试一次（同文件 `:257-285`）。
- RN 侧（`node_modules/react-native/.../ReactEditText.kt:396-403`）：`requestFocusProgrammatically()`
  先 `super.requestFocus()`，再无条件 `showSoftInput`。字段已经聚焦时前者是 no-op，只有后者在起
  作用；而此刻 IME 还没为这个窗口建立客户端，`showSoftInput` 被丢掉。

于是 JS 看到的是：焦点事件到了（R-01 的单行输入区因此展开成两行），键盘没弹；字段仍是聚焦态，
所以紧接着按 B（`Keyboard.dismiss`）也收不掉 —— 和关口 F 第 8 节第 1 条的现象逐条对上。
R-01 把静止态收成一行之后，"展开"和"弹键盘"合并成同一次按下，这件事必然发生在最冷的那一刻，
所以只在冷启动第一次出现。

**改法**（一次 `showSoftInput` 不够就再问一次；RN 对已聚焦字段会重发 `showSoftInput`，这就是全部修复）：

| 文件                                         | 改动                                                                                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `composer/bottom-surface-focus.ts`           | 注册时多带一个 `isFocused()`；新增 `holdsFocus()`，让调用方能分清"聚焦了但键盘被丢"和"按到空处"                                        |
| `composer/input/input.tsx`                   | `MessageInputRef` 增加 `isFocused()`，读原生编辑器的答案（`// THOR(smallfix-1)`，两处）                                                |
| `composer/index.tsx`                         | 下屏 composer 注册时传 `isFocused`，X 的重试才有依据                                                                                   |
| `dual-screen/composer/terminal-composer.tsx` | 终端行编辑器同样报告焦点                                                                                                               |
| `dual-screen/composer/editor-focus.ts`（新） | `focusBottomEditor()`：先按一次；250ms 后编辑器仍持焦且下屏 IME 高度还是 0，就再按一次，**只有一次**；`cancelBottomEditorFocusRetry()` |
| `dual-screen/keys/thor-key-host.tsx`         | X → `focusBottomEditor()`；B → 先取消重试再 `Keyboard.dismiss()`（不把用户收掉的键盘抢回来）                                           |
| `dual-screen/composer/bottom-composer.tsx`   | A（dock 的焦点目标）和"更多子页按 X 把 dock 挂回来"两条路径走同一个入口                                                                |

**测试。** `dual-screen/composer/editor-focus.test.ts`（6 条，真 store + fake timers）：
持焦但键盘没上来 → 再按一次；键盘上来了 → 不重按；用户已离开编辑器 → 不抢焦点；B 取消 → 不重按；
只重试一次；没有注册时安静。`composer/bottom-surface-focus.test.ts`（4 条）：`holdsFocus()`、
未注册时返回 false、后注册替换前者、被替换的 owner 卸载时不清空后注册的。
**修复前失败证据**：把 `focusBottomEditor` 的重试临时去掉，同一文件跑出 2 条失败
（"asks again when the editor kept focus but the keyboard never came up"、"only ever retries once"），
恢复后 6 条全过。

**没验证的**：没有真机，所以"重试一次就够"来自上面两份注释 + 点按路径同样的做法，不是实测。
复核步骤见第 5 节第 1 条。

## 2. 项目页 agent 行偶发点不开 —— 未定位，只补可分辨的日志

现象来源：`thor-results/GATE-F/SUMMARY.md` 第 8 节第 2 条（同一坐标连按两次都不进对话页，改用
"输入"页的同一行就能进，两次）。读过的代码：

- **行的按下处理**：`console/console-workspaces-tab.tsx:248` 的 `handleAgentPress` →
  `openBottomConversation`。行是 `PressHighlight`，native 实现是 `Pressable` +
  一个只做视觉反馈的 RNGH `Gesture.Tap`（`press-highlight.native.tsx`，注释写明 Pressable 拥有
  activation/cancel）；行在 `ScrollView` 里，`useFocusScroll` 的 `reveal` 用 `animated: false`
  且由**光标**触发，不由按下触发；`ThorFocusScope` 的捕获阶段只 `focus.hide()` 并 `return false`，
  不抢触摸。
- **对话页的打开条件**（`console/conversation/open-conversation.ts`）三个出口：
  1. 上屏正显示这个 agent → `requestTopTabFlash`，**下屏什么都不变**（P2-UX §3c 的设计）；
  2. workspaceId 补不出来（`entry.workspaceId ?? readAgentWorkspaceId(...)`）→ `return`，
     下屏同样什么都不变；
  3. 正常打开。
- **另一个关键事实**：输入页的提醒行（`console-shell.tsx` 的 `handleReminderPress`）走的是同一个
  `openBottomConversation`，所以"另一页能进"**不能**由出口 1/2 解释 —— 要么上屏当时显示的 agent
  已经不同，要么项目页那两次按下的不是 agent 行本身（项目头 28dp
  `console-workspaces-tab.tsx:392`、多 agent 工作区的 28dp 组头 `:416` 都不开对话，后者把**上屏**
  切到那个工作区，下屏一样没反应）。

没有日志能区分这几种情况，所以**不改行为**，只让下一次真机能把它们分开
（`// THOR(smallfix-1)`，各一行 `dualLog`）：

- `conversation open server=… workspace=… agent=…`（`open-conversation.ts:61`）
- `conversation declined: upper tab flashes agent=…`（`:49`）
- `conversation declined: workspace unknown server=… agent=…`（`:56`）
- 测试：`open-conversation.test.ts` 加了两条断言（闪烁分支、补不出 workspace 各一条）。

## 3. B 关对话页闪一帧黑屏 —— 推断，没有改行为

**先排掉内容层。** 关闭是 B（`key-table.ts` 的 `backIntent`：键盘优先，其次 `closeConversation`）
→ `useConsoleTabStore` → `ConsoleShell.renderTabContent()`。同一次 store 写入里对话页卸载、
标签页挂载；`dual-screen`、`agent-stream`、`composer` 里没有 `startTransition` / `useDeferredValue`
/ `Suspense`（grep 过），没有可插入的空渲染。新加的测试
（`console-shell.test.tsx`：「swaps the conversation page for the tab's own page in one commit」）
把这条锁住：内容区在卸载对话页的同一个 commit 里已经是标签页（`conversation:ag-1` → `more-tab`），
不存在"两者都不在"的中间态。

**再排掉颜色。** shell、内容区、时间线、dock 背景都取 `theme.colors.surface0`，当时是浅色主题
（关口 F 的截图里页面是白色）。所以那一帧的黑色不是 App 画出来的。

**推断。** 剩下的层次是窗口/表面：`BottomComposerScreen` 在 `!useDualSurfaceMounted()` 时
`return null`（`bottom-composer.tsx:130`），而 `Presentation` 的窗口只剩 decor 背景；表面被
重建/重挂时就是一帧全黑 + 底部未重绘的噪点，下一次状态回来即恢复（"下一次截图就恢复"、crash
缓冲区 0 行都和它一致）。也可能是同一个瞬间键盘窗口在收（噪点在底部）。

**需要的真机证据**（一次就能判读，日志已经在包里，或只差一次 grep）：

1. 常开 `adb logcat -v time | grep -E "PaseoDual|ReactNativeJS"`，按 B 关一次对话页。
2. 新加的时间戳行 `PaseoDual: conversation close from bottom back key`
   （`keys/thor-key-host.tsx:135`，测试 `thor-key-host.test.tsx` 有断言），配上已有的
   `PaseoDual: state … mounted= visible= foreground= …`（`dual-screen-connection.ts:29`）和
   `PaseoDual: bottom ime hook …`（`console-shell.tsx`）。
3. `screenrecord --bugreport`（60fps）录那一次，逐帧确认黑的是"整屏"还是"底部一条"。
4. 判读：
   - 黑帧时刻 `mounted=false` / 出现 `surface unmounted …` → 表面被重建，**原生侧**
     （`BottomScreenHost` 的 release/remount）才能修；JS 侧能做的只有"表面还在时不要返回 null"。
   - `mounted=` 一直是 true、窗口焦点没变 → 是合成器/flush 的一帧空档，不是 JS 能改的；
     届时建议在原生侧保留上一帧一帧再提交。
   - 若同一时刻 `ime=` 从非 0 掉到 0 → 优先按"键盘窗口收起时的重绘"处理，先看 native 的
     `setSoftInputMode`/insets 上报顺序。

## 4. 检查

- 在 `packages/app` 下按组跑 vitest：`src/composer src/dual-screen/composer src/dual-screen/console/conversation src/dual-screen/keys`
  → **57 文件 / 465 条全过**；随后整块 `src/dual-screen` → **70 文件 / 607 条全过**。其中新文件
  `editor-focus.test.ts` 6 条、`bottom-surface-focus.test.ts` 4 条，`console-shell.test.tsx` 26 条
  （含新增 1 条），`thor-key-host.test.tsx` 19 条，`open-conversation.test.ts` 5 条。
- `npx tsgo --noEmit`（`packages/app`）：一次通过。
- `npx oxlint`：13 个改动文件 0 warnings / 0 errors；`npx oxfmt --check` 通过
  （新测试文件格式化过一次）；`git diff --check` 干净。
- **没跑的**：`*.browser.test.*`（本机没有 Playwright 浏览器）、e2e、全量测试、Gradle/APK、
  任何设备操作。三个问题的真机复核都没做（本会话不碰设备）。
- 一次环境订正，记下来免得被当成代码问题：pre-commit 第一次跑根 typecheck 时 `packages/cli` 报了
  commander/chalk 的类型错。原因是这个工作树只给根目录和 `packages/app` 建了 `node_modules`
  junction，其余 workspace 自己的 `node_modules` 缺失；把主工作区那几份按同样方式 junction 过来后，
  同一条命令（`npm run typecheck`）全部通过。代码一行没为此改动。

## 5. 需要别人做/定的

1. **冷启动复核第 1 节的修复**：`am force-stop` 后冷启动 → 第一次按 X。期望：输入区展开 + 键盘弹起；
   `logcat` 里 `bottom tree engaged=` 之后应只有一次 `bottom ime hook` 变化。若仍不弹，把
   `PaseoDual` 全部行贴回来（重试时刻、`ime=` 序列就够定位）。
2. **第 2 节**：按第 2 节的三行日志按一次那行 agent 行就能定性；定性后我再改（是设计分支还是数据和手势）。
3. **第 3 节**：按第 3 节的步骤判读。如果是表面重建/合成器，需要能编包的会话在原生侧改。
4. 第 2 节第 3 条若真落到"28dp 组头不是可点行"上，改法涉及命中区（D6 要求 ≥40dp），
   属于设计决定，不是这次能自行改的。

## 6. 改动的文件

| 文件                                                                          | 原因                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------ |
| `packages/app/src/composer/bottom-surface-focus.ts`                           | 注册带上 `isFocused`，新增 `holdsFocus()`  |
| `packages/app/src/composer/bottom-surface-focus.test.ts`（新）                | 上面两条契约的测试                         |
| `packages/app/src/composer/index.tsx`                                         | 下屏 composer 注册时报告焦点               |
| `packages/app/src/composer/input/input.tsx`                                   | `MessageInputRef.isFocused()`              |
| `packages/app/src/dual-screen/composer/editor-focus.ts`（新）                 | 下屏编辑器的聚焦入口 + 一次重试 + 取消     |
| `packages/app/src/dual-screen/composer/editor-focus.test.ts`（新）            | 重试的四条边界 + 只重试一次 + 未注册时安静 |
| `packages/app/src/dual-screen/composer/bottom-composer.tsx`                   | A 和"更多子页挂回 dock"改走同一个入口      |
| `packages/app/src/dual-screen/composer/terminal-composer.tsx`                 | 终端行编辑器报告焦点                       |
| `packages/app/src/dual-screen/keys/thor-key-host.tsx`                         | X 走重试入口；B 取消重试；关对话页打时间戳 |
| `packages/app/src/dual-screen/keys/thor-key-host.test.tsx`                    | 上面两条的断言                             |
| `packages/app/src/dual-screen/console/conversation/open-conversation.ts`      | 三个出口各一行 `dualLog`                   |
| `packages/app/src/dual-screen/console/conversation/open-conversation.test.ts` | 闪烁分支、补不出 workspace 各一条断言      |
| `packages/app/src/dual-screen/console/console-shell.test.tsx`                 | 锁住"关对话页不是空内容帧"                 |

## 7. 提交

见本文件所在提交（分支 `thor-smallfix-1`）。
