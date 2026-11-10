# 关口 G：v0.4.0 候选版真机验收

分支 `gate-g-device`，基线 `origin/v040-rc`（`6116c28f9`）。卡片：
[`docs/thor/specs/GATE-G-v040.md`](../../../docs/thor/specs/GATE-G-v040.md)。
截图：[`shots/`](shots/)。

**结论：不通过。** 本轮只跑通了 G7 的一半和 G1/G3 的入口级检查；G2 的识别链路在
本机设备上根本没有识别器，G4/G5/G6 与 G3 的大部分条目没验到。下面逐项写清哪些是
实测、哪些是"待用户实测"，没有实测的一律不写"通过"。

| 项                                | 结论                                                                      |
| --------------------------------- | ------------------------------------------------------------------------- |
| G1 上游同步浮层                   | **部分**：只比了"更多"根页；其余浮层未截图                                |
| G2 语音（P2-16）                  | **未验证**：设备没有 `RecognitionService`，识别链路只能待用户实测         |
| G3 浏览器（P2-15）                | **部分**：第三入口和地址校验通过，页面加载被 IME/滚动问题挡住             |
| G4 右摇杆和项目页（P2-14c/P2-29） | **未验证**：项目页行点击没测（右摇杆按卡要求记待用户实测）                |
| G5 通知（P2-18/18b）              | **未验证**：release 包连不上仓库内 dev daemon，mock 事件造不出来          |
| G6 审批卡                         | **未验证**：同上（dev daemon 侧审批请求已能造出来，app 侧看不到）         |
| G7 冒烟                           | **部分**：冷启动停"输入"、下屏对话、crash/ANR 通过；终端 `echo thor` 没跑 |

**包**：`build-poc.ps1` 编的 release 包（`APP_VARIANT=development`，
`EXPO_PUBLIC_THOR_DUAL=1`）。设备 `base.apk` = `artifacts/paseo-dogfood-arm64.apk` =
`artifacts/thor-v0.4.0.apk`，三份 sha256 全是
`91498d6ede37014073a68acd230742a32526ebb27087a1068a356e5539f17906`（提交 `7475ba370`，
内联的诊断 revision 也是 `7475ba370`）。所有结论和截图都来自这个包。

没有重启用户的 daemon（`127.0.0.1:6767` 上的那个），没改 daemon 配置，没跑 CLI onboarding；
`artifacts/thor-v0.2.0.apk`、`thor-v0.3.0.apk`、`thor-v0.3.1.apk` 没动过。

## 0. 检查

- `npm ci` **失败**：`EPERM: unlink node_modules/@esbuild/win32-x64/esbuild.exe`，该文件被一个
  已在跑的 esbuild 进程占着。改用 `npm install`（锁文件里 esbuild 版本没变，树一致）。
  这个锁文件的副作用已 `git checkout` 还原，没有提交。
- `npm run build:server` 通过；全仓 `npm run typecheck` 从 2 个错到 0 个错（见第 1 节）。
- `build-fast.ps1` 第一次失败，原因不在本仓代码：`react-native-enriched-markdown` 的
  tree-sitter 语法包不在，`npm rebuild` 之后的 postinstall 在 git-bash 的 msys `tar` 下解不开
  带 `C:\` 的临时路径。把 PATH 里的 `tar` 换成系统 `tar.exe` 重跑 postinstall 后语法包就位，
  iOS 那半（RaTeX）仍失败，与 Android 无关。之后 `build-fast.ps1` BUILD SUCCESSFUL
  （6m21s，Kotlin 编过），`build-poc.ps1` 再编一次 7m22s，产物即上表那个 sha256。
- 没跑的测试：`*.browser.test.*`、e2e、全量单测。只跑了改动的那个测试文件的 pre-commit
  （format / lint / typecheck 全绿）。

## 1. 顺手修复

`packages/app/src/dual-screen/console/console-workspaces-tab.test.tsx`：`latestTopLevelAgentId`
在测试里被赋 `null`，但变量声明是 `string`，`v040-rc` 上 typecheck 因此报 2 个 TS2322。
声明改成 `string | null`（`latest-agent.ts` 的返回值本来就是 `string | null`）。提交 `7475ba370`。

## 2. G1 · 上游同步浮层（部分）

- 下屏"更多"根页：v0.3.1 是 7 块（Git、文件、历史、搜索、计划、主机、设置），v0.4.0 是 8 块，
  新增的"打开网址"落在右列第 4 格（`shots/g2-settings-bottom.png`）。落点、间距与同列上三块一致，
  没有遮挡输入区（dock 底边仍是 1224px 一线）。
- **没做的**：模型选择、"+"附件菜单、Git 菜单、确认框这几类浮层没有逐项截图比对；下屏对话里
  点"+"（`shots/g10-plus-bottom.png`）没有可见反应，原因没查——那一张只能算"点了没反应"，
  不能算浮层落点通过。

## 3. G2 · 语音（P2-16，未验证）

- 设备上没有识别器：`adb shell cmd package query-services -a android.speech.RecognitionService`
  → `No services found`，`pm list packages` 里也没有 `googlequicksearchbox` / TTS 包。
  所以"说一句中文、一句英文填进输入框""长按 X 说话"这两条在这台设备上做不了，记待用户实测。
- 能看到的：下屏对话展开后的工具栏里有麦克风图标、右侧是上游的语音圆
  （`shots/g9-expanded-bottom.png`，左起 `+ / 选择模型 / 状态圆 / 麦克风 / 语音圆`）。
  单行静止态尾部也是语音圆（`shots/g7-conv-bottom.png`），点它没有可见反应也没有提示——
  这一点需要在有识别器的机器上复核是不是"无识别器时不提示"的预期。

## 4. G3 · 浏览器（部分）

- 第三入口"更多 → 打开网址"存在且能进：下屏切到单行输入页，标题"打开网址"，
  占位是造的地址 `devbox.example.ts.net:3000`（`shots/g3-urlprompt-bottom.png`）。
- 地址校验：输入 `localhost: 6799`（IME 在冒号后自动补了空格）→ 红字"这不是一个网址"
  （`shots/g3-retry-bottom.png`）。校验本身是好的。
- **卡住的地方**：键盘弹起后，这一页的输入框会滚出下屏可视区（`shots/g3-retry-bottom.png`
  里只剩 dock 和键盘，输入框不在），注入的按键落不到输入框上；试了 4 种注入写法都没能让
  一次真实页面加载发生。**所以"页面标题/地址行/后退/刷新/出错重试/发送给绑定 agent/L1 R1/
  B 先收键盘/右摇杆"这些全部待用户实测。**
- 上屏"+"菜单、命令面板两个入口没验。

## 5. G4 / G5 / G6（未验证）

- **G4**：项目页行点击没测（时间到）。右摇杆按卡要求记待用户实测。
- **G5/G6**：仓库内 dev daemon 起得来（`PASEO_LISTEN=127.0.0.1:6768`，
  `PASEO_HOME=<repo>/.dev/paseo-home`，`authRequired:false`），`paseo --host localhost:6768 run
--provider mock "emit a synthetic plan approval"` 也能在 daemon 上造出审批请求。但 release 包
  没有内联 `EXPO_PUBLIC_LOCAL_DAEMON`，host 列表里那个离线 dev host 点选后没有重新连上
  （daemon 日志里 21:32 之后没有新的 hello），**app 侧看不到 mock 事件**。这一点与 P2-14c
  第 5 节的结论一致，本轮没打通。收尾时那个 mock agent 已 `paseo delete`。

## 6. G7 · 冒烟（部分）

- 冷启动：`am force-stop` 后 `am start`，下屏停在"输入"（`shots/g0-cold-bottom.png`）。
- 下屏对话：点"输入"里一行 → 下屏打开发送 `P2-18 E3 error` 的对话页，占位"回复 P2-18 E3 error"
  （`shots/g7-conv-bottom.png`）。
- crash / ANR：装完包后清过 crash 与 events 缓冲区，验收结束读 `logcat -b crash -d | wc -l` = **0**，
  `am_anr` 记录 **0** 条。
- **没跑的**：终端 `echo thor`。
- 看到的遗留状态：上屏标签栏一直是 P2-18 那四个标签 + 转圈的加载态
  （`shots/final-top.png`），这在本轮开工第一张截图（v0.3.1）里就是这样，不是本次改动带来的。

## 7. 收尾

- 设备设置恢复原值：`stay_on_while_plugged_in` 0（原 0）、`screen_off_timeout` 60000（原 60000）、
  `dual_screen_display_mode` 没改（原 `null`）；输入法没改（仍是原输入法）。
- `adb reverse --list` 已空。
- 本会话自己的东西已删：`.gate-g-tmp/`（测试页、截图草稿）、`.dev/paseo-home/`（我起的 dev daemon
  的 home）、临时日志、我起的两个 `python -m http.server`、dev daemon 进程本身。`.thor-tmp` 没动。
- 设备上装的就是上表那个 release 包，上屏停在开工时那个工作区状态，下屏停在对话页。
- 带主机名的截图（"更多 → 主机"）没有进仓库。

## 8. 需要用户接手

1. **G2 全部识别相关**：这台设备没有 `RecognitionService`，需要一台有识别器的设备（或在系统里
   装/启用识别服务）才能验中文、英文、长按 X、断网、权限拒绝。
2. **G3 页面加载那一半**：需要人手动把地址打进"打开网址"，看键盘弹起时输入框是否真的不可达；
   如果是可用的，就接着验标题/后退/刷新/重试/L1 R1/B/右摇杆。
3. **G4/G5/G6**：要么在 app 里打通添加/切换 dev host 的入口（P2-14c 也卡在这），要么用一台
   直接能连 dev daemon 的包（内联 `EXPO_PUBLIC_LOCAL_DAEMON`）。
4. **G7 终端 `echo thor`**：一分钟的事，本轮时间不够没跑。
