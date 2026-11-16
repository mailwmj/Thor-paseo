# Thor 文档索引和代码地图

## 文档

| 文件                                                 | 内容                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| [SPEC.md](SPEC.md)                                   | 现行产品规格：设备事实、技术主线、上下屏、实体键、语音、通知  |
| [DESIGN.md](DESIGN.md)                               | 下屏视觉与组件规范：颜色、字号、尺寸、焦点环                  |
| [BUILD.md](BUILD.md)                                 | 工具链、构建、安装、双屏和 Ling 验收、日志                    |
| [UPSTREAM-PORT.md](UPSTREAM-PORT.md)                 | 从上游移植功能：分析、冲突原则、检查清单、THOR 标记约定       |
| [PLAN.md](PLAN.md)                                   | 目标、原则、阶段、卡片状态、决策记录                          |
| [HANDOFF.md](HANDOFF.md)                             | 协调者交接：角色、机器、当前进行中的工作                      |
| [agents/DISPATCH.md](agents/DISPATCH.md)             | 派活规则、任务卡模板                                          |
| [agents/lesson.md](agents/lesson.md)                 | 派活经验（按日期追加）                                        |
| [agents/pi-user-AGENTS.md](agents/pi-user-AGENTS.md) | pi agent 的用户级准则（安装到家里的 `~/.pi/agent/AGENTS.md`） |
| [voice-ux-research.md](voice-ux-research.md)         | Ling 接口能力与语音交互调研                                   |
| [WEBSITE.md](WEBSITE.md)                             | 产品网站规划：定位、叙事、页面结构、逐屏文案、素材、表述边界  |
| `specs/`                                             | 只放**进行中**的任务卡；合并后删除，结论并入 SPEC 或 PLAN     |

代码注释里的卡号（`P2-xx`、`UX-v2 R1-05`、`P2-UX §n`）指已删除的历史任务卡和设计稿，原文用 `git log --all --oneline -- 'docs/thor/specs/P2-34*'` 之类找到提交后 `git show <提交>:<路径>` 查看。

## 代码地图

### `packages/app/src/dual-screen/`

| 目录 / 文件              | 作用                                                                                 | 入口                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `register.ts`            | 注册下屏组件 `PaseoBottomScreen`，启用原生双屏（`packages/app/index.ts` 按开关调用） |                                                                                         |
| `bottom-screen-root.tsx` | 下屏根                                                                               | `bottom-screen-providers.tsx`（下屏 Provider 树）                                       |
| `top-host.tsx`           | 上屏挂载：按键、摇杆、双屏状态、保活、通知                                           |                                                                                         |
| `native*.ts`             | JS ↔ 原生桥（`native.android.ts` 是真实实现）                                        | `native-contract.ts`                                                                    |
| `dual-screen-store.ts`   | 双屏状态快照                                                                         | `dual-screen-connection.ts`、`keep-alive.ts`                                            |
| `console/`               | 下屏外壳和标签                                                                       | `console-shell.tsx`、`console-tabbar.tsx`、`console-tab-store.ts`、`reminders-model.ts` |
| `console/tabs/`          | 状态、用量、更多、文件页                                                             | `status-tab.tsx`、`usage-tab.tsx`、`more-tab.tsx`、`files-page.tsx`                     |
| `console/conversation/`  | 下屏对话页                                                                           | `open-conversation.ts`（唯一入口）、`bottom-conversation.tsx`、`open-on-top.ts`         |
| `console/approval/`      | 审批卡和接管                                                                         | `bottom-approval-card.tsx`、`approval-takeover-host.tsx`、`bottom-approval-store.ts`    |
| `composer/`              | 下屏输入区                                                                           | `bottom-composer.tsx`、`terminal-composer.tsx`、`new-workspace-composer.tsx`            |
| `keys/`                  | 实体键和摇杆路由                                                                     | `key-table.ts`（键位表）、`apply-intent.ts`、`thor-key-host.tsx`、`thor-stick-host.tsx` |
| `focus/`                 | 下屏焦点环                                                                           | `focus-store.ts`、`thor-focus-scope.tsx`（`useThorFocusable`）、`thor-focus-ring.tsx`   |
| `overlays/`              | 下屏弹层、确认框、审批抢占                                                           | `surface-compact.ts`、`bottom-confirm-dialog-host.tsx`、`approval-preemption.tsx`       |
| `speech/`                | Ling 语音的 JS 侧和录音卡片                                                          | `speech-session.ts`、`speech-insertion.ts`、`bottom-voice-overlay.tsx`                  |
| `notifications/`         | 本地通知和点通知打开 agent                                                           | `connect.ts`、`tap-open.ts`                                                             |
| `top/`                   | 上屏辅助：工作区身份、草稿镜像、屏幕常亮                                             | `workspace-identity.tsx`、`draft-mirror.tsx`                                            |
| `shared/`                | 共享实例、当前可见工作区、尺寸常量                                                   | `instances.ts`、`visible-workspace.ts`、`thor-ui.ts`                                    |

### 薄接入（`packages/app/src/` 根，上游文件可以静态 import）

- `dual-build-flag.ts`：`THOR_DUAL_ENABLED`（读 `EXPO_PUBLIC_THOR_DUAL`）。
- `dual-build-mount.tsx`：`ThorDualMount`，在 `src/app/_layout.tsx` 挂载上屏部分；点通知打开 agent。
- `dual-overlays.ts`：上游浮层可调用的双屏判断。
- `dual-top-clean.ts`：`useDualActive`，双屏时隐藏上屏侧边栏和 Explorer。

上游文件里的其他改动都带 `THOR(` 标记（约 170 个文件），`node scripts/thor/upstream-report.mjs` 列出全部。

### 原生 `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/`

| 文件                                                                                                                                                         | 作用                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `PaseoDualDisplayModule.kt`                                                                                                                                  | Expo 模块：状态快照、保活、Ling 录音、按键转发 |
| `BottomPresentation.kt`、`BottomScreenHost.kt`                                                                                                               | 下屏 Presentation 窗口和第二个 ReactSurface    |
| `DisplayTopology.kt`                                                                                                                                         | 选下屏、读 `dual_screen_display_mode`          |
| `GamepadKeyRouter.kt`、`GamepadKeys.kt`、`GamepadStick.kt`、`GamepadHat.kt`                                                                                  | 两个窗口的手柄键、摇杆、HAT                    |
| `KeepAliveService.kt`                                                                                                                                        | 前台服务                                       |
| `LingSpeechRecognition.kt`、`LingSegmenter.kt`、`LingSegmentCoordinator.kt`、`LingAacEncoder.kt`、`LingAudio.kt`、`LingResponseParser.kt`、`LingKeyStore.kt` | Ling 录音、切段、编码、请求、解析、key 存储    |

Kotlin 单测在 `android/src/test/`。

### 其他

- Ling key 设置页：`packages/app/src/screens/settings/voice/voice-page.tsx`。
- 上屏浏览器标签：`packages/app/src/desktop/browser/pane/index.tsx`（WebView）；下屏打开入口 `console/open-browser-target.ts`。
- 脚本：`scripts/thor/`（`env.ps1`、`adb.ps1`、`gradle.ps1`、`build-fast.ps1`、`build-poc.ps1`、`dev-loop.ps1`、`smoke.ps1`、`pad-diag.ps1`、`upstream-report.mjs`），用法见 BUILD.md。
- 交互原型（只定布局和交互，外观以 DESIGN.md 为准）：`prototypes/thor-p2/thor-p2.html`。
