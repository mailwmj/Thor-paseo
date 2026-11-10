# P2-14b：上屏滚动面接上右摇杆（方案 A）

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`9dac475ef`，P2-14 的 JS 侧已合并）。
> 依据：`origin/thor` 的 `thor-results/P2-14/SUMMARY.md` 第 3.2 节。裁决：走方案 A。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。不问用户。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。

【编译和真机】纯 JS 卡：不编包、不碰设备（设备被另一个会话占用）。

【规范】上游文件只做薄接入，带 `// THOR(right-stick): …`，开关关闭时行为与上游一致；不新增上游对 `@/dual-screen` 的静态 import，Thor 侧入口走 `src/dual-overlays.ts` 已有的条件 require 惯例。不对 unistyles 的 `StyleSheet` 常量做展开或读取。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/thor` 新建 `p2-14b-scroll-sinks`，worktree `.thor-tmp/p2-14b-scroll-sinks`，`node_modules` 用 junction。

【任务】

1. 在 `dual-overlays.ts` 加一个导出（例如 `attachUpperScrollSink(scrollBy) => detach`），双屏构建时转到 `upperScroll.attach`，否则是 no-op。
2. **会话时间线**：`StreamViewportHandle` 加可选 `scrollBy(deltaY)`（native 用当前偏移 + delta 的 `scrollToOffset`，不带动画；web 实现可以留空）；`agent-stream` 的 view 只在它是上屏当前可见标签时挂接，切走或卸载时解除。滚动时不触发"粘底"逻辑的错误回弹（读一下 `docs/agent-stream-disclosure.md`、`docs/agent-stream-performance.md`，用户手动上滚离开底部后的行为要和手指上滚一样）。
3. **文件预览**：只读预览的 `ScrollView` 同样挂接 `scrollBy`。
4. **终端回滚区**：看原生终端渲染器（`docs/terminal-rendering.md`）有没有现成的滚动方法。有，就照样挂接；没有、需要 Kotlin 的，不做，在 SUMMARY 里写清楚要补的原生方法签名，留给真机卡。
5. 多个标签同时挂载时，只有上屏当前聚焦的那个生效（`upperScroll.attach` 已是"后挂生效、卸载回落"，确认切标签时顺序正确，补测试）。
6. 测试：挂接/解除、切标签后目标正确、开关关闭时 no-op、时间线 `scrollBy` 后不被拉回底部。

【交付】`thor-results/P2-14b/SUMMARY.md`：改了哪些上游文件（每处的 THOR 标记）、每个滚动面的状态、终端是否需要原生、测试结果。提交并 push `p2-14b-scroll-sinks`。最后回复不超过 8 行。
