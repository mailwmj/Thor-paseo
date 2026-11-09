# P2-06 下屏输入区

代码基线是合并 `origin/main` 的 `c0eaa0345`；行数和代码引用均按当前 HEAD 逐处打开核对。P2-05 并行工作在另一 worktree；本卡对其控制台外壳只将预留区域改成可选，合并时需核对这一处。

## 实现

- 下屏从可见工作区和布局的 focused pane / tab 派生目标；agent、draft 复用原有装配，文件和浏览器在打开或替换时保存当时的 agent 绑定，终端和无效绑定显示只读空输入框。预览状态封套保留任意 JSON，面板收到原值；重新打开已存在的预览不改绑定。
- [下屏装配](../../packages/app/src/dual-screen/composer/bottom-composer.tsx) 使用共享 editing session 和原 draft store；切换标签时以 tab / target 重建输入组件，提交闭包保留原目标。预览下的客户端命令使用绑定 agent 的标签，不替换文件预览。上屏的命令、attention 和 timeline 保留；[上屏 surface](../../packages/app/src/panels/agent-panel.tsx) 在双屏时不挂输入组件或 dock 留白。[上屏事件接线](../../packages/app/src/composer/top-surface-actions.ts) 将下屏焦点和发送事件交回对应会话。
- 下屏通过 [键盘适配](../../packages/app/src/dual-screen/composer/keyboard-shift.tsx) 将 Presentation 自己的 IME inset 写入原 KeyboardShift 契约，继续使用原 ComposerDock；没有复制 dock 算法、修改全局断点或发布 layout mode。输入和 dock 的宽高参数来自下屏 metrics。上屏会话与标签栏的 fullscreen 读点按双屏状态限制。
- 发送状态由 [原提交路径](../../packages/app/src/composer/index.tsx) 的结果驱动；[反馈状态](../../packages/app/src/dual-screen/composer/feedback.ts) 按 tab 隔离，失败时由当前挂载的同目标 editor 重试同一提交路径，成功后短暂显示送达。草稿创建后 retarget 的标签也保留反馈。下屏子代理胶囊保留；其依赖上屏 sheet host 的页面留给 P2-07。

## 关键接入点（当前 HEAD 行号）

| 接入点          | 位置                                                                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 输入目标        | `dual-screen/composer/bottom-composer.tsx:56`（可见工作区）→ `:62-68`（focused pane / tab）→ `:69`（`resolveBottomComposerTarget`）；`workspace-tabs/bottom-composer-target.ts:42` 识别五类目标，`:90` 让预览下的命令落到绑定 agent 的标签                                                                   |
| 绑定写入        | `stores/workspace-layout-store.ts:1113-1114`（打开预览时捕获焦点前的 agent）、`:1629-1632`（替换标签：保留或新建绑定）、`:1669-1672` 和 `:1688`（面板状态更新保留绑定）；绑定函数在 `workspace-tabs/bottom-composer-target.ts:61/71`；面板解包在 `screens/workspace/workspace-pane-content.tsx:71`           |
| 编辑器切换      | 下屏 `dual-screen/composer/bottom-composer.tsx:70`（单屏返回 null）、`:74` 与 `:206`（同一共享会话按 tab + target 建 key）、`:294`（原 draft hook）；上屏 `panels/agent-panel.tsx:1267` 传 `hideComposer`，`:1341` 起双屏分支不渲染 editor、dock 与底部留白                                                  |
| IME             | `dual-screen/composer/keyboard-shift.tsx:8-21`：把 `useBottomImeInset()` 写入原 `KeyboardShiftContext`，dock、KeyboardTranslateView、fullscreen body/footer 继续读原契约                                                                                                                                     |
| 上屏 fullscreen | `screens/workspace/workspace-screen.tsx:3707` 与 `panels/agent-panel.tsx:1103` 都经 `dual-top-clean.ts:158` 的 `resolveTopComposerFullscreen` 按双屏状态限定；`agent-panel.tsx:1225/1230` 同时去掉了双屏下上屏轨道与输入避让                                                                                 |
| 发送反馈        | `composer/index.tsx:1722`（从原提交路径取得结果）与 `:1742-1749`（当前挂载的 editor 注册重试）；`dual-screen/composer/feedback.ts:29-64`（register / retry / start / finish，重试只在同 target 且已挂载时执行）；下屏 `dual-screen/composer/bottom-composer.tsx:359-403`（按 tab 键取反馈，`:397` 为命中区） |

## 核对报告的处理

| 条目   | 处理                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 提交                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| 重要 1 | 不再把组件内的发送闭包存进反馈 store：store 只保留目标、失败 payload 和 ticket，重试时要求当前挂载的 editor 注册了同 target 的处理函数，再走原 `sendMessageWithContent`。`feedback.test.ts` 的 "retries the saved payload only through the currently registered target" 断言旧闭包与异目标都不执行；`assembly.test.tsx` 的 "routes commands, retries and sends across the workspace and editor transitions" 在真实 Composer 上做 A 失败 → 切 B → 回 A → 重试：调用数 1→2、2→3 每次只加一次，`sendAgentMessage` 目标为 A，失败后草稿文本与附件还原并显示错误，成功一次后文本和附件清空且编辑器留空。                                                                                                                                                                                                                                                                                               | `afedccbf5`              |
| 重要 2 | 装配测试覆盖 (a) 点击上屏 `AgentCommandsProvider` 真正消费的 Markdown 命令链接，文本进入下屏编辑器（同一用例）；(b) dual true→false→true 全程只有 1 个真实 editor，false 时上屏 editor 能打字并写入原草稿 store（同一用例）；(c) 下屏 editor 进入 fullscreen 后上屏 workspace chrome 与 timeline 的 HTML 不变，且下屏确实出现 `composer-fullscreen`（不是空断言）；(d) 发送未完成时切标签，只多一次调用且目标是 A（同一用例）；(e) 开关关闭时导入上游 store 不求值 `src/dual-screen/`（"does not evaluate dual-screen modules…"）；(f) 开关关闭与单屏都不写预览绑定（"does not bind preview tabs while dual mode is off"、"does not bind a preview when the feature is enabled but the surface is single-screen"）。`bottom-composer.test.tsx` 另覆盖单 editor、上屏命令插入、目标无效、终端只读、双屏关闭卸载与草稿 retarget 后反馈。两个真实 RN root 的提交先后与物理焦点仍留给真机（见末节）。 | `e2ed1a955`、`5f6a3c3c0` |
| 重要 3 | 回复占位（带 `{{agent}}` 插值）、发送中 / 已送达 / 失败三态、草稿占位与“启动”全部走 `t()`，9 个语言资源各补 6 个键（`composer.bottom.*`）；`workspace-tab.tsx` 的文案回到已有 `useTranslation()` 的组件上下文。测试改用 `i18n.t(...)` 取值断言行为，不再以写死中文为契约；`i18n/resources.test.ts` 校验键齐平与插值占位一致。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `31997104e`              |
| 重要 4 | 轨道高度不再写死 36：改用 `composer/pill-styles.ts:20` 的 `resolveComposerTrackControlClearance(compact)`（compact 48 / wide 52），即胶囊最小高度 32 加两侧 clearance；重试按钮的最小高度取 `COMPOSER_PILL_MIN_HEIGHT + resolveComposerPillClearance`（compact 40 / wide 42），文字外观不变而命中区达到 40dp。`bottom-composer.test.tsx` 在渲染结果上断言两者（rail 高度等于 clearance、重试 `minHeight` 等于 40 且 ≥ 40）。没有改动原版 composer 内部布局，也没有复制 dock 算法。                                                                                                                                                                                                                                                                                                                                                                                                                | `331b2fa3d`              |
| 建议 1 | 即上文“关键接入点”表：六处接入点全部给出当前 HEAD 的 `文件:行号`，并逐条注明对应提交和测试名。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 本次提交                 |

## 上游接入及单屏行为

下表是相对 `c0eaa0345` 的新增 / 删除行数（`git diff --numstat`）；`src/dual-screen/` 是 Thor 专属代码，单独列出与 P2-05 相邻的外壳文件。

| 文件（相对 `packages/app`）                        | 新增 / 删除 | 作用                                    |
| -------------------------------------------------- | ----------: | --------------------------------------- |
| `src/composer/dock/index.native.tsx`               |      10 / 2 | 可选下屏宽度覆盖 dock 容量判断          |
| `src/composer/dock/index.tsx`                      |       5 / 1 | 对应 web 契约                           |
| `src/composer/draft/workspace-tab.tsx`             |      28 / 1 | 下屏尺寸、草稿文案和提交反馈            |
| `src/composer/index.tsx`                           |      32 / 3 | 下屏焦点、尺寸和原发送路径反馈          |
| `src/composer/input/input.tsx`                     |      19 / 2 | 输入框采用下屏宽度和高度                |
| `src/composer/submit.ts`                           |      13 / 0 | 失败重试的 payload 与注册契约           |
| `src/composer/top-surface-actions.ts`              |      30 / 0 | 跨 root 将输入事件交回上屏              |
| `src/dual-screen/bottom-screen-root.tsx`           |       2 / 2 | 挂下屏 composer 宿主                    |
| `src/dual-screen/console/console-shell.tsx`        |       8 / 2 | 可选移除预留空区                        |
| `src/dual-top-clean.ts`                            |       5 / 0 | 上屏 fullscreen 呈现限制                |
| `src/i18n/resources/*.ts`（9 个语言）              |      72 / 0 | 下屏文案键                              |
| `src/mobile-panels/gestures.ts`                    |       9 / 9 | 无抽屉的下屏不依赖上屏手势宿主          |
| `src/mobile-panels/provider.tsx`                   |       5 / 0 | 提供可选读取，不创建第二个 motion owner |
| `src/panels/agent-panel.tsx`                       |      75 / 8 | 共享装配、上屏 editor / 留白与事件接线  |
| `src/panels/agent-tracks.tsx`                      |      11 / 3 | 下屏保留胶囊并接反馈                    |
| `src/screens/workspace/workspace-pane-content.tsx` |       3 / 1 | 向预览面板解包其原状态                  |
| `src/screens/workspace/workspace-screen.tsx`       |       6 / 1 | 限制上屏标签栏 fullscreen               |
| `src/stores/workspace-layout-store.ts`             |     63 / 10 | 在打开、替换和状态更新时维护预览绑定    |
| `src/subagents/track.tsx`                          |      19 / 5 | 下屏胶囊不依赖上屏 sheet host           |
| `src/workspace-tabs/bottom-composer-target.ts`     |      96 / 0 | 目标派生与预览状态封套                  |

未启用双屏时，上屏 `hideComposer` 为 false，fullscreen 读原 session，composer 的尺寸和覆盖判断仍用原值；布局 store 的绑定写入只在双屏激活时发生，面板解包让保留的预览状态仍以原值呈现。

## 测试和检查

- 目标、预览绑定、未绑定和终端：[target.test.ts](../../packages/app/src/dual-screen/composer/target.test.ts)，10 项；任意 JSON 状态对面板的透明性：[workspace-pane-content.test.tsx](../../packages/app/src/screens/workspace/workspace-pane-content.test.tsx)，4 项。
- A → B → A 文本与附件：[input-draft.live.test.tsx](../../packages/app/src/composer/draft/input-draft.live.test.tsx)，8 项；异步发送原目标且一次：[actions.test.ts](../../packages/app/src/composer/actions.test.ts)，47 项。
- 单 editor、共享 session 命令、轨道与重试几何、草稿 retarget 后反馈：[bottom-composer.test.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.test.tsx)，2 项；真实 composer 的上下屏装配、命令入口、fullscreen 隔离与开关关闭的导入隔离：[assembly.test.tsx](../../packages/app/src/dual-screen/composer/assembly.test.tsx)，6 项。装配测试替换了 JS 测试环境不支持的动画、导航和弹层依赖。
- fullscreen：[surface.test.ts](../../packages/app/src/dual-screen/composer/surface.test.ts)，1 项；发送状态和重试归属：[feedback.test.ts](../../packages/app/src/dual-screen/composer/feedback.test.ts)，2 项；上屏事件 owner：[top-actions.test.ts](../../packages/app/src/dual-screen/composer/top-actions.test.ts)，1 项。
- 文案键齐平与插值：[resources.test.ts](../../packages/app/src/i18n/resources.test.ts)，40 项。
- 上述 10 个测试文件共 121 项通过，每个文件在 `packages/app` 下分别执行 `npx vitest run <文件> --bail=1`，输出先写入 `/tmp`。没有运行完整测试套件。
- 最终 `npm run typecheck` 通过（提交钩子按 workspace 全量运行）；所有本卡源码及测试的 `npm run lint -- <路径>` 和 `npm run format:files -- <路径>` 通过。
- 没有启动 Metro、模拟器或 dev daemon，没有运行 Gradle / APK 编译。未做真机或真实双 RN root 验证；JS 测试不能证明 Android Presentation 的焦点、键盘动画及跨 root 提交时序。

## 家里真机验收

- [ ] 双屏时原版 composer 和改动统计胶囊在下屏，上屏会话没有 composer 和底部留白；验证切换过程中同一会话只有一个可编辑输入框（JS 只能在一个 root 内验证，两个真实 RN root 的编辑器和物理焦点必须真机确认）。
- [ ] 上屏切换 agent、草稿、已绑定预览、无绑定预览和终端；占位文字按当前语言显示，并带 agent 名；草稿标签显示“新 agent 的第一条指令…”和“启动”。
- [ ] A → B → A 后 A 的文字和附件仍在；发送 A 时切到 B，消息只到 A 且只发一次；上屏命令链接插入当前下屏 editor。
- [ ] 在文件和浏览器预览下发送，消息到打开时绑定的 agent；更新文件状态、切换标签后绑定不变；绑定 agent 不存在时禁用。
- [ ] 弹出下屏键盘时输入框贴住键盘，上屏 timeline 视口不变；进入和退出输入框 fullscreen，确认上屏会话和标签栏不跟随变化。
- [ ] 命令关闭下屏后，上屏 composer 回来并能打字（P2-02 V8）；重新打开下屏后继续编辑。
- [ ] 验证发送中、已送达和失败重试；含草稿创建后 retarget、发送期间切标签和重试；重试按钮命中区与任何语言下的长文案都不被相邻内容遮挡。
