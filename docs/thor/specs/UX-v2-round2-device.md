# UX-v2 第二轮验收：修正卡之后的真机截图

> 作者：总设计师（2026-11-10）。发给家里 DeepSeek（新会话）。基线：`origin/ux-v2`（`94c87378d`，28 张主线卡 + 设计师第一轮验收的 18 张修正卡 R1-01～R1-18 全部已合并）。修正卡在 `docs/thor/design/ux-v2/review-round1.md` 第 3 节（`origin/main`），其中"需要补拍、但不用改代码的"一节列的状态也要拍。上一轮截图和逐卡验收在 `docs/thor/ux-v2/shots-round1/`（`origin/ux-v2`），照它的做法。
> 卡片：`docs/thor/design/ux-v2/cards.md`（`origin/main`）。各会话的说明在 `origin/ux-v2` 的 `thor-results/ux-v2/*/SUMMARY.md`。现状截图（改之前）在 `origin/ux-map` 的 `docs/thor/ux-map/shots/`，编号和状态以它为准。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址；截图里的主机名、邮箱、用户名、真实项目名涂黑或用造的数据替代。用户不在家，造数据自己来，不问用户。改过的设备设置结束时恢复原值（包括输入法）。绝不重启 daemon，不改 daemon 配置，不跑 CLI 的 onboarding。

【编译和真机】调试用 `scripts/thor/dev-loop.ps1`（debug 包 + Metro 热更新）；改了 Kotlin 用 `build-fast.ps1`；最终截图前用 `build-poc.ps1` 编一次 release 包装上，截图用 release 包拍。结束前清掉 `adb reverse`。**不要覆盖或删除 `artifacts/thor-v0.2.0.apk`**（回滚包）。

【规范】遵守 cards.md 第 0 节。上游文件只做薄接入，带 `// THOR(ux-v2): …`，只在双屏下生效。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/ux-v2` 新建 `ux2-round2-device`，在主工作区做。

【任务】

1. 用 `build-poc.ps1` 编 release 包装上，截图全部用这个包拍。
2. **截图**：按 ux-map 的编号和状态，加上 cards.md 里各卡新增的状态编号（例如 16、16b、25a～25c、26、27a～27e，以卡片为准），重拍上下屏成对截图，放在 `docs/thor/ux-v2/shots-round2/`。问答卡、审批卡（工具权限卡）、"1/2"排队、提交确认、"+"的工作区选择、手柄焦点在各页的位置，这些第一波没拍到的状态这次都要拍；实在造不出来的写明原因。拍之前按 ux-map 的方法造数据，看起来像真实使用。
3. **逐卡验收**：在 `docs/thor/ux-v2/shots-round2/README.md` 里对 18 张修正卡逐张写，再对上一轮"部分"的主线卡逐张复核：验收项、实测（px 或 dp）、通过/部分/不通过、对应截图文件名。
4. **小缺陷**：截图过程中发现的小 JS 缺陷（30 行以内、原因清楚），可以直接修并补测试，用热更新复测后再拍；在 README 里单列"顺手修复"。大问题只记录。
5. 冒烟：冷启动停在"输入"；下屏对话打开和回复；问答卡和审批卡各一轮（用手点卡片按钮，再用手柄键 `input keyevent` 走一遍 A/B 和十字键）；"+"开草稿再关掉；"更多 → 历史"；终端直通 `echo thor`；crash 缓冲区 0 行。

【收尾】先把上屏切回原有工作区，再归档造的 agent 和工作区；删临时目录；恢复设备设置和输入法；设备上留装最终的 release 包。

【交付】提交并 push `ux2-wave1-device`。最后回复不超过 10 行：截图数量、18 张修正卡和复核主线卡的通过/部分/不通过统计、顺手修复、没拍到的状态、最终 APK 的 sha256。
