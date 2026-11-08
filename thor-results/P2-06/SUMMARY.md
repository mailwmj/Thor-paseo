# P2-06 下屏输入区

代码基线是合并 `origin/main` 的 `c0eaa0345`；行数和代码引用均按最终提交核对。P2-05 并行工作在另一 worktree；本卡对其控制台外壳只将预留区域改成可选，合并时需核对这一处。

## 实现

- 下屏从可见工作区和布局的 focused pane / tab 派生目标；agent、draft 复用原有装配，文件和浏览器在打开或替换时保存当时的 agent 绑定，终端和无效绑定显示只读空输入框。预览状态封套保留任意 JSON，面板收到原值；重新打开已存在的预览不改绑定。实现见 [目标和绑定](../../packages/app/src/workspace-tabs/bottom-composer-target.ts)、[布局 store](../../packages/app/src/stores/workspace-layout-store.ts) 和 [面板状态接入](../../packages/app/src/screens/workspace/workspace-pane-content.tsx)。
- [下屏装配](../../packages/app/src/dual-screen/composer/bottom-composer.tsx) 使用共享 editing session 和原 draft store；切换标签时以 tab / target 重建输入组件，提交闭包保留原目标。预览下的客户端命令使用绑定 agent 的标签，不替换文件预览。上屏的命令、attention 和 timeline 保留；[上屏 surface](../../packages/app/src/panels/agent-panel.tsx) 在双屏时不挂输入组件或 dock 留白。[上屏事件接线](../../packages/app/src/composer/top-surface-actions.ts) 将下屏焦点和发送事件交回对应会话。
- 下屏通过 [键盘适配](../../packages/app/src/dual-screen/composer/keyboard-shift.tsx) 将 Presentation 自己的 IME inset 写入原 KeyboardShift 契约，继续使用原 ComposerDock；没有复制 dock 算法、修改全局断点或发布 layout mode。输入和 dock 的宽高参数来自下屏 metrics。上屏会话与标签栏的 fullscreen 读点按双屏状态限制。
- 发送状态由 [原提交路径](../../packages/app/src/composer/index.tsx) 的结果驱动；[反馈状态](../../packages/app/src/dual-screen/composer/feedback.ts) 按 tab 隔离，失败时重试同一提交路径，成功后短暂显示送达。草稿创建后 retarget 的标签也保留反馈。下屏子代理胶囊保留；其依赖上屏 sheet host 的页面留给 P2-07。

## 上游接入及单屏行为

下表是相对 `c0eaa0345` 的新增 / 删除行数（`git diff --numstat`）；`src/dual-screen/` 是 Thor 专属代码，单独列出与 P2-05 相邻的外壳文件。

| 文件（相对 `packages/app`）                        | 新增 / 删除 | 作用                                    |
| -------------------------------------------------- | ----------: | --------------------------------------- |
| `src/composer/dock/index.native.tsx`               |      10 / 2 | 可选下屏宽度覆盖 dock 容量判断          |
| `src/composer/dock/index.tsx`                      |       5 / 1 | 对应 web 契约                           |
| `src/composer/draft/workspace-tab.tsx`             |      18 / 1 | 下屏尺寸、草稿文案和提交反馈            |
| `src/composer/index.tsx`                           |      27 / 3 | 下屏焦点、尺寸和原发送路径反馈          |
| `src/composer/input/input.tsx`                     |      19 / 2 | 输入框采用下屏宽度和高度                |
| `src/composer/top-surface-actions.ts`              |      30 / 0 | 跨 root 将输入事件交回上屏              |
| `src/dual-screen/bottom-screen-root.tsx`           |       2 / 2 | 挂下屏 composer 宿主                    |
| `src/dual-screen/console/console-shell.tsx`        |       8 / 2 | 可选移除预留空区                        |
| `src/dual-top-clean.ts`                            |       5 / 0 | 上屏 fullscreen 呈现限制                |
| `src/mobile-panels/gestures.ts`                    |       9 / 9 | 无抽屉的下屏不依赖上屏手势宿主          |
| `src/mobile-panels/provider.tsx`                   |       5 / 0 | 提供可选读取，不创建第二个 motion owner |
| `src/panels/agent-panel.tsx`                       |      74 / 8 | 共享装配、上屏 editor / 留白与事件接线  |
| `src/panels/agent-tracks.tsx`                      |      11 / 3 | 下屏保留胶囊并接反馈                    |
| `src/screens/workspace/workspace-pane-content.tsx` |       3 / 1 | 向预览面板解包其原状态                  |
| `src/screens/workspace/workspace-screen.tsx`       |       6 / 1 | 限制上屏标签栏 fullscreen               |
| `src/stores/workspace-layout-store.ts`             |     63 / 10 | 在打开、替换和状态更新时维护预览绑定    |
| `src/subagents/track.tsx`                          |      19 / 5 | 下屏胶囊不依赖上屏 sheet host           |
| `src/workspace-tabs/bottom-composer-target.ts`     |      96 / 0 | 目标派生与预览状态封套                  |

未启用双屏时，上屏 `hideComposer` 为 false，fullscreen 读原 session，composer 的尺寸和覆盖判断仍用原值；布局 store 的绑定写入只在双屏激活时发生，面板解包让保留的预览状态仍以原值呈现。[装配测试](../../packages/app/src/dual-screen/composer/assembly.test.tsx) 检查上屏输入组件移除和恢复；[下屏切换测试](../../packages/app/src/dual-screen/composer/bottom-composer.test.tsx) 检查下屏单 editor、命令插入、目标无效和双屏关闭时卸载。这些是 JS 组件证据，不代替双窗口真机验证。

## 测试和检查

- 目标、预览绑定、未绑定和终端：[target.test.ts](../../packages/app/src/dual-screen/composer/target.test.ts)，10 项；任意 JSON 状态对面板的透明性：[workspace-pane-content.test.tsx](../../packages/app/src/screens/workspace/workspace-pane-content.test.tsx)，4 项。
- A → B → A 文本与附件：[input-draft.live.test.tsx](../../packages/app/src/composer/draft/input-draft.live.test.tsx)，8 项；异步发送原目标且一次：[actions.test.ts](../../packages/app/src/composer/actions.test.ts)，47 项。
- 单 editor、共享 session 命令、草稿 retarget 后反馈：[bottom-composer.test.tsx](../../packages/app/src/dual-screen/composer/bottom-composer.test.tsx)，2 项；真实 composer 在下屏 provider 的装配及上屏移除 / 恢复：[assembly.test.tsx](../../packages/app/src/dual-screen/composer/assembly.test.tsx)，3 项。装配测试替换了 JS 测试环境不支持的动画、导航和弹层依赖。
- fullscreen：[surface.test.ts](../../packages/app/src/dual-screen/composer/surface.test.ts)，1 项；发送状态和重试回调：[feedback.test.ts](../../packages/app/src/dual-screen/composer/feedback.test.ts)，2 项；上屏事件 owner：[top-actions.test.ts](../../packages/app/src/dual-screen/composer/top-actions.test.ts)，1 项。还运行本卡先新增后移除草稿测试的 `submit.test.ts`，6 项通过。
- 上述 10 个测试文件共 84 项通过，每个文件分别执行 `npx vitest run <文件> --bail=1`，输出先写入 `/tmp`。没有运行完整测试套件。
- Node 22.20.0：`npm run build:client`、`npm run build:server` 和最终 `npm run typecheck` 通过；所有本卡源码及测试的 `npm run lint -- <路径>`、`npm run format:check:files -- <路径>` 和 `git diff --check` 通过。执行了 `npm run format`；其对三个无关旧报告的格式变动已撤回。
- 没有启动 Metro、模拟器或 dev daemon，没有运行 Gradle / APK 编译。未做真机或真实双 RN root 验证；JS 测试不能证明 Android Presentation 的焦点、键盘动画及跨 root 提交时序。

## 家里真机验收

- [ ] 双屏时原版 composer 和改动统计胶囊在下屏，上屏会话没有 composer 和底部留白；验证切换过程中同一会话只有一个可编辑输入框。
- [ ] 上屏切换 agent、草稿、已绑定预览、无绑定预览和终端；占位文字及禁用状态符合任务卡。
- [ ] A → B → A 后 A 的文字和附件仍在；发送 A 时切到 B，消息只到 A 且只发一次；上屏命令链接插入当前下屏 editor。
- [ ] 在文件和浏览器预览下发送，消息到打开时绑定的 agent；更新文件状态、切换标签后绑定不变；绑定 agent 不存在时禁用。
- [ ] 弹出下屏键盘时输入框贴住键盘，上屏 timeline 视口不变；测试输入框 fullscreen 和恢复，确认上屏会话和标签栏不跟随变化。
- [ ] 命令关闭下屏后，上屏 composer 回来并能打字（P2-02 V8）；重新打开下屏后继续编辑。
- [ ] 验证发送中、已送达和失败重试；含草稿创建后 retarget、发送期间切标签和重试。
