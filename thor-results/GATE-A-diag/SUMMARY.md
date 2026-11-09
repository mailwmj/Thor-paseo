# 关口 A · B1 审批覆盖层真机诊断

- 分支：`gate-a-diag-approval`，从 `origin/gate-a-fix2-approval`（`211958db4`）新开，再合并 `origin/thor`
  （合并提交 `b1de6a75c`，含 B2 键盘、B3 状态栏、P2-11 Git 标签）
- APK：`artifacts/GATE-A-diag-b1de6a75c.apk`（诊断版，sha256 `636c9297c4d965ebeee23d57efe21a5baf014abe3da31d24174007039717e54f`）；
  修完覆盖层后重编 `12405ae57c099fd94c3e452022da38160e91b859e61e7e903cd5baf2f8af37b2`；
  提交 `8a171f5e5`（含 lint/format 修正）再编一次 `59697fe73360a3aa8d8c680bcea7e59b7ad532374d00bd18cb2683504d5bf4e7`，
  最后一轮就是在这个包上跑的（`evidence/17`、`18`）
- 设备：Thor，Android 13；上屏 display 0，下屏 display 4（537.7 × 468.3 dp @369dpi）

## 根因：覆盖层 `absoluteFill` 丢失，覆盖层退化成普通 flex 子节点

一句话：**`approval-takeover-card.tsx` 的 `overlay` 样式用了 `...StyleSheet.absoluteFillObject`，
而 unistyles（3.2.4）暴露的 `StyleSheet` 是 Nitro hybrid object，运行时这个属性是 `undefined`。**
展开 `undefined` 等于什么都不加，覆盖层于是变成 `contentArea` 里的普通列子节点，排在 `flex: 1` 的
标签内容之后，被压成自身内容高度——卡片「渲染了但尺寸不对、也没盖住下屏」。

真机日志（诊断版，`evidence/diag-overlay-measurement.txt`、`diag-before-fix-logcat.txt`）：

```text
PaseoDual: approval host render active=true items=1 currentKey=["srv_…","…:rpiv-question:call_…"] currentItem=yes queue=1
PaseoDual: approval card mounted key=…:rpiv-question:call_…
PaseoDual: approval overlay layout x=0 y=187.75 w=537.67 h=55.50 kind=question
PaseoDual: approval overlay window x=0 y=244.55 w=537.67 h=55.50
PaseoDual: approval shell contentArea x=0 y=56.80 w=537.67 h=243.69 tab=home dual=true
PaseoDual: approval host probe x=0 y=56.80 w=0 h=0
PaseoDual: approval overlay style absoluteFillObject=undefined
```

读法：

- 宿主/卡片都在：`items=1`、`currentKey` 有值、`currentItem=yes`、`card mounted` 有日志 → 不是
  「`items` 里没有请求」，也不是「宿主没渲染」。
- 宿主探针（absolute、0×0、贴在父容器左上）落在 **y=56.80**，与 `contentArea` 顶端一致 → 宿主确实在
  内容区里，父容器高度 243.69dp。
- 覆盖层却是 `y=187.75 h=55.50`（窗口坐标 244.55…300.05）→ 只占内容区最底下 55.5dp，
  55.5 ≈ 内边距 12×2 + 标题行，正好是「按内容撑高」的高度；`243.69 − 55.50 = 188.19`，与 y 吻合。
- `absoluteFillObject=undefined` 是直接证据。同一文件的 `file-panels/loading.tsx` 也踩了同一行写法
  （上游文件，本次未改）。

截图对比：`evidence/00-before-fix-overlay-strip-bottom.png`（标题与按钮被挤在底部一条，
按钮溢出到 composer 上）→ `evidence/01-after-fix-card-bottom.png`（卡片盖住整个内容区）。

## 修法（已修，几行 JS）

`packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx`：把 `overlay` 样式写死为
`position: "absolute"` + 四边 0，不再依赖 unistyles 的那个属性，并在注释里写明原因。

回归测试加在 `approval-takeover-components.test.tsx`：断言覆盖层 style 是 `absolute` + 四边 0，
并断言源码里不再出现 `...StyleSheet.absoluteFillObject`（测试用的 unistyles mock **有**这个属性，
只测样式值挡不住回归，所以补一条源码断言）。反向验证：把样式换回 spread 写法，该用例失败。

验证：`npx vitest run src/dual-screen/console src/dual-screen/composer` → 20 文件 174 用例全过；
`npm run typecheck` 通过。

## 真机复测（3 轮，问答请求）

每轮：先用 pi agent（`ask_user_question`）造请求 → 下屏出卡 → 在下屏选择并提交 → 看两屏是否回到原标签。

| 轮  | 下屏原标签 | 上屏原标签    | 结果                                                                                                    |
| --- | ---------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | 首页       | DIAG-QUESTION | 卡片出现并可操作；选 red 后「提交」变可点；提交后 `permit ls` 为空、agent 变 idle、卡片卸载，下屏回首页 |
| 2   | 工作区     | DIAG-OTHER    | 卡片盖住工作区列表；提交后下屏截图 md5 与接管前**完全相同**（`36ddfe00…`），上屏回到 `DIAG-OTHER` 标签  |
| 3   | 工作区     | DIAG-QUESTION | 提交后上屏回到 `DIAG-QUESTION`，下屏回工作区列表                                                        |

- 上屏只读：卡片挂载后 `useBottomOwnsRequest` 发布 identity（日志 `approval card mounted key=…`）；
  此时在上屏点选项行不会被选中，只有下屏能选中和提交。
- 证据：`evidence/02…03`（第 1 轮）、`04…07`（第 2 轮）、`08…11`（第 3 轮）、`diag-after-fix-logcat.txt`。

## 顺带复测

1. **A4（键盘）通过**：`ADJUST_NOTHING` 生效后 `bottom ime hook` 仍然有值
   （`ime inset generation=1 bottom=603 densityDpi=369` → `bottom ime hook 261.5dp`），composer 贴在键盘
   上沿，不再被顶出屏幕（`evidence/12-a4-ime-bottom.png`）。窗口属性已变为
   `sim={adjust=nothing forwardNavigation} ty=PRESENTATION`。
2. **A6 权限模式：未覆盖**。`claude` provider 状态 unavailable；`codex` 两次建 agent 都因
   `exceeded retry limit, last status: 429 Too Many Requests` 变 `error`（列表里是红色的「失败」），
   所以拿不到带模式的 agent。pi agent 只有 default 一种模式，其 composer 上的权限控件是灰圈、
   点它只会让输入框获得焦点——这一项等有可用 provider 再测。证据：`evidence/16-permission-mode-context-bottom.png`。
3. **上屏状态栏不再压标签栏（B3 有效）**：本包上屏标签条在状态栏下方（标签 y≈98px），
   第三轮 `dual_screen` 包里的重叠没有了（对照 `thor-results/GATE-A/evidence/run3/DUAL-top-statusbar-overlap.png`）。
4. **下屏 Git 标签**：显示分支、`全部更改 +1 -0` 和文件名（`git-check.txt +1 -0`），没有 diff 内容
   （`evidence/14-git-tab-bottom.png`）。但**点 提交 / 推送 / 拉取 三个按钮都没有任何反应**：
   没有在下屏弹出确认框，也没在上屏弹（三次点击后下屏截图 md5 不变）；事后夹具仓库
   `git log` 仍是 `cc86106`、`git-check.txt` 仍处于已暂存未提交状态，**没有发生写操作**。
   确认框缺失记在这里（属于 P2-11 第 2 条的清单项，不在本次修复范围）。

## 诊断日志（合并前要删）

以下临时日志留在分支上，统一前缀 `PaseoDual: approval`，合并前删除：

- `console-shell.tsx`：`SafeAreaView` 与 `contentArea` 的 `onLayout`（`approval shell root|contentArea …`）。
- `approval-takeover-host.tsx`：每次 sync（`active/items/kinds/currentKey/queue/baseline/effects/bottomTab/topReady/topSelection`）、
  渲染门（`approval host render …`）、父容器探针（`approval host probe …`）。
- 卡片侧的两条更细的日志（`overlay layout`/`overlay window`/`absoluteFillObject`/`card render`）在定位到根因后
  已随修复一起删除，只剩 `use-bottom-owns-request.ts` 里 B1 原有的 `approval card mounted/unmounted`。

## 数据与边界

- 夹具：临时工作区 `diag-approval`（`wks_4fdc61f4925bdc3f`，目录 `artifacts/gate-a-fixture/`，未提交）+
  3 个 agent（`DIAG-QUESTION`/`DIAG-OTHER`/`A6-CODEX`），全部用 `paseo` CLI 造；结束后 agent 与工作区归档、
  目录删除。
- 设备设置：`dual_screen_display_mode` 结束 0（原值 0），`stay_on_while_plugged_in` 结束 0（原值 0），
  `adb reverse` 已清空。
- 未重启 daemon；未动 `.thor-tmp/b1-check`；用户已有的 agent/工作区只读。
