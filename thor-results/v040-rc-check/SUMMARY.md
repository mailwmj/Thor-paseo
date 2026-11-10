# v040-rc 集成检查

- 基线：`origin/v040-rc`，`5256ed990`。
- 按锁文件在隔离 worktree 安装依赖，应用仓库补丁；`npm run build:server` 和全仓 `npm run typecheck` 均通过。
- 修复：`x-long-press.test.ts` 的测试上下文补充浏览器分支新增的 `browserCanGoBack: false`，消除合并后的类型错误。
- 测试：此前失败的 8 个文件全部逐文件复跑通过；修复涉及的 `x-long-press.test.ts` 通过。此前 19 个文件通过；修改文件的 lint 通过。
- 原失败的 `dual-overlays`、`upper-scroll` 等在安装完整依赖后通过；3 个浏览器测试安装隔离浏览器运行环境后通过，属于环境问题。

## 审查发现

- 中：下屏提交锁定时，输入框的 `disabled` 没有传给系统语音 hook；麦克风仍可能启动识别并写入文本。该行为已存在于 P2-16 分支，非本次合并引入；需决定锁定期间语音和长按 X 的预期，再修复并验证。
- 手工冲突：`voiceButtonStyle` 保留上游样式，使用 `isMicRecording` 同时覆盖原听写和系统识别；浏览器与语音 mock、断言及清理均保留，相关测试通过。
- 浮层：下屏通过 `resolveOverlayCompactLayout` 强制紧凑浮层，上屏沿用上游锚定；静态检查未发现本次合并造成的冲突。真实双屏定位仍需设备验收。
- Agent：下屏对话映射 `options` 和 `controls`，未发现对旧 `Agent.features` 的引用；类型检查通过。
- 语音：实时语音时 hook 不接管麦克风；其余下屏调用系统识别并复用录音状态。通知逐次投递键、浏览器历史路由的相关测试通过；未进行设备验证。
