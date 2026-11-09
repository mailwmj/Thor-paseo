# P2-20 修复核对

结论：暂不能给出合并结论。六项主要修复代码均已落实，但 SUMMARY 的行号仍有多处漂移；本轮未完成全部 SUMMARY 声明的核查，也未做界面实机验证。HEAD 为 d24b2c956。

## 上轮必须改

1. 已修复：`packages/app/src/dual-screen/console/console-tabbar.tsx:72` 使用 `<SegmentedControl`，`:96` 使用 `gap: theme.spacing[2]`；共享控件 `components/ui/segmented-control.tsx:19` 增加 `badge?: ReactNode`，`:162` 条件渲染。
2. 已修复：`reminders-model.ts:110` 使用 `STATUS_BUCKET_ORDER.indexOf(a.bucket) - STATUS_BUCKET_ORDER.indexOf(b.bucket)`。
3. 已修复：`reminders-model.ts:90` 使用 `agent.title?.trim() || t("agentList.fallbackTitle")`。
4. 已修复：`reminders-model.ts:61,65,67,185` 调用 `getStatusBucketLabel` 和 `useTranslation()`；`console-tabbar.tsx:47` 生成本地化选项。九种资源均有 `console.tabs` 的 home、workspaces、files、newAgent、git，分别在 ar:28、en:24、es:29、fr:29、ja:29、ko:28、pt-BR:29、ru:29、zh-CN:28。
5. 已修复：`reminders-model.ts:89` 调用 `projectNameForWorkspace(workspace)`。
6. 已修复：`reminders-model.ts:187-205` 分别用 `useShallow` 选择每个 session 的 agents 和 workspaces；`:207-209` 仅在所选引用或翻译函数变化时重算聚合。流分片使 session 对象变化但保留两个 Map 引用时，浅比较返回旧结果；选择器本身仍会遍历 hosts，不会重算提醒聚合。测试 `reminders-model.test.ts:479` 检查引用身份，未直接测 React 重渲染。

## 顺手改

- 箭头：已修复。`home-reminder-row.tsx:48` 使用 `styles.chevron.width/color`，定义在 :125。
- 数量徽标：已修复。`console-tabbar.tsx:58` 使用 `StatusBadge`。
- 硬编码几何：部分修复。`home-reminder-row.tsx:108` 使用 `theme.spacing[0.5]`；tabbar 不再自建几何；`console-shell.tsx:108` 仍保留 `RESERVED_INPUT_AREA_MIN_HEIGHT`，原先 110 的高度来源问题仍需设计确认。
- forcedActiveTab：已修复。`console-shell.tsx` 已无该属性；`console-shell.test.tsx:355,402` 覆盖点击切换和卸载重挂。
- 上轮测试弱项：已修复多 host、桶内时间排序和重挂测试（`reminders-model.test.ts:233,260`，`console-shell.test.tsx:402`）；非首页空内容测试在 `console-shell.test.tsx:381`。未逐行复核所有断言。

## 共享控件影响

相对 origin/thor 的 diff 仅加可选 badge 类型、条件渲染和对应样式，未改变原有样式或事件处理。现有调用点：`usage/options.tsx`、`screens/settings/metadata-generation-page.tsx`、`screens/settings/voice/speech-provider-sheet.tsx`、`screens/schedules-screen.tsx`、`screens/settings-screen.tsx`、`plugins/settings/index.tsx`、`file-panels/source/toolbar.tsx`；未传新增 badge 时条件不渲染。新调用点为 `dual-screen/console/console-tabbar.tsx`。未做各调用点视觉截图。

## SUMMARY 抽查

以下路径均在 `packages/app/src/` 下：

1. `components/ui/segmented-control.tsx:15-22` 可选 badge：存在。
2. 同文件 `:163` 渲染 badge：行号偏移，实际 :162。
3. `dual-screen/console/console-tabbar.tsx:73-80` 控件调用：存在，开始于 :72。
4. `dual-screen/console/reminders-model.ts:107` 排序：错误，实际 :110。
5. 同文件 `:92` fallback：错误，实际 :90。
6. 同文件 `:91` 项目名：错误，实际 :89。
7. 同文件 `:176-194` useShallow：范围不准确，实际 :187-205。
8. `dual-screen/console/reminders-model.test.ts:482-513` 性能测试：开始于 :479。
9. `dual-screen/console/console-shell.test.tsx:327-362` 重挂测试：错误，实际从 :402 开始。
10. 同文件测试名 `switches ConsoleShell content when clicking tab buttons in the tab bar`：存在，:355。
11. `reminders-model.test.ts` 测试名 `sorts by timestamp descending within the same bucket`：存在，:233。
12. 同文件 `aggregates reminders across multiple connected hosts/servers`：存在，:260。
13. 同文件 `performance: streaming chunk updates to session do NOT change agents or workspaces identity`：存在，:479。

因此 SUMMARY 的“所有文件路径、行号及测试名称已核对”不成立，需更新漂移行号。其余声明尚未逐项核实。

## 命令

- `npm run lint -- <git diff origin/thor...HEAD 的 app 文件>`：退出 0，日志 `/tmp/p220-fix-lint.txt`。
- 四个改动测试文件分别以 `npx vitest run <file> --bail=1` 运行：均退出 0，日志 `/tmp/p220-fix-*.test.ts*.log`。
- `npm run typecheck`：退出 0（日志 `/tmp/p220-fix-typecheck.txt`）。
- 未运行 Gradle、APK、Metro、模拟器、dev daemon 或全量测试。
