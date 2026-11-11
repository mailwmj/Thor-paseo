# UX-11 真机截图（`ux11-device`）

包：`scripts/thor/build-poc.ps1` 编的 release 包（`sh.paseo.debug`，`EXPO_PUBLIC_THOR_DUAL=1`）。
数据：仓库内造的项目 `harbor-web`（`.thor-tmp/ux11-device/data/harbor-web`，`paseo project create` 注册），
以及之前会话留下的测试 fixture（`work`、`P2-18 …`）。截图里没有主机名、用户名、真实项目名。
"项目"页用侧边栏的筛选限定到 `harbor-web`，所以整页只有造的数据。每张图的 `-bottom` 是下屏（1240×1080）、
`-top` 是上屏（1920×1080）。

| 文件                                       | 对应反馈                       | 实测                                                                                                      | 通过 |
| ------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------- | ---- |
| `01-projects-expanded-bottom.png`          | ② 下屏"项目"排版               | 项目头行（头像、`+`、`⋮`）+ 5 条工作区行，十字键落在头行上，行高与上游侧边栏一致                          | 是   |
| `02-projects-collapsed-bottom.png`         | ② 没有收起项目的功能           | 按 A 收起后只剩头行与 `+`/`⋮`；**焦点环画在头行上方约 50px**，环位置在收起后没跟着重排（见 SUMMARY 待修） | 部分 |
| `03-projects-grouped-status-bottom.png`    | ② 按状态分组                   | 分组切成"状态"后出现"已完成"分组标题，行带彩色字母头像与 `⋮`                                              | 是   |
| `04-projects-focus-plus-bottom.png`        | ② `+` 参与十字键               | 从项目头行按 →，环落在 `+` 上（完整的方块环）                                                             | 是   |
| `05-projects-focus-kebab-bottom.png`       | ② `⋮` 参与十字键               | 再按 →，环落在 `⋮` 上；按 A 弹出上游工作区菜单                                                            | 是   |
| `06-reminder-longpress-menu-bottom.png`    | ③ 首页可以加长按菜单           | 首页提醒行长按弹出菜单，首项是"↑ 上屏打开"，其余是上游工作区菜单的项                                      | 是   |
| `07-reminder-menu-second-item-bottom.png`  | ③ 菜单内十字键                 | 菜单打开后按 ↓，环落在第 2 项"复制路径"上（首项"上屏打开"）                                               | 是   |
| `08-top-rail-after-open-on-top-top.png`    | ① 点"上屏打开"后上屏标签要定位 | 用户在菜单里选"上屏打开"后，上屏切到该工作区，标签栏滚到选中的"P2-18 E3 e…"，整块在栏内可见               | 是   |
| `09-bottom-conversation-opened-bottom.png` | ⑤ 冒烟：下屏对话打开           | 下屏打开该提醒对应 agent 的对话页（标题、`↑ 上屏打开`、底部"回复 …"输入框）                               | 是   |

未截图（写进 SUMMARY）：上屏会话滚到底的底部留白 —— 本次真机上这些 fixture 工作区的会话内容一直加载不出来
（上屏只有 spinner），无法量，记"待用户实测"。
