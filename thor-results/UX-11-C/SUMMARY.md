# UX-11 C：下屏长按菜单 —— 交接说明

> 分支 `ux11-c`（基线 `origin/v040-rc` @ `86327e2bd`），worktree `.thor-tmp/ux11-c`，不碰设备。
> 没重启 daemon、没改 daemon 配置、没跑 CLI onboarding、没动 `artifacts/thor-v*.apk`。

**结论先行**：首页提醒行加上了上游同款 ⋮，和"状态"行的 ⋮ 一样弹**上游工作区菜单** `SidebarWorkspaceMenu`；
长按行、焦点在行上长按 A 弹同一个菜单。菜单项全是上游的，双屏下只在最前面加一项"上屏打开"。
"项目"标签没动（B 会话在重做）。**未验证**：真机触摸长按手感、sheet 视觉。

## 复用的上游件

- `components/sidebar/sidebar-workspace-menu.tsx`：菜单本体（复制路径/分支、重命名、已读/未读、标签、打开目录、归档）。
- `dual-screen/console/workspace-menu-button.tsx`：下屏已有的 ⋮ 包装（`ConsoleWorkspaceMenuButton`）。
- 上游没有 agent 行菜单：`components/sidebar/` 里带 ⋮ 的只有工作区行与项目 kebab，`agent-list.tsx` 只有一键归档。
  按澄清，提醒行/状态行都弹其**工作区**的菜单，不另做菜单。

## 改动（薄接入，均带 `// THOR(ux-11`)

- `components/sidebar/sidebar-workspace-menu.tsx`：加可选 `extraItems?: ReactNode`，渲染在菜单项之前。
- `console/workspace-menu-button.tsx`：⋮ 支持受控 `open`/`onOpenChange`；新增 `ConsoleOpenOnTopMenuItem`（"上屏打开" → `navigateToAgent`）。
- `console/reminders-model.ts`：提醒多带 `workspaceEntry`（`createSidebarWorkspaceEntry`，与侧边栏同一构造）。
- `console/home-reminder-row.tsx`：右侧加 ⋮（仅当有 workspaceEntry），行长按弹同一菜单。
- `console/tabs/status-tab.tsx`：行内 ⋮ 受同一个开关控制，行长按弹同一菜单；"上屏打开"取该工作区 activity 的 agent。
- `console/row-menu.ts`（新）：按焦点 id 注册"这行的菜单"，`ROW_MENU_HOLD_MS = 500`（触摸与 A 同一个数）。
- `keys/a-long-press.ts`（新）+ `keys/thor-key-host.tsx`：A 按下即接管，500ms 后开菜单；短按仍走 `focus-activate`。
  弹层已开、审批卡、焦点陷阱、终端正在吃面键、无光标时一律放行给键表。

## 已知限制（需裁决）

- 菜单弹出后**十字键/A 在菜单内不走**：下屏菜单是上游 sheet，内容经 portal 传送出 `ThorFocusScope`，键表在
  `overlayVisible` 下只认 B（关浮层）。现有 ⋮ 菜单同样如此，不是本次回归；要补需改上游 `MenuSurface` 提供焦点 bridge。
- 提醒行的 agent 不在本机已知工作区时没有 ⋮、也没有长按菜单（没有工作区可归属）。
- 提醒行保留了原箭头，"展开"视觉未改。

## 验证

- `npx vitest run src/dual-screen`（packages/app）：88 文件 / 763 例全过（含新增 6 个测试文件/用例组）。
- `npx tsgo --noEmit`（packages/app）：无输出。`oxfmt --check` 改动文件、`npx eslint` 改动文件：无新增 error
  （`focusable.ref` 的 ref-during-render error 与 `import/first` warning 在上游未改文件里同样存在）。
- `git diff --check`：干净。根 `tsgo --noEmit` 在 `scripts/*` 有既有报错，与本次改动无关。
