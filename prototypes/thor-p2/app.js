/**
 * Thor-paseo 双屏交互原型控制器 (P2-UX-v2)
 * 纯原生 JS 实现，零外部依赖，严格遵循极简与注意力优先规范
 */

(function () {
  "use strict";

  // =========================================================================
  // 1. 假数据体系 (覆盖所有设计状态、工具调用、审批请求与产物)
  // =========================================================================
  const MOCK_DATA = {
    projects: [
      { id: "proj-thor", name: "Thor-paseo", desc: "双屏客户端改造" },
      { id: "proj-hub", name: "agent-hub", desc: "后台中继与调度服务" },
      { id: "proj-docs", name: "thor-docs", desc: "产品与交互设计规范" },
    ],
    agents: [
      // Thor-paseo
      {
        id: "ag-1",
        projectId: "proj-thor",
        name: "fix-ime-overlay",
        model: "Claude 3.7 Sonnet",
        state: "waiting_approval", // 等待审批 (排最前)
        lastUpdate: "权限请求: bash - adb shell input keyevent 4",
        messages: [
          {
            role: "user",
            content:
              "排查 Thor 下屏返回键拦截问题，在 Presentation 模式下按 B 为什么有时会穿透到桌面？",
          },
          {
            role: "assistant",
            content:
              "我检查了 `Vendor_2020_Product_0111.kl` 和 Android 13 的窗口焦点。当 Presentation 带有 `NOT_FOCUSABLE` 时，Back 键默认由上屏 Activity 捕获。我需要通过 adb 注入 keyevent 4 来录制真实焦点变动。",
          },
          {
            role: "tool",
            name: "bash",
            command: "adb shell dumpsys window displays | grep mTopFocusedDisplayId",
            result: "  mTopFocusedDisplayId=4 (Screen-2 presentation)",
          },
          {
            role: "assistant",
            content: "已定位，现在需要执行物理返回键测试，需要您批准执行权限。",
          },
        ],
        pendingApproval: {
          id: "appr-101",
          tool: "bash",
          command: "adb shell input keyevent 4",
          reason: "测试 Presentation 模式下 Back 键拦截与分发行为，确保不会退回系统桌面。",
          status: "pending", // pending | approved | rejected
        },
      },
      {
        id: "ag-2",
        projectId: "proj-thor",
        name: "refactor-surface",
        model: "Gemini 2.5 Flash",
        state: "running",
        lastUpdate: "正在编写 DualScreenProvider 并解耦 Expo Router...",
        messages: [
          {
            role: "user",
            content: "把下屏的 RN Surface 拆分成独立的 Provider 树，不要挂载 Expo Router。",
          },
          {
            role: "assistant",
            content:
              "收到。由于下屏是同一个 JS 运行时中的第二个 Surface，共享 Zustand store 和 DaemonClient。我正在构建独立的 RootProvider 并隔离 navigation container。",
          },
          {
            role: "tool",
            name: "edit_file",
            command: "packages/app/src/dual-screen/provider.tsx",
            result: "✓ File updated successfully: 84 lines modified",
          },
          { role: "assistant", content: "正在同步更新 types 与事件总线..." },
        ],
      },
      {
        id: "ag-3",
        projectId: "proj-thor",
        name: "dual-screen-layout",
        model: "Claude 3.7 Sonnet",
        state: "completed_unread", // 刚完成未读 (排最前)
        lastUpdate: "双屏自适应容器与弹性切屏完成",
        messages: [
          { role: "user", content: "实现上下屏互换（Select 键）和回复模式布局。" },
          {
            role: "assistant",
            content:
              "已完成！当按 Select 键时，舞台在对话与产物之间快速互换；控制台会随舞台自适应切换为精简对话和回复框。",
          },
        ],
      },
      {
        id: "ag-4",
        projectId: "proj-thor",
        name: "cleanup-expo-av",
        model: "GPT-4o",
        state: "completed",
        lastUpdate: "已清理废弃的原生录音依赖",
        messages: [
          { role: "user", content: "清理无用的 expo-av 引用。" },
          {
            role: "assistant",
            content: "已从 package.json 与 AndroidManifest 中彻底移除 expo-av。",
          },
        ],
      },

      // agent-hub
      {
        id: "ag-5",
        projectId: "proj-hub",
        name: "relay-e2e-test",
        model: "Claude 3.7 Sonnet",
        state: "failed", // 失败 (排最前)
        lastUpdate: "连接中继节点握手超时 (ETIMEDOUT: 10001)",
        messages: [
          { role: "user", content: "执行中继穿透测试与证书交换。" },
          {
            role: "assistant",
            content: "正在发起 WebSocket 连接到 wss://relay.paseo.internal:9443...",
          },
          {
            role: "tool",
            name: "run_command",
            command: "npm run test:e2e:relay",
            result: "Error: Connection timed out after 10000ms. Handshake Noise NK failed.",
          },
          {
            role: "assistant",
            content: "❌ 中继连接失败：请确认本机的 Noise NK 私钥已加入允许列表。",
          },
        ],
      },
      {
        id: "ag-6",
        projectId: "proj-hub",
        name: "websocket-rpc",
        model: "Gemini 2.5 Flash",
        state: "running",
        lastUpdate: "正在实现点分命名空间 RPC 转换协议...",
        messages: [
          { role: "user", content: "把平铺的 RPC 改为带方向后缀的点分命名法。" },
          {
            role: "assistant",
            content:
              "遵循 `docs/rpc-namespacing.md`，正在将平铺的方法名重写为 `terminal.stream.subscribe.request` 格式。",
          },
        ],
      },
      {
        id: "ag-7",
        projectId: "proj-hub",
        name: "auth-handshake",
        model: "GPT-4o",
        state: "completed",
        lastUpdate: "Noise NK 握手与公钥验证已合入",
        messages: [
          { role: "user", content: "检查并验证 Noise NK 鉴权流程。" },
          { role: "assistant", content: "单元测试全绿，握手耗时稳定在 12ms。" },
        ],
      },

      // thor-docs
      {
        id: "ag-8",
        projectId: "proj-docs",
        name: "p2-spec-sync",
        model: "Claude 3.7 Sonnet",
        state: "completed_unread", // 刚完成未读 (排最前)
        lastUpdate: "已同步 P2 实体键映射与真机 T0 约束",
        messages: [
          {
            role: "user",
            content: "把 T0 测出的 Odin Controller 键码和 Presentation 特性写入 P2 设计草案。",
          },
          {
            role: "assistant",
            content:
              "已更新 `docs/thor/design/P2-UX-v0.md`，重点标注了下屏 Presentation、B 不退出、软键盘占位等真机事实。",
          },
        ],
      },
      {
        id: "ag-9",
        projectId: "proj-docs",
        name: "hardware-glossary",
        model: "GPT-4o",
        state: "completed",
        lastUpdate: "新增 displayId 与 SurfaceFlinger 术语",
        messages: [
          { role: "user", content: "补充硬件术语表。" },
          {
            role: "assistant",
            content:
              "已在术语表中补充 DisplayId 0（主屏）、DisplayId 4（Screen-2）以及 FLAG_PRESENTATION 的定义。",
          },
        ],
      },
    ],

    terminalLines: [
      "[paseo-server] Listening on ws://0.0.0.0:6767 (dev mode)",
      "[dual-display] Presentation surface attached to Screen-2 (1240x1080@369dpi)",
      "[input-router] Odin Controller detected (/dev/input/event9, Product_0111)",
      "",
      "mir@thor:~/Thor-paseo$ vitest run src/dual-screen --bail=1",
      " ✓ src/dual-screen/key-router.test.ts (4 tests) 142ms",
      " ✓ src/dual-screen/stage-console.test.ts (6 tests) 205ms",
      " Test Files  2 passed (2)",
      "      Tests  10 passed (10)",
      "   Duration  680ms",
      "",
      "mir@thor:~/Thor-paseo$ git status -s",
      " M packages/app/modules/paseo-dual-display/android/Surface.kt",
      " M packages/app/src/dual-screen/layout.tsx",
      "?? prototypes/thor-p2/",
      "",
      "mir@thor:~/Thor-paseo$ ",
    ],
  };

  // 状态注意力优先级（需要我处理的排在最前：等待审批 > 失败 > 刚完成未读 > 运行中 > 已完成）
  const STATE_WEIGHT = {
    waiting_approval: 1,
    failed: 2,
    completed_unread: 3,
    running: 4,
    completed: 5,
  };

  // =========================================================================
  // 2. 原型核心状态管理
  // =========================================================================
  const state = {
    activeProjectId: "proj-thor",
    activeAgentId: "ag-1",
    stageTab: "chat", // 'chat' | 'artifacts' | 'terminal'
    lastNonChatTab: "artifacts", // 供 Select 互换使用
    activeArtifact: "md", // 'md' | 'html' | 'web'
    consoleMode: "approval", // 初始当前选中的 ag-1 有待审批，直接进入 approval 抢占模式
    prevConsoleMode: "overview",
    isKeyboardVisible: false,
    focusedIndex: 0,
    zoomScale: "auto",
    isLegendOpen: false, // 默认折叠，不遮挡设备
    isCondensedChatExpanded: false, // 产物模式下精简对话默认收起为单行
  };

  // =========================================================================
  // 3. DOM 容器与辅助函数
  // =========================================================================
  let els = {};

  function escapeHtml(str) {
    if (typeof str !== "string") return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function initElements() {
    els = {
      wrapper: document.getElementById("device-wrapper"),
      scaler: document.getElementById("viewport-scaler"),
      stageScreen: document.getElementById("stage-screen"),
      consoleScreen: document.getElementById("console-screen"),
      stageTabChat: document.getElementById("tab-chat"),
      stageTabArtifacts: document.getElementById("tab-artifacts"),
      stageTabTerminal: document.getElementById("tab-terminal"),
      stageContent: document.getElementById("stage-content"),
      consoleModeTitle: document.getElementById("console-mode-title"),
      consoleModeBadge: document.getElementById("console-mode-badge"),
      consoleContent: document.getElementById("console-content"),
      virtualKeyboard: document.getElementById("virtual-keyboard"),
      legendDock: document.getElementById("legend-dock"),
      legendContent: document.getElementById("legend-content"),
      legendToggleBtn: document.getElementById("legend-toggle-btn"),
    };
  }

  function getActiveAgent() {
    return MOCK_DATA.agents.find((a) => a.id === state.activeAgentId) || MOCK_DATA.agents[0];
  }

  function getActiveProject() {
    const ag = getActiveAgent();
    return MOCK_DATA.projects.find((p) => p.id === ag.projectId) || MOCK_DATA.projects[0];
  }

  function updateConsoleForStageTab(tab) {
    if (state.consoleMode === "approval" || state.consoleMode === "new_agent") {
      return; // 抢占与模态不被舞台切标签打断
    }
    if (tab === "chat") {
      const agent = getActiveAgent();
      if (agent && agent.pendingApproval && agent.pendingApproval.status === "pending") {
        state.consoleMode = "approval";
      } else {
        state.consoleMode = state.activeAgentId ? "reply" : "overview";
      }
    } else if (tab === "artifacts") {
      state.consoleMode = "artifacts";
    } else if (tab === "terminal") {
      state.consoleMode = "terminal";
    }
    renderConsole();
  }

  // =========================================================================
  // 4. 渲染舞台 (上屏 1920×1080)
  // =========================================================================
  function renderStage() {
    els.stageTabChat.classList.toggle("active", state.stageTab === "chat");
    els.stageTabArtifacts.classList.toggle("active", state.stageTab === "artifacts");
    els.stageTabTerminal.classList.toggle("active", state.stageTab === "terminal");

    const agent = getActiveAgent();
    const project = getActiveProject();

    const agentBadge = document.getElementById("stage-agent-badge");
    const projectBadge = document.getElementById("stage-project-badge");
    if (agentBadge) agentBadge.textContent = agent.name;
    if (projectBadge) projectBadge.textContent = project.name;

    if (state.stageTab === "chat") {
      renderStageChat(agent);
    } else if (state.stageTab === "artifacts") {
      renderStageArtifacts();
    } else if (state.stageTab === "terminal") {
      renderStageTerminal();
    }
  }

  // 舞台：对话 (文字居左对齐线，严禁左侧裁切)
  function renderStageChat(agent) {
    let html = `<div class="chat-timeline" id="chat-timeline">`;

    agent.messages.forEach((msg) => {
      if (msg.role === "user") {
        html += `
          <div class="chat-bubble user">
            <div class="bubble-body">${escapeHtml(msg.content)}</div>
          </div>
        `;
      } else if (msg.role === "assistant") {
        html += `
          <div class="chat-bubble assistant">
            <div class="bubble-header">
              <span class="badge-tag">${agent.model}</span>
              <span>Paseo Assistant</span>
            </div>
            <div class="bubble-body">${escapeHtml(msg.content)}</div>
          </div>
        `;
      } else if (msg.role === "tool") {
        html += `
          <div class="tool-call-card">
            <div class="tool-header">
              <span>工具调用: <strong>${escapeHtml(msg.name)}</strong></span>
              <span style="font-size:13px; color:#8ed6af;">执行成功</span>
            </div>
            <div class="tool-body"><code>$ ${escapeHtml(msg.command)}</code>\n\n${escapeHtml(msg.result)}</div>
          </div>
        `;
      }
    });

    if (agent.pendingApproval) {
      const appr = agent.pendingApproval;
      const isApproved = appr.status === "approved";
      const isRejected = appr.status === "rejected";

      let borderClass = "";
      if (isApproved) {
        borderClass =
          'style="border-color: var(--status-success); background: rgba(53,194,100,0.08);"';
      } else if (isRejected) {
        borderClass =
          'style="border-color: var(--status-danger); background: rgba(247,121,109,0.08);"';
      }

      let badgeColor = "var(--status-warning)";
      if (isApproved) {
        badgeColor = "var(--status-success)";
      } else if (isRejected) {
        badgeColor = "var(--status-danger)";
      }

      let badgeText = "等待审批";
      if (isApproved) {
        badgeText = "已允许";
      } else if (isRejected) {
        badgeText = "已拒绝";
      }

      html += `
        <div class="approval-card-stage ${state.consoleMode === "approval" ? "highlight-pulse" : ""}" id="stage-approval-card" ${borderClass}>
          <div class="approval-stage-header">
            <div class="approval-stage-title">
              <span>权限请求 (${appr.tool})</span>
            </div>
            <span class="badge-tag" style="color: ${badgeColor}">
              ${badgeText}
            </span>
          </div>
          <div style="font-size:18px; color:var(--foreground-muted); margin-bottom:12px;">${escapeHtml(appr.reason)}</div>
          <div class="tool-body" style="border-radius:8px; border:1px solid var(--border);"><code>$ ${escapeHtml(appr.command)}</code></div>
        </div>
      `;
    }

    html += `</div>`;
    els.stageContent.innerHTML = html;

    setTimeout(() => {
      els.stageContent.scrollTop = els.stageContent.scrollHeight;
    }, 40);
  }

  // 舞台：产物
  function renderStageArtifacts() {
    let subTabHtml = `
      <div class="artifact-sub-nav">
        <button class="artifact-sub-tab focus-item ${state.activeArtifact === "md" ? "active" : ""}" onclick="window.protoApp.selectArtifact('md')">
          Markdown 设计稿 (P2-UX-v0.md)
        </button>
        <button class="artifact-sub-tab focus-item ${state.activeArtifact === "html" ? "active" : ""}" onclick="window.protoApp.selectArtifact('html')">
          单文件 HTML (preview-card.html)
        </button>
        <button class="artifact-sub-tab focus-item ${state.activeArtifact === "web" ? "active" : ""}" onclick="window.protoApp.selectArtifact('web')">
          网页服务 (Tailscale)
        </button>
      </div>
    `;

    let viewerHtml = `<div class="artifact-viewer-container">`;

    if (state.activeArtifact === "md") {
      viewerHtml += `
        <div class="md-document">
          <h1>P2 交互设计 v0（讨论稿）</h1>
          <blockquote>
            <strong>作者：总设计师，2026-11-08。</strong><br>
            依据：用户访谈、P1/P1.5/F1 的技术验证结果，以及对 Paseo 现有能力的调研。<br>
            状态：讨论稿。用户看过、HTML 原型确认之后，才拆成第 2 阶段的任务卡。
          </blockquote>

          <h2>1. 用户与场景</h2>
          <p>离开电脑时，最常做的事：<strong>看 agent 的进度 → 回复 agent → 看产物（网页、HTML、MD；基本不看代码） → 提交并推送到 GitHub</strong>。</p>
          <ul>
            <li><strong>输入：</strong>打字优先，语音用输入法自带的（Gboard 的麦克风），比 Paseo 自带的好用。</li>
            <li><strong>规模：</strong>同时进行多个项目，每个项目的 agent 不超过 10 个。</li>
            <li><strong>双屏优势：</strong>上屏看长文本/网页，下屏打字。键盘弹出时不遮挡上屏。</li>
          </ul>

          <h2>2. 控制台与舞台联动规则</h2>
          <table>
            <thead>
              <tr><th>舞台（上屏）显示</th><th>控制台（下屏）显示</th><th>说明</th></tr>
            </thead>
            <tbody>
              <tr><td>对话</td><td>回复框与快捷操作；空闲时显示总览</td><td>打字或选择 Agent</td></tr>
              <tr><td>产物</td><td>精简对话加回复框，以及产物列表入口</td><td>看产物的同时还能继续指挥 Agent</td></tr>
              <tr><td>终端</td><td>终端输入行与特殊键</td><td>输出始终在上屏，打字在下屏</td></tr>
            </tbody>
          </table>
        </div>
      `;
    } else if (state.activeArtifact === "html") {
      viewerHtml += `
        <div style="max-width: 900px; margin: 0 auto; background: var(--surface-1); border: 1px solid var(--border); border-radius: 20px; padding: 40px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border); padding-bottom:20px; margin-bottom:28px;">
            <div style="font-size:26px; font-weight:700; color:var(--accent-bright);">Thor Telemetry Card</div>
            <span class="badge-tag">HTML Preview</span>
          </div>
          <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 20px;">
            <div style="background:var(--surface-2); padding:20px; border-radius:14px; text-align:center;">
              <div style="font-size:14px; color:var(--foreground-muted);">CPU 使用率</div>
              <div style="font-size:32px; font-weight:700; color:var(--status-success); margin-top:8px;">18.4%</div>
            </div>
            <div style="background:var(--surface-2); padding:20px; border-radius:14px; text-align:center;">
              <div style="font-size:14px; color:var(--foreground-muted);">双屏帧率</div>
              <div style="font-size:32px; font-weight:700; color:var(--status-running); margin-top:8px;">60 / 60 fps</div>
            </div>
            <div style="background:var(--surface-2); padding:20px; border-radius:14px; text-align:center;">
              <div style="font-size:14px; color:var(--foreground-muted);">Daemon 延迟</div>
              <div style="font-size:32px; font-weight:700; color:var(--accent-bright); margin-top:8px;">3.8 ms</div>
            </div>
          </div>
        </div>
      `;
    } else if (state.activeArtifact === "web") {
      viewerHtml += `
        <div class="web-browser-container">
          <div class="browser-chrome-bar">
            <button class="btn-pill btn-secondary focus-item" style="padding:6px 14px; font-size:14px;" onclick="window.protoApp.reloadWebMock()">刷新</button>
            <div class="browser-url-input">
              <span>http://thor-devbox.tailnet-892f.ts.net:3000/dashboard</span>
            </div>
          </div>
          <div class="browser-body-content">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:30px;">
              <div>
                <h1 style="font-size:32px; font-weight:700; margin-bottom:8px;">Thor Cluster Monitor</h1>
                <p style="color:var(--foreground-muted); font-size:18px;">正在实时监控当前运行中的 8 个代理节点</p>
              </div>
              <span class="badge-tag" style="background:#20744A; color:#fff; font-size:16px; padding:8px 18px;">● 在线</span>
            </div>

            <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-bottom: 30px;">
              <div style="background:var(--surface-1); padding:24px; border-radius:16px; border:1px solid var(--border);">
                <div style="color:var(--foreground-muted); font-size:15px;">总活跃 Agents</div>
                <div style="font-size:36px; font-weight:700; margin-top:8px;">8</div>
              </div>
              <div style="background:var(--surface-1); padding:24px; border-radius:16px; border:1px solid var(--border);">
                <div style="color:var(--foreground-muted); font-size:15px;">已处理 Tokens</div>
                <div style="font-size:36px; font-weight:700; margin-top:8px;">1.42M</div>
              </div>
              <div style="background:var(--surface-1); padding:24px; border-radius:16px; border:1px solid var(--border);">
                <div style="color:var(--foreground-muted); font-size:15px;">平均响应时间</div>
                <div style="font-size:36px; font-weight:700; margin-top:8px;">820ms</div>
              </div>
              <div style="background:var(--surface-1); padding:24px; border-radius:16px; border:1px solid var(--border);">
                <div style="color:var(--foreground-muted); font-size:15px;">待审批指令</div>
                <div style="font-size:36px; font-weight:700; margin-top:8px; color:var(--status-warning);">1</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    viewerHtml += `</div>`;
    els.stageContent.innerHTML = subTabHtml + viewerHtml;
  }

  // 舞台：终端
  function renderStageTerminal() {
    let html = `
      <div class="terminal-stage-wrapper" id="terminal-screen-wrapper">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; border-bottom:1px solid #232726; padding-bottom:12px;">
          <span style="color:#7ccba0; font-weight:600;">bash - Thor Dual PTY</span>
          <span style="font-size:14px; color:var(--foreground-muted);">TTY: /dev/pts/3</span>
        </div>
    `;

    MOCK_DATA.terminalLines.forEach((line) => {
      let styledLine = escapeHtml(line);
      if (line.includes("✓")) {
        styledLine = `<span style="color:var(--status-success);">${styledLine}</span>`;
      } else if (line.includes("Error:") || line.includes("❌")) {
        styledLine = `<span style="color:var(--status-danger);">${styledLine}</span>`;
      } else if (line.includes("mir@thor:")) {
        styledLine = styledLine.replace(
          "mir@thor:~/Thor-paseo$",
          '<span class="terminal-prompt">mir@thor:~/Thor-paseo$</span>',
        );
      }
      html += `<div class="terminal-line">${styledLine}</div>`;
    });

    html += `<span class="terminal-cursor"></span></div>`;
    els.stageContent.innerHTML = html;

    setTimeout(() => {
      els.stageContent.scrollTop = els.stageContent.scrollHeight;
    }, 40);
  }

  // =========================================================================
  // 5. 渲染控制台 (下屏 1240×1080)
  // =========================================================================
  function renderConsole() {
    const agent = getActiveAgent();

    const modeLabels = {
      overview: { title: "项目与 Agent", badge: "总览" },
      reply: { title: `${agent.name}`, badge: "回复" },
      approval: { title: "待审批权限请求", badge: "抢占" },
      artifacts: { title: "产物速览", badge: "产物" },
      terminal: { title: "终端输入", badge: "终端" },
      git: { title: "Git 提交推送", badge: "Git" },
      new_agent: { title: "新建 Agent", badge: "新建" },
    };

    const currentMeta = modeLabels[state.consoleMode] || { title: "控制台", badge: "" };
    els.consoleModeTitle.innerHTML = `
      ${state.consoleMode !== "overview" ? '<button class="focus-item btn-pill btn-secondary" style="padding:6px 14px; margin-right:8px; font-size:14px;" onclick="window.protoApp.handleBack()">← 返回</button>' : ""}
      <span>${currentMeta.title}</span>
    `;
    els.consoleModeBadge.textContent = currentMeta.badge;

    switch (state.consoleMode) {
      case "overview":
        renderConsoleOverview();
        break;
      case "reply":
        renderConsoleReply(agent);
        break;
      case "approval":
        renderConsoleApproval(agent);
        break;
      case "artifacts":
        renderConsoleArtifacts(agent);
        break;
      case "terminal":
        renderConsoleTerminal();
        break;
      case "git":
        renderConsoleGit(agent);
        break;
      case "new_agent":
        renderConsoleNewAgent();
        break;
    }

    refreshFocusables();
  }

  // 控制台模式 1: 总览 (Overview，需要处理的排最前，仅用状态颜色区分，无文字标签)
  function renderConsoleOverview() {
    let html = `<div style="padding: 10px 0;">`;

    MOCK_DATA.projects.forEach((proj) => {
      const projAgents = MOCK_DATA.agents
        .filter((a) => a.projectId === proj.id)
        .sort((a, b) => STATE_WEIGHT[a.state] - STATE_WEIGHT[b.state]);

      if (projAgents.length === 0) return;

      html += `
        <div class="overview-project-group">
          <div class="overview-project-header">
            <span>${proj.name}</span>
            <span style="font-size:14px; color:var(--foreground-extra-muted); font-weight:normal;">${projAgents.length}</span>
          </div>
      `;

      projAgents.forEach((ag) => {
        const isCurrent = ag.id === state.activeAgentId;
        const dotClass =
          {
            waiting_approval: "waiting",
            failed: "failed",
            completed_unread: "unread",
            running: "running",
            completed: "completed",
          }[ag.state] || "completed";

        html += `
          <div class="agent-row-item focus-item ${isCurrent ? "active" : ""}" data-agent-id="${ag.id}" onclick="window.protoApp.selectAgent('${ag.id}')">
            <div class="status-dot ${dotClass}"></div>
            <div class="agent-row-content">
              <div class="agent-row-title-line">
                <span class="agent-row-title">${escapeHtml(ag.name)}</span>
              </div>
              <div class="agent-row-meta">${escapeHtml(ag.lastUpdate)}</div>
            </div>
            <div style="font-size:18px; color:var(--foreground-extra-muted);">›</div>
          </div>
        `;
      });

      html += `</div>`;
    });

    html += `
      <div style="padding: 20px 28px;">
        <button class="focus-item btn-pill btn-secondary" style="width:100%; justify-content:center; padding:16px;" onclick="window.protoApp.openNewAgent()">
          + 新建 Agent
        </button>
      </div>
    </div>`;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 2: 回复 (Reply，采纳建议 1：键盘弹起时收折非核心元素，只留输入框与操作栏)
  function renderConsoleReply(agent) {
    let html = `
      <div class="reply-console-view">
        <div class="reply-agent-banner">
          <div>
            <div style="font-size:18px; font-weight:700; color:var(--foreground);">${escapeHtml(agent.name)}</div>
            <div style="font-size:14px; color:var(--foreground-muted);">${escapeHtml(agent.lastUpdate)}</div>
          </div>
          <button class="focus-item btn-pill btn-secondary" style="padding:8px 16px; font-size:14px;" onclick="window.protoApp.openGitMode()">
            Git 提交推送
          </button>
        </div>

        <div style="display:flex; flex-direction:column; gap:12px; flex:1;">
          <textarea id="reply-textarea" class="reply-input-box focus-item" placeholder="回复" onfocus="window.protoApp.showKeyboard(true)"></textarea>

          <div class="reply-actions-bar">
            <div style="display:flex; gap:10px;">
              <button class="focus-item btn-pill btn-secondary" onclick="window.protoApp.toggleShortcutsMenu()">
                快捷操作
              </button>
              <button class="focus-item btn-pill btn-outline" onclick="window.protoApp.stopAgent()">
                停止
              </button>
            </div>

            <div style="display:flex; gap:12px;">
              <button class="focus-item btn-pill btn-primary" onclick="window.protoApp.sendReply()">
                发送
              </button>
            </div>
          </div>
        </div>

        <div class="preset-chips-box" style="background:var(--surface-1); border:1px solid var(--border); border-radius:12px; padding:14px 18px;">
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="focus-item btn-pill btn-secondary" style="padding:8px 16px; font-size:14px;" onclick="window.protoApp.insertQuickText('继续执行下一步')">继续执行</button>
            <button class="focus-item btn-pill btn-secondary" style="padding:8px 16px; font-size:14px;" onclick="window.protoApp.insertQuickText('运行单元测试检查')">运行测试</button>
            <button class="focus-item btn-pill btn-secondary" style="padding:8px 16px; font-size:14px;" onclick="window.protoApp.insertQuickText('查看修改产物')">查看产物</button>
          </div>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 3: 审批模式 (Approval - 抢占，大号按钮，无冗余说明)
  function renderConsoleApproval(agent) {
    const appr = agent.pendingApproval || {
      tool: "bash",
      command: "adb shell input keyevent 4",
      reason: "请求模拟系统返回键，验证 Thor 双屏焦点拦截。",
    };

    let html = `
      <div class="approval-console-view">
        <div class="approval-alert-box">
          <div class="approval-alert-title">
            <span>权限申请</span>
          </div>

          <div style="font-size:18px; color:var(--foreground); line-height:1.5;">
            <strong>${escapeHtml(agent.name)}</strong> 正在请求执行操作：
          </div>

          <div class="approval-command-view">$ ${escapeHtml(appr.command)}</div>

          <div style="font-size:16px; color:var(--foreground-muted);">
            ${escapeHtml(appr.reason)}
          </div>

          <div class="approval-actions-dual">
            <button class="focus-item btn-giant btn-primary" onclick="window.protoApp.resolveApproval(true)">
              允许
            </button>
            <button class="focus-item btn-giant btn-destructive" onclick="window.protoApp.resolveApproval(false)">
              拒绝
            </button>
          </div>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 4: 产物控制台模式 (采纳建议 3：顶部胶囊 + 一行精简对话折叠 + 下部回复框)
  function renderConsoleArtifacts(agent) {
    const recentMsgs = agent.messages.slice(-3);
    const lastMsg = agent.messages[agent.messages.length - 1] || {
      role: "assistant",
      content: "暂无消息",
    };

    let html = `
      <div class="artifacts-console-view">
        <!-- 顶部产物切换胶囊 -->
        <div class="artifact-capsule-row">
          <button class="focus-item btn-pill ${state.activeArtifact === "md" ? "btn-primary" : "btn-secondary"}" onclick="window.protoApp.selectArtifact('md')">
            Markdown 设计稿
          </button>
          <button class="focus-item btn-pill ${state.activeArtifact === "html" ? "btn-primary" : "btn-secondary"}" onclick="window.protoApp.selectArtifact('html')">
            单文件 HTML
          </button>
          <button class="focus-item btn-pill ${state.activeArtifact === "web" ? "btn-primary" : "btn-secondary"}" onclick="window.protoApp.selectArtifact('web')">
            局域网服务
          </button>
        </div>

        <!-- 一行精简对话 (点一下展开/收起) -->
        <div class="condensed-chat-strip-v2" onclick="window.protoApp.toggleCondensedChat()">
          <div class="condensed-single-line">
            <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:1050px;">
              <strong>${lastMsg.role === "user" ? "你" : agent.name}:</strong> ${escapeHtml(lastMsg.content)}
            </span>
            <span style="font-size:13px; color:var(--foreground-extra-muted); margin-left:12px;">
              ${state.isCondensedChatExpanded ? "收起 ▴" : "展开 ▾"}
            </span>
          </div>

          ${
            state.isCondensedChatExpanded
              ? `
            <div class="condensed-history-box">
              ${recentMsgs
                .map(
                  (m) => `
                <div>
                  <span style="font-weight:600; color:${m.role === "user" ? "var(--accent-bright)" : "var(--foreground)"};">
                    ${m.role === "user" ? "你" : agent.name}:
                  </span>
                  <span>${escapeHtml(m.content)}</span>
                </div>
              `,
                )
                .join("")}
            </div>
          `
              : ""
          }
        </div>

        <!-- 下方回复框与发送 -->
        <div style="display:flex; flex-direction:column; gap:12px; margin-top:auto;">
          <input id="reply-textarea" type="text" class="reply-input-box focus-item" style="min-height:60px; padding:14px 20px;" placeholder="回复" onfocus="window.protoApp.showKeyboard(true)" />
          <div style="display:flex; justify-content:flex-end; gap:12px;">
            <button class="focus-item btn-pill btn-outline" onclick="window.protoApp.stopAgent()">
              停止
            </button>
            <button class="focus-item btn-pill btn-primary" onclick="window.protoApp.sendReply()">
              发送
            </button>
          </div>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 5: 终端控制台模式
  function renderConsoleTerminal() {
    let html = `
      <div class="terminal-console-view">
        <div class="terminal-input-bar">
          <span style="font-family:var(--font-mono); color:var(--status-success); font-weight:600;">$</span>
          <input id="term-input" type="text" class="focus-item" style="flex:1; background:transparent; border:none; color:#fff; font-family:var(--font-mono); font-size:18px; outline:none;" placeholder="输入 shell 指令..." onfocus="window.protoApp.showKeyboard(true)" />
          <button class="focus-item btn-pill btn-primary" style="padding:8px 18px;" onclick="window.protoApp.sendTerminalCommand()">
            执行
          </button>
        </div>

        <div class="terminal-keys-grid">
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Esc')">Esc</button>
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Ctrl+C')">Ctrl+C</button>
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Tab')">Tab</button>
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Up')">↑</button>
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Down')">↓</button>
          <button class="focus-item term-key-btn" onclick="window.protoApp.sendSpecialKey('Paste')">粘贴</button>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
          <button class="focus-item btn-pill btn-secondary" style="padding:6px 14px; font-size:13px;" onclick="window.protoApp.insertTerminalCmd('npm test')">npm test</button>
          <button class="focus-item btn-pill btn-secondary" style="padding:6px 14px; font-size:13px;" onclick="window.protoApp.insertTerminalCmd('git status')">git status</button>
          <button class="focus-item btn-pill btn-secondary" style="padding:6px 14px; font-size:13px;" onclick="window.protoApp.insertTerminalCmd('clear')">clear</button>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 6: Git 提交推送模式
  function renderConsoleGit(_agent) {
    let html = `
      <div class="git-console-view">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:18px; font-weight:700;">改动文件 (3)</span>
          <span class="badge-tag">branch: thor-p2</span>
        </div>

        <div class="git-files-box">
          <div class="git-file-row">
            <span class="git-status-m">M</span>
            <span>packages/app/modules/paseo-dual-display/android/Surface.kt</span>
          </div>
          <div class="git-file-row">
            <span class="git-status-m">M</span>
            <span>packages/app/src/dual-screen/layout.tsx</span>
          </div>
          <div class="git-file-row">
            <span class="git-status-a">A</span>
            <span>prototypes/thor-p2/index.html</span>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:16px 20px; font-family:var(--font-mono); font-size:17px; color:var(--accent-bright);">
            feat(dual-screen): implement P2 console stage and shortcut navigation
          </div>
        </div>

        <div style="display:flex; gap:16px; margin-top:auto;">
          <button class="focus-item btn-pill btn-primary" style="flex:1; justify-content:center; padding:18px;" onclick="window.protoApp.executeGitPush()">
            确认提交并推送
          </button>
          <button class="focus-item btn-pill btn-secondary" style="flex:0.6; justify-content:center; padding:18px;" onclick="window.protoApp.handleBack()">
            取消
          </button>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // 控制台模式 7: 新建 Agent
  function renderConsoleNewAgent() {
    let html = `
      <div class="new-agent-view">
        <div class="form-field-group">
          <span class="form-label">所属项目</span>
          <div class="chips-row">
    `;

    MOCK_DATA.projects.forEach((p) => {
      const isSel = p.id === state.activeProjectId;
      html += `
        <button class="focus-item chip-btn ${isSel ? "selected" : ""}" onclick="window.protoApp.selectNewAgentProject('${p.id}')">
          ${p.name}
        </button>
      `;
    });

    html += `
          </div>
        </div>

        <div class="form-field-group">
          <span class="form-label">驱动模型</span>
          <div class="chips-row">
            <button class="focus-item chip-btn selected">Claude 3.7 Sonnet</button>
            <button class="focus-item chip-btn">Gemini 2.5 Flash</button>
            <button class="focus-item chip-btn">GPT-4o</button>
          </div>
        </div>

        <div class="form-field-group" style="flex:1;">
          <span class="form-label">指令任务</span>
          <textarea id="new-agent-prompt" class="reply-input-box focus-item" style="flex:1; min-height:110px;" placeholder="回复" onfocus="window.protoApp.showKeyboard(true)"></textarea>
        </div>

        <div style="display:flex; gap:16px;">
          <button class="focus-item btn-pill btn-primary" style="flex:1; justify-content:center; padding:16px;" onclick="window.protoApp.createAgent()">
            创建 Agent
          </button>
          <button class="focus-item btn-pill btn-secondary" style="flex:0.5; justify-content:center; padding:16px;" onclick="window.protoApp.handleBack()">
            取消
          </button>
        </div>
      </div>
    `;

    els.consoleContent.innerHTML = html;
  }

  // =========================================================================
  // 6. 软键盘占位块 (约占下屏 50% 高度 = 520px)
  // =========================================================================
  function renderVirtualKeyboard() {
    if (!els.virtualKeyboard) return;

    if (!state.isKeyboardVisible) {
      els.virtualKeyboard.style.display = "none";
      if (els.consoleContent) els.consoleContent.classList.remove("keyboard-open");
      return;
    }

    if (els.consoleContent) els.consoleContent.classList.add("keyboard-open");
    els.virtualKeyboard.style.display = "flex";
    els.virtualKeyboard.innerHTML = `
      <div class="keyboard-toolbar">
        <div style="display:flex; align-items:center; gap:14px;">
          <button class="kb-tool-btn">🎙️</button>
          <button class="kb-tool-btn">📋</button>
          <button class="kb-tool-btn">😀</button>
        </div>
        <div>
          <button class="kb-tool-btn focus-item" onclick="window.protoApp.showKeyboard(false)">∨</button>
        </div>
      </div>

      <div class="keyboard-grid-mock">
        <div class="kb-row">
          <div class="kb-key" onclick="window.protoApp.typeChar('q')">Q</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('w')">W</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('e')">E</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('r')">R</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('t')">T</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('y')">Y</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('u')">U</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('i')">I</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('o')">O</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('p')">P</div>
        </div>
        <div class="kb-row" style="padding: 0 20px;">
          <div class="kb-key" onclick="window.protoApp.typeChar('a')">A</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('s')">S</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('d')">D</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('f')">F</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('g')">G</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('h')">H</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('j')">J</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('k')">K</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('l')">L</div>
        </div>
        <div class="kb-row">
          <div class="kb-key key-wide">⇧</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('z')">Z</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('x')">X</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('c')">C</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('v')">V</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('b')">B</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('n')">N</div>
          <div class="kb-key" onclick="window.protoApp.typeChar('m')">M</div>
          <div class="kb-key key-wide" onclick="window.protoApp.backspaceChar()">⌫</div>
        </div>
        <div class="kb-row">
          <div class="kb-key key-wide">?123</div>
          <div class="kb-key key-space" onclick="window.protoApp.typeChar(' ')">空格</div>
          <div class="kb-key key-enter" onclick="window.protoApp.sendReply()">发送</div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 7. 手柄焦点系统 (DPAD、高亮、导航)
  // =========================================================================
  let focusableElements = [];

  function refreshFocusables() {
    focusableElements = Array.from(
      document.querySelectorAll(".screen-console-container .focus-item:not([disabled])"),
    );
    if (focusableElements.length === 0) return;

    if (state.focusedIndex >= focusableElements.length) {
      state.focusedIndex = 0;
    }

    focusableElements.forEach((el, idx) => {
      el.classList.toggle("is-focused", idx === state.focusedIndex);
    });

    const curr = focusableElements[state.focusedIndex];
    if (curr && typeof curr.scrollIntoViewIfNeeded === "function") {
      curr.scrollIntoViewIfNeeded();
    }
  }

  function moveFocus(dir) {
    if (focusableElements.length === 0) return;
    if (dir === "down" || dir === "right") {
      state.focusedIndex = (state.focusedIndex + 1) % focusableElements.length;
    } else if (dir === "up" || dir === "left") {
      state.focusedIndex =
        (state.focusedIndex - 1 + focusableElements.length) % focusableElements.length;
    }
    refreshFocusables();
  }

  function triggerActiveFocus() {
    if (focusableElements[state.focusedIndex]) {
      focusableElements[state.focusedIndex].click();
    }
  }

  // =========================================================================
  // 8. 实体键键盘映射与事件监听
  // =========================================================================
  function handleNavKey(e) {
    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        moveFocus("up");
        return true;
      case "ArrowDown":
        e.preventDefault();
        moveFocus("down");
        return true;
      case "ArrowLeft":
        e.preventDefault();
        moveFocus("left");
        return true;
      case "ArrowRight":
        e.preventDefault();
        moveFocus("right");
        return true;
      case "PageUp":
        e.preventDefault();
        scrollStage(-160);
        return true;
      case "PageDown":
        e.preventDefault();
        scrollStage(160);
        return true;
      default:
        return false;
    }
  }

  function handleGamepadKey(e) {
    if (handleNavKey(e)) return;

    switch (e.key) {
      case "Enter": // A 键 (确认 / 允许)
        e.preventDefault();
        triggerActiveFocus();
        break;
      case "Backspace": // B 键 (二段式返回)
        e.preventDefault();
        window.protoApp.handleBack();
        break;
      case "x":
      case "X": // X 键 (聚焦输入框 / 弹键盘)
        e.preventDefault();
        window.protoApp.handleXKey();
        break;
      case "y":
      case "Y": // Y 键 (快捷操作 / Git)
        e.preventDefault();
        window.protoApp.handleYKey();
        break;
      case "q":
      case "Q": // L1 (同项目切换上一个 agent)
        e.preventDefault();
        window.protoApp.cycleAgent(-1);
        break;
      case "e":
      case "E": // R1 (同项目切换下一个 agent)
        e.preventDefault();
        window.protoApp.cycleAgent(1);
        break;
      case "1": // L2 (切换上一个项目)
        e.preventDefault();
        window.protoApp.cycleProject(-1);
        break;
      case "3": // R2 (切换下一个项目)
        e.preventDefault();
        window.protoApp.cycleProject(1);
        break;
      case "Tab": // Select 键 (互换：对话 ↔ 产物/终端)
        e.preventDefault();
        window.protoApp.handleSelectSwap();
        break;
      case "s":
      case "S": // Start 键 (新建 agent)
        e.preventDefault();
        window.protoApp.openNewAgent();
        break;
      case "p":
      case "P": // 模拟触发审批抢占
        e.preventDefault();
        window.protoApp.simulateApprovalPreemption();
        break;
    }
  }

  function initKeyboardListeners() {
    window.addEventListener("keydown", function (e) {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
      const isTyping = activeTag === "textarea" || activeTag === "input";

      // 采纳建议 2：Esc / Backspace 键二段式响应
      if (e.key === "Escape") {
        e.preventDefault();
        window.protoApp.handleBack();
        return;
      }

      if (isTyping) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          if (activeTag === "textarea") {
            window.protoApp.sendReply();
          } else if (document.getElementById("term-input") === document.activeElement) {
            window.protoApp.sendTerminalCommand();
          }
        }
        return;
      }

      handleGamepadKey(e);
    });
  }

  function scrollStage(delta) {
    if (els.stageContent) {
      els.stageContent.scrollTop += delta;
    }
  }

  // =========================================================================
  // 9. 视口适配与数学缩放 (在 1920×1080、2400×1500、1366×768 下均完美居中不裁切)
  // =========================================================================
  function updateViewportScale() {
    if (!els.wrapper || !els.scaler) return;

    const DEVICE_W = 1952;
    const DEVICE_H = 2212;

    const availW = window.innerWidth - 32;
    const availH = window.innerHeight - 32;

    let scale = 1.0;
    if (state.zoomScale === "auto") {
      scale = Math.min(availW / DEVICE_W, availH / DEVICE_H);
    } else {
      scale = parseFloat(state.zoomScale);
    }

    // 设置外层包裹容器的真实 DOM 尺寸，阻止任何负偏移与滚动条
    els.wrapper.style.width = `${(DEVICE_W * scale).toFixed(1)}px`;
    els.wrapper.style.height = `${(DEVICE_H * scale).toFixed(1)}px`;

    // 缩放机身
    els.scaler.style.transform = `scale(${scale.toFixed(4)})`;
  }

  // =========================================================================
  // 10. 公开交互 API (window.protoApp)
  // =========================================================================
  window.protoApp = {
    // 流程 1: 看进度 (选择 agent)
    // 需求 2：当前选中的 agent 有待审批请求时，下屏直接显示审批卡片
    selectAgent(agentId) {
      state.activeAgentId = agentId;
      const agent = getActiveAgent();
      state.activeProjectId = agent.projectId;
      state.stageTab = "chat";

      if (agent.pendingApproval && agent.pendingApproval.status === "pending") {
        state.consoleMode = "approval";
      } else {
        state.consoleMode = "reply";
      }

      renderStage();
      renderConsole();
    },

    // 流程 2: 回复当前 agent
    sendReply() {
      const replyEl = document.getElementById("reply-textarea");
      const text = (replyEl ? replyEl.value : "").trim();
      if (!text) return;

      const agent = getActiveAgent();
      agent.messages.push({ role: "user", content: text });

      if (replyEl) replyEl.value = "";
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
      this.showKeyboard(false);

      setTimeout(() => {
        agent.messages.push({
          role: "assistant",
          content: `收到您的指令：「${text}」，已开始分析并执行对应动作。`,
        });
        renderStage();
      }, 700);

      renderStage();
    },

    insertQuickText(txt) {
      const replyEl = document.getElementById("reply-textarea");
      if (replyEl) {
        replyEl.value = txt;
        replyEl.focus();
      }
    },

    // 流程 3: 审批处理 (允许 / 拒绝)
    resolveApproval(allow) {
      const agent = getActiveAgent();
      if (agent.pendingApproval) {
        agent.pendingApproval.status = allow ? "approved" : "rejected";
        agent.state = allow ? "running" : "completed";
        agent.lastUpdate = allow ? "已授权执行 bash 指令，正在运行..." : "已拒绝指令授权";
      }

      // 处理完毕，进入回复模式
      state.consoleMode = "reply";
      renderStage();
      renderConsole();
    },

    // 模拟收到审批请求 (抢占模式测试)
    simulateApprovalPreemption() {
      state.activeAgentId = "ag-1";
      const agent = getActiveAgent();
      agent.pendingApproval = {
        id: "appr-" + Date.now(),
        tool: "bash",
        command: "adb shell input keyevent 4",
        reason: "测试 Presentation 模式下 Back 键拦截与分发行为。",
        status: "pending",
      };
      agent.state = "waiting_approval";

      state.prevConsoleMode = state.consoleMode;
      state.consoleMode = "approval";
      state.stageTab = "chat";

      renderStage();
      renderConsole();
    },

    // 流程 4: 看产物
    selectArtifact(type) {
      state.activeArtifact = type;
      state.stageTab = "artifacts";
      state.lastNonChatTab = "artifacts";
      updateConsoleForStageTab("artifacts");
      renderStage();
    },

    toggleCondensedChat() {
      state.isCondensedChatExpanded = !state.isCondensedChatExpanded;
      renderConsole();
    },

    reloadWebMock() {
      renderStage();
    },

    // 流程 5: 提交推送 (Git 模式)
    openGitMode() {
      state.prevConsoleMode = state.consoleMode;
      state.consoleMode = "git";
      renderConsole();
    },

    executeGitPush() {
      setTimeout(() => {
        state.consoleMode = "reply";
        renderConsole();
      }, 300);
    },

    // 流程 6: 终端模式
    selectStageTab(tab) {
      state.stageTab = tab;
      if (tab !== "chat") {
        state.lastNonChatTab = tab;
      }
      updateConsoleForStageTab(tab);
      renderStage();
    },

    sendTerminalCommand() {
      const input = document.getElementById("term-input");
      const cmd = (input ? input.value : "").trim();
      if (!cmd) return;

      MOCK_DATA.terminalLines.push(`mir@thor:~/Thor-paseo$ ${cmd}`);
      if (cmd === "npm test") {
        MOCK_DATA.terminalLines.push("Test Files  2 passed (2)");
        MOCK_DATA.terminalLines.push("     Tests  10 passed (10)");
      } else if (cmd === "git status") {
        MOCK_DATA.terminalLines.push("On branch thor-p2, nothing to commit, working tree clean");
      } else if (cmd === "clear") {
        MOCK_DATA.terminalLines = ["mir@thor:~/Thor-paseo$ "];
      } else {
        MOCK_DATA.terminalLines.push(`[executed] ${cmd} (exit code: 0)`);
      }
      MOCK_DATA.terminalLines.push("");

      if (input) input.value = "";
      renderStage();
    },

    sendSpecialKey(keyName) {
      if (keyName === "Ctrl+C") {
        MOCK_DATA.terminalLines.push("^C");
        MOCK_DATA.terminalLines.push("mir@thor:~/Thor-paseo$ ");
        renderStage();
      }
    },

    insertTerminalCmd(cmd) {
      const input = document.getElementById("term-input");
      if (input) {
        input.value = cmd;
        input.focus();
      }
    },

    // 流程 7: 新建 Agent
    openNewAgent() {
      state.prevConsoleMode = state.consoleMode;
      state.consoleMode = "new_agent";
      renderConsole();
    },

    selectNewAgentProject(pId) {
      state.activeProjectId = pId;
      renderConsole();
    },

    createAgent() {
      const promptEl = document.getElementById("new-agent-prompt");
      const prompt = (promptEl ? promptEl.value : "").trim() || "新任务指令";

      const newId = "ag-" + (MOCK_DATA.agents.length + 1);
      const newAgent = {
        id: newId,
        projectId: state.activeProjectId,
        name: `task-${Date.now().toString().slice(-4)}`,
        model: "Claude 3.7 Sonnet",
        state: "running",
        lastUpdate: "正在执行第一条指令...",
        messages: [
          { role: "user", content: prompt },
          { role: "assistant", content: `收到新任务：「${prompt}」，正在初始化工作环境...` },
        ],
      };

      MOCK_DATA.agents.unshift(newAgent);
      state.activeAgentId = newId;
      state.stageTab = "chat";
      state.consoleMode = "reply";

      renderStage();
      renderConsole();
    },

    // 采纳建议 2：B 键二段式响应
    handleBack() {
      const activeEl = document.activeElement;
      const isInputFocused =
        activeEl && (activeEl.tagName === "TEXTAREA" || activeEl.tagName === "INPUT");

      // 第一段：键盘激活或输入框聚焦时，按 B 只收起键盘并让输入框失焦
      if (state.isKeyboardVisible || isInputFocused) {
        this.showKeyboard(false);
        if (activeEl && typeof activeEl.blur === "function") {
          activeEl.blur();
        }
        return;
      }

      // 第二段：返回上一级
      if (state.consoleMode === "approval") {
        this.resolveApproval(false);
        return;
      }
      if (state.consoleMode === "git" || state.consoleMode === "new_agent") {
        state.consoleMode = state.prevConsoleMode || "reply";
        renderConsole();
        return;
      }
      if (
        state.consoleMode === "reply" ||
        state.consoleMode === "artifacts" ||
        state.consoleMode === "terminal"
      ) {
        state.consoleMode = "overview";
        renderConsole();
        return;
      }
    },

    handleXKey() {
      this.showKeyboard(!state.isKeyboardVisible);
      if (state.isKeyboardVisible) {
        const replyEl = document.getElementById("reply-textarea");
        if (replyEl) replyEl.focus();
      }
    },

    handleYKey() {
      if (state.consoleMode === "reply") {
        this.openGitMode();
      } else {
        this.toggleShortcutsMenu();
      }
    },

    handleSelectSwap() {
      if (state.stageTab === "chat") {
        state.stageTab = state.lastNonChatTab || "artifacts";
      } else {
        state.stageTab = "chat";
      }
      updateConsoleForStageTab(state.stageTab);
      renderStage();
    },

    cycleAgent(dir) {
      const currentProjAgents = MOCK_DATA.agents.filter(
        (a) => a.projectId === state.activeProjectId,
      );
      if (currentProjAgents.length <= 1) return;
      const idx = currentProjAgents.findIndex((a) => a.id === state.activeAgentId);
      const nextIdx = (idx + dir + currentProjAgents.length) % currentProjAgents.length;
      this.selectAgent(currentProjAgents[nextIdx].id);
    },

    cycleProject(dir) {
      const pIdx = MOCK_DATA.projects.findIndex((p) => p.id === state.activeProjectId);
      const nextPIdx = (pIdx + dir + MOCK_DATA.projects.length) % MOCK_DATA.projects.length;
      state.activeProjectId = MOCK_DATA.projects[nextPIdx].id;
      const firstAgent = MOCK_DATA.agents.find((a) => a.projectId === state.activeProjectId);
      if (firstAgent) {
        this.selectAgent(firstAgent.id);
      }
    },

    stopAgent() {
      const agent = getActiveAgent();
      agent.state = "completed";
      agent.lastUpdate = "已停止运行";
      renderStage();
      renderConsole();
    },

    toggleShortcutsMenu() {
      this.openGitMode();
    },

    toggleKeyboard() {
      this.showKeyboard(!state.isKeyboardVisible);
    },

    showKeyboard(show) {
      state.isKeyboardVisible = show;
      renderVirtualKeyboard();
    },

    typeChar(c) {
      const replyEl = document.getElementById("reply-textarea");
      if (replyEl) {
        replyEl.value += c;
      }
    },

    backspaceChar() {
      const replyEl = document.getElementById("reply-textarea");
      if (replyEl && replyEl.value.length > 0) {
        replyEl.value = replyEl.value.slice(0, -1);
      }
    },

    setZoom(scale) {
      state.zoomScale = scale;
      document.querySelectorAll(".scale-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.scale === scale);
      });
      updateViewportScale();
    },

    toggleLegend() {
      state.isLegendOpen = !state.isLegendOpen;
      els.legendContent.style.display = state.isLegendOpen ? "flex" : "none";
      els.legendToggleBtn.textContent = state.isLegendOpen ? "▲ 收起" : "▼ 展开";
    },
  };

  // =========================================================================
  // 11. 页面启动与绑定
  // =========================================================================
  window.addEventListener("DOMContentLoaded", () => {
    initElements();
    initKeyboardListeners();

    window.addEventListener("resize", updateViewportScale);

    renderStage();
    renderConsole();
    renderVirtualKeyboard();
    updateViewportScale();
  });
})();
