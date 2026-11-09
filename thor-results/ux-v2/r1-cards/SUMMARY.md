# UX-v2 第一轮修正 · 会话 B：`r1-cards`（R1-09、R1-10）

分支 `r1-cards`，基线 `origin/ux-v2`（`b62a40666`）。两个提交，一张卡一个：

| 提交        | 卡    |
| ----------- | ----- |
| `a5b7a2dab` | R1-09 |
| `21a260a7c` | R1-10 |

都在 `.thor-tmp/r1-cards` 里做，`node_modules`（根和各 workspace）用 junction 指向主工作区，不入库。
没有编包、没有碰设备、没有动 daemon。界面尺寸和位置的验收全部**未验证**，见第 3 节。

## 1. R1-09 问答卡：正文空间和选项样式（B + C）

提交 `a5b7a2dab`。

- `packages/app/src/components/question-form-card.tsx`（上游，C，改动都在 takeover 布局里，带
  `THOR(ux-v2/R1-09)` 注释）：
  - 分页行 `height` 48 → 40dp，胶囊新增 `questionNavButtonTakeover: minHeight 32`（内联卡片仍是 28）。
  - 选项行之间 `gap` 4 → 0（`optionsWrapTakeover`），48dp 的最小行高就是整行的高度。
  - 选项名不再走 `MarkdownRenderer`：markdown 会把 `rounding.ts`、`post.ts` 这类标签渲染成绿色的
    文件链接（截图 16），手柄打不开，还像"能点开的文件"。下屏改成 `<Text>` `fontSize.lg` +
    `foreground` 的纯文本（`optionLabelTakeover`），带 `testID="question-form-option-label"`。
    选项的 description / preview 仍是 markdown，没有动。
  - 正文滚动提示：新增 `useScrollOverflow()`，用 `onLayout`（容器高）/ `onContentSizeChange`（内容高）/
    `onScroll`（偏移）实测，只有"内容底 - 视口 - 偏移 > 1"时才在上游 `EdgeFade`
    （`edge="bottom"`、`backdrop="surface0"`、`solidFraction={0}`）画正文底部 24dp 的通明渐变，
    滚到底自动消失。测量值放 `useRef`，只有那句话变了才 setState。
  - 正文出现时滚到顶（`scrollRef.scrollTo({ y: 0 })`，依赖 `view.activeIndex`，换题也回到顶部），
    问题正文不会从中间开始。
  - 分页行的 `QueueBadge` 位置、操作条 64dp / 按钮 48dp / Ⓑ Ⓐ 全部保持不动。
- `packages/app/src/dual-screen/console/approval/approval-takeover-components.test.tsx`：分页行断言
  改 40dp 并补胶囊 32dp；新增一条"选项名是纯文本 `lg` + `foreground`、行 48dp、行间没有间隙"。
  浏览器里 react-native-web 对 0 间隙不输出 `gap` 声明，所以断言是"没有 gap 声明"而不是 `0px`
  （内联卡片是 4px，注释里写了）。

## 2. R1-10 审批卡：标题本地化、去重复（B + C）

提交 `21a260a7c`。

- 新增 `packages/app/src/dual-screen/console/approval/approval-tool-title.ts`（B）：
  `resolveApprovalToolTitle(request, t)`。工具名先归一化（去掉非字母数字、小写，`str_replace_editor`
  → `strreplaceeditor`）再查表：运行命令（bash / shell / CodexBash / powershell / cmd / zsh …）、
  编辑文件（Edit / MultiEdit / apply_patch / str_replace_editor / CodexFileChange …）、写入文件
  （Write / create_file …）、读取文件（Read / read_file …）、网络请求（WebFetch / WebSearch /
  http_request …）。查不到的工具保留 provider 标题里冒号前的部分（`Run command: cmd.exe /c …` →
  `Run command`），不带参数；provider 没给标题时用工具名。计划类请求返回 `null`，卡片继续用上游的
  "计划"标题。
- `packages/app/src/dual-screen/console/approval/approval-takeover-card.tsx`（B）：用 `useTranslation`
  解析出工具名，作为新参数 `takeoverTitle` 传给上游卡片。
- `packages/app/src/agent-stream/permission-request-card.tsx`（上游，C，带 `THOR(ux-v2/R1-10)` 注释）：
  - 新参数 `takeoverTitle?: string | null`，只在 takeover 布局用（上屏保持 provider 原题）。
  - 第一行改成"工具名 + `numberOfLines={1}`"，`testID="approval-takeover-tool"`；队列徽标仍在这一行
    右端。原来两行加粗的 "Run command: …" 标题消失了，那正是下面参数预览的第二份。
  - provider 说明行 `numberOfLines={3}`。
  - 参数预览：新增 `formatTakeoverPreview()`——参数里有非空字符串 `command` 或 `cmd` 时只显示命令本身，
    否则退回原来的 `formatPermissionPreview()`（格式化 JSON）；`TAKEOVER_PREVIEW_MAX_HEIGHT`
    8×18+24 → 6×18+24 = 132dp（框内 6 行）；框加圆角 `lg`（`takeoverPreview`，仍然不描边），
    内边距 12 和 `surface2` 底不变。
- `packages/app/src/i18n/resources/*.ts`（9 种语言）：`console.approval.tool.*` 五个键
  （`runCommand` / `editFile` / `writeFile` / `readFile` / `networkRequest`）。中文
  "运行命令 / 编辑文件 / 写入文件 / 读取文件 / 网络请求"，英文 "Run command / Edit file / Write file /
  Read file / Network request"，其余七种语言也给了译文（`resources.test.ts` 要求所有语言的键同步）。
- 测试：
  - 新增 `approval-tool-title.test.ts`（5 条）：命令类三种写法、编辑/写入/读取/网络各自映射、
    查不到时取标题冒号前、没有标题时用工具名、计划请求返回 `null`。
  - `approval-takeover-components.test.tsx` 新增/改动：预览上限 132、"命令类预览里没有 `command` 这个
    键名"、非命令工具仍是 JSON 且工具名是"Read file"、"工具名一行 + provider 标题（含参数）不再出现 +
    说明行"。

## 3. 验证（都在 `.thor-tmp/r1-cards` 内执行）

- `npm run typecheck`（仓库根，全 workspace）：通过。两次提交的 lefthook pre-commit（format / lint /
  typecheck）全绿，各自 22 秒左右。
- `packages/app` 的 `npx tsgo --noEmit`：每张卡改完各跑一次，无输出。
- `npx oxlint <改动文件>`：0 warning / 0 error（含 9 个 i18n 资源文件）。
- `npx oxfmt <改动文件>`：R1-10 的测试文件被格式化过一次，其余已符合；`git diff --check` 无问题。
- vitest（在 `packages/app` 下跑）：
  - `src/dual-screen/console/approval` + `src/dual-screen/composer/approval-assembly.test.tsx` +
    `src/i18n/resources.test.ts` + `src/components/question-form-card-core.test.ts`：
    **10 个文件 121 条全通过**（含 `approval-takeover-components.test.tsx` 23 条）。
  - 回归抽查 `src/agent-stream` + `src/components`：**130 个文件 1248 条通过，1 条失败**。
    失败的是 `src/components/markdown/image-source.test.ts`（"reads the actual image for the file URI
    destination"），报错是 Windows 上带非 ASCII 路径的临时文件
    （`...\My Apps\Мои\test.png`）`UNKNOWN: unknown error, open`，与本分支的两个卡无关（没有重叠文件），
    未修。
  - **没跑**：`*.browser.test.*`（本机没有 Playwright 的 chromium，环境缺失）。全量测试按规范没跑。

## 4. 要靠真机截图确认的验收项（这一轮未验证）

- **16 / 16b**：4 个以上选项的问题，一屏能看到几行。按第一轮截图 16 的像素几何估算（正文 324→657px，
  选项行 111px、问题正文 + 内边距约 80px）：分页行 40dp、行间 0 之后正文多出 16dp 左右，**2 行完整 +
  第 3 行露出一部分**；只有一个问题（没有分页行）时正文约 184dp，能完整露出 3 行。
  卡片写的"至少露出 3 个选项行"在"分页行在场 + 输入区常驻"时按现有几何放不下，这是卡 §4 第 4 条
  （卡片在场时收起输入区）才能解决的那部分，R1-09 的改动范围内已经没有别的余地。渐隐的位置、深浅，
  "滚到底后渐隐消失"（16b），以及选项名是黑字、不是绿色文件链接，都要看截图。
- **26**：第一行是"运行命令"一行、下面是中文说明、命令在灰框里可读；框内 6 行上限和"框内滚动"要看真机
  手势。按截图 26 的几何（正文 232→657px ≈ 184dp）估：工具名 28dp + 说明（≤3 行）+ 内边距之后，
  132dp 的预览框会在正文折叠线以下，正文要滚动才能看全；"框不被操作条裁掉"在输入区常驻时只能做到
  "正文可滚到框的底部"，同样要靠 §4 第 4 条才能彻底解决。
- 队列徽标"1/2"仍在工具名行右端（26 是多请求场景才有）；审批卡进场动画、按钮两端 Ⓑ Ⓐ 没有回归。

## 5. 偏离卡片的地方和理由

1. **工具名的映射结果是由下屏作为参数传进上游卡片的**（`takeoverTitle`），不是上游 import Thor 的
   映射表：规范不允许新增上游对 `@/dual-screen` 的静态 import。做法和已有的 `takeoverBadges` /
   `focusSlot` 一致。
2. **选项名不再走 markdown**（卡片要求"纯文本"）：只改下屏 takeover 布局，内联卡片（上屏时间线）完全
   不变。代价是选项名里的 markdown 强调（`**x**`）在下屏按字面显示；卡片明确要"纯文本"，按卡片做。
3. **渐隐用上游的 `EdgeFade`**（`@/components/ui/edge-fade`，SVG 渐变）而不是新写一个渐变组件：
   它就是为"内容溶进底色"做的，`surface0` 是已有的 backdrop 之一，没有新增颜色或依赖。
4. **预览框 6 行上限 + 圆角**：`bordered={false}` 保留（规范"描边只给焦点环"），只补 `borderRadius.lg`。
5. **"运行命令"等五个键在七种非中英语言里也补了译文**：资源文件的单测要求所有语言的键与英文同步，
   只加中英会让 `resources.test.ts` 失败。
6. **`resolveApprovalToolTitle` 的工具名表覆盖常见写法，不做 MCP 前缀（`mcp__x__web_search`）
   的子串匹配**：卡片只要求"按工具类型映射 + 认不出的用 provider 标题"。带前缀的工具名会落到
   provider 标题，例如 `MCP approval`——仍是可读的一行。
