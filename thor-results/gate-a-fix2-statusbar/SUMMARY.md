# 关口 A 修复 2：B3 上屏状态栏压在标签栏上修复报告

## 1. 任务背景与现象

在双屏模式下，上屏（Display 0）的系统状态栏（时间、WiFi、电量）直接压在标签栏（Workspace Tabs）上方，导致标签栏与状态栏重合，且标签的可点击命中区比绘制位置偏下约 18px；而单屏模式或对照包（开关关闭）中状态栏与标签栏互不重叠。

### 关联证据文件

- `origin/gate-a:thor-results/GATE-A/evidence/run3/DUAL-top-statusbar-overlap.png`：双屏上屏状态栏重叠截图。
- `origin/gate-a:thor-results/GATE-A/evidence/run3/CTL-single-screen-top.png`：单屏对照截图，状态栏与内容区有正常 safe-area 留白，互不遮挡。
- `origin/gate-a:thor-results/GATE-A/evidence/top-tap-and-status-bar.txt`：真机实测记录。标签条可视中心位于 `y=52` 点击无反应，必须点击 `y=70`（偏下约 18px）才能切标签。
- `origin/gate-a:thor-results/GATE-A/evidence/run3/dumpsys-window-flags.txt`：Window 属性记录。Display 0 的 MainActivity 带有 `LAYOUT_IN_SCREEN` + `LAYOUT_INSET_DECOR` + `FIT_INSETS_CONTROLLED`，Android 将状态栏高度（24dp，即 72px / 3.0 density）作为 safe area inset 传递给应用。

---

## 2. 根因分析（带 文件:行号）

### (1) 单屏原版的 Inset 负责链路

- 在 `packages/app/src/screens/workspace/workspace-screen.tsx:3750` 中，桌面端工作区通过 `<AdaptiveWorkspaceChrome>` 承载顶部工具栏与标签栏：
  ```tsx
  <AdaptiveWorkspaceChrome compactHeader={compactWorkspaceHeader}>
    {fullWorkspaceActions}
    {renderWorkspaceScreenHeader()}
    ...
  </AdaptiveWorkspaceChrome>
  ```
- 其中的 `renderWorkspaceScreenHeader()`（`packages/app/src/screens/workspace/workspace-screen.tsx:3421-3440`）在单屏且 `showScreenHeader === true` 时，会挂载 `<ScreenHeader>` 组件（`packages/app/src/components/headers/screen-header.tsx:29`）。
- `<ScreenHeader>` 是原版负责消费安全区顶部边距的组件：
  - 调用 `const insets = useSafeAreaInsets();`（`packages/app/src/components/headers/screen-header.tsx:38`）；
  - 将 `paddingTop: insets.top + topPadding` 应用到内部 View 上（`packages/app/src/components/headers/screen-header.tsx:45`）；
  - 设置背景色 `backgroundColor: theme.colors.surface0`（`packages/app/src/components/headers/screen-header.tsx:72`）。
- 因此在单屏下，正是 `<ScreenHeader>` 撑开了状态栏高度的 padding，使得位于其下方的标签栏不会贴顶。

### (2) P2-04 引入的 Inset 丢失点

- 在 P2-04（上屏去掉侧边栏和头部）中，为了在双屏激活时让上屏成为沉浸式"纯净标签栏 + 工作区"，通过 `resolveThorCleanShowScreenHeader`（`packages/app/src/dual-top-clean.ts:109`）强制将 `showScreenHeader` 置为 `false`（`packages/app/src/screens/workspace/workspace-screen.tsx:3367`）。
- 这导致 `renderWorkspaceScreenHeader()` 直接返回 `null`（`packages/app/src/screens/workspace/workspace-screen.tsx:3422-3424`），`<ScreenHeader>` 被整体卸载。
- `<ScreenHeader>` 被去掉后，其所承担的 `paddingTop: insets.top` 随之完全丢失，且没有其他组件承接安全区顶部边距。
- `WorkspaceDesktopTabsRow` 紧随其后被挂载到 `AdaptiveWorkspaceChrome` 内部，其 y 坐标直接从 0 开始渲染，正好落入 Android 状态栏（height 24dp = 72px）区域内。
- 造成视觉上标签栏与状态栏叠加，点击标签中心（y=52）落在状态栏手势/边缘区域，而实际 Tab 命中区下半部分露在 y=70 处。

---

## 3. 改法说明

严守任务卡通用边界要求：**复用原版负责顶部 inset 的组件或函数，不准新写 inset 计算，不准硬编码高度，不准新增组件**。

### (1) 调用的原版函数与组件名（文件:行号）

1. **原版安全区 Inset 来源函数**：
   - `useSafeAreaInsets`（`react-native-safe-area-context`），直接复用 `packages/app/src/screens/workspace/workspace-screen.tsx:1050` 原已调用的 Hook：
     ```tsx
     const insets = useSafeAreaInsets();
     ```
2. **原版负责承载标签的容器组件**：
   - `AdaptiveWorkspaceChrome`（`packages/app/src/screens/workspace/adaptive-workspace-chrome.tsx:6`），直接复用包裹标签栏的外层容器，不增加任何新层级或新组件。
3. **原版背景色设计令牌**：
   - `theme.colors.surface0`，与 `packages/app/src/components/headers/screen-header.tsx:72` 保持完全一致，保证状态栏下方背景与标签栏融合。

### (2) 具体实现改动

1. **纯净决策函数**（`packages/app/src/dual-top-clean.ts:120-125`）：
   新增 `resolveThorCleanTopInset({ isDualActive, topInset })`：
   - 当 `isDualActive` 为 true 时，返回 `Math.max(0, topInset)`；
   - 当 `isDualActive` 为 false 时，返回 `0`。
2. **容器组件透传样式支持**（`packages/app/src/screens/workspace/adaptive-workspace-chrome.tsx:9, 13, 23`）：
   - 为 `AdaptiveWorkspaceChrome` 增加 `style?: StyleProp<ViewStyle>`；
   - 在桌面端宽屏（非 compact，Ayn Odin 2 为 833dp）下将 `style` 应用于外层 `<View>`：
     ```tsx
     const isCompact = width !== null && shouldUseCompactWorkspaceHeader(width);
     return (
       <WorkspaceTabMeasurementScope>
         <View onLayout={measure} style={isCompact ? undefined : style}>
           {selectWorkspaceChrome({ width, compact: compactHeader, full: children })}
         </View>
       </WorkspaceTabMeasurementScope>
     );
     ```
3. **工作区接入与样式绑定**（`packages/app/src/screens/workspace/workspace-screen.tsx:1069-1079, 3750, 4036-4038`）：
   - 将原先未使用的 `_insets` 改为 `insets`（L1050）；
   - 使用 `resolveThorCleanTopInset` 计算 `thorCleanTopInset`（L1071-1074）；
   - 使用 `useMemo` 构建 `adaptiveChromeStyle`，仅在 `thorCleanTopInset > 0` 时应用 `paddingTop` 及 `backgroundColor: theme.colors.surface0`（L1075-1079）；
   - 传入 `<AdaptiveWorkspaceChrome compactHeader={compactWorkspaceHeader} style={adaptiveChromeStyle}>`（L3750）；
   - 声明样式 `styles.thorCleanTopBar = { backgroundColor: theme.colors.surface0 }`（L4036-4038）。
4. **单屏/关闭开关不变式**：
   - 当双屏未激活（或开关关闭）时，`resolveThorCleanTopInset` 恒返 0，`adaptiveChromeStyle` 为 `undefined`。
   - `showScreenHeader` 保持原样为 true，`ScreenHeader` 正常挂载并由其内部的原版逻辑处理 `insets.top`。
   - 单屏和开关关闭状态下的视觉与交互 100% 与原版一致。

---

## 4. 测试与静态验证结果

### (1) 单元测试覆盖（`packages/app/src/dual-top-clean.test.ts`）

- **单屏与非激活行为**（`dual-top-clean.test.ts:146-151, 724-728`）：
  `isDualActive: false` 时，无论 `topInset` 为 0、24 还是 48，返回值均为 0。
- **双屏激活行为**（`dual-top-clean.test.ts:220-225, 714-722`）：
  `isDualActive: true` 时，`topInset` 正常透传（24 -> 24, 32.5 -> 32.5），负数截断为 0。
- **单屏与双屏平滑往返切换**（`dual-top-clean.test.ts:263-268, 290-295, 317-322`）：
  单屏（返回 0） -> 双屏（返回 24） -> 恢复单屏（返回 0），偏好及安全区状态完全保真。
- **全链路接管回归测试**（`dual-top-clean.test.ts:676, 706`）：
  验证在多标签与工作区接管场景下，双屏激活时 topInset 正确注入，解除双屏后立即归零。

### (2) 验证命令执行结果

- **单元测试**：
  `cd packages/app && npx vitest run src/dual-top-clean.test.ts --bail=1`
  结果：**13 passed (13)**，耗时 11.65s，全绿通过。
- **类型检查**：
  `npm run typecheck`
  结果：全仓库所有 packages（builtin-plugins, highlight, protocol, client, server, app, relay, website, desktop, cli）均通过，**0 errors**。
- **代码 Lint**：
  `npm run lint -- packages/app/src/dual-top-clean.ts packages/app/src/dual-top-clean.test.ts packages/app/src/screens/workspace/adaptive-workspace-chrome.tsx packages/app/src/screens/workspace/workspace-screen.tsx`
  结果：**Found 0 warnings and 0 errors**。
- **代码格式化**：
  `npm run format:files -- packages/app/src/dual-top-clean.ts packages/app/src/dual-top-clean.test.ts packages/app/src/screens/workspace/adaptive-workspace-chrome.tsx packages/app/src/screens/workspace/workspace-screen.tsx`
  结果：**Finished in 96ms on 4 files**。
- **差异与编码检查**：
  `git diff --check`
  结果：Clean，无行尾空格，无 CRLF。

---

## 5. 家里真机验证步骤（可直接照做清单）

在家里 Odin 2 设备上编译并运行验证：

### 准备工作

```bash
# 1. 切换到工作区分支
git checkout gate-a-fix2-statusbar

# 2. 编译 ARM64 APK（在家里机器上执行）
npm run build:apk:arm64

# 3. 安装到设备
adb install -r artifacts/paseo-dogfood-arm64.apk
```

### 验证步骤 1：双屏模式（开启双屏开关）

1. **启动并打开双屏**：
   - 打开 Paseo，进入 Settings 确认 Thor 双屏开关开启；
   - 打开工作区，上下屏正常亮起。
2. **观察上屏（Display 0）状态栏与标签栏**：
   - 检查上屏顶部：系统状态栏（时间、电量图标）位于深色背景条内；
   - 标签栏（Workspace Tabs）位于状态栏下方，与状态栏**无任何重叠**；
   - 背景色为统一的 surface0（无色差或突兀白边）。
3. **测试点击命中区**：
   - 点击任意非当前激活的标签文字中心；
   - **预期**：标签即刻高亮切换，无需刻意点击标签偏下位置；
   - 亦可通过 adb 精确注入验证：
     ```bash
     # 点击标签条中心（原先因偏下 18px 而无法命中的 y=52 区域，现在标签已下移至 y≈76）
     # 根据屏幕分辨率，直接点击可见标签栏中心，确认正常响应切换
     adb shell input -d 0 tap 420 80
     ```

### 验证步骤 2：单屏模式（关闭双屏开关对照）

1. **进入设置关闭双屏开关**：
   - 在 Settings 中关闭 Thor 开关，使 Paseo 运行在单屏模式。
2. **观察单屏工作区**：
   - 头部 `<ScreenHeader>` 正常显示（包含返回按钮、工作区标题、分支名称等）；
   - 状态栏安全区由 `<ScreenHeader>` 撑开，没有双倍 padding，布局与原版完全一致。
3. **往返切换验证**：
   - 重新开启双屏开关 -> 标签栏平滑下移至状态栏下方；
   - 再次关闭双屏开关 -> 头部恢复，单屏正常。
