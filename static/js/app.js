/* ============================================================
   CodeLens AI — Frontend Logic
   ============================================================ */

const state = {
  currentChatId: null,
  mode: "analysis",         // "analysis" | "optimize"
  attachment: null,         // { name, type, content } or null
  isLoading: false,
};

// DOM refs
const sidebar          = document.getElementById("sidebar");
const toggleSidebarBtn = document.getElementById("toggleSidebar");
const openSearchBtn    = document.getElementById("openSearch");
const searchPanel      = document.getElementById("searchPanel");
const searchInput      = document.getElementById("searchInput");
const searchResults    = document.getElementById("searchResults");
const newChatBtn       = document.getElementById("newChatBtn");
const chatList         = document.getElementById("chatList");
const openSettingsBtn  = document.getElementById("openSettings");
const settingsOverlay  = document.getElementById("settingsOverlay");
const closeSettingsBtn = document.getElementById("closeSettings");
const messagesEl       = document.getElementById("messages");
const emptyState       = document.getElementById("emptyState");
const messageInput     = document.getElementById("messageInput");
const sendBtn          = document.getElementById("sendBtn");
const attachBtn        = document.getElementById("attachBtn");
const fileInput        = document.getElementById("fileInput");
const attachmentPreview= document.getElementById("attachmentPreview");
const modeToggle       = document.getElementById("modeToggle");
const darkModeBtn      = document.getElementById("darkModeBtn");
const lightModeBtn     = document.getElementById("lightModeBtn");

// ============================================================
// Init
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  applyStoredTheme();
  loadChatList();
  bindEvents();
});

function bindEvents() {
  toggleSidebarBtn.addEventListener("click", toggleSidebar);
  openSearchBtn.addEventListener("click", toggleSearchPanel);
  newChatBtn.addEventListener("click", createNewChat);
  openSettingsBtn.addEventListener("click", () => settingsOverlay.classList.add("open"));
  closeSettingsBtn.addEventListener("click", () => settingsOverlay.classList.remove("open"));
  settingsOverlay.addEventListener("click", (e) => { if (e.target === settingsOverlay) settingsOverlay.classList.remove("open"); });
  sendBtn.addEventListener("click", sendMessage);
  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  messageInput.addEventListener("input", autoResize);
  attachBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", handleFileSelect);
  modeToggle.addEventListener("click", toggleMode);
  darkModeBtn.addEventListener("click",  () => setTheme("dark"));
  lightModeBtn.addEventListener("click", () => setTheme("light"));
  searchInput.addEventListener("input", debounce(handleSearch, 300));

  // Example chips
  document.querySelectorAll(".example-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      messageInput.value = chip.dataset.prompt;
      autoResize();
      if (!state.currentChatId) createNewChat(null, true);
    });
  });
}

// ============================================================
// Sidebar
// ============================================================
function toggleSidebar() {
  sidebar.classList.toggle("collapsed");
}

function toggleSearchPanel() {
  const isVisible = !searchPanel.classList.contains("hidden");
  if (isVisible) {
    searchPanel.classList.add("hidden");
    searchResults.innerHTML = "";
  } else {
    searchPanel.classList.remove("hidden");
    searchInput.focus();
  }
}

// ============================================================
// Theme
// ============================================================
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
  darkModeBtn.classList.toggle("active",  theme === "dark");
  lightModeBtn.classList.toggle("active", theme === "light");
}

function applyStoredTheme() {
  const t = localStorage.getItem("theme") || "dark";
  setTheme(t);
}

// ============================================================
// Mode toggle
// ============================================================
function toggleMode() {
  if (state.mode === "analysis") {
    state.mode = "optimize";
    modeToggle.classList.add("optimize-mode");
  } else {
    state.mode = "analysis";
    modeToggle.classList.remove("optimize-mode");
  }
}

// ============================================================
// Chat list
// ============================================================
async function loadChatList() {
  try {
    const chats = await api("/api/chats");
    renderChatList(chats);
  } catch (e) { console.error("Failed to load chats", e); }
}

function renderChatList(chats) {
  chatList.innerHTML = "";
  chats.forEach(chat => {
    const li = document.createElement("li");
    li.className = "chat-item" + (chat.id === state.currentChatId ? " active" : "");
    li.dataset.chatId = chat.id;
    li.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
      <span class="chat-item-title" title="${escHtml(chat.title)}">${escHtml(chat.title)}</span>
      <button class="chat-delete-btn" data-id="${chat.id}" title="Delete chat">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
          <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
        </svg>
      </button>`;
    li.addEventListener("click", (e) => {
      if (e.target.closest(".chat-delete-btn")) {
        deleteChat(chat.id);
      } else {
        openChat(chat.id);
      }
    });
    chatList.appendChild(li);
  });
}

async function createNewChat(e, skipFocus = false) {
  try {
    const data = await api("/api/chats/new", { method: "POST", body: {} });
    state.currentChatId = data.id;
    messagesEl.innerHTML = "";
    showEmptyState(true);
    await loadChatList();
    if (!skipFocus) messageInput.focus();
  } catch (err) { console.error(err); }
}

async function openChat(chatId) {
  state.currentChatId = chatId;
  messagesEl.innerHTML = "";
  showEmptyState(false);
  // Mark active
  document.querySelectorAll(".chat-item").forEach(el => {
    el.classList.toggle("active", +el.dataset.chatId === chatId);
  });
  try {
    const messages = await api(`/api/chats/${chatId}`);
    if (messages.length === 0) { showEmptyState(true); return; }
    messages.forEach(msg => {
      if (msg.role === "user") {
        appendUserMessage(msg.content, msg.file_name);
      } else {
        appendAiMessage(msg.parsed_data, msg.mode || "analysis");
      }
    });
    scrollToBottom();
  } catch (e) { console.error(e); }
}

async function deleteChat(chatId) {
  if (!confirm("Delete this chat?")) return;
  await api(`/api/chats/${chatId}`, { method: "DELETE" });
  if (state.currentChatId === chatId) {
    state.currentChatId = null;
    messagesEl.innerHTML = "";
    showEmptyState(true);
  }
  await loadChatList();
}

// ============================================================
// Send message
// ============================================================
async function sendMessage() {
  const text = messageInput.value.trim();
  if ((!text && !state.attachment) || state.isLoading) return;

  // Ensure there's an active chat
  if (!state.currentChatId) {
    await createNewChat(null, true);
  }

  showEmptyState(false);

  const userText    = text;
  const attachment  = state.attachment;
  const currentMode = state.mode;

  // Clear input
  messageInput.value = "";
  autoResize();
  clearAttachment();

  // Render user bubble
  appendUserMessage(userText, attachment?.name || null);

  // Show loading
  const loadingId = appendLoadingBubble();
  state.isLoading = true;
  sendBtn.disabled = true;

  try {
    const payload = {
      chat_id:      state.currentChatId,
      message:      userText,
      mode:         currentMode,
      file_name:    attachment?.name  || null,
      file_type:    attachment?.type  || null,
      file_content: attachment?.content || null,
    };

    const data = await api("/api/chat", { method: "POST", body: payload });
    removeLoadingBubble(loadingId);

    if (data.error) {
      appendErrorMessage(data.error);
    } else {
      appendAiMessage(data.parsed, currentMode);
    }
    await loadChatList();
  } catch (err) {
    removeLoadingBubble(loadingId);
    appendErrorMessage(err.message || "Network error");
  } finally {
    state.isLoading = false;
    sendBtn.disabled = false;
    scrollToBottom();
  }
}

// ============================================================
// Message rendering
// ============================================================
function appendUserMessage(text, fileName) {
  const div = document.createElement("div");
  div.className = "msg-user";
  let content = escHtml(text || "");
  if (fileName) {
    content = `<div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">📎 ${escHtml(fileName)}</div>${content}`;
  }
  div.innerHTML = `<div class="bubble">${content}</div>`;
  messagesEl.appendChild(div);
  scrollToBottom();
}

function appendAiMessage(parsed, mode) {
  const div = document.createElement("div");
  div.className = "msg-ai";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  div.appendChild(bubble);
  messagesEl.appendChild(div);

  if (!parsed) {
    bubble.innerHTML = `<div class="msg-text">No response received.</div>`;
    return;
  }

  // Conversational / follow-up message
  if (parsed.type === "message" || (!parsed.type && parsed.message)) {
    bubble.innerHTML = buildMessageHTML(parsed);
    initCodeHighlighting(bubble);
    initCopyButtons(bubble);
    initFollowUpChips(bubble);
    return;
  }

  // Analysis mode full response
  if (mode === "analysis" && parsed.analysis) {
    bubble.innerHTML = buildAnalysisHTML(parsed);
    initChartInBubble(bubble, parsed);
    initCodeHighlighting(bubble);
    initCopyButtons(bubble);
    return;
  }

  // Optimize mode response
  if (mode === "optimize" && parsed.optimized) {
    bubble.innerHTML = buildOptimizeHTML(parsed);
    initCodeHighlighting(bubble);
    initCopyButtons(bubble);
    return;
  }

  // Fallback: show raw message if present
  const fallback = parsed.message || JSON.stringify(parsed, null, 2);
  bubble.innerHTML = `<div class="msg-text">${escHtml(fallback)}</div>`;
}

function appendLoadingBubble() {
  const id = "loading-" + Date.now();
  const div = document.createElement("div");
  div.className = "msg-ai msg-loading";
  div.id = id;
  div.innerHTML = `<div class="bubble"><div class="dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div></div>`;
  messagesEl.appendChild(div);
  scrollToBottom();
  return id;
}

function removeLoadingBubble(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function appendErrorMessage(msg) {
  const div = document.createElement("div");
  div.className = "msg-ai";
  div.innerHTML = `<div class="bubble"><div class="msg-text" style="color:var(--red)">⚠ Error: ${escHtml(msg)}</div></div>`;
  messagesEl.appendChild(div);
}

// ============================================================
// Build Message (follow-up) HTML
// ============================================================
function buildMessageHTML(parsed) {
  const message     = parsed.message || "";
  const resources   = parsed.resources || [];
  const codeExample = parsed.code_example || null;
  const suggestions = parsed.follow_up_suggestions || [];

  let html = `<div class="msg-text">${renderMarkdown(message)}</div>`;

  // Resources section
  if (resources.length) {
    const links = resources.map(r => {
      const typeClass = `type-${(r.type || "article").toLowerCase()}`;
      const desc = r.description ? `<span class="resource-desc">${escHtml(r.description)}</span>` : "";
      return `
        <a class="resource-link resource-link-rich" href="${escHtml(r.url || "#")}" target="_blank" rel="noopener noreferrer">
          <div class="resource-link-top">
            <span class="resource-type-badge ${typeClass}">${escHtml(r.type || "article")}</span>
            <span class="resource-topic">${escHtml(r.topic || "")}</span>
            <svg style="margin-left:auto;width:12px;height:12px;opacity:.4;flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
              <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
            </svg>
          </div>
          ${desc}
        </a>`;
    }).join("");
    html += `
      <div class="response-section" style="margin-top:14px">
        <div class="response-section-title">Resources</div>
        <div class="resources-list">${links}</div>
        <p class="resource-disclaimer">⚠ URLs are AI-generated — please verify before visiting.</p>
      </div>`;
  }

  // Code example section
  if (codeExample && codeExample.code) {
    const lang = escHtml(codeExample.language || "python");
    const exp  = codeExample.explanation
      ? `<div class="code-explanation">${escHtml(codeExample.explanation)}</div>`
      : "";
    html += `
      <div class="response-section" style="margin-top:14px">
        <div class="response-section-title">Code Example</div>
        ${exp}
        <div class="code-block-wrapper">
          <div class="code-block-header">
            <span>${lang}</span>
            <button class="copy-btn" data-copy="${escAttr(codeExample.code)}">Copy</button>
          </div>
          <pre><code class="language-${lang}">${escHtml(codeExample.code)}</code></pre>
        </div>
      </div>`;
  }

  // Follow-up suggestion chips
  if (suggestions.length) {
    const chips = suggestions
      .map(s => `<button class="followup-chip" data-prompt="${escAttr(s)}">${escHtml(s)}</button>`)
      .join("");
    html += `<div class="followup-suggestions">${chips}</div>`;
  }

  return html;
}

function initFollowUpChips(bubble) {
  bubble.querySelectorAll(".followup-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      messageInput.value = chip.dataset.prompt;
      autoResize();
      messageInput.focus();
    });
  });
}

// ============================================================
// Markdown renderer (safe — escapes HTML first)
// ============================================================
function renderMarkdown(text) {
  if (!text) return "";
  const lines = String(text).split("\n");
  const out   = [];
  let inUl = false, inOl = false;

  const closeList = () => {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  };

  for (const line of lines) {
    const olMatch = line.match(/^(\d+)\.\s+(.*)/);
    const ulMatch = line.match(/^[-*]\s+(.*)/);

    if (ulMatch) {
      if (inOl) { out.push("</ol>"); inOl = false; }
      if (!inUl) { out.push('<ul class="md-list">'); inUl = true; }
      out.push(`<li>${inlineMarkdown(ulMatch[1])}</li>`);
    } else if (olMatch) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (!inOl) { out.push('<ol class="md-list">'); inOl = true; }
      out.push(`<li>${inlineMarkdown(olMatch[2])}</li>`);
    } else if (line.trim() === "") {
      closeList();
      out.push("<br>");
    } else {
      closeList();
      out.push(`<p class="md-p">${inlineMarkdown(line)}</p>`);
    }
  }
  closeList();
  return out.join("");
}

function inlineMarkdown(text) {
  text = escHtml(text);
  // Bold
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  // Italic (single * not followed/preceded by *)
  text = text.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>");
  // Inline code
  text = text.replace(/`([^`]+)`/g, '<code class="md-code">$1</code>');
  // Links [label](url)
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="md-link">$1</a>'
  );
  return text;
}

// ============================================================
// Build Analysis HTML
// ============================================================
function buildAnalysisHTML(parsed) {
  const a   = parsed.analysis       || {};
  const viz = parsed.visualization  || {};
  const imp = parsed.improvements   || [];
  const res = parsed.resources      || [];
  const ic  = parsed.improved_code  || {};

  const patterns = (a.detected_patterns || [])
    .map(p => `<span class="pattern-tag">${escHtml(p)}</span>`).join("");

  const improvements = imp.map(i => `
    <div class="improvement-card">
      <h4>${escHtml(i.title || "")}</h4>
      <p>${escHtml(i.description || "")}</p>
      <div class="improvement-complexities">
        <span class="imp-badge imp-time">Time: ${escHtml(i.expected_time_complexity || "")}</span>
        <span class="imp-badge imp-space">Space: ${escHtml(i.expected_space_complexity || "")}</span>
      </div>
    </div>`).join("");

  const resources = res.map(r => {
    const typeClass = `type-${(r.type || "article").toLowerCase()}`;
    return `
      <a class="resource-link" href="${escHtml(r.url || "#")}" target="_blank" rel="noopener noreferrer">
        <span class="resource-type-badge ${typeClass}">${escHtml(r.type || "article")}</span>
        ${escHtml(r.topic || "")}
        <svg style="margin-left:auto;width:12px;height:12px;opacity:.4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
      </a>`;
  }).join("");

  return `
    <!-- Badges -->
    <div class="complexity-badges">
      <span class="badge badge-time">⏱ Time: ${escHtml(a.time_complexity || "?")}</span>
      <span class="badge badge-space">💾 Space: ${escHtml(a.space_complexity || "?")}</span>
      ${a.algorithm_type ? `<span class="badge badge-algo">🧩 ${escHtml(a.algorithm_type)}</span>` : ""}
    </div>

    <!-- Reason -->
    ${a.complexity_reason ? `<div class="complexity-reason">${escHtml(a.complexity_reason)}</div>` : ""}

    <!-- Patterns -->
    ${patterns ? `<div class="patterns-row">${patterns}</div>` : ""}

    <!-- Chart -->
    ${viz.input_growth ? `
    <div class="response-section">
      <div class="response-section-title">Growth Visualization</div>
      <div class="chart-container">
        <canvas id="chart-${Date.now()}"
          data-growth="${escHtml(viz.input_growth || "")}"
          data-complexity="${escHtml(a.time_complexity || "")}">
        </canvas>
      </div>
      <p style="font-size:11px;color:var(--text-muted);margin-top:4px">
        Dominant operation: ${escHtml(viz.dominant_operation || "")} &nbsp;·&nbsp;
        Loop depth: ${viz.loop_depth ?? "?"} &nbsp;·&nbsp;
        Steps formula: ${escHtml(viz.estimated_steps_formula || "")}
      </p>
    </div>` : ""}

    <!-- Improvements -->
    ${improvements ? `
    <div class="response-section">
      <div class="response-section-title">Suggested Improvements</div>
      <div class="improvements-list">${improvements}</div>
    </div>` : ""}

    <!-- Resources -->
    ${resources ? `
    <div class="response-section">
      <div class="response-section-title">Learning Resources</div>
      <div class="resources-list">${resources}</div>
      <p class="resource-disclaimer">⚠ URLs are AI-generated — please verify before visiting.</p>
    </div>` : ""}

    <!-- Improved code -->
    ${ic.code ? `
    <div class="response-section">
      <div class="response-section-title">Improved Code</div>
      ${ic.explanation ? `<div class="code-explanation">${escHtml(ic.explanation)}</div>` : ""}
      <div class="code-block-wrapper">
        <div class="code-block-header">
          <span>Optimized</span>
          <button class="copy-btn" data-copy="${escAttr(ic.code)}">Copy</button>
        </div>
        <pre><code class="language-python">${escHtml(ic.code)}</code></pre>
      </div>
    </div>` : ""}
  `;
}

// ============================================================
// Build Optimize HTML
// ============================================================
function buildOptimizeHTML(parsed) {
  const opt  = parsed.optimized  || {};
  const comp = parsed.comparison || {};

  const changes = (opt.key_changes || [])
    .map(c => `<li>${escHtml(c)}</li>`).join("");

  return `
    <!-- Complexity comparison table -->
    <div class="response-section">
      <div class="response-section-title">Complexity Comparison</div>
      <table class="comparison-table">
        <thead>
          <tr><th></th><th>Time</th><th>Space</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Before</td>
            <td class="before">${escHtml(comp.original_time || "?")}</td>
            <td class="before">${escHtml(comp.original_space || "?")}</td>
          </tr>
          <tr>
            <td>After</td>
            <td class="after">${escHtml(comp.optimized_time || opt.time_complexity || "?")}</td>
            <td class="after">${escHtml(comp.optimized_space || opt.space_complexity || "?")}</td>
          </tr>
        </tbody>
      </table>
      ${comp.improvement_summary ? `<div class="complexity-reason">${escHtml(comp.improvement_summary)}</div>` : ""}
    </div>

    <!-- Key changes -->
    ${changes ? `
    <div class="response-section">
      <div class="response-section-title">Key Changes</div>
      <ul class="key-changes-list">${changes}</ul>
    </div>` : ""}

    <!-- Optimized code -->
    ${opt.code ? `
    <div class="response-section">
      <div class="response-section-title">Optimized Code</div>
      ${opt.explanation ? `<div class="code-explanation">${escHtml(opt.explanation)}</div>` : ""}
      <div class="code-block-wrapper">
        <div class="code-block-header">
          <span>Best Case: ${escHtml(opt.time_complexity || "")}</span>
          <button class="copy-btn" data-copy="${escAttr(opt.code)}">Copy</button>
        </div>
        <pre><code class="language-python">${escHtml(opt.code)}</code></pre>
      </div>
    </div>` : ""}
  `;
}

// ============================================================
// Chart.js — Big-O complexity growth chart
// ============================================================
function initChartInBubble(bubble, parsed) {
  const canvas = bubble.querySelector("canvas[data-growth]");
  if (!canvas) return;

  const growth     = canvas.dataset.growth || "quadratic";
  const complexity = canvas.dataset.complexity || "";

  const n = [1, 2, 4, 8, 16, 32, 64, 100];

  const growthFns = {
    constant:     n => 1,
    logarithmic:  n => Math.log2(n),
    linear:       n => n,
    linearithmic: n => n * Math.log2(n),
    quadratic:    n => n * n,
    cubic:        n => n * n * n,
    exponential:  n => Math.min(Math.pow(2, n), 1e6),
  };

  // Map detected growth to our keys
  const growthMap = {
    constant:    "constant",
    logarithmic: "logarithmic",
    linear:      "linear",
    linearithmic:"linearithmic",
    quadratic:   "quadratic",
    cubic:       "cubic",
    exponential: "exponential",
  };

  const detected = growthMap[growth] || "linear";

  const allCurves = [
    { key: "constant",     label: "O(1)",        color: "#4caf82", borderWidth: 1.5 },
    { key: "logarithmic",  label: "O(log n)",     color: "#6c8ef5", borderWidth: 1.5 },
    { key: "linear",       label: "O(n)",         color: "#8ba3ff", borderWidth: 1.5 },
    { key: "linearithmic", label: "O(n log n)",   color: "#f0c060", borderWidth: 1.5 },
    { key: "quadratic",    label: "O(n²)",        color: "#e05c6a", borderWidth: 1.5 },
    { key: "exponential",  label: "O(2ⁿ)",        color: "#c94ab5", borderWidth: 1.5 },
  ];

  const datasets = allCurves.map(curve => {
    const isDetected = curve.key === detected;
    return {
      label: isDetected ? `${curve.label} ← your code` : curve.label,
      data: n.map(x => growthFns[curve.key](x)),
      borderColor: curve.color,
      borderWidth: isDetected ? 3 : 1.5,
      borderDash: isDetected ? [] : [4, 3],
      pointRadius: isDetected ? 3 : 0,
      tension: 0.3,
      fill: false,
    };
  });

  const isDark = document.documentElement.getAttribute("data-theme") !== "light";
  const gridColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
  const textColor = isDark ? "#8892b0" : "#4a5578";

  new Chart(canvas, {
    type: "line",
    data: { labels: n.map(x => `n=${x}`), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      plugins: {
        legend: {
          position: "right",
          labels: { color: textColor, font: { size: 10 }, boxWidth: 12, padding: 10 },
        },
      },
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: textColor, font: { size: 10 } },
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: textColor, font: { size: 10 } },
          beginAtZero: true,
          max: Math.min(
            Math.max(...datasets.map(d => Math.max(...d.data))) * 1.1,
            10000
          ),
        },
      },
    },
  });
}

// ============================================================
// Syntax highlighting & copy buttons
// ============================================================
function initCodeHighlighting(bubble) {
  bubble.querySelectorAll("pre code").forEach(block => {
    hljs.highlightElement(block);
  });
}

function initCopyButtons(bubble) {
  bubble.querySelectorAll(".copy-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.copy;
      navigator.clipboard.writeText(code).then(() => {
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = "Copy"), 2000);
      });
    });
  });
}

// ============================================================
// File attachment
// ============================================================
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  fileInput.value = "";

  const isImage = file.type.startsWith("image/");

  if (isImage) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      state.attachment = { name: file.name, type: "image", content: ev.target.result };
      renderAttachmentPreview(file.name, "image");
    };
    reader.readAsDataURL(file);
  } else {
    // Treat as text
    const reader = new FileReader();
    reader.onload = (ev) => {
      state.attachment = { name: file.name, type: "text", content: ev.target.result };
      renderAttachmentPreview(file.name, "text");
    };
    reader.readAsText(file);
  }
}

function renderAttachmentPreview(name, type) {
  const icon = type === "image"
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  attachmentPreview.innerHTML = `
    <div class="attachment-tag">
      ${icon}
      ${escHtml(name)}
      <button class="remove-attach" title="Remove">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>`;
  attachmentPreview.querySelector(".remove-attach").addEventListener("click", clearAttachment);
}

function clearAttachment() {
  state.attachment = null;
  attachmentPreview.innerHTML = "";
}

// ============================================================
// Search
// ============================================================
async function handleSearch() {
  const q = searchInput.value.trim();
  if (!q) { searchResults.innerHTML = ""; return; }
  try {
    const results = await api(`/api/search?q=${encodeURIComponent(q)}`);
    renderSearchResults(results, q);
  } catch (e) { console.error(e); }
}

function renderSearchResults(results, query) {
  if (!results.length) {
    searchResults.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:8px 10px">No results found.</div>`;
    return;
  }
  searchResults.innerHTML = results.map(r => {
    const snippet = highlight(r.content.slice(0, 80), query);
    return `
      <div class="search-result-item" data-chat-id="${r.chat_id}">
        <div class="result-chat">${escHtml(r.chat_title || "Chat")}</div>
        <div class="result-snippet">${snippet}…</div>
      </div>`;
  }).join("");
  searchResults.querySelectorAll(".search-result-item").forEach(el => {
    el.addEventListener("click", () => {
      openChat(+el.dataset.chatId);
      toggleSearchPanel();
    });
  });
}

function highlight(text, query) {
  const escaped = escHtml(text);
  const re = new RegExp(`(${escRegex(query)})`, "gi");
  return escaped.replace(re, `<mark style="background:var(--accent-glow);color:var(--accent)">$1</mark>`);
}

// ============================================================
// Utilities
// ============================================================
function showEmptyState(show) {
  emptyState.classList.toggle("hidden", !show);
  messagesEl.style.display = show ? "none" : "flex";
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function autoResize() {
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 180) + "px";
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escAttr(str) {
  return String(str).replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function escRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function debounce(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

async function api(url, options = {}) {
  const opts = {
    method:  options.method || "GET",
    headers: { "Content-Type": "application/json" },
  };
  if (options.body !== undefined) opts.body = JSON.stringify(options.body);
  const res  = await fetch(url, opts);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
}