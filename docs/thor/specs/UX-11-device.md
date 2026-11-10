# UX-11 真机：合并检查、截图、手柄走查、焦点滚动

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话，真机）。基线：`origin/v040-rc`（`e82c259e6`，已合 UX-11 A、B、C）。
> 依据：`docs/thor/specs/UX-11-user-feedback.md`（`origin/main`）；`thor-results/UX-11-{A,B,C}/SUMMARY.md`（`origin/v040-rc`）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、主机名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑，涂不了的截图不提交。用户不在家，不问用户。改过的设备设置结束时恢复原值。绝不重启用户的 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。不要覆盖或删除 `artifacts/thor-v*.apk`，`thor-v0.4.0.apk` 除外：结束时用最终包覆盖它。收尾只删自己建的临时文件，绝不删 `.thor-tmp`。

【编译和真机】独占设备和主工作区。先在本分支 `npm install`（不提交锁文件变化），再全仓 typecheck。调试用 `dev-loop.ps1`，最终 `build-poc.ps1` 一次。重复步骤用 `scripts/thor/smoke.ps1`。**目标 1 小时**，单项卡住超过 15 分钟记"待用户实测"，接着做下一项。

【规范】上游文件只做薄接入，带 `// THOR(ux-11): …`；不新增上游对 `@/dual-screen` 的静态 import。vitest 只跑改动的测试文件；收尾 typecheck、改动文件 lint + format、`git diff --check` 各一次。SUMMARY 不超过 40 行。

【分支】从 `origin/v040-rc` 新建 `ux11-device`，在主工作区做。

【任务】

1. **合并检查**：全仓 typecheck；B 和 C 都改过 `components/sidebar/sidebar-workspace-menu.tsx`（总设计师合并时两边的 props 都保留了），确认下屏"项目"的 ⋮ 和首页提醒行的 ⋮ 都能弹菜单，"上屏打开"只出现在提醒行和"状态"行的菜单里。
2. **焦点滚进视口**（B、C 都留下的限制）：十字键把焦点移到屏幕外的行或菜单项时，列表或菜单要滚过去，让焦点项完整可见。用已有的焦点系统挂接滚动，例如 `focus-store` 的 focus 事件加 `scrollIntoView` 或 `measureLayout` 加 `scrollTo`；上游列表需要 ref 的地方用薄接入的可选参数。补测试。
3. **截图**（release 包，用造的数据，看起来像真实使用）：
   - 下屏"项目"：展开、收起一个项目、按状态分组、焦点在"+"和 ⋮ 上；
   - 首页提醒行长按菜单、菜单里焦点在第二项；
   - 上屏点"上屏打开"之后标签栏的位置（目标标签原来在可视范围外）；
   - 上屏会话滚到底时的底部留白。

   放在 `docs/thor/ux-v2/shots-ux11/`，README 里逐张写：对应哪一条反馈、实测、通过与否。

4. **手柄走查**：项目页用十字键走到最后一行，收起、展开；长按 A 弹菜单，十字键选"上屏打开"，按 A 执行，再按 B 关闭；首页提醒行同样走一遍。
5. 冒烟：冷启动停在"输入"；下屏对话打开；屏幕常亮（`screen_off_timeout` 临时调短来验，验完恢复）；crash 0 行、无 ANR。

【交付】`thor-results/UX-11-device/SUMMARY.md`：每项通过/部分/不通过/待用户实测、证据文件名、最终 APK sha256 和提交号。提交并 push `ux11-device`。最后回复不超过 8 行。
