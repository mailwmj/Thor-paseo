# P2-03：跨 root 共享身份和可见工作区

2026-11-08。分支 `p2-03-cross-root`。任务卡：`docs/thor/specs/P2-03-cross-root-identity.md`。

代码提交：`acb725007`（Provider 注入）、`5173badce`（editor owner）、`7ee10e87d`（共享实例、可见工作区、开关隔离）。合并 `origin/main` 的提交为 `29d8501c1`；仅派活文档发生冲突，保留详细脚本用法，将脚本所在分支更新为 `thor`。合并带入的 Markdown 按提交钩子要求格式化。

## A、B、C

- A：`src/dual-screen/shared/instances.ts` 持有唯一的 `sharedRootInstances`，包含 dispatcher、registry、sessions。三个上游 Provider 都接受可选实例；上屏只在 `EXPO_PUBLIC_THOR_DUAL=1` 时注入。下屏 Provider 树按卡片要求留给 P2-05。
- B：只有上屏已匹配、`isRouteFocused` 的工作区发布 selection / ready。ready 要求路由状态为 ready、工作区和 layout 已 hydration、工作目录存在；离线、启动未就绪、工作区不存在时为 false。每次发布生成独立 token，旧 owner 清理不会删除新值。没有发布者时为 `{ selection: null, ready: false }`，不会恢复旧的 retained workspace。
- C：保留单 editor 槽，不新增 surface 状态副本。`attachEditor` 本身是当前插入目标的入口；每次注册现在有独立 token，即使两次注册同一 editor 对象也不会误清理。上屏 `insertCommand` 可以驱动当前下屏注册的 editor。组件实际搬迁和按 `isDualActive` 决定挂载哪一屏由 P2-06 实现。

`WorkspaceComposerEditingSessionsProvider` 的 `tabIds` 变为可省略：上屏继续传全部 pane tab 和 sheet tab；下屏省略该 prop，effect 不调用 retain。上屏全集来源为 `workspace-screen.tsx:3631`，保留既有清理位置，不让下屏当前单个 tab 充当全集。

## 上游改动和默认行为

以下行数相对合并后的基线 `29d8501c1`，使用 `git diff --numstat 29d8501c1 7ee10e87d -- packages/app`；新增 / 删除分别列出。

| 文件（相对 packages/app）                                  | 新增 / 删除 | 不注入时行为不变的理由 / 相关测试                                                                                                                                                                                |
| ---------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/keyboard/keyboard-action-dispatcher-context.tsx`      | 10 / 3      | 不传 dispatcher 时仍由 ref 创建并保留本地 dispatcher；`keeps uninjected roots isolated`                                                                                                                          |
| `src/command-center/provider.tsx`                          | 10 / 3      | 不传 registry 时仍由 ref 创建本地注册表；`starts uninjected roots with their own empty registry`                                                                                                                 |
| `src/composer/editing-session/index.tsx`                   | 27 / 6      | 不传 sessions 时仍由 useState 创建本地集合；已有上屏调用仍传全部 tabIds；`keeps uninjected roots' editing state independent`、`drops sessions for closed tabs and keeps retained ones`。editor token 是 C 的修复 |
| `src/app/_layout.tsx`                                      | 20 / 5      | 开关关闭时三个注入 prop 都为 undefined；布局树沿用本地实例，不挂 Thor host                                                                                                                                       |
| `src/screens/workspace/workspace-screen.tsx`               | 25 / 0      | 新 effect 在开关关闭时立即返回；原有路由、记忆选择、tab、retention 和 fullscreen 逻辑不变                                                                                                                        |
| `index.ts`                                                 | 9 / 4       | 移除无条件 PoC import / startup；关闭正式开关时不注册下屏，不加载原生桥                                                                                                                                          |
| `src/keyboard/keyboard-action-dispatcher-context.test.tsx` | 62 / 0      | 新增注入与默认隔离测试                                                                                                                                                                                           |
| `src/command-center/provider.test.tsx`                     | 51 / 0      | 新增两棵 Provider 树读取同一注册表与默认空表测试                                                                                                                                                                 |
| `src/composer/editing-session/provider.test.tsx`           | 81 / 0      | 新增共享会话、默认隔离、上屏命令插入下屏 editor 测试                                                                                                                                                             |
| `src/composer/editing-session/index.test.ts`               | 25 / 0      | 新增同一 editor 对象重复注册的 owner 回归测试；原有 6 项保留                                                                                                                                                     |

所有上游实现接入均带 `THOR(cross-root-shared)` 注释。未修改 `src/dual-screen/bottom-screen-root.tsx`、`native*.ts`、`poc*`、`overlay-lab/` 或 `packages/app/modules/`；共享新增文件集中在 `src/dual-screen/shared/`。未修改 navigation-active-workspace-store：它的 remembered selection 不参与本卡发布。

## 测试与检查

- [x] 先测试后实现：dispatcher 注入测试先报 `expected false to be true`；同对象 editor 重注册测试先报 `lower draft` 未插入 `/review`；可见工作区测试先报模块不存在。原始失败记录见 [dispatcher-red](checks/dispatcher-red.txt)、[editor-red](checks/editor-red.txt)、[visible-workspace-red](checks/visible-workspace-red.txt)。
- [x] 仅运行本卡改过的 5 个测试文件，合计 **19 项通过**。每次先将输出写入 `/tmp/p2-03-*.log`，随后读取；未运行完整套件。
- [x] `npm run typecheck`：每个代码提交的 pre-commit 都执行根脚本，最终集成提交退出 0，覆盖所有 workspace。
- [x] `npm run lint -- <当次改过的 TS/TSX 文件>`：每个代码提交均通过；最终集成 6 个文件为 0 warnings / 0 errors。
- [x] `npm run format:files -- <当次改过的文件>`，提交时 `npm run format:check:files -- <staged_files>`：全部通过；`git diff --check` 通过。

测试命令在 `packages/app` 下执行，输出归档如下：

| 命令                                                                               | 结果 | 输出                                              |
| ---------------------------------------------------------------------------------- | ---- | ------------------------------------------------- |
| `npx vitest run src/keyboard/keyboard-action-dispatcher-context.test.tsx --bail=1` | 2/2  | [dispatcher](checks/dispatcher.txt)               |
| `npx vitest run src/command-center/provider.test.tsx --bail=1`                     | 2/2  | [registry](checks/registry.txt)                   |
| `npx vitest run src/composer/editing-session/provider.test.tsx --bail=1`           | 3/3  | [sessions-provider](checks/sessions-provider.txt) |
| `npx vitest run src/composer/editing-session/index.test.ts --bail=1`               | 7/7  | [editor](checks/editor.txt)                       |
| `npx vitest run src/dual-screen/shared/visible-workspace.test.ts --bail=1`         | 5/5  | [visible-workspace](checks/visible-workspace.txt) |

可见工作区测试覆盖 A→B→释放 A 保留 B、释放最后 owner 后 false、禁止复活旧 owner、同 selection 离线更新、两端订阅和分别退订。editor 测试覆盖旧注销不清新注册、上屏命令只写当前下屏 editor、注销当前 editor 后不再插入。

完整提交检查输出：[Provider 注入](checks/injection-commit.txt)、[editor owner](checks/editor-commit.txt)、[最终集成](checks/integration-commit.txt)。三次均有 npm typecheck、lint、format 的命令和成功状态。最终针对全部 13 个源码 / 测试文件的 [lint](checks/final-lint.txt) 与 [format 检查](checks/final-format.txt) 也通过。

环境准备：系统 npm 9 的 `npm ci` 失败，改用仓库 `.tool-versions` 对应的 mise Node 22.20.0 / npm 后安装成功。`npm run build:server` 成功，先更新跨包 declarations 再检查类型；没有 Android 编译。首轮集成 lint 指出新增 ready 表达式使巨大工作区函数复杂度超限，已将该表达式放进所属 effect，未增加忽略规则或修改无关逻辑。

## 开关关闭时不求值 Thor 的依据

- `packages/app/index.ts:19`：下屏 root 的 require 和注册在 `EXPO_PUBLIC_THOR_DUAL === "1"` 内；`:28` 的 PoC startup require 也在同样的条件内。删除了原来的静态 PoC import。
- `packages/app/src/app/_layout.tsx:160`：shared instances 和既有 PoC host 均通过正式开关条件 require；关闭时没有 Thor host 元素。
- `packages/app/src/screens/workspace/workspace-screen.tsx:1338`：effect 在正式开关关闭时先返回，再到可见工作区模块的 require。
- `typeof import(...)` 只提供编译期类型，运行时被擦除；上述文件没有剩余的 Thor 静态运行时 import。也没有改用 `useLastWorkspaceSelection` 间接加载 Thor。

这是 JS 源码路径证据，未做 APK / Metro 验证。

## P2-06：上屏 fullscreen 读者

以下为代码提交 `7ee10e87d` 的位置；这些位置本卡均未改动 fullscreen 行为。

| 位置                                                                                                         | 当前影响                                                                                                |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `src/screens/workspace/workspace-screen.tsx:3655`                                                            | `useComposerTabFullscreen` → compact header 隐藏和浮动布局；共享下屏 fullscreen 后要避免改变上屏 chrome |
| `src/panels/agent-panel.tsx:1097`、`:1240`、`:1311`                                                          | session fullscreen 传给 ChatSurface / ComposerDock，改变上屏 dock 布局                                  |
| `src/composer/draft/workspace-tab.tsx:370`、`:580`                                                           | 隐藏 import pill；draft composer 的同一 session 供 dock 使用                                            |
| `src/composer/index.tsx:1394`、`:2315`–`:2331`、`:2445`–`:2461`                                              | composer 拉伸、inline padding、queue / error / autocomplete 可见性                                      |
| `src/composer/input/input.tsx:1339`、`:1437`、`:1450`、`:2309`–`:2340`                                       | presentation、height 回调和输入布局；向 InputPresentation 传 fullscreen                                 |
| `src/composer/input/presentation.tsx:68`、`:89`–`:139`                                                       | fullscreen 退出按键 scope、输入主体和发送栏                                                             |
| `src/composer/dock/index.native.tsx:132`–`:230`、`src/composer/dock/internal/fullscreen.native.tsx:12`–`:35` | 接收 fullscreen prop，改变 native slot / IME reservation 和 footer 位移                                 |
| `src/screens/new-workspace-screen.tsx:1604`–`:1605`                                                          | 新建工作区的 terminal/chat session fullscreen；属于独立新建页，P2-08 接入时也须核对                     |

`setFullscreen` 仍广播同会话的所有监听者；不能依靠两屏各自的 Provider 隔离它。

## P2-05 / P2-06 接入

在 P2-02 的 `bottom-screen-providers.tsx` 中从 `@/dual-screen/shared/instances` 取 **同一个** `sharedRootInstances`，按复用地图顺序传入：

```tsx
<KeyboardActionDispatcherProvider dispatcher={sharedRootInstances.dispatcher}>
  <CommandCenterProvider registry={sharedRootInstances.registry}>
    <ComposerEditingSessionsProvider sessions={sharedRootInstances.sessions}>
      {children}
    </ComposerEditingSessionsProvider>
  </CommandCenterProvider>
</KeyboardActionDispatcherProvider>
```

下屏通过 `@/dual-screen/shared/visible-workspace` 的 `useVisibleWorkspace()` 读取 `{ selection, ready }`，只在 ready 时操作工作区。以相同 workspaceKey / tabId / targetKey / purpose 包 `WorkspaceComposerEditingSessionsProvider` 和 `ComposerEditingScope`，下屏**省略 tabIds**，不调用 publish 或 retain。不新增键源监听器、SessionProvider、runtime bootstrap 或 layout mode 发布者。

P2-06 按 P2-02 的 `isDualActive` 挂唯一活跃 editor：true 在下屏，false 恢复上屏；复用同一 session 和原草稿，不同时挂两个可编辑 Composer。上屏 command link 保留 `insertCommand` 调用即可。

合并 P2-02 时核对 `packages/app/index.ts` 和 `src/app/_layout.tsx`：本卡只为关闭开关时不求值补了 guard；当前基线保留的 PoC 内部仍检查 `EXPO_PUBLIC_THOR_POC`，正式 host / startup 迁移以 P2-02 为准，保留本卡三个实例注入和正式开关边界。没有在本卡提前改动它负责的文件。

未启动 Metro、模拟器、dev daemon，未运行任何 Gradle / APK 编译，未做真实 RN 双 root 挂载或设备验证。Provider 测试用 Node 的 React SSR 建立独立 context 树；owner / 订阅 / editor 测试直接覆盖真实对象。真实下屏装配、effect 生命周期和单屏回退的 UI 证据按任务卡留给 P2-05 / P2-06。
