# 同步上游 Paseo 的流程

Thor-paseo 是 Paseo 的 fork。上游每天在合 PR，Thor 的改动集中在双屏相关的几个目录，其余上游文件里用 `// THOR(<主题>)` 标出改动点。本文说明什么时候同步、怎么合、合完查什么、什么条件下才准合回 `thor`。

远端约定：`upstream` 指向原版仓库（push 地址已作废，禁止推送），`origin` 是私有仓库。同步分支只推 `origin`，**不推** `upstream`、`thor`、`main`、`ux-v2`。

## 1. 节奏

- **上游每次发稳定版之后同步一次**（`v0.x.y` tag，不是 beta）。
- 另外两个触发条件：上游改了我们依赖的接口（协议、composer 控件、面板/浮层锚定），或者我们准备做一次真机验收之前。
- 两次同步之间如果分叉超过约 150 个上游提交，合并成本明显上升（本次 57 个提交、12 个冲突文件，属可控范围）。
- 同步**不阻塞**手上的卡：同步分支单独开 worktree，不打断 `thor`。

## 2. 开工前

1. `git fetch upstream && git fetch origin`
2. 开 worktree：`git worktree add .thor-tmp/p2-xx-upstream-sync -b sync-upstream-<日期> origin/thor`，`node_modules` 用 junction。
3. 跑盘点脚本，把输出存进结果目录：

   ```bash
   node scripts/thor/upstream-report.mjs                      # 当前分支 vs upstream/main
   node scripts/thor/upstream-report.mjs --base origin/thor    # 切分支之前先看分行情况
   ```

   它给出：分叉点、上游新增提交数、Thor 改过的上游文件及 `THOR(` 标记数、两边都改过的文件（冲突候选）、**没带 THOR 标记的上游改动**（应为 0）。

4. 盘点结果里"没带 THOR 标记"的文件要么补标记，要么在 SUMMARY 里说明为什么不需要（见第 8 节）。

## 3. 合并

```bash
git merge --no-ff upstream/main     # merge，不 rebase：Thor 的历史必须保留
```

**冲突原则**

1. **上游逻辑为准**：上游重构过的函数、组件、props 一律按上游写，不保留旧结构。
2. **Thor 的薄接入重新挂上**：上游换掉的那层，把 Thor 的一行/一个 prop 重新接到新结构上，不改上游的骨架。
3. **冲突大到要改 Thor 设计**（比如上游拿掉了双屏依赖的某个机制）：停下来记录在 SUMMARY，不要硬改，交总设计师裁决。
4. 上游新增/重命名的契约（state 字段、hook 返回值）引起的 Thor 测试失败，改 Thor 的测试与调用方，不改上游。

**node_modules 与 workspace 包**

worktree 的 `node_modules` 通常整目录 junction 到主 worktree，这会让 `@getpaseo/protocol`、`@getpaseo/client` 等 workspace 包解析到**主 worktree 的旧 dist**。跨版本合并时必须让它们指向本 worktree：把根 `node_modules` 逐项 junction，`node_modules/@getpaseo/*` 指向本 worktree 的 `packages/*`（`builtin-plugins` → `plugins/`），各 `packages/*/node_modules` 仍 junction 到主 worktree；然后在本 worktree 里 `npm run build:server-deps` 重建 dist。否则 typecheck 会报一批与合并无关的假错。

## 4. 检查清单（合完立刻跑）

- [ ] `npm run typecheck`（全仓）——0 错
- [ ] `npx vitest run --project unit src/dual-screen`——逐目录全绿
- [ ] 带 `THOR(` 标记的上游文件，其同名/同目录测试逐文件跑一遍
- [ ] 全 `packages/app` 单测（`npx vitest run --project unit`）：确认新增失败只有三类已知环境问题（见第 6 节）
- [ ] `npx oxfmt --check` 与 `npx oxlint` 覆盖本次改动文件（复杂度上限 20，合并后容易超）
- [ ] 提交信息写清"哪些文件冲突、各自怎么解决"
- [ ] 把 `sync-upstream-<日期>` 推到 `origin`

浏览器项目（`*.browser.test.tsx`）本机没有 Playwright 浏览器时跑不了，单独记一笔，不算失败。

## 5. 真机冒烟清单（合回 `thor` 之前，家里电脑上做）

不跑这套不许合回 `thor`：合并过的是别人的代码，只有单测证据不够。

1. 上屏：切换工作区标签、打开/关闭文件树、composer 输入法与发送、审批卡出现与处理。
2. 下屏：5 个标签各进出一次；下屏 composer 发送、按住说话、光标与撤销。
3. 浮层：下屏的菜单、tooltip、组合框、模型选择器**都落在下屏**（这是本次合并最容易回归的一条：上游重写了锚定与浮层框架）。
4. 输入跟随：上屏切标签后，下屏输入发给跟随的 agent；预览标签保持原 agent。
5. 手柄：方向键导航、肩键切换、摇杆滚动（原有行为不退化）。
6. 通知：后台时完成/审批/出错各一条，点开落到正确的 agent。
7. 冷启动一次、切后台再回前台一次，上下屏都能恢复渲染。

## 6. 已知的环境性问题（不是合并失败）

- `src/utils/time.test.ts`、`src/changelog/internal/parse-changelog.test.ts`：断言写死英文月份/星期，中文 locale 的机器上必失败。
- `src/utils/assistant-markdown-image-source.test.ts`、`src/components/markdown/image-source.test.ts`：Windows 下临时目录路径（`\\C:\…`、非 ASCII 目录名）导致读取失败。
- `*.browser.test.tsx`：需要 Playwright 的 Chromium，本机未安装。
- `src/dual-screen` 里个别 30s 超时的用例在机器负载高时会挂，单独重跑一般通过；连续两次失败才当回归。

## 7. 从这次演练看到的常见冲突点

| 文件/模块                         | 上游在做什么                                             | Thor 的那一层                                      | 处理                                                              |
| --------------------------------- | -------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| `components/ui/tooltip.tsx`       | 新的 `anchor.ts` 锚定 + `surfaceFrameStyles` 分帧        | 下屏改用自己的 portal host（F-04），不用系统 Modal | 取上游的定位与分帧；下屏位置换算成 `{left, top}` 再交给同一套样式 |
| `components/ui/menu`、`combobox`  | 浮层框架统一（presentation/placement）                   | `overlayCompactLayout` 把下屏固定成 sheet          | 上游结构 + Thor 的 prop 透传                                      |
| `composer/agent-controls/*`       | features → `ComposerControls` / option controls 重构     | `overlayCompactLayout`、下屏 sheet 形态            | 整文件按上游重写，再把 Thor 的 prop 逐处重新挂上                  |
| `composer/index.tsx`、`input.tsx` | composer 内部拆分（text source、trailing disc、toolbar） | 单行 dock、下屏尺寸、下屏路由守卫                  | 上游主体 + Thor 的单个条件/变量，靠 `hasText` 之类重新接          |
| `git/diff-pane.tsx`               | `treeFiles` 成为必需 props                               | 下屏 Git 标签只读树                                | 上游 contract，改 Thor 的测试 mock                                |
| `stores/session-store.ts`         | 新增 `agentTimelineUnsettledTurn` 等 state 字段          | 下屏测试自造 `SessionState`                        | 补字段（这是反复出现的：上游加 state 就要补 mock）                |
| `screens/workspace/*`             | 头部 chrome 重排（`WindowChromeSafeArea`）               | 上屏紧凑头部自己处理 inset                         | 上游传值 + Thor 的 `style`（紧凑时不加 padding）                  |

规律：**冲突几乎都发生在"上游重构了一个我们薄薄包了一层的组件"，而不是 Thor 自己的目录**。所以 Thor 的接入点越薄越好；`packages/app/src/dual-screen/` 里的东西从不冲突。

## 8. THOR 标记

上游文件里只要动了逻辑，就在改动处（或该组改动的第一行上方）写一行 `// THOR(<主题>): <为什么>`。主题用卡号（`ux-v2 U-02`、`P2-24`）或模块名（`bottom-overlays`、`build-tooling`）。注释里写"为什么需要这行"，不要复述代码。

- 一个文件的改动分成互不相干的几块时，每块各自一条；同一块只写一条，不逐行标。
- i18n 资源文件（`packages/app/src/i18n/resources/*.ts`）在上游对象里加了键，就在 `console:` 块上方放一条汇总说明（列出涉及的卡），因为键分散整个文件。
- 纯测试文件也标：测试保护的是 Thor 的行为，上游改契约时先看这些标记。
- 盘点脚本报"没带 THOR 标记的上游改动 0"，才算标记这件事做完。

## 9. 合回 `thor` 的条件

同时满足才可以：

1. 第 4 节检查清单全绿（允许第 6 节的环境性失败，但要写清数量与原因）。
2. 第 5 节真机冒烟清单全过，结果写进 `thor-results/<卡号>/SUMMARY.md`。
3. 上游新增的 state/protocol 字段已覆盖到 Thor 的调用方与测试。
4. 盘点脚本报"没带 THOR 标记的上游改动 0"（第 8 节）。
5. SUMMARY 里明确写出"建议合回"和残余风险。

合回方式与其它卡一致：`sync-upstream-<日期>` 分支先确认包含 `origin/thor`，再快进 `thor`；不做 `--force`。若中间 `thor` 又前进过，重新 merge 一次 `thor` 进来再合。
