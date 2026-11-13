# UX-11 C：下屏长按菜单 —— 交接说明

> 分支 `ux11-c`（基线 `origin/v040-rc` @ `86327e2bd`），worktree `.thor-tmp/ux11-c`，不碰设备；没重启 daemon、
> 没改 daemon 配置、没跑 CLI onboarding、没动 `artifacts/thor-v*.apk`。

**结论先行**：首页提醒行加上了上游同款 ⋮，和"状态"行的 ⋮ 一样弹**上游工作区菜单** `SidebarWorkspaceMenu`；长按行、
焦点在行上长按 A 弹同一个菜单。菜单项全是上游的，双屏下只在最前面加一项"上屏打开"。菜单弹出后十字键上下走、
A 执行、B 关闭（裁决后半段已补）。"项目"标签没动（B 会话在重做）。**未验证**：真机手感、sheet 内 ring 的视觉位置。

## 复用的上游件

- `components/sidebar/sidebar-workspace-menu.tsx`（菜单本体）+ 下屏已有的 ⋮ 包装 `ConsoleWorkspaceMenuButton`。
- 上游没有 agent 行菜单：带 ⋮ 的只有工作区行与项目 kebab。按澄清，提醒行/状态行都弹其**工作区**的菜单。

## 改动（薄接入，均带 `// THOR(ux-11`）

- 菜单内容：`sidebar-workspace-menu.tsx` 加可选 `extraItems`；`workspace-menu-button.tsx` 支持受控 `open`，
  新增 `ConsoleOpenOnTopMenuItem`（"上屏打开" → `navigateToAgent`）。
- 数据/行：`reminders-model.ts` 提醒带 `workspaceEntry`（`createSidebarWorkspaceEntry`）；`home-reminder-row.tsx`
  加 ⋮ + 行长按，`tabs/status-tab.tsx` 的 ⋮ 受同一开关控制 + 行长按。
- 手柄：`console/row-menu.ts`（按焦点 id 注册这行的菜单）、`keys/a-long-press.ts`（A 按 500ms，短按仍 `focus-activate`）、
  `keys/thor-key-host.tsx`。弹层已开/审批卡/焦点陷阱/终端吃面键/无光标时放行给键表。
- **菜单内的十字键/A**：R2-03 的 `contextBridge` 路子。`components/ui/sheet-content-bridge.tsx`（新）让调用方
  拿到 portal 另一侧的 sheet 内容，`menu-surface.tsx` 在 `MenuSheetSurface` 里套上它；`MenuItem` 经
  `focus-slot.tsx` 新增的 `FocusSlotProvider`/`useFocusSlot` 把自己交给 slot。
  `dual-screen/console/menu-sheet-focus.tsx` 在下屏注册这个桥：内容包进 `useThorFocusTrapBridge`（键表因此把
  十字键/A 交给浮层，B 仍是关浮层），每行包成 `ThorFocusTarget`，并就地画 `ThorFocusRingLayer`（根层的环会被
  sheet 挡住，卡 R1-02）。首项即落点，只在下屏生效，其他浮层与上屏不受影响；`docs/menus.md` 记了这个 seam。

## 已知限制（需裁决）

- 菜单高过 sheet 时不自动滚动（`MenuSheetScrollView` 没把滚动口交给焦点体系），十字键可落到看不见的行。
- 提醒行的 agent 不在本机已知工作区时没有 ⋮、也没有长按菜单。

## 验证

- `npx vitest run --project unit src/components/ui src/dual-screen`：122 文件 / 983 例全过（新增 4 个测试文件：
  bridge 默认值、`MenuItem` 走 slot、sheet 套桥、下屏 trap 与 ring）。
- `npx tsgo --noEmit`（packages/app）：无输出。改动文件 `oxfmt --check`、`oxlint`：0 warning / 0 error。
- 浏览器 project（`*.browser.test.tsx`）没跑：本机没有 Playwright 的 chromium。根 `tsgo` 在 `scripts/*` 的既有报错与本次无关。
