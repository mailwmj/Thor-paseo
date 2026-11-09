# sh.paseo.debug 与 daemon 配对

- 方式：`adb shell am start -a android.intent.action.VIEW -d "paseo://pair#offer=…" -p sh.paseo.debug`（冷启动，未手动粘贴链接）。
- 结果：成功。主机列表里该主机为已连接（绿点），左侧 Workspaces 显示 daemon 返回的工作区列表。
- 过程：首次冷启动曾落到 expo-router 的 "Unmatched Route" 页，返回上一页后出现"连接到此主机?"确认弹窗，确认后进入已连接状态。
- 截图：`paired_host_connected.png`（主机已连接 + 工作区列表）。
- 未提交、未 push；设备设置未改动，app 未重装。
