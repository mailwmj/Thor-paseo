# R2-03 提交确认：焦点落在按钮上、操作条靠右

分支 `r2-03-fix`（从 `origin/thor` `0c64165c0` 新建），一张卡。真机会话，独占设备。
卡片：[`docs/thor/design/ux-v2/review-round2.md`](../../../../docs/thor/design/ux-v2/review-round2.md) 的 R2-03。
起因：关口 E 的 `thor-results/GATE-E/SUMMARY.md` 第 4.3 节和 `thor-results/ux-v2/r2-confirm/SUMMARY.md`
（上一轮判"面板升起动画还没结束"的坐标）都没让真机通过。

## 0. 结论

| 验收项                         | 结论                            | 证据                                              |
| ------------------------------ | ------------------------------- | ------------------------------------------------- |
| 首个焦点是"Ⓐ 提交"，环紧贴按钮 | 通过                            | `27e-focus-commit-accept-bottom.png`              |
| ← 到"Ⓑ 取消"                   | 通过                            | `27g-focus-commit-cancel-bottom.png`              |
| → 从"Ⓑ 取消"回到"Ⓐ 提交"       | 通过                            | 第 4 节第 3 步                                    |
| 手柄 A 能提交（记录提交号）    | 通过                            | 提交 `1867e8c`，`27j-commit-submitted-bottom.png` |
| 触摸点"Ⓐ 提交"能提交           | 通过                            | 提交 `04c9410`                                    |
| B 关闭面板，不提交             | 通过                            | 第 4 节第 5 步                                    |
| 两个按钮靠右、"取消"无底色     | 通过                            | `08-more-git-commit-sheet-bottom.png`             |
| 审批卡（手点 + 手柄 A/B）      | **未验证**：造不出来，见第 6 节 | —                                                 |

## 1. 根因：面板里的两个按钮根本没有注册成焦点停靠点

上一轮的结论（"环量到了面板升起途中的坐标"）是错的。真机日志（临时日志，已删）显示的是另一回事：

1. `ThorFocusTrap` 包在 `AdaptiveModalSheet` **外面**。而 `@gorhom/portal` 不是 React portal：
   它把元素存起来，由树里另一个位置的 host 渲染，**context 在 host 的位置解析**。所以面板里的
   `useContext(ThorFocusScopeContext)` 拿到的是 `null`，两个按钮 `register` 时 `group === null`，
   注册直接返回（`thor-focus-scope.tsx` 的"无 scope 就不注册"分支）。抓到的日志：
   `mount bottom-confirm-cancel-focus group=null`，`registrations` 里只有页面的停靠点。
2. 于是 trap 里没有任何停靠点。按 ↓ 时 `move()` 走"卡片在场而光标在页面上"那一支，
   `firstTrapped()` 返回 `null`，落到页面自己的"提交"按钮（Git 页操作条上那个）：
   `focus console-git-action-focus-commit rect={x:445.3,y:318.7}`。
3. 环画的就是**那个按钮**的 rect —— 数值上它是 Git 页操作条上的"提交"（y=318.7dp = 735px），
   而 sheet 的面板正好盖住了那里，所以 27e 里环看起来"贴着标题行右侧的 ×"（× 在同一个高度）。
   环本身没画错，是焦点去了面板背后。
4. 环画出来之后，`current.trapId === null && traps.size > 0` 这一支每按一次方向键都再走一遍
   `firstTrapped() → null → return`，所以 ←→↑↓ 全不动；A 按到的是面板背后那个按钮。

### 怎么修的

- `dual-screen/focus/thor-focus-scope.tsx`：新增 `useThorFocusTrapBridge(active)`。它保留原来
  trap 的生命周期（`openTrap` / `enterTrap` / `closeTrap`，抽成 `useTrapLifecycle`），并且交出一个
  `bridge(node)`：把 `ThorFocusScopeContext` 在**渲染位置**重新提供一遍 —— 也就是 sheet 的
  `contextBridge` 那个口子。`active` 让 trap 只活在面板期间（宿主常驻，trap 常开会把 B/A 都抢走）。
- `dual-screen/overlays/bottom-confirm-dialog-host.tsx`：
  - `contextBridge={bridge}` 给面板正文；
  - `footer={bridge(footer)}` —— sheet 把 footer 画在正文桥**之外**（`CompactSheetBody` →
    `SheetVisibleFrame` 的 footer 槽），所以要自己包一层；
  - 两种面板（结构化提交确认、只有 message 的确认）都这么改。
- `dual-screen/focus/focus-store.ts`：`register()` 里新增 `adoptLateInitialStop`。面板正文比面板本身
  晚一个提交（portal 的 host 那一侧），`enterTrap` 跑的时候停靠点还不存在；所以声明的首个停靠点
  一到，就把光标接过来 —— 只在"光标本来就显示着"时（和 `enterTrap` 同一条规则），触摸把环藏起来时
  不动它。没有这一条，用手柄在 Git 页按 A 打开面板时，环会停在面板背后那个"提交"上。
- `dual-screen/focus/measure-settled.ts`：上一轮的注释把 27e 的环算在"升起途中量到"账上，结论错了，
  更正注释。循环本身留着（它保证元素 rect 和环层原点来自同一帧，仍然成立），没有改行为。
- `bottom-confirm-dialog-host.tsx` 的 `footerRow` 加 `justifyContent: "flex-end"`：`actionBar` 本来就有
  `justifyContent`，但它的子行 `flexGrow: 1` 撑满后自己从左边排。两个按钮靠右是这一行缺的东西
  （关口 E 的 `SUMMARY.md` 第 10 节第 2 条也是这个判断）。

上游文件一个都没改：这三处全在 `packages/app/src/dual-screen/` 下，双屏开关关掉时整个目录不进 bundle。

## 2. 改了哪些文件

- `dual-screen/focus/thor-focus-scope.tsx`：`useTrapLifecycle` 抽出、新增 `useThorFocusTrapBridge`。
- `dual-screen/focus/focus-store.ts`：晚到的首个停靠点接管光标（`adoptLateInitialStop`）。
- `dual-screen/focus/measure-settled.ts`：更正 27e 的注释（行为未变）。
- `dual-screen/overlays/bottom-confirm-dialog-host.tsx`：桥接 context 与 footer；`footerRow` 右对齐。
- `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`：sheet 替身改成"context 不过桥就拿不到"
  （原来替身把内容渲染在同一个树里，所以上一轮的用例在设备上错、在测试里过）；新增 Ⓐ→Ⓑ→Ⓐ→A 的用例。
- `dual-screen/focus/focus-store.test.ts`：两条用例 —— 晚到的首个停靠点接管显示中的光标；触摸藏环后不动。

## 3. 检查

- `npm run typecheck --workspace=@getpaseo/app`（`tsgo --noEmit`）：无输出。
- `npx oxlint packages/app/src/dual-screen/focus packages/app/src/dual-screen/overlays`：
  0 warnings / 0 errors（20 个文件）。
- `npx oxfmt --check <6 个改动文件>`：通过。
- `git diff --check`：干净。
- `npx vitest run src/dual-screen --root packages/app`：**69 个文件 / 597 个用例全通过**。
  直接相关的：
  - `dual-screen/overlays/bottom-confirm-dialog-host.test.tsx`（12 个，含新增的两条）
  - `dual-screen/focus/focus-store.test.ts`（29 个，含新增的两条）
- 提交时 pre-commit 又跑了一遍 `npm run typecheck`（全部 workspace，含 CLI）：通过（`summary: done in
19.86 seconds`），以及 `oxlint` / `oxfmt --check`：通过。
- 没跑：`*.browser.test.*`（本机没有 Playwright 浏览器）。

### 这两个用例是能保护行为的（都验证过"拿掉修复就红"）

- `bottom-confirm-dialog-host.test.tsx` 的 "holds the cross … starting on Ⓐ"：把 `contextBridge` 和
  `footer={bridge(...)}` 临时改回 `null`/原样 → **该用例失败**；改回来 → 通过。
- `focus-store.test.ts` 的 "takes the cursor when a trap's first stop arrives after the trap opened"：
  临时删掉 `register()` 里的 `adoptLateInitialStop` 调用 → **该用例失败**；恢复 → 通过。

## 4. 真机验收（release 包）

包：`scripts/thor/build-poc.ps1` 编的 release 包 = `artifacts/paseo-dogfood-arm64.apk`，
sha256 `d686efdac24c6f44e10be9540c0f375eb020a17101e05791a5f5a5bd7b8aec77`，`adb install -r` 装回设备。
屏幕：下屏 1240×1080px（537.7×468.3dp @369dpi）。键位用 `adb shell input -d 4 keyevent` 注入
（原生把 `deviceId < 0` 的虚拟设备当手柄；A=96/B=97）。

数据：`.thor-tmp/r2-03-fix/data/harbor-web` 下造了一个假仓库（`harbor-web`、`main`、`rounding*.ts`），
用 `paseo run --provider codex --new-workspace local` 注册成 workspace，所以截图里没有真实项目名。

| 步  | 操作                                 | 结果                                                               | 证据                                 |
| --- | ------------------------------------ | ------------------------------------------------------------------ | ------------------------------------ |
| 1   | 下屏"更多 → Git"，触摸点"提交"       | 面板打开，两个按钮靠右，"取消"无底色                               | `08-…-bottom.png`、`08-…-top.png`    |
| 2   | 按 ↓                                 | 环紧贴"Ⓐ 提交"（444,431dp ≈ 1025..1210px）                         | `27e-focus-commit-accept-bottom.png` |
| 3   | 按 ←                                 | 环到"Ⓑ 取消"（353,431dp）                                          | `27g-focus-commit-cancel-bottom.png` |
| 4   | 再按 →，然后按 A                     | 面板关闭，Git 页顶部提示"已提交"，树干净；假仓库多出提交 `1867e8c` | `27j-commit-submitted-bottom.png`    |
| 5   | 再改一个文件，开面板，按 B           | 面板关闭，改动仍在（没有提交），回到 Git 页                        | `27k-cancel-with-b-bottom.png`       |
| 6   | 再改一个文件，开面板，手指点"Ⓐ 提交" | 提交成功，`04c9410`                                                | —                                    |

（第 4 步的 `b7b7032` 是 dev 包时期同一条路径的提交；`1867e8c`、`04c9410` 都来自这次 release 包。）

## 5. 调试过程（为什么上一轮的结论没成立）

`scripts/thor/dev-loop.ps1` 起 Metro（debug 包 `sh.paseo.debug`，`EXPO_PUBLIC_THOR_DUAL=1`），
在 `focus-store` / `thor-focus-scope` / `thor-focus-ring` / `bottom-confirm-dialog-host` 临时加
`THOR-DIAG` 日志，热更新后在真机上走同一条路径。关键三行（摘录，日志已删）：

```
THOR-DIAG openTrap _r_1k_ traps=1
THOR-DIAG enterTrap _r_1k_ initialId=null showing=false first=null
THOR-DIAG registrations=[… console-git-action-focus-commit …]        # 面板里两个按钮不在里面
THOR-DIAG key DPAD_DOWN down -> focus-move ctx trap=true ring=false overlay=true
THOR-DIAG focus console-git-action-focus-commit rect={"x":445.3,"y":318.7,…}
THOR-DIAG ringDraw layer=null rect={"x":445.3,"y":318.7,…} origin={"x":0,"y":0}
```

修好之后同一位置：

```
THOR-DIAG mount bottom-confirm-cancel-focus group=content
THOR-DIAG mount bottom-confirm-accept-focus group=content
THOR-DIAG focus bottom-confirm-accept-focus rect={"x":443.6,"y":430.8,…} trap=_r_28_
THOR-DIAG move left … → focus bottom-confirm-cancel-focus rect={"x":353.0,"y":430.8,…}
```

`origin={x:0,y:0}` 那行同时解释了为什么三个 `layer=null` 的环层各画了一遍（根层、输入区层、面板
footer 层）：它们都把同一个 rect 画在自己的原点里，位置一致，所以只有一块环可见。

## 6. 审批卡：造不出来

- `provider ls`：`claude` 状态 **unavailable**（本机没有可用的 Claude CLI），`codex` 的三种模式是
  `auto` / `auto-review` / `full-access`，`antigravity` 只有 `full-access`，`deepseek-harness` 只有
  `default`（它和 `pi` 都不发审批请求）。
- 试了两轮 codex（`--mode auto` 和 `--mode auto-review`），让它写新文件，都是直接执行，没有审批请求：

  ```
  [Shell] Set-Content -LiteralPath '.\note.txt' -Value 'approval demo' -NoNewline; …
  DONE
  ```

  和关口 E 第 5、6 节的结论一致。

- 结论：**本轮没有验审批卡**（手点、手柄 A/B 都没有跑）。要验这张卡，需要一台装了 Claude CLI、
  且带工具审批的机器。

## 7. 包和收尾

| 项         | 值                                                              |
| ---------- | --------------------------------------------------------------- |
| 编包脚本   | `scripts/thor/build-poc.ps1`（一次，BUILD SUCCESSFUL in 6m 1s） |
| APK        | `artifacts/paseo-dogfood-arm64.apk`，sha256 `d686efda…7b8aec77` |
| 设备上的包 | `adb install -r` 成功，与上面同一个文件                         |
| 没动过的   | `artifacts/thor-v0.2.0.apk`、`artifacts/thor-v0.3.0.apk`        |

收尾：

- 造的 2 个 agent 已 `paseo archive`；假仓库的 workspace（`wks_eaad3…`）留在 daemon 里但它的目录
  `.thor-tmp/r2-03-fix/data/harbor-web` 已删，和关口 E 留下的几行一样，是"未知分支"的空壳。
  （CLI 没有删除 workspace 的命令。）
- `adb reverse` 已清空（`adb reverse --list` 空）。
- 设备设置一项都没改：`dual_screen_display_mode` 全程 `0`，`screen_off_timeout` 60000，
  `wm density` 369，输入法全程是同一个 Gboard。没有重启 daemon、没有改 daemon 配置、
  没有跑 CLI onboarding。
- 删掉了临时目录 `.thor-tmp/r2-03-fix/`（日志、截图脚本、假仓库）。

## 8. 没做和有疑问的

1. **审批卡未验证**（第 6 节）。
2. "面板升起时环不跳"仍然只有静态截图：本次修的是"焦点去了面板背后"，升起期间环是否逐帧贴合没有单独
   抓帧验证。
3. 结构化面板的标题行里那个"×"仍然不是焦点停靠点（环到不了它）。卡片没有要求，本轮没动；
   触摸和 B 都能关面板。
