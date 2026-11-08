# P2-03：跨 root 的共享实例和当前工作区

> 作者：总设计师。状态：定稿（2026-11-08）。
> 依据：`docs/thor/design/P2-reuse-map.md` 第 2.1 节（表格的"编辑会话""快捷键、命令中心"两行）、第 3.1 节（状态归属表的第一行和第三行，以及 ComposerEditingSession 只有一个 editor 槽的说明）、第 4.1 和 4.4 节；`docs/thor/specs/P2-02-dual-state-fallback.md`（并行进行，开关名和下屏 provider 树由它定）。
> 级别：轻量。只改 JS，公司电脑做，不需要真机；真机效果在 P2-05 和 P2-06 接入真实下屏内容时验证。

## 目标

让两个 RN root 用**同一个**键盘动作 dispatcher、命令中心注册表和编辑会话集合，并且由上屏**唯一**发布"当前可见的工作区"。下屏后面的卡（工作区列表、输入区、手柄）都基于这些共享对象，不再各自 new 一份。

## 基线和分支

`origin/thor`（`96d557eae`）。在独立的 worktree 里新建分支 `p2-03-cross-root`，开工时先 `git merge origin/main`。同一时间，家里在 `p2-02-dual-state` 上改 `packages/app/src/dual-screen/` 和原生模块。

## 范围

### A. 可注入的共享实例

- `KeyboardActionDispatcherProvider`（`keyboard-action-dispatcher-context.tsx`）、`CommandCenterProvider`（`command-center/provider.tsx`）、`ComposerEditingSessionsProvider`（`composer/editing-session/index.tsx`）现在都在 Provider 里自己 new 实例。给它们加一个**可选**的外部实例参数；不传时行为和现在完全一样。
- 新建一个 Thor 模块（放在 `packages/app/src/dual-screen/shared/`），负责创建并持有这三个对象，上屏和下屏的 Provider 从这里拿同一个实例。
- 上屏只在双屏开关打开时才传入共享实例；开关关闭时，上游代码路径不变，也不求值 `src/dual-screen/` 下的模块（与 P2-02 的 A 节一致，开关名 `EXPO_PUBLIC_THOR_DUAL`）。
- 编辑会话的清理（`sessions.retain`）**只由上屏执行**，用上屏全部 tab 的集合；下屏绝不调用 retain，避免把其他 tab 的编辑状态删掉（复用地图 3.1）。

### B. 当前工作区的唯一发布者

- 在上屏已匹配、并且 `isRouteFocused` 的工作区边界（`workspace-screen.tsx` 里），发布"当前可见工作区的 selection + ready"，用 owner token 注册；清理时只有 token 相同才清除，后挂载的 owner 不会被先卸载的旧 owner 清掉。
- 下屏只订阅，不发布。
- `useLastWorkspaceSelection` 的记忆值不等于当前可见工作区，不能当作 ready。启动、离线、没有工作区时 ready 为 false。

### C. 编辑器槽位的规则（只定规则和测试，不搬组件）

- `ComposerEditingSession` 只有一个 editor 槽。双屏时编辑器只挂在下屏；单屏时恢复上屏。本卡给编辑会话加上"编辑器在哪个 surface"的判断入口（或者确认现有接口已经够用），并用单元测试证明：同一会话里，后注册的 editor 注销时不会清掉新的 editor；上屏命令链接调用 `editingSession.insertCommand` 时，插入到当前注册的那个 editor。
- `setFullscreen` 会通知同一会话的所有监听者（复用地图 4.1）：这张卡只在报告里列出上屏有哪些地方读 fullscreen，改法留给 P2-06。

### 不做

- 不改 `packages/app/src/dual-screen/` 里 P2-02 正在改的文件（`bottom-screen-root.tsx`、`native*.ts`、`poc*`、`overlay-lab/`）和原生模块。把共享实例接进下屏的 provider 树，等 P2-02 合并后在 P2-05 做。
- 不搬任何界面组件，不做手柄映射（P2-13），不做 Select 的 MRU。

## 步骤

1. 读依据里的文档和这几个文件：`keyboard/keyboard-action-dispatcher-context.tsx`、`keyboard/keyboard-action-dispatcher.ts`、`command-center/provider.tsx`、`composer/editing-session/index.tsx`、`stores/navigation-active-workspace-store/index.ts`、`screens/workspace/workspace-screen.tsx`（只看工作区边界和 provider 部分）、`app/_layout.tsx`（provider 挂载处）。
2. 先写单元测试（放进这些模块已有的测试文件，没有就在旁边新建 `*.test.ts(x)`），再改实现：
   - 两个 Provider 拿到同一个注入实例时，在一个里注册的 handler 能被另一个派发到；
   - 不注入时行为不变；
   - 工作区发布者：A 挂载 → B 挂载 → A 卸载，当前值仍是 B；全部卸载后 ready=false；
   - 编辑会话：editor 槽位的注册和注销按 owner 判断。
3. 改实现，上游文件只做薄接入，并在每处加 `// THOR(cross-root-shared): …` 注释。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`。
- 只跑改过的测试文件：`npx vitest run <文件> --bail=1`，输出存到 `/tmp/` 再读，不跑整个测试套件。
- typecheck 报跨包类型错误时，先 `npm run build:client` 再判断。
- **本机禁止任何 Gradle 或 APK 编译**，也不要启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-03/SUMMARY.md`（分支上），内容：

- [ ] 每个改过的上游文件和改动行数，以及"不注入时行为不变"的理由（附测试名）。
- [ ] 第 2 步列出的测试都在，并且通过（附命令和输出摘要）。
- [ ] 开关关闭时 `src/dual-screen/` 不会被求值的依据（代码位置）。
- [ ] 上屏读 fullscreen 的位置列表（给 P2-06 用）。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项用 3 种不同思路都失败，就停下报告。不准改验收标准，不准跳过检查。如果发现上游 Provider 不能在不改变现有行为的前提下接受注入，先停下报告，不要绕开。

## 交付

分支 `p2-03-cross-root`，小步提交，push。最后回复不超过 12 行：A、B、C 各一句话；改了哪些上游文件；测试结果；给 P2-05 和 P2-06 的接入说明（下屏 provider 树里要怎么接）。
