# P2-20：下屏控制台外壳和首页提醒

> 作者：总设计师。状态：定稿（2026-11-08），等 P2-02 合进 `thor` 后开工。
> 依据：`docs/thor/design/P2-UX.md`（定稿）第 3 节"下屏默认屏""下屏标签栏"和第 3a 节 D3、D6、10；原型 `prototypes/thor-p2/thor-p2.html`（v6.3，只作为布局和交互的依据；外观按 Paseo 的设计规范，见 P2-UX 开头）；`docs/thor/design/P2-reuse-map.md` 第 2.1、2.2、4.3 节；`thor-results/P2-03/SUMMARY.md` 最后一节（下屏怎样接共享实例）。
> 级别：轻量。只改 JS，公司做；真机验证攒到关口 A 前，由家里统一做。

## 目标

下屏从 P2-02 的空外壳变成控制台：顶部一排 5 个标签（首页、工作区、文件、新建 agent、Git），默认停在首页；首页只显示提醒条。底部给输入区（P2-06）留出位置。

## 范围

### A. 接入共享实例

按 `thor-results/P2-03/SUMMARY.md` 最后一节，在 `bottom-screen-providers.tsx` 里接入 `sharedRootInstances`（dispatcher、registry、sessions），顺序按复用地图 3.1。下屏只订阅 `useVisibleWorkspace()`，不发布、不调用 retain。

### B. 标签栏

- 5 个标签：`首页`、`工作区`、`文件`、`新建 agent`、`Git`。首页标签上用小圆点或数字显示提醒数量。
- 这张卡只实现首页的内容；其他 4 个标签先显示空白（由 P2-05、P2-09、P2-08、P2-11 填），**不放"开发中"之类的说明文字**。
- 可点区域高度至少 40dp，标签之间至少 8dp（D6）。外观用 Paseo 现有的 tab 或 segmented 组件和主题 token，不另做一套样式（`docs/design.md`）。
- 当前标签存在 `dual-screen-store`（或同目录的小 store）里，下屏重挂后保持。

### C. 首页提醒条

- **数据不重写**：复用侧边栏的状态分组（`utils/sidebar-agent-state.ts` 的 `STATUS_BUCKET_ORDER`，`hooks/sidebar-status-view-model.ts`）。提醒只取三类：需要输入（等待审批或提问）、失败、需要注意（刚完成未读）。跨所有已连接的 host 和工作区。
- 每条显示：状态圆点、"项目 · agent"、一行摘要。排序：需要输入 → 失败 → 需要注意。最多 3 条，再多显示"+N"。没有提醒时留空，不放说明文字。
- 点一条：用 `navigateToAgent`（模块级函数，复用地图 4.3）让上屏切到这个 agent 的会话标签。审批的抢占由 P2-12 做，这张卡只负责跳转。
- 状态一致（3a.10）：处理过的审批、已读的完成项、已回复的失败项，要随原有状态变化从提醒里消失。不在下屏另存一份"已读"状态。

### D. 底部输入区的位置

底部留一个固定的区域给 P2-06 的输入区（高度参考原型）。这张卡里先放空，不放占位文字。

### 不做

- 工作区列表、文件树、新建 agent、Git 的内容；输入区；审批抢占；手柄切换标签（P2-13）。
- 不挂 SessionProvider、HostSessionManager、runtime bootstrap 或 layout mode 发布者；不用 Expo Router 的 hooks。

## 步骤

1. 读依据。看原型的下屏首页，用浏览器打开 `prototypes/thor-p2/thor-p2.html`。
2. 先写单元测试：提醒的筛选和排序（三类、顺序、最多 3 条 +N）；状态变化后提醒消失；当前标签在重挂后保持。
3. 实现 A → B → C → D。新文件放在 `packages/app/src/dual-screen/console/` 下。
4. 写结果报告，附一张下屏首页的渲染截图（可以用 Expo web 或测试渲染，**不准用模拟器或编译 APK**；做不到就写明没有截图）。

## 自查

- `npm run typecheck`；`npm run lint -- <改过的文件>`；`npm run format:files -- <改过的文件>`；只跑改过的测试文件 `npx vitest run <文件> --bail=1`（输出先存到 /tmp 再读）。
- 本机**禁止任何 Gradle/APK 编译**，不启动 Metro 或模拟器。

## 验收

结果写进 `thor-results/P2-20/SUMMARY.md`：

- [ ] 共享实例接入的位置；下屏没有挂不该挂的 provider（列出 provider 树）。
- [ ] 第 2 步的测试都在并通过。
- [ ] 复用了哪些现有组件和 selector（文件:行号），没有新写的数据模型。
- [ ] 真机验证清单（给家里用）：下屏显示 5 个标签，默认首页；有等待审批、失败、刚完成的 agent 时提醒条出现，点击后上屏切到对应会话；处理后提醒消失；关下屏再开，当前标签不变。
- [ ] typecheck、lint、format 通过。

## 停止条件

同一项 3 种思路都失败就停下报告；不准改验收标准。如果复用侧边栏的状态分组必须引入路由 hooks，先停下报告。

## 交付

分支 `p2-20-console-shell`（从当时的 `origin/thor` 切出，先 `git merge origin/main`），小步提交，push。最后回复不超过 10 行。
