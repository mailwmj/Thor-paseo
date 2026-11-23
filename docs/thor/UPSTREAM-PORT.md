# 从上游 Paseo 移植功能

Thor-paseo 是 Paseo 的 fork，改动已经很大，**不再定期同步上游**。需要上游的某个新功能或修复时，单独开一张移植卡：分析上游提交，只把需要的部分合进 `main`。

远端约定：`upstream` 指向原版仓库（push 已禁用），`origin` 是私有仓库。移植分支只推 `origin`。

## 1. 移植卡怎么写

1. `git fetch upstream && git fetch origin`。
2. **分析**（只读，可以先派 Haiku 或审查模型做）：
   - `node scripts/thor/upstream-report.mjs --base origin/main` 看分叉点、上游新增提交数、Thor 改过的上游文件、两边都改过的文件（冲突候选）。
   - 在 `git log <分叉点>..upstream/main` 里找到目标功能的提交和它依赖的提交（协议字段、store 字段、共享组件）。
   - 列出这些提交改到的文件中带 `THOR(` 标记的部分：这些是冲突点，也是双屏行为可能回归的地方。
   - 结论写成：要拿的提交清单、预计冲突文件、对双屏的影响、要不要连带协议或 daemon 版本要求（`docs/protocol-compatibility.md`）。由协调者裁决后再动手。
3. **移植**：从 `origin/main` 切 `port-<功能>-<日期>`，在仓库内 worktree `.thor-tmp/<卡名>` 里 `npm ci`，按清单 `git cherry-pick -x`（依赖太散时才考虑合并整段，先报协调者）。
4. 按下面的冲突原则解决，跑第 4 节检查清单，家里做第 5 节真机冒烟，满足第 9 节后合回 `main`。

## 2. 冲突原则

1. **上游逻辑为准**：拿进来的函数、组件、props 按上游写，不保留旧结构。
2. **Thor 的薄接入重新挂上**：把 Thor 的一行或一个 prop 重新接到新结构上，不改上游骨架。
3. **冲突大到要改 Thor 设计**（比如上游拿掉了双屏依赖的机制）：停下来记录，交协调者裁决，不硬改。
4. 上游新增或重命名的契约（state 字段、hook 返回值）引起的 Thor 测试失败，改 Thor 的测试与调用方，不改上游。

## 3. 依赖

worktree 里先 `npm ci`，再 `npm run build:server-deps` 和 `npm run build:app-deps` 重建 `@getpaseo/protocol`、`@getpaseo/client` 等 workspace 包的 dist。junction 借主工作区的 `node_modules` 会让这些包解析到旧 dist，typecheck 会报一批与移植无关的假错。

## 4. 检查清单（移植完立刻跑）

- [ ] `npm run typecheck`（全仓）——0 错
- [ ] `npx vitest run --project unit src/dual-screen`——逐目录全绿
- [ ] 带 `THOR(` 标记的上游文件，其同名/同目录测试逐文件跑一遍
- [ ] 全 `packages/app` 单测（`npx vitest run --project unit`）：确认新增失败只有三类已知环境问题（见第 6 节）
- [ ] `npx oxfmt --check` 与 `npx oxlint` 覆盖本次改动文件（复杂度上限 20，合并后容易超）
- [ ] 更新 `upstream-report.mjs` 的 `CHECK_SYNC_POINT` 和欠账清单（第 8 节），`--check` 通过
- [ ] 提交信息写清"哪些文件冲突、各自怎么解决"
- [ ] 提交信息里写清拿了哪些上游提交（`cherry-pick -x` 会自动带上原提交号）
- [ ] 把移植分支推到 `origin`

浏览器项目（`*.browser.test.tsx`）本机没有 Playwright 浏览器时跑不了，单独记一笔，不算失败。

## 5. 真机冒烟清单（合回 `main` 之前，家里电脑上做）

不跑这套不许合回 `main`：移植来的是别人的代码，只有单测证据不够。

1. 上屏：切换工作区标签、打开/关闭文件树、composer 输入法与发送、审批卡出现与处理。
2. 下屏：5 个标签各进出一次；下屏 composer 发送、按住 Y 说话（Ling）、光标与撤销。
3. 浮层：下屏的菜单、tooltip、组合框、模型选择器**都落在下屏**（上游改浮层框架时最容易回归）。
4. 输入跟随：上屏切标签后，下屏输入发给跟随的 agent；预览标签保持原 agent。
5. 手柄：方向键导航、肩键切换、摇杆滚动（原有行为不退化）。
6. 通知：后台时完成/审批/出错各一条，点开落到正确的 agent。
7. 冷启动一次、切后台再回前台一次，上下屏都能恢复渲染。

## 6. 已知的环境性问题（不算失败）

- `src/utils/time.test.ts`、`src/changelog/internal/parse-changelog.test.ts`：断言写死英文月份/星期，中文 locale 的机器上必失败。
- `src/utils/assistant-markdown-image-source.test.ts`、`src/components/markdown/image-source.test.ts`：Windows 下临时目录路径（`\\C:\…`、非 ASCII 目录名）导致读取失败。
- `*.browser.test.tsx`：需要 Playwright 的 Chromium，本机未安装。
- `src/dual-screen` 里个别 30s 超时的用例在机器负载高时会挂，单独重跑一般通过；连续两次失败才当回归。

## 7. 常见冲突点（2026-11-10 同步演练）

| 文件/模块                                        | 上游在做什么                                             | Thor 的那一层                                      | 处理                                                              |
| ------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| `components/ui/tooltip.tsx`                      | 新的 `anchor.ts` 锚定 + `surfaceFrameStyles` 分帧        | 下屏改用自己的 portal host（F-04），不用系统 Modal | 取上游的定位与分帧；下屏位置换算成 `{left, top}` 再交给同一套样式 |
| `components/ui/menu`、`combobox`                 | 浮层框架统一（presentation/placement）                   | `overlayCompactLayout` 把下屏固定成 sheet          | 上游结构 + Thor 的 prop 透传                                      |
| `composer/agent-controls/*`                      | features → `ComposerControls` / option controls 重构     | `overlayCompactLayout`、下屏 sheet 形态            | 整文件按上游重写，再把 Thor 的 prop 逐处重新挂上                  |
| `composer/index.tsx`、`composer/input/input.tsx` | composer 内部拆分（text source、trailing disc、toolbar） | 单行 dock、下屏尺寸、下屏路由守卫                  | 上游主体 + Thor 的单个条件/变量，靠 `hasText` 之类重新接          |
| `git/diff-pane.tsx`                              | `treeFiles` 成为必需 props                               | 下屏 Git 标签只读树                                | 上游 contract，改 Thor 的测试 mock                                |
| `stores/session-store.ts`                        | 新增 `agentTimelineUnsettledTurn` 等 state 字段          | 下屏测试自造 `SessionState`                        | 补字段（这是反复出现的：上游加 state 就要补 mock）                |
| `screens/workspace/*`                            | 头部 chrome 重排（`WindowChromeSafeArea`）               | 上屏紧凑头部自己处理 inset                         | 上游传值 + Thor 的 `style`（紧凑时不加 padding）                  |

规律：**冲突几乎都发生在"上游重构了一个我们薄薄包了一层的组件"，而不是 Thor 自己的目录**。所以 Thor 的接入点越薄越好；`packages/app/src/dual-screen/` 里的东西从不冲突。

## 8. THOR 标记

上游文件里只要动了逻辑，就在改动处（或该组改动的第一行上方）写一行 `// THOR(<主题>): <为什么>`。主题用卡号（`ux-v2 U-02`、`P2-24`）或模块名（`bottom-overlays`、`build-tooling`）。注释里写"为什么需要这行"，不要复述代码。

- 一个文件的改动分成互不相干的几块时，每块各自一条；同一块只写一条，不逐行标。
- i18n 资源文件（`packages/app/src/i18n/resources/*.ts`）在上游对象里加了键，就在 `console:` 块上方放一条汇总说明（列出涉及的卡），因为键分散整个文件。
- 纯测试文件也标：测试保护的是 Thor 的行为，上游改契约时先看这些标记。
- `node scripts/thor/upstream-report.mjs --check` 守着这条：清单外的上游文件有无标记改动或被删除就失败。现有 24 个无标记改动和 60 个删除记成欠账（脚本里的 `UNMARKED_ALLOWLIST`、`DELETED_ALLOWLIST`），只许减少。新功能卡同样遵守：以后移植时就靠这些标记找冲突点。
- `node scripts/thor/upstream-report.mjs --check --check-hunks <基线>`（`pre-push` 钩子自动执行）进一步校验上游文件中每个新改动的代码 hunk（排除 `.md`、`.json`、`i18n/resources/` 与纯 `import` 行）本身都包含 `THOR(` 标记。
- 每次合入上游后，把脚本里的 `CHECK_SYNC_POINT` 改成这次合入的上游提交，再按 `--check` 的提示更新两份清单（P2-49）。

## 9. 合回 `main` 的条件

同时满足才可以：

1. 第 4 节检查清单全绿（允许第 6 节的环境性失败，但要写清数量与原因）。
2. 第 5 节真机冒烟清单全过，结果写进 `thor-results/<卡号>/SUMMARY.md`（本地，不提交），结论写在回复里。
3. 上游新增的 state/protocol 字段已覆盖到 Thor 的调用方与测试。
4. 盘点脚本报"没带 THOR 标记的上游改动 0"（第 8 节）。
5. 最后的回复里明确写出"建议合回"和残余风险。

合回方式与其它卡一致：移植分支先确认包含 `origin/main`，再快进 `main`；不做 `--force`。若中间 `main` 又前进过，重新 merge 一次 `main` 进来再合。
