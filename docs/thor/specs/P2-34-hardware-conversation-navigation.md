# Thor 下屏实体按键与待处理对话导航规格

## 目标

让用户在 Thor 上完全不使用屏幕触摸，完成 Paseo 的日常 coding 对话流程：查看需要处理的 agent、打开目标对话、滚动阅读、用语音输入、回答问题或审批、发送回复，再切换到下一个需要处理的对话。

本文以当前真实的下屏结构为准。下屏是 `Presentation` 窗口中的 `ConsoleShell`，不是一个独立的“工作区首页”。开发时不要新增一个不存在的“工作区页”概念。

## 当前页面结构

下屏 `ConsoleShell` 当前包含以下 tab：

| tab        | 当前职责                                | 目标调整                                             |
| ---------- | --------------------------------------- | ---------------------------------------------------- |
| `input`    | 提醒列表，显示需要关注的 agent          | 作为默认日常入口，完整支持实体键导航                 |
| `projects` | 项目和 workspace 列表                   | 用于查找 workspace；不要直接猜测用户要打开哪个 agent |
| `status`   | 按状态分组的 workspace 列表             | 保留全局状态查看，不作为提醒列表的溢出页             |
| `usage`    | 用量                                    | 保持现状                                             |
| `more`     | 文件、Git、主机、历史、搜索、计划、设置 | 保持低频功能定位                                     |

进入 agent 后，当前 tab 的内容被 `conversation` 页面覆盖。返回时应根据进入来源恢复原页面和焦点。

相关实现：

- `packages/app/src/dual-screen/console/console-shell.tsx`
- `packages/app/src/dual-screen/console/console-tab-store.ts`
- `packages/app/src/dual-screen/console/console-tabbar.tsx`
- `packages/app/src/dual-screen/console/reminders-model.ts`
- `packages/app/src/dual-screen/console/home-reminder-row.tsx`
- `packages/app/src/dual-screen/console/console-workspaces-tab.tsx`
- `packages/app/src/dual-screen/console/tabs/status-tab.tsx`

## 核心交互模型

`input` tab 是待处理 agent 的列表，不是普通聊天列表。提醒按用户注意力排序：

1. 等待问题回答
2. 等待审批或权限处理
3. agent 失败
4. agent 已完成一轮，等待用户查看

“agent 完成一轮”和“用户已经处理完成”是两件事。agent 返回结果后仍然可以出现在 `input`；只有提醒被处理、用户明确忽略，或 agent 被归档后，才从待处理列表消失。

每一行对应一个 agent 对话，按 A 必须直接打开该行对应的对话。不能要求用户先触摸行或先滚动到某个视觉位置。

## `input` 页行为

### 列表显示

当前 `selectConsoleReminders()` 只把前三条放进 `displayReminders`，剩余项通过“还有 N 条”进入 `status`。这条路径需要修改。

目标行为：

```text
input
├─ 需要处理
│  ├─ reminder row
│  ├─ reminder row
│  └─ reminder row
├─ 已完成，待查看
│  └─ reminder row
└─ 还有 N 条提醒
```

“还有 N 条提醒”必须打开完整的提醒列表，列表行仍然是 `ConsoleReminder`，而不是切换到 workspace 状态列表。可以复用 `HomeReminderRow` 和同一套焦点 ID。

推荐实现方式：

- 让 `input` 页支持完整滚动，而不是只渲染前三条；或者
- 增加只属于 `input` 的 `allReminders` 子页。

如果采用子页，不能改变 `activeTab`，返回时恢复 `input` 的列表和焦点。

### 焦点和滚动

每个提醒行都是一个焦点停止点：

```text
↑ / ↓
→ 移动到上一行或下一行
→ 必要时滚动列表
→ 重新测量焦点环位置
```

验收要求：

- 下移到屏幕外的行时，该行自动滚入可见区域。
- 焦点环始终画在实际可见的行上。
- 按 A 与触摸该行的 `onPress` 完全一致。
- 列表发生更新时，不把焦点无条件重置到第一行。
- 当前行被移除后，焦点落到下一行；没有下一行时落到上一行。
- 列表为空时，焦点回到 tab bar 的 `input` segment。

重点检查 `ThorFocusScope`、`useLowerScrollSink`、提醒列表的 `reveal` 回调以及 `contentInitialFocusId` 的关系。不要通过新增第二套滚动状态解决问题。

### 右摇杆与焦点

用户的右手拇指常驻右摇杆：推摇杆找到目标，然后按 A。屏幕上只能有一个光标，就是焦点环。规则：**焦点永远不离开屏幕**。

- 右摇杆照旧平滑滚动下屏内容，滚动时不隐藏焦点环。
- 当前焦点停止点仍完整可见时，焦点不动。
- 当前焦点停止点要离开视口时，焦点移到它离开那一侧第一个完整可见的停止点：向下滚动取视口最上面的，向上滚动取最下面的。
- 焦点在 tab bar 或没有焦点时，摇杆滚动内容后焦点进入内容区，落在视口内第一个完整可见的停止点。
- 卡片或弹层占据下屏时，只在卡片内的停止点中选择。
- 视口内没有停止点（例如对话正文只有长文本）时，焦点环隐藏，A 不做任何事；L1/R1、B、Select、Y 照常可用。
- 摇杆停下后再按 ↑/↓，从当前高亮的行继续移动，不跳回页面顶部。

这条规则替代 P2-33b 的"摇杆滚动时隐藏焦点环，下一次按键落到视口第一个停止点"。

不要：

- 让 A 去激活一个看不见的、或没有高亮的停止点；
- 把右摇杆改成一行一行跳的十字键，长列表里太慢。

## 实体按键契约

### 全局按键

这些按键在下屏列表、对话正文、输入框和问题卡之间保持一致，但由更高优先级的模态状态先消费。

| 按键   | 行为                                                                |
| ------ | ------------------------------------------------------------------- |
| L1     | 上一个需要处理的 agent 对话                                         |
| R1     | 下一个需要处理的 agent 对话                                         |
| L2     | 上一个 workspace                                                    |
| R2     | 下一个 workspace                                                    |
| Select | 上屏切回上一个标签                                                  |
| B      | 返回当前进入来源；输入框打开时先关闭输入状态                        |
| Y      | 短按聚焦输入框；按住说话，松开停止；无输入区的页面恢复被隐藏的 dock |
| X      | 把当前行或当前对话搬到上屏（P2-33）                                 |
| A      | 激活当前焦点目标                                                    |

L1/R1 不能按视觉列表的相邻 workspace 切换，而要按当前提醒集合切换。目标集合应与 `selectConsoleReminders()` 使用完全相同的过滤和排序规则，避免按键跳转到页面不存在的 agent。

肩键 L1/R1 比扳机 L2/R2 好按，所以给最频繁的动作：跳到下一个待处理对话。P2-33 原先把待处理对话放在 L2/R2、workspace 放在 L1/R1，用户 11-14 定为互换。审批卡在场时只有 L1/R1 可用（跳到其他待处理对话不算同意或拒绝），L2/R2 不切换 workspace，避免在未回答的审批背后换走页面。

### 当前页面内的十字键

| 页面                                        | ↑ / ↓              | ← / →                                          |
| ------------------------------------------- | ------------------ | ---------------------------------------------- |
| `input` / `status` / `usage` / `more`       | 列表行             | 切换到相邻选项卡                               |
| `projects`                                  | workspace / 项目行 | 切换到相邻选项卡；项目行上若有展开、折叠则优先 |
| `conversation`、新建 workspace 页、更多子页 | 焦点目标或正文滚动 | 页面内目标                                     |
| 问题卡 / 审批卡 / 弹层 / sheet              | 选项和操作按钮     | 同一行操作之间切换                             |

下屏的选项卡页都是纵向列表，左右没有别的用途，所以焦点在内容区时 ←/→ 也切换选项卡（用户 11-15 定），焦点落到新页面的初始焦点。焦点在选项卡栏上时 ←/→ 照旧切换。L1/R1 不复用选项卡切换逻辑。

### 语音输入

语音输入是日常 coding 流程的主要文字输入方式：

```text
按住 Y  开始语音识别，松开停止
        识别内容进入草稿，不自动发送
短按 Y  聚焦输入框
A       发送草稿
B       取消录音或清空当前草稿
```

发送完成后：

- 输入框保留在可重新聚焦的状态；
- 默认焦点回到对话正文或最新消息；
- agent 返回问题或审批时，焦点进入对应卡片的第一个可执行选项；
- 不能因为语音识别结束就自动发送。

## 对话页行为

### 进入对话

以下入口都必须使用同一个 `openBottomConversation()` 路径，但要记录进入来源：

```ts
type BottomConversationEntrySource =
  | "input-reminders"
  | "input-all-reminders"
  | "projects"
  | "status"
  | "approval-takeover";
```

对话状态需要额外保存：

```ts
interface BottomConversationNavigation {
  conversation: ConsoleConversation;
  source: BottomConversationEntrySource;
  sourceFocusId: string | null;
}
```

### 返回

| 进入来源              | B 返回目标                 |
| --------------------- | -------------------------- |
| `input-reminders`     | `input` 当前提醒行         |
| `input-all-reminders` | `input` 完整提醒列表当前行 |
| `projects`            | `projects` 原 workspace 行 |
| `status`              | `status` 原 workspace 行   |
| `approval-takeover`   | 审批接管前的页面和焦点     |

B 不能统一返回 `input`，否则用户从项目列表进入对话后会失去上下文。

### 滚动后的可达性

用户在对话正文滚动到任意位置后，以下操作仍必须可用：

- L1/R1 切换待处理对话；
- B 返回来源页面；
- L2/R2 切换 workspace；Select 切回上屏上一个标签；
- Y 聚焦输入框或按住说话；
- A 激活当前焦点目标。

正文滚动不能让用户陷入只能触摸的状态。滚动是焦点区域的行为，不应夺走全局导航动作。

## workspace 页面行为

`projects` 页是当前已有的 workspace 列表。它不是待处理队列，也不应直接把 workspace 行解释为一个确定的 agent。

当前行为是：workspace 行按 A 时解析最近的 top-level agent 并直接打开对话。这个行为在一个 workspace 只有一个 agent 时可接受，但多个 agent 时不可预测。

目标行为：

- workspace 行按 A：进入该 workspace 的 agent 列表；
- agent 行按 A：打开具体对话；
- workspace 行长按 A：打开最近的 agent 对话；
- X：把 workspace 切到上屏；
- B：返回上一级列表。

如果第一版不实现 workspace 内的 agent 列表，至少要满足：

- 行标题和副标题显示被打开的 agent 名称；
- 选择 workspace 后明确提示“打开最近对话”；
- 多 agent workspace 不得静默选择一个用户看不到的 agent。

## Select 与 workspace 切换

Select 保持 P2-33 的"上屏切回上一个标签"，不做 workspace 选择器（用户 11-14 定）。

- 需要用户的 agent 由 L1/R1 跨 workspace 直达：提醒集合覆盖所有 workspace，选择器按"待处理"排序带来的好处已经有了。
- 切到某个特定 workspace 用 L2/R2，或在 `projects` 页选。
- 看产物时常在对话和预览、浏览器、终端标签之间来回，Select 让这一步只按一次。

## 状态和提醒的边界

`status` 页按 workspace 展示状态，`input` 页按 agent 展示提醒。两者不要互相冒充：

| 问题                                       | 页面       |
| ------------------------------------------ | ---------- |
| “现在有哪些对话需要我处理？”               | `input`    |
| “这个 workspace 处于什么状态？”            | `status`   |
| “我有哪些 workspace？”                     | `projects` |
| “我想打开某个 workspace 的文件或 Git 页面” | `more`     |

修复 `MoreRemindersRow` 的跳转，使它进入完整提醒列表，不再把剩余提醒交给 `status`。

## 实现边界

优先复用现有结构：

- `useConsoleTabStore` 管理 tab 和页面覆盖关系；
- `useThorFocusable` 注册焦点；
- `useConsoleFocusPage` 管理页面切换后的焦点；
- `useLowerScrollSink` 管理下屏滚动输入；
- `selectConsoleReminders()` 作为提醒筛选和排序的唯一来源；
- `openBottomConversation()` 作为下屏打开对话的唯一入口；
- `useConsoleReminders()` 提供提醒数据；
- 现有 `KeyboardShortcut` action 层承载可复用的逻辑动作。

不要：

- 新建第二套 workspace 或 agent 状态模型；
- 在 `ConsoleShell` 内直接复制提醒排序逻辑；
- 用“最近 agent”隐藏多 agent workspace 的选择；
- 让触摸路径和实体键路径调用不同的业务动作；
- 把 L1/R1 实现成 tab bar 的左右切换；
- 在语音识别完成时自动发送文本。

## 推荐开发顺序

### 第一阶段：修复提醒列表

1. 把“还有 N 条”改为完整提醒列表入口。
2. 保证所有提醒行都注册焦点。
3. 修复滚动、焦点环和 A 激活的一致性。
4. 增加返回后焦点恢复。

### 第二阶段：实现跨对话导航

1. 增加 `previous/next pending conversation` action。
2. 为 L1/R1 接入同一 action。
3. 在 `input`、`conversation`、审批卡和输入框状态下验证优先级。
4. 当前对话被移除时自动选择下一个可处理项。

### 第三阶段：修复 workspace 进入语义

1. 明确 projects 行按 A 的行为。
2. 多 agent workspace 增加 agent 选择层，或显示明确的最近对话确认。
3. 验证 L2/R2 切换 workspace 后上屏和下屏页面一致。

### 第四阶段：语音闭环和设备验收

1. 验证 Y、A、B 的录音、草稿、发送、取消行为。
2. 验证问题卡和审批卡优先消费按键。
3. 验证下屏 IME 出现后 dock 和焦点不丢失。
4. 在真实 Thor 上完成完整 coding 对话流程。

## 测试要求

### 单元和组件测试

至少覆盖：

- 完整提醒列表包含前三条之外的 agent；
- “还有 N 条”不跳到 `status`；
- 提醒排序与 L1/R1 顺序一致；
- 当前提醒被移除后焦点选择下一条或上一条；
- 从不同来源进入对话后 B 返回对应页面；
- workspace 有多个 agent 时不会静默选择错误 agent；
- L1/R1 在输入框、问题卡、审批卡上的优先级符合契约；
- 语音草稿不会在识别结束时自动发送。
- 右摇杆滚动后焦点环始终在可见的停止点上，按 A 打开的就是高亮的那一行；
- 右摇杆滚动后按 ↑/↓ 从高亮行继续移动；
- 十字键移到视口外的行时，列表把该行滚进视口。

### 真机验收

使用实体按键完成以下流程：

1. 打开下屏 `input` 提醒页。用右摇杆滚动列表，松开后按 A，确认打开的是高亮的那一行。
2. 用十字键移动到第三条之后的提醒。
3. 确认列表自动滚动且焦点环可见。
4. 按 A 进入目标对话。
5. 滚动正文到中间位置。
6. 按住 Y 说出一条回复，松开。
7. 确认文字进入草稿但未发送。
8. 按 A 发送。
9. 按 R1 切换到下一个待处理对话。
10. 按 B 返回提醒列表。
11. 确认焦点恢复到合理位置。
12. 按 R2 切换到另一个 workspace。
13. 确认上屏切到目标 workspace；打开一个预览标签后按 Select，确认上屏切回对话标签。
14. 完成问题卡和审批卡各一轮。
15. 确认待处理数量、焦点和页面返回路径正确。

## 完成标准

只有同时满足以下条件，才算完成：

- 用户可以不触屏打开任意可见或滚动后出现的提醒对话；
- 用户可以在同一 workspace 内跳到下一个需要处理的 agent；
- 用户可以用 L2/R2 在 workspace 之间切换；
- 用户可以用语音输入并用实体键确认发送；
- 问题、审批、输入框和正文滚动不会破坏全局返回和切换；
- 已完成或已处理的 agent 不会阻塞真正需要用户操作的 agent；
- 触摸、ADB 注入和实体按键最终调用相同的业务动作。
