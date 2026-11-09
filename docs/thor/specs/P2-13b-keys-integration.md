# P2-13b 按键整合：终端直通并入键位表、Start 对齐"+"、测试里的未处理错误

> 作者：总设计师（2026-11-09）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`440db65cb`，含 P2-08、P2-09、P2-10、P2-13）。
> 依据：`thor-results/P2-13/SUMMARY.md` 第 5 节、`thor-results/P2-10/SUMMARY.md`"手柄直通"一段、`thor-results/P2-08/SUMMARY.md`（都在 `origin/thor` 上）；`docs/thor/design/P2-UX.md` 第 4 节（`origin/main`）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。不问用户。绝不重启 daemon。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；开关关闭行为与上游一致。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【并行】主工作区和真机被 P2-17 占用。你只在 worktree `.thor-tmp/p2-13b` 里工作，不编包、不碰设备；`node_modules` 用 junction 指向主工作区，不入库。

【分支】从 `origin/thor` 新建 `p2-13b-keys-integration`。

【要做的】

1. **手柄键只能有一个订阅者。** 现在 `dual-screen/keys/thor-key-host.tsx` 和 `dual-screen/composer/terminal-composer.tsx` 都订阅了 `subscribeGamepadKey`，上屏停在终端标签时，同一次按键会被两边各处理一次（例如 B 既发 Esc 又收键盘或返回）。把终端直通并进 P2-13 的键位表和优先级纯函数，`terminal-composer.tsx` 不再自己订阅：
   - 优先级：审批卡 > 弹层 > 终端直通 > 普通导航；
   - 终端直通时：A=Enter、B=Esc、X=Tab、Y=Ctrl+C、十字键=方向键（沿用 P2-10 的映射），发送走 P2-10 的 `terminalSurfaceInput`；
   - L1/R1、L2/R2、Select、Start 在终端直通时保持普通行为，这样用户总能离开终端标签；
   - L3 切换直通模式（P2-UX 第 4 节）：默认开启直通，按 L3 关闭后这些键恢复普通导航，再按一次开启；离开终端标签后恢复默认。状态放在键位模块里。
2. **Start 和"+"走同一个入口。** 现在 Start 直接调用 `openNewAgentDraft`，没有关掉对话页，上屏没有工作区时什么都不做。改为调用"+"按钮用的同一个函数（关掉对话页；有工作区就开草稿，没有就打开工作区选择）。必要时把 `console-tabbar.tsx` 里 `AddAgentButton` 的处理逻辑抽成一个函数，两边共用。
3. **`approval-assembly.test.tsx` 的未处理错误。** 跑 `src/dual-screen/composer` 时有一个 `ReferenceError: requestAnimationFrame is not defined`（`src/utils/web-focus.ts`，worklets 定时器在测试结束后触发），用例都通过，但 vitest 退出码是 1。找到是哪个测试留下了定时器，用现有测试里的做法清理掉（例如结束时推进或清空定时器、卸载组件），不要改 `web-focus.ts` 的运行时行为。
4. **测试**：终端标签下按 B 只发 Esc，不收键盘、不返回；按 L1 仍切标签；L3 关闭直通后 B 恢复逐级返回；审批卡在场时 A/B 只作用于审批卡；Start 在对话页打开时关掉对话页，在没有工作区时打开工作区选择；`src/dual-screen/composer` 整个目录跑完退出码为 0。

【交付】`thor-results/P2-13b/SUMMARY.md`：改动列表、每个测试文件和结果、typecheck 和 lint 结果、需要真机确认的点。提交并 push 分支。最后回复不超过 10 行。
