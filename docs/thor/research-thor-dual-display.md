# AYN Thor 硬件与 Android 双屏协同技术调研

> 调研记录：2026-11-07  
> 目标：为 [Paseo](https://github.com/getpaseo/paseo) Android 客户端适配 AYN Thor 双屏硬件提供技术依据。  
> 范围：硬件规格、实体按键、双屏系统行为、Android 多显示器 API、开源实现、Paseo 适配约束和验证计划。**不包含产品 UX 设计方案。**
>
> **证据等级说明**
>
> - **已确认（官方/代码）**：Android 官方 API 文档、公开项目源码或官方设备资料能够直接支持。
> - **项目宣称/社区记录**：第三方项目说明、社区经验，尚未在本次调研中以真机独立复测。
> - **待验证**：特定 Thor 固件、按键映射及 Paseo 当前 React Native 环境下的实际表现。

## 1. 摘要与结论

1. **AYN Thor 不是简单的双屏镜像设备。** 上屏作为主要显示屏，下屏作为第二显示屏；设备固件具有独立屏幕管理、任务启动位置和屏幕切换功能。
2. **Android 可以让同一个应用在两块显示器输出不同界面。** 典型方案是 `DisplayManager` 发现显示器，使用 `Presentation` 在次显示器建立窗口；或者使用 `ActivityOptions.setLaunchDisplayId()` 在指定显示器启动另一 `Activity`。这两种方案都允许通过共享业务状态实现上下屏联动。
3. **已存在针对 Thor 的双屏原生应用/原型。** `thor-nova` 采用两个宿主 Activity；`Amethyst-Android`、`tmc-android` 等项目可进一步参考其第二屏 UI 与事件桥接逻辑。公开说明并不等于所有功能已由本调研复测。
4. **Paseo 的 Android 客户端基于 Expo / React Native，适合保留既有业务层并增设原生显示器适配层。** 但 `react-native-external-display` 与 Paseo 当前 React Native 新架构的兼容性需要做 PoC，不能直接视为生产级现成方案。
5. **最高风险不是“能否在下屏画内容”，而是焦点、软键盘、双屏触控和窗口生命周期。** 这些都必须在 Thor 真机、具体固件和 Paseo 当前构建配置下验证。

## 2. AYN Thor 硬件

### 2.1 设备概况

- **类别**：翻盖式双 AMOLED 屏 Android 掌机。
- **系统**：基于 Android 13 的 AYN 定制系统。
- **处理器**：Lite 为 Snapdragon 865；Base / Pro / Max 为 Snapdragon 8 Gen 2。
- **内存、存储**：按 Lite / Base / Pro / Max 配置不同；需对照具体销售批次确认容量及 UFS 规格。
- **电池**：6000 mAh（官方/设备资料标称）。
- **充电**：最高约 27 W（设备资料标称）。
- **散热**：主动散热风扇。
- **接口**：USB-C、3.5 mm 耳机接口、microSD 卡槽；外部显示输出能力需以具体型号官方说明及真机验证为准。
- **机身尺寸/重量**：约 150 × 94 × 25.6 mm、约 380 g（标称值，可能存在批次差异）。

| 版本 | SoC                | RAM（常见配置） | 存储（常见配置）            |
| ---- | ------------------ | --------------- | --------------------------- |
| Lite | Snapdragon 865     | 8 GB            | 128 GB                      |
| Base | Snapdragon 8 Gen 2 | 8 GB            | 128 GB                      |
| Pro  | Snapdragon 8 Gen 2 | 12 GB           | 256 GB                      |
| Max  | Snapdragon 8 Gen 2 | 16 GB           | 512 GB / 1 TB（依销售配置） |

**规格核验提醒：** 销售页面、早期说明书与不同批次的存储制式资料可能有差别。不应把某一批次的 UFS 版本或售价写成所有设备的固定规格。

**参考：** [AYN Thor 官方产品页](https://www.ayntec.com/products/ayn-thor)。

### 2.2 显示器参数

| 属性                   | 上屏（主屏）    | 下屏（次屏）    |
| ---------------------- | --------------- | --------------- |
| 对角线                 | 6.0 英寸        | 3.92 英寸       |
| 面板类型               | AMOLED          | AMOLED          |
| 标称分辨率（横向显示） | 1920 × 1080     | 1240 × 1080     |
| 宽高比                 | 16:9            | 约 1.15:1       |
| 刷新率                 | 最高 120 Hz     | 60 Hz           |
| 标称亮度               | 最高约 650 nits | 最高约 550 nits |
| 触控                   | 支持            | 支持            |
| Android 逻辑角色       | 主显示器        | 辅助显示器      |

**实现注意：** Android API 中的 `Display` 信息可能受到显示器原生方向、旋转状态和 `density` 影响，故应用必须动态读取每块显示器的宽高、旋转、密度及 `displayId`。不能将 `1240 × 1080` 直接作为所有 API 返回的固定宽高，也不能将像素等同于 React Native 的逻辑布局点数。

### 2.3 物理输入硬件

| 输入组件       | 硬件              | 常见 Android 输入类型     | 注意事项                                 |
| -------------- | ----------------- | ------------------------- | ---------------------------------------- |
| 十字方向键     | 上 / 下 / 左 / 右 | `KEYCODE_DPAD_*`          | 需验证设备与映射模式                     |
| A / B / X / Y  | 四颗正面操作键    | `KEYCODE_BUTTON_A/B/X/Y`  | Xbox / Nintendo 等布局可能改变语义或映射 |
| 左右摇杆       | 两组模拟摇杆      | `MotionEvent` 的轴数据    | 还包括 L3 / R3 按下                      |
| L1 / R1        | 左右肩键          | `KEYCODE_BUTTON_L1/R1`    | 具体映射需实测                           |
| L2 / R2        | 左右扳机          | 模拟轴和/或数字按键       | 可能设置为 Analog / Digital / Both       |
| Start / Select | 正面辅助按键      | 游戏手柄按钮事件          | 需读实际 KeyCode                         |
| Back / Return  | 返回操作键        | Android Back 或自定义映射 | 受系统设置影响                           |
| Home           | 系统键            | 通常系统优先处理          | 普通 App 不应假定可截获                  |
| AYN Menu       | 专有功能键        | 厂商服务处理              | 默认不属于普通 App 的自由按键            |
| Power / Volume | 电源、音量        | 系统按键事件              | 受系统保留权限限制                       |

**Thor 系统内存在的相关配置：** 控制器布局模式、扳机 Analog / Digital / Both 模式、返回键映射、摇杆校准、Gamepad Test、部分虚拟鼠标功能。

**实施要求：** 写一个专门的按键诊断页面，逐一记录每个物理按键的 `keyCode`、`scanCode`、`source`、`deviceId`、轴值、重复次数以及焦点所在屏幕，而不是根据印刷标识推断事件。

## 3. Thor 的双屏系统能力

### 3.1 能力边界

| 能力                       | 调研结论           | 证据/验证备注                                            |
| -------------------------- | ------------------ | -------------------------------------------------------- |
| 两块屏幕同时显示           | 支持               | Thor 主要硬件特性                                        |
| 两块屏幕显示不同 App       | 支持               | AYN 双屏任务和启动位置管理                               |
| 上下屏独立触控             | 支持               | 两块物理触控面板                                         |
| 独立启停屏幕               | 支持               | AYN 系统双屏控制                                         |
| 独立亮度调节               | 支持               | 设备系统控制                                             |
| 指定 App 启动位置          | 支持               | `Screen Launch`：`Auto` / `Top Screen` / `Bottom Screen` |
| 单 App 上下屏显示独立 UI   | Android 原生可实现 | **需要 App 自己适配**；Thor 并不会自动拆分 App 内部页面  |
| 上下屏任意同时拥有输入焦点 | **不能直接确认**   | Android 焦点与厂商策略决定                               |
| 软件键盘固定到下屏         | 有固件功能记录     | 具体版本与输入场景需实测                                 |
| Home / Back 自由交给应用   | 不保证             | 往往被系统优先处理                                       |

### 3.2 需要特别关注的设备机制

**屏幕启动与任务管理**  
`Screen Launch` 是“这个 App 从哪个显示器启动”的系统级选项，不是“同一 App 自己在两个屏幕绘制什么”的接口。双屏内部协作仍需要 Android 开发。

**焦点与控制器输入**  
社区指南描述：实体控制器输入可能随最近操作的屏幕切换。不能把“两个触摸屏均支持触摸”推导为“两个窗口都能同时获取键盘焦点”。

**软键盘**  
曾有 Thor OTA 固件增加“将系统软键盘固定到下屏”的能力；固件版本及输入法选择会影响实际行为。Paseo 的输入框、弹窗和多窗口之间需要做专门键盘测试。

**屏幕识别**  
社区曾报告不同次屏 `displayId`、`Screen-2` 标识等情况。不可固定次屏为 `displayId=1`、`2` 或 `4`；应查询 `DisplayManager` 并通过实际屏幕参数和设备测试确认映射。

**合盖与恢复**  
显示器关闭、重新打开及 Activity 重建可能使次屏 Presentation 失效。需要监听 Display 变更并重建下屏 UI，避免黑屏、旧窗口或不可交互状态。

## 4. Android 多显示器技术机制

### 4.1 三种不同的“双屏”

1. **镜像**：上下显示同样的画面，通常由系统或外接屏链路实现。
2. **不同 App 运行在不同屏幕**：由系统任务栈和多显示器 Activity 启动机制协调。
3. **同一个 App 在不同屏幕显示不同、互相联动的 UI**：要求应用主动使用第二显示器窗口并管理共享状态。**Paseo 的技术目标属于第三类。**

### 4.2 关键 Android API

| API / 机制                             | 作用                                                 | 官方文档                                                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DisplayManager`                       | 枚举显示器，监听接入、移除、状态变更                 | [Android API](https://developer.android.com/reference/android/hardware/display/DisplayManager)                                                             |
| `Display` / `DisplayMetrics`           | 屏幕 ID、尺寸、密度、旋转和能力信息                  | [Android Display](https://developer.android.com/reference/android/view/Display)                                                                            |
| `Presentation`                         | 将独立的 View / Compose 内容作为窗口呈现在辅助显示器 | [Android API](https://developer.android.com/reference/android/app/Presentation)                                                                            |
| `ActivityOptions.setLaunchDisplayId()` | 在指定显示器启动另一个 Activity                      | [Android API](<https://developer.android.com/reference/android/app/ActivityOptions#setLaunchDisplayId(int)>)                                               |
| `KeyEvent` / `MotionEvent`             | 处理实体游戏控制器与触控事件                         | [KeyEvent](https://developer.android.com/reference/android/view/KeyEvent)、[MotionEvent](https://developer.android.com/reference/android/view/MotionEvent) |
| Multi-display IME                      | 多显示器情况下软键盘显示位置和目标行为               | [AOSP 文档](https://source.android.com/docs/core/display/multi_display/ime-support)                                                                        |

### 4.3 同一 App 的两种主流架构

#### 方案 A：主 Activity + Presentation

```text
Paseo Android App (single process)
├─ MainActivity / Primary Display
│  └─ React Native 主界面
├─ DisplayManager
│  └─ 发现可用的辅助显示器
├─ Presentation / Secondary Display
│  └─ 下屏独立 UI（原生 View / Compose 或 RN 内容）
└─ Shared state / event bridge
   ├─ 上屏事件更新共享状态
   └─ 下屏事件触发同一套业务操作
```

优点：一般不必创建第二个完整的应用任务；共享进程内状态方便。  
限制：Android 系统焦点、IME、Modal 及特定 RN 组件需要兼容处理；实际的 Presentation 能否呈现在指定屏幕由系统配置决定。

#### 方案 B：同 APK 的两个 Activity

```text
Single APK
├─ InteractionHostActivity  → Display A
├─ PresentationHostActivity → Display B
└─ Shared state controller / repository
```

优点：两个窗口的生命周期、主题和界面体系可以比较独立。  
限制：跨窗口导航、返回栈、焦点、Android 多显示器启动许可、两个 RN Host 的集成复杂度较高；适合从架构层明确分离两个界面的项目。

### 4.4 上下屏联动如何实现

**共享状态 + 事件总线/回调/Store 订阅即可。** 在同一进程内，不必把上屏和下屏视为网络上的两台设备。

```text
上屏触摸 ────┐
            ├──> 统一业务状态/命令分发 ──> 上屏刷新
下屏触摸 ────┘                         └─> 下屏刷新

硬件按键 ──────> 当前焦点/显式按键路由 ──> 对应操作
```

如果选择两个 React Native Root，需要专门确认它们能否共享已有 JS 运行时、React Context、Zustand Store 和 Expo 模块实例；若不能，应建立原生桥接或持久化同步机制。这属于需要验证的实现细节，不能想当然。

## 5. 可参考的开源项目

### 5.1 核心项目

| 项目                                                                                       | 技术特点                                                                                   | 对 Thor/Paseo 的价值                                       | 成熟度及风险                                                                      |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [react-native-external-display](https://github.com/mybigday/react-native-external-display) | 提供 `ExternalDisplay`、`useExternalDisplay()`；Android 使用 `Presentation` 思路           | 与 Paseo 的 RN 技术栈最接近，可优先做最小 PoC              | README 标明 Android Modal 显示在主屏的问题；**Paseo RN 0.86/Fabric 兼容性未确认** |
| [thor-nova](https://github.com/mnymkr/thor-nova)                                           | Kotlin / Compose，`InteractionHostActivity` + `PresentationHostActivity`，区分逻辑显示角色 | 研究 Thor 真机显示器识别、任务恢复、焦点及双 Activity 组织 | 设备专用原型/Launcher；不是可直接嵌入 Paseo 的 RN 库                              |
| [Amethyst-Android](https://github.com/jlgrimes/Amethyst-Android)                           | Thor 双屏游戏/控制面板方案；公开项目记录涉及次屏 Presentation/事件转发                     | 研究次屏控制界面与主内容的操作联动                         | 需进一步对照实际源码、版本和真机演示验证                                          |
| [tmc-android](https://github.com/samyost1/tmc-android)                                     | Android 游戏双屏改造，利用第二屏显示状态/控制内容                                          | 研究原生副屏内容和输入回调的组织方式                       | 领域特定实现；不是通用 SDK                                                        |

### 5.2 系统级与辅助项目

| 项目                                                                              | 参考方向                              | 注意                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| [thor-back-button-hero](https://github.com/denissteinhorst/thor-back-button-hero) | Thor 实体返回键、重映射与系统按键行为 | 部分路径涉及系统辅助能力，不等于普通 App 可拦截所有系统键 |
| [Thor Display Swapper](https://github.com/DrRetroMod/ayn-thor-swap-english)       | 跨屏移动、交换已有 App/Task           | 可能涉及 ADB/系统权限，不宜作为应用内双屏核心方案         |
| [Jesty Thor Fix](https://github.com/JestyLabs/Jesty-Thor-Fix)                     | 显示器状态、关闭次屏及恢复类问题      | 侧重特定问题排查，需确认适用固件                          |
| [ThorTools](https://github.com/castdrian/thortools)                               | Thor 硬件识别与诊断工具               | 可借鉴设备/系统识别思路                                   |
| [Screen Switcher](https://github.com/yassergamedev/screen-swapper)                | 利用更高权限将任务跨显示器移动        | 与“同一 App 双屏独立 UI”是不同的问题                      |

### 5.3 `react-native-external-display` 的适用性说明

其公开 README 展示的典型使用方式：

```tsx
import React from "react";
import { View, Text } from "react-native";
import ExternalDisplay, { useExternalDisplay } from "react-native-external-display";

export default function Example() {
  const screens = useExternalDisplay();
  const secondaryScreenId = Object.keys(screens)[0];

  return (
    <ExternalDisplay screen={secondaryScreenId} fallbackInMainScreen>
      <View style={{ flex: 1 }}>
        <Text>Secondary display</Text>
      </View>
    </ExternalDisplay>
  );
}
```

> 这是该库风格的**示意代码**，不代表适合直接复制到 Paseo。多显示器识别需另做角色判断；`Object.keys(screens)[0]` 在接入多个显示器时不可靠。

**明确的兼容性风险：**

- 项目 README 自述 Android `Modal` 对外接显示器支持不足，可能始终显示在主屏。
- 该库不能自动保证 Paseo 当前 React Native 0.86.3 / Expo 57 / Fabric 的兼容性。
- 复杂的 Gesture Handler、Portal、Bottom Sheet、屏幕尺寸 Hook、软键盘和弹窗都应逐项测试。
- 不能把成功渲染一个 `Text` 组件等同于整套 Paseo 工作区已经可跨屏运行。

参考： [项目 README](https://github.com/mybigday/react-native-external-display)、[包内 API 文档](https://github.com/mybigday/react-native-external-display/blob/master/packages/react-native-external-display/README.md)。

## 6. 对 Paseo Android 的工程影响

### 6.1 已核对的技术栈与结构

依据 2026-11-07 访问的 `getpaseo/paseo` 主分支公开代码：

- Monorepo，Android/iOS/Web 应用位于 `packages/app`。
- Expo `~57.0.30`、React Native `0.86.3`、React 19.x（具体版本以最新 `package.json` 为准）。
- 使用 Expo Router、Zustand、TanStack Query 等管理导航、状态与服务器数据。
- Agent 的实际执行过程在远端/本机 Daemon 中发生，Android 主要承担连接、监控和交互。无需因为增加双屏而重写 Coding Agent 服务端协议。
- 已有 Kotlin 原生扩展模块，例如硬件键盘、终端及滚动视图相关模块；新增 Thor 专用模块与项目现有组织方式相容。

### 6.2 相关源码入口

| 位置                                                                                                                                                             | 作用                     | 双屏适配重点                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| [`packages/app/app.config.js`](https://github.com/getpaseo/paseo/blob/main/packages/app/app.config.js)                                                           | Expo 原生配置            | 新增 Android 原生模块/插件与构建配置                  |
| [`packages/app/src/app/_layout.tsx`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/app/_layout.tsx)                                               | 应用全局布局和 Providers | 第二个显示窗口的运行上下文                            |
| [`packages/app/src/screens/workspace/workspace-screen.tsx`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/screens/workspace/workspace-screen.tsx) | 工作区主内容             | 主/次屏的渲染组织                                     |
| [`packages/app/src/stores/workspace-layout-store.ts`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/stores/workspace-layout-store.ts)             | 工作区布局状态           | 多显示器 UI 状态协调                                  |
| [`packages/app/src/panels/panel-registry.ts`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/panels/panel-registry.ts)                             | 面板注册机制             | 哪些现有面板可复用/单独渲染                           |
| [`packages/app/src/panels/panel-manifest.ts`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/panels/panel-manifest.ts)                             | 面板 Host 能力声明       | 当前仅涵盖 `main/explorer/sheet`，未定义原生次屏 Host |
| [`packages/app/src/composer/index.tsx`](https://github.com/getpaseo/paseo/blob/main/packages/app/src/composer/index.tsx)                                         | 输入器                   | 软键盘、输入焦点的跨屏处理                            |
| [`packages/app/modules/paseo-hardware-keyboard`](https://github.com/getpaseo/paseo/tree/main/packages/app/modules/paseo-hardware-keyboard)                       | 原生硬件键盘处理         | 扩展读取 Thor 游戏手柄事件                            |

**重要区别：** Paseo 桌面端的分栏布局能力不等于 Android 多显示器能力。现有 `supportsDesktopPaneSplits()` 根据 `isWeb` 判断，其 UI 分栏不能直接视为可在两个物理显示器上运行。

### 6.3 三条实现路线的初步技术比较

| 路线                               | 主屏             | 次屏               | 优点                          | 风险                                     | 建议             |
| ---------------------------------- | ---------------- | ------------------ | ----------------------------- | ---------------------------------------- | ---------------- |
| A. `Presentation` + Kotlin/Compose | 既有 Paseo RN UI | 原生控制界面       | RN 兼容风险较小、生命周期可控 | 次屏需要维护原生 UI 和事件桥             | **可控备选**     |
| B. `Presentation` + React Native   | 既有 Paseo RN UI | RN View/独立渲染树 | 可复用 UI 与 TS 业务代码      | Fabric、Modal、输入、Portal 等兼容性风险 | **优先验证**     |
| C. 两个 Activity                   | 独立 Activity    | 独立 Activity      | 两窗口职责清晰                | 双 RN Host、任务栈与焦点复杂             | 作为后续方案参考 |

这只是**技术验证顺序**，不是最终产品或工程决策。

## 7. 必须在真机上完成的 PoC

建议先制作一个不接 Paseo 业务的双屏诊断 APK，在同一台 Thor 上记录下列结果：

| 验证项         | 操作                              | 合格标准                             |
| -------------- | --------------------------------- | ------------------------------------ |
| 显示器枚举     | 记录 `DisplayManager` 所有显示器  | 能区分主屏、内置下屏与外接显示器     |
| 独立渲染       | 上屏 UI A，下屏 UI B              | 同时显示且不镜像                     |
| 双向状态       | 两屏分别发送事件                  | 任意一屏操作都能使另一屏更新         |
| 触摸坐标       | 点击四角/边缘测试                 | 不偏移、不串屏                       |
| 尺寸/密度      | 输出 Display metrics              | 两屏布局正确，旋转后仍正确           |
| 输入法         | 上下屏分别聚焦输入框              | 软键盘显示位置和输入目标可预测       |
| 物理按键       | 测试全部方向键、ABXY、L/R、系统键 | 输出真实 KeyEvent / MotionEvent 映射 |
| 焦点切换       | 不断点击上下屏                    | 按键能按设计进入目标窗口             |
| Modal/Sheet    | 在上下屏弹出弹窗                  | 不跳错屏、不失焦                     |
| 显示器生命周期 | 关下屏、开下屏、合盖/开盖         | UI 能清理并重建，无黑屏和崩溃        |
| 多显示器热插拔 | USB-C 外接显示器（如果可用）      | 不误把外接显示器当内置下屏           |
| RN 新架构      | 在 Paseo 的 RN/Expo 版本中测试    | 不崩溃，状态/触控/输入可靠           |
| 性能           | 双屏同时滚动与更新                | 无明显掉帧、异常 CPU/内存增长        |

PoC 测试记录中还应该包括：**Thor 版本、设备固件构建号、Android Build Fingerprint、应用版本、React Native/Expo 版本、实际 Display ID 和运行日志**。

## 8. 尚未证实或存在差异的部分

1. **两块屏幕是否能同时保持独立文本输入焦点。** Android 的多显示器和 IME 机制不等于厂商 ROM 必然开启多焦点支持。
2. **所有实体按键的实际 KeyCode。** 需要按不同映射模式逐项测量，尤其 Home、AYN Menu、L2/R2。
3. **次屏 Display ID / 设备名称是否稳定。** 不能依赖社区样例的固定 ID。
4. **当前 Thor 固件是否按预期处理键盘固定、屏幕恢复和按键焦点。** 需记录固件版本。
5. **`react-native-external-display` 在 RN 0.86.3、Expo 57 和 Fabric 下是否能稳定工作。** 目前没有完成此组合的真机测试。
6. **第三方 Thor 双屏项目是否有持续维护及可复用的独立模块。** 需要按目标 commit 逐个核对，而非只看 README。
7. **设备存储制式、部分接口/外接显示能力和不同批次规格。** 应优先以当前官方产品资料及真机为准。

## 9. 参考资料

### 官方资料

- [AYN Thor 官方产品页](https://www.ayntec.com/products/ayn-thor)
- [Android DisplayManager API](https://developer.android.com/reference/android/hardware/display/DisplayManager)
- [Android Presentation API](https://developer.android.com/reference/android/app/Presentation)
- [Android ActivityOptions.setLaunchDisplayId](<https://developer.android.com/reference/android/app/ActivityOptions#setLaunchDisplayId(int)>)
- [Android Display API](https://developer.android.com/reference/android/view/Display)
- [AOSP 多显示器 IME 文档](https://source.android.com/docs/core/display/multi_display/ime-support)

### 开源源码

- [getpaseo/paseo](https://github.com/getpaseo/paseo)
- [mybigday/react-native-external-display](https://github.com/mybigday/react-native-external-display)
- [mnymkr/thor-nova](https://github.com/mnymkr/thor-nova)
- [mnymkr/thor-nova — PROJECT_SPEC](https://github.com/mnymkr/thor-nova/blob/master/PROJECT_SPEC.md)
- [jlgrimes/Amethyst-Android](https://github.com/jlgrimes/Amethyst-Android)
- [samyost1/tmc-android](https://github.com/samyost1/tmc-android)
- [denissteinhorst/thor-back-button-hero](https://github.com/denissteinhorst/thor-back-button-hero)
- [DrRetroMod/ayn-thor-swap-english](https://github.com/DrRetroMod/ayn-thor-swap-english)
- [JestyLabs/Jesty-Thor-Fix](https://github.com/JestyLabs/Jesty-Thor-Fix)
- [castdrian/thortools](https://github.com/castdrian/thortools)

---

**当前阶段结论：** 从 Android 平台机制和开源参考看，Thor 的单 APK、双屏独立内容及交互联动是可实现的。下一步最有价值的是在真实 Thor 上验证 React Native 次屏渲染、IME/焦点、实体按键和显示器生命周期；在这些技术边界清楚前，暂不进行产品 UX 方案选择。
