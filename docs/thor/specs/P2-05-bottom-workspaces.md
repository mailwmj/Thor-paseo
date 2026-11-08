# P2-05：下屏工作区标签

> 作者：总设计师。状态：定稿（2026-11-08）。
> 依据：`docs/thor/design/P2-UX.md`（定稿；开头的规则：**外观符合 Paseo Android 设计规范**，原型只定布局和交互）第 3 节"下屏的功能入口 → 工作区"；`docs/thor/design/P2-reuse-map.md` 第 2.2 节（"侧边栏并非无路由组件"一段）和第 4.3 节；P2-20 的控制台外壳（`packages/app/src/dual-screen/console/`）。
> 级别：轻量。只改 JS，公司做；真机验证并入下一批。

## 目标

下屏"工作区"标签里列出所有项目 → 工作区 → agent，带状态；需要处理的排在前面。选中一个 agent，上屏切到它的会话标签；选中一个工作区，上屏切到这个工作区。

## 范围

- **复用侧边栏的内容层**，不搬整个 drawer 壳：`SidebarWorkspaceList`、`SidebarStatusWorkspaceList`（`components/sidebar/`）里的行组件和状态分组。它们内部读 `usePathname` 和 `useActiveWorkspaceSelection`（路由依赖），要把"当前选中的工作区"改为**通过 props 注入**；原来的上游调用点继续用路由提供的值，行为不变。下屏传入 P2-03 的 `useVisibleWorkspace()`。
- 状态不重写：`utils/sidebar-agent-state.ts` 的 `STATUS_BUCKET_ORDER`、`hooks/sidebar-status-view-model.ts`。每个项目内，需要输入（等待审批、提问）→ 失败 → 需要注意（刚完成未读）→ 运行中 → 已完成。
- 选中 agent：`navigateToAgent`；选中工作区：`navigateToWorkspace`（都是模块级函数，复用地图 4.3）。下屏不自己拼路由 URL。
- 当前上屏可见的工作区和 agent 在列表里高亮（用 `useVisibleWorkspace()` 和 layout store 派生，不复制一份 activeAgentId）。
- 子 agent 的展示沿用 `subagents/track.tsx` 的行和 selector；不能把 provider 子 agent 当成可发送消息的普通 agent。
- 外观：直接用侧边栏的行组件和 token；可点区域至少 40dp（D6）；没有说明文字。

### 不做

- 手柄十字键在列表里移动（P2-14）；新建工作区或 agent（P2-08）；归档、重命名等菜单操作（保留侧边栏原有的菜单就行，不新增）。
- 不改 `bottom-screen-providers.tsx` 的 provider 顺序；不挂 Router 或 SessionProvider。

## 步骤

1. 读依据和上面列出的组件。
2. 先写测试：上游调用点不传新 props 时行为不变；下屏注入的选中工作区生效；排序；点击调用 `navigateToAgent` / `navigateToWorkspace` 的参数正确。
3. 实现：先做上游组件的 props 注入（薄接入，`// THOR(bottom-workspaces): …` 注释），再在 `dual-screen/console/` 下接到"工作区"标签。
4. 写结果报告。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-05/SUMMARY.md`：

- [ ] 改了哪些上游组件、各多少行，以及"上游调用点行为不变"的依据（测试名）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 每个界面元素复用了哪个现有组件或 token（文件:行号）；新写样式的地方单独列出并说明理由。
- [ ] 真机验证清单（给家里用）：下屏工作区标签列出所有项目和 agent，需要处理的在前；点 agent 上屏切到它的会话；点另一个工作区上屏切过去；当前上屏的工作区和 agent 高亮；单屏时侧边栏和原来一样。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。如果侧边栏组件不改上游行为就无法注入选中状态，先停下报告。

## 交付

分支 `p2-05-bottom-workspaces`，小步提交，push。最后回复不超过 10 行。
