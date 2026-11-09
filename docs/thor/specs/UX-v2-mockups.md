# UX-v2 视觉稿：按真实分辨率画 HTML

> 作者：总设计师（2026-11-09）。发给公司电脑的 agy（新会话）。只画静态视觉稿，不写应用代码。

【材料】`origin/ux-v2-design` 分支上的 `docs/thor/design/ux-v2/mockups-brief.md`（逐屏说明，以它为准）和 `README.md`（视觉系统和设计原则）。现状截图在 `origin/ux-map` 分支的 `docs/thor/ux-map/shots/`，用来对照"改之前"。

【分支】在仓库内的 worktree `.thor-tmp/ux-v2-mockups` 里，从 `origin/ux-v2-design` 新建 `ux-v2-mockups`。

【要做的】

1. 按 `mockups-brief.md` 逐屏画，放在 `docs/thor/design/ux-v2/mockups/`：每屏一个单文件 HTML，无外部依赖（字体和图标内联 SVG 或用系统字体），按真实像素尺寸（上屏 1920×1080、下屏 1240×1080）。
2. 另做一个 `index.html` 总览：上下屏按真机的上下排列，可以切换各个屏；每屏旁边放对应的"改之前"截图（相对路径引用 `ux-map` 的截图，复制到 `mockups/before/` 下）。
3. token 值、文案、尺寸都按说明来；说明没写到的地方按 `README.md` 的视觉系统补，并在 `mockups/NOTES.md` 里列出你自己补的决定。
4. 用浏览器打开每个文件确认渲染正常、没有溢出和错位。

【交付】提交并 push `ux-v2-mockups`。最后回复不超过 8 行：画了哪些屏、`NOTES.md` 里补了几处决定、有没有说明里矛盾或缺失的地方。
