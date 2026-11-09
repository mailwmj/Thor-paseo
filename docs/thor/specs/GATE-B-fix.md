# 关口 B 修复：「历史」崩溃、「更多」重点不回列表、「状态」已完成组没有行

> 作者：总设计师（2026-11-09）。发给家里 DeepSeek（新会话）。基线：`origin/thor`（`f6a6e31b9`）。
> 依据：`origin/gate-b-device` 上的 `thor-results/GATE-B/SUMMARY.md` 和 `evidence/`（B4、B6、B7、B10）。

【隐私和边界】只在仓库目录内工作，不扫描仓库以外的目录，不使用桌面或屏幕操控工具；回复和文件里不写 IP、网络配置、用户名、仓库以外的路径、环境变量的值、adb 地址。用户不在家，造数据自己来，不问用户；物理操作做不了的记为"待补测"。改过的设备设置结束时恢复原值。绝不重启 daemon。

【规范】上游文件只做薄接入，带 `// THOR(<主题>): <原因>`；不新增上游对 `@/dual-screen` 的静态 import；带平台后缀的文件不按基名导入同族文件；不对 unistyles 的 `StyleSheet` 常量做展开或读取；开关关闭行为与上游一致。vitest 在 `packages/app` 下逐文件跑。收尾跑 typecheck、对改动文件 lint + format、`git diff --check`。

【分支】从 `origin/thor` 新建 `gate-b-fix`，在主工作区做（要编包和真机）。

【任务（全部做完再回复）】

1. **B6/B10：「更多 → 历史」必崩**，`useAddHost requires AddHostProvider`，栈在 `SessionsScreenContent` ← `MorePage` ← `ConsoleMoreTab`。找到上游在哪一层挂 `AddHostProvider`，让下屏这棵树也拿到它，做法和下屏已有的其他 provider 一致。不要改 `SessionsScreenContent` 本身去绕开。再把「更多」里其他子页（文件、Git、主机、计划、搜索、设置）用到的上游 hook 过一遍，看还有没有同类缺失的 provider，有就一起补。补一个测试：在下屏 provider 组合下渲染历史页不抛错。
2. **B7：在「更多」的子页上再点「更多」标签，回到入口列表。** 现在 `setActiveTab` 的值没变，不会清掉 `moreSubpage`。只改这一种情况：点的是当前已激活的「更多」标签，并且有子页时，清掉子页。其他标签的行为不动。补 store 或 shell 测试。
3. **B4：「状态」标签里「已完成」组只有标题、没有行，列表也滑不动**；另一张图里「运行中」组整组不见了（`B4-status-done-group-bottom.png`、`B4-status-scroll-probe.png`、`B4-status-full-bottom.png`）。先在真机上查清原因，再修。可能的原因：
   - 列表底部被输入区和胶囊盖住，又没有留出对应的底部空间；
   - 已完成组默认是折叠的，或者有条数上限；
   - 分组的数据源和上游侧边栏不一致。
     如果是上游本来的行为（例如默认折叠、点标题展开），就保持上游的行为，在 SUMMARY 里说明，不要改。修完后，四个组里都要有行，能滑到列表底，最后一行不被输入区盖住。
4. 编 APK 装到真机，回归：
   - 历史页能进、能回，crash 缓冲区里没有新增崩溃；
   - 胶囊 → Git 子页 → 点「更多」回到入口列表；
   - 状态标签四组都有行，能滑到底；
   - 冒烟：冷启动停在「输入」；问答审批走一轮；「+」开草稿；关下屏再开一次。
     结束时关掉测试留下的空草稿标签，归档夹具，恢复设备设置。

【交付】`thor-results/GATE-B-fix/SUMMARY.md` 写清每项的根因、改动、证据文件名、最终 APK 的 sha256 和对应提交号。提交并 push `gate-b-fix`。最后回复不超过 12 行。
