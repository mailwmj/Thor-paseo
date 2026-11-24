# Thor 文档索引和代码地图

## 文档

| 文件                                                 | 内容                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| [SPEC.md](SPEC.md)                                   | 现行产品规格：设备事实、技术主线、上下屏、实体键、语音、通知     |
| [DESIGN.md](DESIGN.md)                               | 下屏视觉与组件规范：颜色、字号、尺寸、焦点环                     |
| [BUILD.md](BUILD.md)                                 | 工具链、构建、正式包、安装、双屏和 Ling 验收、日志               |
| [UPSTREAM-PORT.md](UPSTREAM-PORT.md)                 | 从上游移植功能：分析、冲突原则、检查清单、THOR 标记约定          |
| [PLAN.md](PLAN.md)                                   | 目标、原则、阶段、进行中的卡片、决策记录                         |
| [HANDOFF.md](HANDOFF.md)                             | 协调者交接：角色、当前状态、进行中的工作、已知问题               |
| [agents/DISPATCH.md](agents/DISPATCH.md)             | 派活配置（方法见 `team-lead` skill）                             |
| [agents/lesson.md](agents/lesson.md)                 | 派活经验（按主题归类）                                           |
| [agents/pi-user-AGENTS.md](agents/pi-user-AGENTS.md) | pi agent 的用户级准则（安装到家里的 `~/.pi/agent/AGENTS.md`）    |
| [voice-ux-research.md](voice-ux-research.md)         | Ling 接口能力边界                                                |
| [WEBSITE.md](WEBSITE.md)                             | 产品网站规划：定位、叙事、页面结构、逐屏文案、素材、表述边界     |
| `assets/`                                            | GitHub 首页与文档配图（双屏对比、键位图、架构图、实拍/社交预览） |
| `specs/`                                             | 只放**进行中**的任务卡；合并后删除，结论并入 SPEC 或 PLAN        |

代码注释里的卡号（`P2-xx`、`UX-v2 R1-05`、`P2-UX §n`）指已删除的历史任务卡和设计稿，原文用 `git log --all --oneline -- 'docs/thor/specs/P2-34*'` 之类找到提交后 `git show <提交>:<路径>` 查看。

## 代码地图

### `packages/app/src/dual-screen/`

| 目录 / 文件              | 作用                                                                                 | 入口                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `register.ts`            | 注册下屏组件 `PaseoBottomScreen`，启用原生双屏（`packages/app/index.ts` 按开关调用） |                                                                                                  |
| `bottom-screen-root.tsx` | 下屏根                                                                               | `bottom-screen-providers.tsx`（下屏 Provider 树、`BOTTOM_PORTAL_HOST`）                          |
| `top-host.tsx`           | 上屏挂载：按键、摇杆、双屏状态、保活、通知                                           |                                                                                                  |
| `native*.ts`             | JS ↔ 原生桥（`native.android.ts` 是真实实现，`native.ts` 是其他平台的空实现）        | `native-contract.ts`                                                                             |
| `dual-screen-store.ts`   | 双屏状态快照、`useDualActive`、`useBottomImeInset`                                   | `dual-screen-connection.ts`、`keep-alive.ts`                                                     |
| `console/`               | 下屏外壳、标签和各页的 view-model                                                    | `console-shell.tsx`、`console-tabbar.tsx`、`console-tab-store.ts`、`reminders-model.ts`          |
| `console/tabs/`          | 状态、用量、更多、文件页                                                             | `status-tab.tsx`、`usage-tab.tsx`、`more-tab.tsx`、`files-page.tsx`                              |
| `console/conversation/`  | 下屏对话页                                                                           | `open-conversation.ts`（唯一入口）、`bottom-conversation.tsx`、`open-on-top.ts`                  |
| `console/approval/`      | 审批卡和接管                                                                         | `bottom-approval-card.tsx`、`approval-takeover-host.tsx`、`bottom-approval-store.ts`             |
| `composer/`              | 下屏输入区、终端键栏                                                                 | `bottom-composer.tsx`、`terminal-composer.tsx`、`new-workspace-composer.tsx`                     |
| `keys/`                  | 实体键和摇杆路由、键位绑定                                                           | `key-table.ts`、`apply-intent.ts`、`thor-key-host.tsx`、`thor-stick-host.tsx`、`pad-bindings.ts` |
| `focus/`                 | 下屏焦点环                                                                           | `focus-store.ts`、`thor-focus-scope.tsx`（`useThorFocusable`）、`thor-focus-ring.tsx`            |
| `overlays/`              | 下屏弹层、确认框、审批抢占                                                           | `surface-compact.ts`、`bottom-confirm-dialog-host.tsx`、`approval-preemption.tsx`                |
| `speech/`                | Ling 语音的 JS 侧和录音卡片                                                          | `speech-session.ts`、`speech-insertion.ts`、`bottom-voice-overlay.tsx`                           |
| `notifications/`         | 本地通知和点通知打开 agent                                                           | `connect.ts`、`tap-open.ts`                                                                      |
| `settings/`              | 双屏设置页的辅助（手柄页焦点陷阱）                                                   | `gamepad-focus.tsx`                                                                              |
| `top/`                   | 上屏辅助：工作区身份、草稿镜像、屏幕常亮                                             | `workspace-identity.tsx`、`draft-mirror.tsx`、`screen-awake.ts`                                  |
| `shared/`                | 共享实例、当前可见工作区、尺寸常量、按键提示                                         | `instances.ts`、`visible-workspace.ts`、`thor-ui.ts`、`key-hint.tsx`                             |

### 薄接入（`packages/app/src/` 根，上游文件可以静态 import）

- `dual-build-flag.ts`：`THOR_DUAL_ENABLED`（读 `EXPO_PUBLIC_THOR_DUAL`）。
- `dual-build-mount.tsx`：`ThorDualMount`，在 `src/app/_layout.tsx` 挂载上屏部分；点通知打开 agent。
- `dual-overlays.ts`：上游文件调用 Thor 功能的通用桥（浮层布局、确认框、浏览器、滚动接管、草稿镜像、工作区身份、语音等），开关关闭时返回空实现。
- `dual-top-clean.ts`：`useIsThorDualActive` / `getIsThorDualActive`，以及双屏时隐藏上屏侧边栏和 Explorer 的 `resolveThorClean*` 判断。

上游文件里的其他改动都带 `THOR(` 标记（`packages/app/src` 里约 170 个文件），`node scripts/thor/upstream-report.mjs` 列出全部。

### 原生 `packages/app/modules/paseo-dual-display/android/src/main/java/sh/paseo/dualdisplay/`

| 文件                                                                                                                                                         | 作用                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `PaseoDualDisplayModule.kt`                                                                                                                                  | Expo 模块：状态快照、保活、Ling 录音、按键转发 |
| `BottomPresentation.kt`、`BottomScreenHost.kt`                                                                                                               | 下屏 Presentation 窗口和第二个 ReactSurface    |
| `DisplayTopology.kt`                                                                                                                                         | 选下屏、`dual_screen_display_mode` 常量        |
| `InlineImeOptions.kt`                                                                                                                                        | 双屏输入框关闭输入法全屏编辑框                 |
| `GamepadKeyRouter.kt`、`GamepadKeys.kt`、`GamepadStick.kt`、`GamepadHat.kt`                                                                                  | 两个窗口的手柄键、摇杆、HAT                    |
| `KeepAliveService.kt`                                                                                                                                        | 前台服务                                       |
| `LingSpeechRecognition.kt`、`LingSegmenter.kt`、`LingSegmentCoordinator.kt`、`LingAacEncoder.kt`、`LingAudio.kt`、`LingResponseParser.kt`、`LingKeyStore.kt` | Ling 录音、切段、编码、请求、解析、key 存储    |

Kotlin 单测在 `android/src/test/`。

### 检查与契约

| 改到这些文件                                                                                       | 必跑的契约测试                                                                                         |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `vitest.config.ts`                                                                                 | `cd packages/app && npx vitest run --project unit vitest-environment.test.ts`                          |
| `.github/workflows/ci.yml`、`.github/ci-paths.yml`                                                 | `node --test scripts/ci-workflow.test.mjs`                                                             |
| `scripts/oxlint/paseo-plugin.mjs`、`.oxlintrc.json`                                                | `node --test scripts/oxlint/paseo-plugin.test.mjs`                                                     |
| `packages/app/src/dual-*.ts(x)` 或上游文件对 `dual-screen/` 的引用                                 | `cd packages/app && npx vitest run --project unit src/thor-checks/dual-screen-import-boundary.test.ts` |
| `scripts/thor/upstream-report.mjs`、`.lefthook/pre-push/thor-upstream-markers.mjs`、`lefthook.yml` | `node --test scripts/thor/upstream-report.test.mjs`                                                    |

### 其他

- 设置页：Ling key `packages/app/src/screens/settings/voice/voice-page.tsx`；手柄键位 `packages/app/src/screens/settings/gamepad/gamepad-page.tsx`。
- 上屏浏览器标签：`packages/app/src/desktop/browser/pane/index.tsx`（WebView）；下屏打开入口 `console/open-browser-target.ts`。
- 正式包版本：`packages/app/thor-release.json`（`app.config.js` 和 `build-release.ps1` 共用）。
- 脚本：`scripts/thor/`（`env.ps1`、`adb.ps1`、`gradle.ps1`、`build-fast.ps1`、`build-poc.ps1`、`build-release.ps1`、`dev-loop.ps1`、`smoke.ps1`、`pad-diag.ps1`、`init-worktree.sh`、`upstream-report.mjs`、`upstream-report.test.mjs`；`lib.ps1` 是共用函数，`local.example.ps1` 是本机覆盖模板），用法见 BUILD.md。
- 交互原型（只定布局和交互，外观以 DESIGN.md 为准）：`prototypes/thor-p2/thor-p2.html`。
