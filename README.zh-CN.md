<div align="center">

<img src="docs/thor/assets/brand-mark.svg" width="84" height="84" alt="Thor Paseo 图标">

<h1 align="center">Thor Paseo</h1>

<p>
  <strong>把你的 AI 编程 Agent 装进掌机。</strong><br>
  专为 <strong>AYN Thor</strong> 打造的原生双屏 AI 编程指挥台 —— 上屏看，下屏做，用实体键完成全部操作。
</p>

<p>
  <a href="README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p>
  <a href="packages/app/thor-release.json"><img src="https://img.shields.io/badge/版本-v0.4.2-20744A?style=flat-square" alt="版本 v0.4.2"></a>
  <a href="docs/thor/SPEC.md"><img src="https://img.shields.io/badge/适配设备-AYN%20Thor%20%C2%B7%20Android%2013-1f2937?style=flat-square&logo=android&logoColor=3DDC84" alt="AYN Thor Android 13"></a>
  <a href="#双屏分工"><img src="https://img.shields.io/badge/形态-原生双屏协同-20744A?style=flat-square" alt="原生双屏协同"></a>
  <a href="https://github.com/getpaseo/paseo"><img src="https://img.shields.io/badge/开源底座-Paseo-18181b?style=flat-square" alt="基于 Paseo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/许可协议-Apache--2.0-2563eb?style=flat-square" alt="Apache 2.0"></a>
</p>

<p>
  <a href="#为什么是双屏">双屏体验</a> ·
  <a href="#工作原理与架构">工作原理</a> ·
  <a href="#实体键与双摇杆">全按键操控</a> ·
  <a href="#按住-y-语音输入">语音输入</a> ·
  <a href="#构建与安装">构建安装</a> ·
  <a href="#常见问题">常见问题</a>
</p>

<br>

<img src="docs/thor/assets/hero-showcase.jpg" width="100%" alt="运行在 AYN Thor 双屏掌机上的 Thor Paseo：上屏显示代码 Diff 与工作区，下屏为待处理提醒与控制面板">

</div>

---

> [!NOTE]
> **非官方社区分支**：本项目是基于开源 [Paseo](https://github.com/getpaseo/paseo)（Apache 2.0）的非官方 **AYN Thor** 双屏 Android 客户端。所有编程 Agent 仍在你自己的电脑上运行，源码不会离开你的机器。

## 离开桌子，工作不必停

AI 编程的核心日常已经从「从头敲代码」变成「指挥 Agent」：**选**出等你的 Agent、**看**它改了什么、**批**准或回答它的问题、**说**出下一步指令。离开电脑后，笔记本太重，手机打字时键盘又直接挡住一半对话。

**Thor Paseo** 把 AYN Thor 的双屏和实体手柄，变成了随身 AI 编程指挥台：

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🖥️ 上屏看，下屏做</h3>
      6 英寸 1080p 上屏专注呈现桌面级工作区（对话、Diff、终端、网页预览）；3.92 英寸下屏承载提醒队列、审批卡与输入区 —— 弹出键盘永不遮挡正在看的代码。
    </td>
    <td width="50%" valign="top">
      <h3>🎮 不碰屏幕，走完一轮</h3>
      按 <code>L1</code>/<code>R1</code> 跳到下一个需要你的 Agent，左摇杆滚上屏看改动，按 <code>A</code> 允许或 <code>B</code> 拒绝，按住 <code>Y</code> 说出下一步指令。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔔 审批与通知第一时间到手上</h3>
      后台通过前台服务保持与电脑端连接，Agent 完成、需要审批或出错时发出本地通知；审批卡直接接管下屏，不打断上屏正在浏览的内容。
    </td>
    <td width="50%" valign="top">
      <h3>🛠️ 口袋里的完整开发工具箱</h3>
      下屏内置 2×6 终端键栏 + <code>L3</code> 手柄终端直通、一键 Git 提交确认、文件浏览、用量统计，以及上屏局域网 / Tailscale 开发服务浏览器预览。
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/thor/assets/away-from-desk.jpg" width="100%" alt="离开办公桌手持 AYN Thor：上屏查看代码 Diff，下屏一键按 A 批准 Agent 操作">
</p>

---

## 为什么是双屏

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/dual-screen-zh-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/dual-screen-zh-light.svg">
    <img src="docs/thor/assets/dual-screen-zh-light.svg" width="100%" alt="普通手机单屏打字遮挡对话 vs AYN Thor 原生双屏上屏看下屏做对比">
  </picture>
</p>

### 双屏分工

| 屏幕                            | 职责定位             | 界面内容                                                                                                                                                                                                                                                                           |
| :------------------------------ | :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **上屏**<br>`6" · 1920×1080`    | **专注阅读与检视**   | 桌面版风格标签栏（对话、终端、Markdown/HTML 预览、局域网/Tailscale 浏览器）、新建 Agent 时的实时草稿镜像、右端「项目 · 分支」身份标识、双屏自动常亮。双屏下隐藏侧边栏与文件树，让内容铺满视野。                                                                                    |
| **下屏**<br>`3.92" · 1240×1080` | **调度、审批与输入** | 五大标签：**输入**（按优先级排序：_需要回答 / 审批_ → _失败_ → _完成待查看_）、**项目**、**状态**、**用量**、**更多**（_文件、Git、Hosts、历史、定时任务、打开网址、搜索、设置_）以及右端 `+` 新建 Agent。底部常驻输入区自动跟随上屏当前标签（下屏打开快捷对话页时则发给该对话）。 |

---

## 工作原理与架构

**Agent 在你的电脑上跑，Thor 负责在手里指挥它们。** 电脑端运行开源 [Paseo](https://paseo.sh) 守护进程，直接调用你本机的 **Claude Code**、**Codex**、**GitHub Copilot**、**OpenCode**、**Pi**、**Antigravity**、**Muse Code** 等编程 Agent 与已有订阅，通过局域网、Tailscale 或加密 Relay 与 Thor 实时双向同步。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/architecture-zh-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/architecture-zh-light.svg">
    <img src="docs/thor/assets/architecture-zh-light.svg" width="100%" alt="Thor Paseo 四步闭环操作与本地优先原生双屏系统架构图">
  </picture>
</p>

<details>
<summary><strong>技术实现细节：原生双屏 Android 架构</strong></summary>

- **单一 `ReactHost`，双活渲染面**：下屏是在同一个 ReactHost 上创建的第二个 React Native `ReactSurface`，托管在 Android 原生 `Presentation` 窗口（`BottomPresentation.kt`、`BottomScreenHost.kt`）中，与上屏 `MainActivity` 直接共享同一套 Zustand Store、DaemonClient、草稿和命令注册表。
- **硬件开关感知与单屏无感回退**：`DisplayTopology.kt` 动态识别内置副屏，并监听 Thor 厂商设置 `Settings.System.dual_screen_display_mode`。关闭下屏时平滑退回普通 Paseo 单屏模式，不丢草稿、不丢标签。
- **分窗口浮层与焦点隔离**：下屏菜单、Tooltip、Sheet 与确认框全部落在独立的 `BOTTOM_PORTAL_HOST` 和分窗口 Gorhom 栈内，不会误弹到上屏。
- **极薄上游接入边界**：所有 Thor 代码收口在 `packages/app/src/dual-screen/` 与 `packages/app/modules/paseo-dual-display/`，通过 `EXPO_PUBLIC_THOR_DUAL=1` 控制开关，并由 `scripts/thor/upstream-report.mjs` 自动守护上游改动标记。

</details>

---

## 实体键与双摇杆

键位按 AYN Thor 机身任天堂式印字设计（**X** 上、**Y** 左、**A** 右、**B** 下）。上下两个窗口的实体按键统一进入原生 `GamepadKeyRouter`，下屏通过高对比焦点环精准反馈当前选中项。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/controls-zh-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/controls-zh-light.svg">
    <img src="docs/thor/assets/controls-zh-light.svg" width="100%" alt="AYN Thor 实体手柄键位与双摇杆全功能映射图">
  </picture>
</p>

### 不同场景下的按键语义

| 场景                      | 按键行为                                                                                                                                                                                                                                                                                                                                                       |
| :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **常规双屏控制台**        | `L1`/`R1` 切换需要你的 Agent · `L2`/`R2` 切换 Workspace · `十字键` 移动下屏焦点环（列表内 `←`/`→` 切下屏标签）· `A` 激活（长按打开 `⋮` 菜单）· `B` 逐层返回（**绝不退出应用**）· `X` 送到上屏打开 · `Y` 短按聚焦输入 / 按住说话 · `左摇杆` 滚上屏与切上屏标签 · `右摇杆` 滚下屏与切下屏标签 · `Select` 上屏切回上一标签 · `Start` 新建 Agent · `R3` 回到输入页 |
| **审批 / 问答卡片在场**   | `A` 允许 / 提交 · `B` 拒绝 / 取消 · `L1`/`R1` 浏览其他待处理 Agent · 按住 `Y` 仍可随时语音输入                                                                                                                                                                                                                                                                 |
| **终端直通（`L3` 开关）** | `A` = `Enter` · `B` = `Esc` · `X` = `Tab` · `Y` = `Ctrl+C` · `十字键` = 方向键；下屏 2×6 终端键栏（`Esc`、`Tab`、粘滞 `Ctrl`、方向键、`Enter`、`\|`、`~`、`/`、`-`）保持可用                                                                                                                                                                                   |
| **弹层 / 键盘在场**       | 按 `B` 优先收起软键盘，再关闭当前下屏 / 上屏弹层                                                                                                                                                                                                                                                                                                               |
| **自定义改键**            | 进入 **设置 → 手柄**（仅双屏显示）可一键互换 `A`/`B`，并自由重绑 11 项动作，应用内键位徽标实时跟随刷新                                                                                                                                                                                                                                                         |

---

## 按住 Y 语音输入

按住 **`Y`**（或点按下屏麦克风按钮），不用弹出键盘即可直接口述需求：

- **边说边出字**：原生本地 `16 kHz` 单声道录音，按停顿自动切分为 WAV/AAC 分段上传，通过 SSE 流式返回 partial 与最终文本。
- **先进草稿，绝不误发**：识别结果直接插入当前输入框光标处，**不会自动发送**，让你看一眼确认后再发。
- **密钥加密保存**：在 **设置 → 主机 → `<主机>` → 语音** 配置 Ling API key，使用 `AndroidKeyStore`（AES-GCM）加密存储在本机，支持随时清除。
- **保留输入法原生语音**：不配置 API key 也能用 —— 设备上的微信输入法及其系统语音识别全程保持可用。

---

## 构建与安装

> [!IMPORTANT]
> 预构建正式版 APK **即将发布**（欢迎 Watch / Star 关注 Releases 动态）。当前可在 **Windows**（PowerShell 7 或 5.1）直接从源码编译安装；构建脚本固定启用双屏开关 `EXPO_PUBLIC_THOR_DUAL=1`。

### 环境准备

1. **你的开发机**：安装并启动 [Paseo](https://paseo.sh/download)（桌面端或 `npm install -g @getpaseo/cli && paseo`），并配置好至少一个编程 Agent CLI。
2. **AYN Thor 真机**：已在固件 **`V02.09.001`**（Android 13）上验证，需开启 USB 调试。
3. **Windows 构建环境**：按 [`docs/thor/BUILD.md`](docs/thor/BUILD.md) 备好 mise / JDK / Android SDK / Node。

### 1. 构建开发包（`sh.paseo.debug`）

每个新的 PowerShell 会话先加载一次仓库工具链，首次或改动原生配置后执行完整构建：

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

日常改动使用增量构建（需要彻底清 Metro 缓存并重建原生工程时加 `-Full`）：

```powershell
.\scripts\thor\build-fast.ps1
# 强制重新生成依赖、原生工程并清理缓存：
.\scripts\thor\build-fast.ps1 -Full
```

ARM64 APK 输出至 `artifacts\paseo-dogfood-arm64.apk`（可与官方商店包并存）。

### 2. 安装到 Thor 并校验包体

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity

# 核对设备上运行的是当前刚编出的 APK（仅 install -r 成功不足以证明）：
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
```

### 3. 与电脑端配对

在电脑端 Paseo 中打开 **设置 → 你的主机 → 配对设备**，在 Thor 上扫码或粘贴配对链接即可完成连接。

<details>
<summary><strong>构建独立签名正式包（<code>sh.paseo.thor</code>，v0.4.2）</strong></summary>

正式包使用独立包名 `sh.paseo.thor` 与协议 `paseo-thor`，与开发包和上游官方包互不冲突。签名密钥保存在仓库外并设置环境变量后执行：

```powershell
$env:THOR_RELEASE_KEYSTORE = "C:\secure\paseo-thor.jks"
$env:THOR_RELEASE_KEYSTORE_PASSWORD = Read-Host "Keystore password"
$env:THOR_RELEASE_KEY_ALIAS = "paseo-thor"
$env:THOR_RELEASE_KEY_PASSWORD = Read-Host "Key password"
.\scripts\thor\build-release.ps1
```

输出 `artifacts\paseo-thor-0.4.2.apk`（版本号取自 [`packages/app/thor-release.json`](packages/app/thor-release.json)）。密钥生成、SHA-256 核对与完整双屏/语音验收清单见 [`docs/thor/BUILD.md`](docs/thor/BUILD.md)。

</details>

---

## 常见问题

<details>
<summary><strong>电脑需要一直开着吗？</strong></summary>

需要。Thor Paseo 是双屏客户端，编程 Agent、代码仓库、终端和构建环境都在你运行 Paseo daemon 的电脑上。

</details>

<details>
<summary><strong>离开家里的 Wi-Fi 还能用吗？</strong></summary>

可以。支持通过 Tailscale / VPN 直连，或通过 Paseo 端到端加密 Relay 连接，与上游 Paseo 连接方式一致。

</details>

<details>
<summary><strong>需要付费吗？</strong></summary>

应用本身免费且基于 Apache 2.0 开源；编程 Agent 沿用你自己在电脑上的订阅。如果启用应用内按住 Y 语音识别，需要填写你自己的 Ling API key（也可以直接用系统输入法自带语音）。

</details>

<details>
<summary><strong>支持哪些 Thor 机型和固件版本？</strong></summary>

目前已在 **AYN Thor**（固件 `V02.09.001`，Android 13）上完成真机验证。由于下屏开关检测依赖厂商系统项 `Settings.System.dual_screen_display_mode`（不存在时回退 `Display.State`），后续固件升级后建议复测。

</details>

<details>
<summary><strong>关掉下屏还能正常使用吗？</strong></summary>

可以。系统会实时检测下屏状态并自动退回普通 Paseo 单屏界面，不再拦截手柄键，已打开的标签与草稿不会丢失。

</details>

<details>
<summary><strong>这是 AYN 或 Paseo 官方出品吗？</strong></summary>

不是。本项目是基于开源 [Paseo](https://github.com/getpaseo/paseo) 的非官方社区分支，专门针对 AYN Thor 的双屏与实体手柄做了深度适配。

</details>

---

## 文档与仓库索引

| 路径                                                       | 说明                                                  |
| :--------------------------------------------------------- | :---------------------------------------------------- |
| [`docs/thor/README.md`](docs/thor/README.md)               | Thor 文档总索引与 TypeScript / Kotlin 代码地图        |
| [`docs/thor/SPEC.md`](docs/thor/SPEC.md)                   | 现行产品规格：设备事实、双屏、键位、语音、后台通知    |
| [`docs/thor/DESIGN.md`](docs/thor/DESIGN.md)               | 下屏视觉与组件规范：色彩 Token、字号、尺寸与焦点环    |
| [`docs/thor/BUILD.md`](docs/thor/BUILD.md)                 | Windows 工具链、开发包/正式包构建、ADB 与真机验收指南 |
| [`docs/thor/UPSTREAM-PORT.md`](docs/thor/UPSTREAM-PORT.md) | 从上游 Paseo 移植功能的冲突原则与 `THOR` 标记约定     |
| [`scripts/thor/`](scripts/thor/)                           | 环境、构建、ADB、冒烟测试、手柄诊断与上游盘点脚本     |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)                       | 贡献边界、校验要求与提交规范                          |

---

## 声明与开源协议

本项目是基于 [Paseo](https://github.com/getpaseo/paseo)（Apache 2.0）的非官方分支，与 AYN 及 Paseo 团队无任何隶属或官方合作关系；「AYN」「Thor」「Paseo」商标归各自所有者。

基于 [Apache License 2.0](LICENSE) 协议开源。
