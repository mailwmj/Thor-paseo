# 关口 D 修复：终端输入区、空草稿复活、预览绑定、服务地址

真机：AYN Thor（Android 13，双屏 1920×1080 / 1240×1080，369dpi），本轮双屏始终开启。
分支 `gate-d-fix`，基线 `origin/thor` = `486448bbe`。代码提交 `65da03140`。

**一句话结论**：四项全部落地。D3 的终端输入区在真机上量清并修好（键栏和输入框都落在下屏内，
键盘弹起后输入框贴着键盘、键栏紧挨输入框），补测 D3 全部通过；关掉空草稿标签不再落回另一张
草稿；终端标签下打开的预览绑定到工作区最近活动的顶层 agent；服务行只列设备可达的地址。

**过程中额外修掉的两个同类缺陷**（都属于 D3 打字路径，不修就验不了）：
终端输入行的发送按钮从来没把这一行送出去（`submitLine` 读的 `textRef` 已被提交路径清空），
粘滞 Ctrl 之后被吃掉的那个字符会留在输入行里。两处都在 `terminal-composer.tsx`。

| 项                       | 结论                 | 证据                                                                      |
| ------------------------ | -------------------- | ------------------------------------------------------------------------- |
| 1 终端输入区超出下屏     | 通过                 | `10`–`13`（修前/修后在键盘收起/弹起的四张下屏）、`20`–`27`（D3 四项补测） |
| 2 空草稿标签关掉后复活   | 通过                 | `30`–`37`（中间包）、`62`–`63`（最终包）、`c1`–`c10` 逐步清理时每次落点   |
| 3 预览标签没有绑定 agent | 通过                 | `40`–`41`                                                                 |
| 4 网页服务地址           | 单测通过，真机待补测 | `files-services.test.tsx` 5 例；设备上无运行中服务，只验到"没有服务行"    |
| 5 冒烟                   | 除"关下屏再开"外通过 | `50`–`56`、`70`–`71`；crash 缓冲区 0 行、`ANR in` 0 条                    |

## 1. 终端输入区超出下屏

**量到的层高**（下屏 `useBottomSurfaceMetrics` 537.7×468.3dp，密度 369dpi；数字取自临时
`onLayout` 日志，量完已删除）：

| 层                                      | 修前                        | 修后                       |
| --------------------------------------- | --------------------------- | -------------------------- |
| 输入法占高                              | 261.5dp（603px）            | 同                         |
| 键栏（2×6）                             | 99.73dp                     | 75.88dp                    |
| 输入行（`sendIcon=return`，含工具栏行） | 104.06dp                    | 同                         |
| dock 槽上限                             | `0.6 × capacity` = 约 121dp | `1.0 × capacity` = 201.8dp |
| 键栏+输入行                             | 203.8dp                     | 179.95dp                   |

**根因**（两个，叠加才越界）：

1. 下屏 dock 的 composer 槽在紧凑布局下只允许占容量的 60%（`resolveInlineComposerCapacity`），
   而终端目标的"键栏 + 一行输入框"是固定高度、上方也没有需要留白的会话。容量在键盘弹起后
   只剩 201.8dp，60% 是 121dp，内容 203.8dp 直接被裁，键栏保留自己的 230px、输入行盒子塌成约
   5dp 并把 270px 的内容画到屏幕外。
2. `updateComposerCapacity` 在键盘收起后仍保留上一次的 `keyboardReserve`（261.5dp），所以
   "收起键盘"并没有把槽放大；这就是 GATE-D 看到的"收起键盘时键栏 820–1040px、输入框在 1040px
   以下"。

**改动**：

- `composer/dock/internal/capacity.ts`、`composer/dock/index.native.tsx`、`composer/dock/index.tsx`：
  新增可选 `capacityFraction`，`ComposerDock` 透传给槽的 `maxHeight`；不传时行为与上游一致。
- `dual-screen/composer/bottom-composer.tsx`：终端目标给 `capacityFraction={1}`，其他目标不变。
- `dual-screen/composer/terminal-composer.tsx`：键栏按钮用设计系统的 `sm`（32dp）紧凑尺寸。

**修后真机数字**（最终包，下屏 1080px 高）：键盘收起时键栏 645–800px、输入框 810–1045px；
键盘弹起时键栏两行 40–200px、输入框 205–435px、输入法从 480px 起——全部在屏内。

**D3 补测**（最终包）：

| 验收点                         | 结果                                                                                                                           | 证据             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `echo thor` 回车在上屏终端执行 | 通过：上屏回显 `E:\project\Thor-paseo>Echo thor` 和 `thor`（首字母被 Gboard 自动大写，cmd 不分大小写）                         | `20`             |
| Ctrl（粘滞）+ C 中断 `ping`    | 通过：`ping -n 100 127.0.0.1` 跑起来后按 Ctrl 再输入 `c`，上屏出现 `Control-C`/`^C` 和新提示符，输入行保持空                   | `21`、`22`、`23` |
| 键栏 ↑ 调出上一条              | 通过：上屏提示符后出现 `Ping -n 100 127.0.0.1`                                                                                 | `24`             |
| 键盘弹起前后上屏终端行列数不变 | 通过：daemon 侧终端是 Windows `cmd.exe`，没有 `stty`，用 `mode con` 替代——键盘收起 `行 24 / 列 119`，键盘弹起 `行 24 / 列 119` | `25`、`26`、`27` |

## 2. 关掉空草稿标签后草稿复活

**根因**（用临时日志确认，已删除）：关掉**当前聚焦**的空草稿标签时，`closeTabInLayout` 的
后继规则（下一个，没有就前一个）把焦点交给了**相邻的另一张空草稿**。所有草稿标签的标题都是
`新建 Agent @ …`、下屏占位都是"新 agent 的第一条指令…"，于是看起来就是"刚关掉的那张又回来了"，
再打字又会新建一个 agent。实测日志：关闭草稿 A 后 `target` 从 `draft_msg_…w62gae57l` 变成
`draft_msg_…hza10nzzx`（另一张草稿）。

**改动**：`workspace-tabs/bottom-composer-target.ts` 新增 `focusNearestNonDraftTab`；双屏下
`workspace-layout-store` 的 `closeTab` 在关掉草稿标签后调用它——焦点落到最近的**下屏能寻址的**
标签（agent 或终端），没有就落到最近的非草稿标签。下屏目标本来就跟着上屏当前标签派生，所以
一并回到跟随。

**证据**：`30`/`31`（双屏、聚焦草稿，中间包）→ `32`/`33`（关掉后目标换到另一张草稿，旧行为）；
最终包 `62`/`63`（关掉聚焦草稿后上屏落在 `.oxfmtrc.json`，下屏变成该预览绑定的 agent）；
`c1`–`c10` 是清理剩下几张草稿时的逐步截图，每次落点都是 agent/预览，没有再出现草稿。

**测试**：`dual-screen/composer/target.test.ts` 新增用例"closing the focused draft tab lands on
real content, not the neighbouring draft"（走真实 store 的 `closeTab`，反向验证：把修复短路掉
该用例失败）。

## 3. 预览标签没有绑定 agent

**根因**：`bindPreviewToFocusedAgent` 只在上屏聚焦 agent 时记录绑定；聚焦终端时打开预览就没有
绑定，下屏 composer 变禁用。

**改动**：新增 `packages/app/src/workspace-tabs/latest-agent.ts`（`latestTopLevelAgentId`：按
`serverId:workspaceId` 取该工作区最近活动的顶层 agent，排除子 agent、已归档、后台 agent），
`bindPreviewToFocusedAgent` 增加可选 `fallbackAgentId`，store 的两处绑定调用点传入它。工作区
里一个 agent 都没有时仍不绑定（下屏保持禁用）。放在 `workspace-tabs/` 下而不是 `dual-screen/`
下，是为了不新增上游对 `@/dual-screen` 的静态 import（`assembly.test.tsx` 有这条守护）。

**证据**：`40`/`41`——上屏聚焦终端时从"更多 → 文件"打开 `.oxfmtrc.json`，下屏占位变成
`回复 Gate D fix (home DeepSeek)`（该工作区最近活动的顶层 agent），输入框可用。

**测试**：`latest-agent.test.ts`（最近活动、排除子/归档/后台/别的工作区、无 agent 返回 null）；
`target.test.ts` 新增"binds a preview opened without a focused agent to the workspace's latest
one"（聚焦 agent 优先、无 agent 不绑定）。

## 4. 网页服务地址

**根因**：服务行取 `resolveWorkspaceScriptLink().primary`，`primary` 优先是 daemon 侧的
`.localhost` 代理名（直连时是 `localhost:5173`），在设备上必然打不开。

**改动**：`dual-screen/console/tabs/files-services.tsx` 改为从 `targets` 里挑**设备可达**的那一条
（公网别名，或 daemon 主机 + 服务端口，对应 `docs/service-proxy.md` 里的 `publicBaseUrl` /
Tailscale 地址）；`.localhost`、`localhost`、`127.0.0.1`、`::1` 一律不列；一条可达地址都没有时
整个服务区不渲染（P2-15 的浏览器标签再做"经 Paseo 连接访问"）。

**测试**：`files-services.test.tsx` 5 例（daemon 主机地址可点、只有 `.localhost` 时不列、公网别名
优先、可达与不可达混排、无服务时整块不渲染）。反向验证：改回 `.primary` 后两条用例失败。

**真机**：设备上当前没有运行中的服务，"更多 → 文件"页没有服务行（与规则一致）。**没有**在真机上
验到"可达地址的服务行"——需要 daemon 侧配 `publicBaseUrl`（改配置要重启 daemon，本轮禁止），
或起一个 workspace 服务并确认连接是直连/Tailscale。记为待补测。

## 5. 冒烟（最终包）

| 验收点                       | 结果                                                                                                     | 证据                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------ |
| 冷启动停在"输入"             | 通过：`am force-stop` 后冷启，下屏停在"输入"                                                             | `50`、`51`                         |
| 下屏对话打开和回复           | 通过：点提醒行打开对话页，回复"Smoke reply from the lower screen"，出现"已送达 ✓"、agent 开跑            | `54`、`55`                         |
| "+" 开草稿再关掉，确认不复活 | 通过：开一张空草稿 → 关掉 → 上屏落到 agent 标签，下屏跟着该 agent，没有草稿回来                          | `60`、`61`（开）、`62`、`63`（关） |
| 更多 → 历史                  | 通过：历史页列出"今天 / 工作区 / 主机 / 分支 / 时间"，主机名已涂黑                                       | `56`                               |
| 关下屏再开                   | **未验证**：`settings put global dual_screen_display_mode 1` 之后两块屏仍是 ON，应用仍是双屏。见"待补测" | —                                  |
| crash 缓冲区 0 行、无 ANR    | 通过：`logcat -b crash -d` 0 行，`logcat -d                                                              | grep -c 'ANR in'` = 0              | 见正文 |

## 6. 收尾状态

- 上屏回到原来的 `P2-24 recheck` 标签；下屏停在"输入"（提示列表里两条探针已归档后为空）。
- 我造的标签全部关掉：终端标签 1 个、空草稿标签若干（含 GATE-D 留下的三张）、预览标签 1 个。
- 两个探针 agent 用 CLI 归档：`Gate D probe reply`、`Gate D device acceptance (home DeepSeek)`
  （`paseo archive --force`，两个都返回 `archived`）。
- 临时文件：`paseo.json` 已 `git checkout` 还原；`.thor-tmp/gate-d-fix` 已删除；`.gitignore`
  里的 `.thor-tmp/` 原本就在。
- 设备设置：`screen_off_timeout` 60000（未动）、`stay_on_while_plugged_in` 7 → 0、
  `dual_screen_display_mode` 1 → 删除（原值 null）；输入法语言 英文 → 拼音（Gboard 未换输入法）。
- `adb reverse` 已清空；daemon 未重启；最终包安装后冷启动、双屏、下屏停"输入"均正常。

## 7. 副作用与风险（如实记录）

1. **我误触了 CLI 的默认 onboarding**：为拿 daemon 状态我先跑了 `node packages/cli/dist/index.js`
   （无子命令），它不是打印帮助而是跑 onboarding；非交互模式下它把
   `features.dictation.enabled=false`、`features.voiceMode.enabled=false` 写进 daemon 配置并
   `reloadDaemonConfig`（**没有重启 daemon**）。CLI 没有打印 "Using saved voice setup from
   config"，说明配置里原本没有这两项（默认也是关），但我无法回滚到"未写入"的状态。后续归档改用
   `… index.js archive <name>`，不再触发 onboarding。
2. 给 `Gate D device acceptance (home DeepSeek)` 发过一条 smoke 回复（该 agent 本就是待归档探针）。
3. 下屏按 BACK 时应用退回过桌面一次（上屏仍在前台），随后 `am start` 拉回；属现有行为，本次未改。
4. 上屏聚焦在空草稿标签时内容区是空白（中间包与最终包都出现）；属既有缺陷，不在本卡范围，未改。

## 8. 待补测

1. 关下屏再开：`dual_screen_display_mode` 只是模块读取的**信号**，实际熄灭下屏由厂商 UI 完成
   （`DisplayTopology.kt` 注释与 P2-02 的证据），本轮只写设置没有让面板熄灭。需要在设备上用手势/
   设置真的关一次下屏再开。
2. 有公网或 Tailscale 地址的服务行在真机上的渲染与点击（本轮只有单测）。
3. 实体手柄、合盖（与 GATE-D 相同，物理条件不具备）。

## 9. 最终 APK

| 项       | 值                                                                  |
| -------- | ------------------------------------------------------------------- |
| 编译     | `scripts/thor/build-poc.ps1`（Gradle 5m20s，BUILD SUCCESSFUL）      |
| 路径     | `artifacts/paseo-dogfood-arm64.apk`                                 |
| sha256   | `d92777044c7935a9a855bb2ca344352058cd9c2c9189b2ed1a852ae343b3039e`  |
| 提交     | `65da03140`（APK 由这棵树的代码编出，本文件是紧随其后的 docs 提交） |
| 设备状态 | 已 `adb install -r`，冷启双屏正常，下屏停在"输入"（`70`、`71`）     |

## 10. 提交与检查

- 代码提交 `65da03140`：4 个源文件 + 2 个上游薄接入（`composer/dock` 两处、`workspace-layout-store`
  两处）+ 1 个新模块 `workspace-tabs/latest-agent.ts` + 3 个测试文件。
- 检查（提交前）：`npm run typecheck` 全仓通过；改动文件 `oxlint` 0 warning / 0 error；
  `oxfmt --check` 通过；`git diff --check` 干净；`lefthook` 的 pre-commit（format/lint/typecheck）
  通过。单测：`target.test.ts`、`latest-agent.test.ts`、`files-services.test.tsx`、
  `capacity.test.ts`、`bottom-composer*.test.tsx`、`terminal-input-model.test.ts`、
  `assembly.test.tsx`、`src/screens/workspace`、`src/stores/workspace-layout-store.test.ts` 全通过。
