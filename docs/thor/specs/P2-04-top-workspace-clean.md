# P2-04：上屏工作区净化

> 作者：总设计师。状态：定稿（2026-11-08），等 P2-02 合进 `thor` 后开工。
> 依据：`docs/thor/design/P2-UX.md`（定稿）第 3 节"上屏"；`docs/thor/design/P2-reuse-map.md` 第 5 节（做法和上游入口都在这一节）；`docs/explorer-sidebar.md`；`docs/expo-router.md`（改 `_layout.tsx` 前必读）。
> 级别：轻量。只改 JS，公司做；真机验证攒到关口 A 前，由家里统一做。完成后 Terra 只读审查（关注单屏回退和 tab 保留）。

## 目标

双屏时，上屏只剩工作区标签栏和当前标签的内容（agent 会话、终端、文件预览），左侧边栏和右侧 Explorer 都不显示，也打不开；单屏时，用户原来的布局和偏好完全不变。

## 范围

- 用 P2-02 的 `isDualActive` 作为唯一条件，在 `app/_layout.tsx` 的 chrome 计算和 `screens/workspace/workspace-screen.tsx` 的 Explorer 和头部渲染里，算出一个"Thor 双屏覆盖"值：双屏时左侧边栏为 hidden，Explorer 的 `isOpen` 为 false，并关掉上屏打开侧栏的入口和手势。
- **复用 focus mode 的呈现分支，但不调用 `toggleFocusMode`**，也不显示"退出专注"按钮。
- **不持久化**任何由双屏造成的隐藏状态；`isDualActive` 变为 false 时，覆盖立即消失，恢复用户原来的偏好。
- 保留 tab store 里的所有 tab（包括 Explorer 里的），只是不显示 dock。
- 不改 Expo route 结构，不强开 web 的 SplitContainer；上屏保持原生 single-pane 宽屏布局。
- 上游文件只做薄接入，每处加 `// THOR(top-clean): …` 注释；开关关闭时上游路径不变，也不求值 `src/dual-screen/`（照 P2-02 和 P2-03 的写法）。

### 不做

- 下屏任何内容（P2-20、P2-05）。不移动 SidebarModel 的数据 owner（工作区快捷键的 target 发布仍留在上屏）。

## 步骤

1. 读依据里的文档和第 5 节列出的文件：`stores/panel-store/index.ts`、`app/_layout.tsx`（focus mode 计算处）、`workspace-screen.tsx`（Explorer 和头部）、`workspace-desktop-tabs-row.tsx`（退出专注按钮）、`workspace-tabs/explorer-sidebar.ts`。
2. 先写单元测试：覆盖值只依赖 `isDualActive`；双屏 → 单屏时恢复原偏好；用户在单屏打开的 dock 和 Explorer，经过一次双屏后仍是打开的；tab 数量不变。
3. 实现。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-04/SUMMARY.md`：

- [ ] 改了哪些上游文件、各多少行，以及"开关关闭或单屏时行为不变"的依据（测试名和代码位置）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 真机验证清单（给家里用）：双屏时上屏没有侧边栏和 Explorer，左滑、右滑和菜单都打不开；关下屏后，原来的侧边栏和 Explorer 状态恢复；标签都在。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。如果发现不调用 `toggleFocusMode` 就做不到隐藏，先停下报告。

## 交付

分支 `p2-04-top-clean`（从当时的 `origin/thor` 切出，先 `git merge origin/main`），小步提交，push。最后回复不超过 10 行。
