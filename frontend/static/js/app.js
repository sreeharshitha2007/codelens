const API_BASE = window.location.origin;

// ===== STATE =====
let currentUserId = "";
let currentUsername = "";
let isAnalyzing = false;

// ===== DOM REFS =====
const codeInput = document.getElementById("codeInput");
const langSelect = document.getElementById("langSelect");
const analyzeBtn = document.getElementById("analyzeBtn");
const clearBtn = document.getElementById("clearBtn");
const lineNumbers = document.getElementById("lineNumbers");
const lineCount = document.getElementById("lineCount");
const charCount = document.getElementById("charCount");
const placeholder = document.getElementById("placeholder");
const outputContent = document.getElementById("outputContent");
const explanationBody = document.getElementById("explanationBody");
const errorsBody = document.getElementById("errorsBody");
const correctedBody = document.getElementById("correctedBody");
const errorCount = document.getElementById("errorCount");
const historyToggle = document.getElementById("historyToggle");
const historySidebar = document.getElementById("historySidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const closeSidebar = document.getElementById("closeSidebar");
const historyList = document.getElementById("historyList");
const clearAllHistory = document.getElementById("clearAllHistory");
const userDisplay = document.getElementById("userDisplay");
const userModal = document.getElementById("userModal");
const usernameInput = document.getElementById("usernameInput");
const startBtn = document.getElementById("startBtn");

// ===== INIT =====
window.addEventListener("DOMContentLoaded", () => {
  const saved = localStorage.getItem("codelens_user");
  if (saved) {
    const u = JSON.parse(saved);
    currentUserId = u.id;
    currentUsername = u.name;
    userDisplay.textContent = currentUsername;
    if (userModal) userModal.style.display = "none";
  } else {
    // Not logged in — redirect to login page
    window.location.href = "/login.html";
    return;
  }
  updateLineNumbers();
});

// ===== LOGOUT =====
function handleLogout() {
  localStorage.removeItem("codelens_user");
  window.location.href = "/login.html";
}

// ===== USER MODAL =====
startBtn.addEventListener("click", () => {
  const name = usernameInput.value.trim() || "Guest";
  currentUsername = name;
  currentUserId = "user_" + Math.random().toString(36).substr(2, 9) + "_" + Date.now();
  localStorage.setItem("codelens_user", JSON.stringify({ id: currentUserId, name: currentUsername }));
  userDisplay.textContent = currentUsername;
  userModal.style.display = "none";
  showToast(`Welcome, ${currentUsername}! 🚀`, "success");
});

usernameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") startBtn.click();
});

// ===== LINE NUMBERS =====
function updateLineNumbers() {
  const lines = codeInput.value.split("\n");
  lineNumbers.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
  lineCount.textContent = lines.length;
  charCount.textContent = codeInput.value.length;
}

codeInput.addEventListener("input", updateLineNumbers);
codeInput.addEventListener("scroll", () => {
  lineNumbers.scrollTop = codeInput.scrollTop;
});
codeInput.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    const start = codeInput.selectionStart;
    const end = codeInput.selectionEnd;
    codeInput.value = codeInput.value.substring(0, start) + "  " + codeInput.value.substring(end);
    codeInput.selectionStart = codeInput.selectionEnd = start + 2;
    updateLineNumbers();
  }
});

// ===== CLEAR =====
clearBtn.addEventListener("click", () => {
  codeInput.value = "";
  updateLineNumbers();
  showPlaceholder();
});

// ===== TABS =====
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("tab-" + tab).classList.add("active");
  });
});

// ===== ANALYZE =====
analyzeBtn.addEventListener("click", analyzeCode);

async function analyzeCode() {
  const code = codeInput.value.trim();
  const language = langSelect.value;

  if (!code) { showToast("Please enter some code first!", "error"); return; }
  if (!language) { showToast("Please select a language!", "error"); return; }
  if (isAnalyzing) return;

  isAnalyzing = true;
  setLoadingState(true);

  try {
    const res = await fetch(`${API_BASE}/api/explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, language, user_id: currentUserId })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.detail || "Failed to analyze code");
    }

    renderOutput(data);
    showToast("Code analyzed successfully!", "success");
  } catch (err) {
    showToast(err.message || "Something went wrong", "error");
    showPlaceholder();
  } finally {
    isAnalyzing = false;
    setLoadingState(false);
  }
}

function setLoadingState(loading) {
  const btnText = analyzeBtn.querySelector(".btn-text");
  const btnIconRight = analyzeBtn.querySelector(".btn-icon-right");
  const btnLoader = analyzeBtn.querySelector(".btn-loader");

  if (loading) {
    btnText.textContent = "Analyzing...";
    if (btnIconRight) btnIconRight.style.display = "none";
    if (btnLoader) btnLoader.style.display = "inline-flex";
    analyzeBtn.disabled = true;

    // Show loading in output
    placeholder.style.display = "none";
    outputContent.style.display = "none";
    let loadingEl = document.getElementById("loadingOverlay");
    if (!loadingEl) {
      loadingEl = document.createElement("div");
      loadingEl.id = "loadingOverlay";
      loadingEl.className = "loading-overlay";
      loadingEl.innerHTML = `
        <div class="loading-spinner"></div>
        <p class="loading-text">Analyzing your code...</p>
        <p class="loading-sub">Claude AI is reading line by line</p>
      `;
      document.getElementById("outputPanel").appendChild(loadingEl);
    }
    loadingEl.classList.add("show");
  } else {
    btnText.textContent = "Analyze Code";
    if (btnIconRight) btnIconRight.style.display = "inline";
    if (btnLoader) btnLoader.style.display = "none";
    analyzeBtn.disabled = false;
    const loadingEl = document.getElementById("loadingOverlay");
    if (loadingEl) loadingEl.classList.remove("show");
  }
}

function showPlaceholder() {
  placeholder.style.display = "flex";
  outputContent.style.display = "none";
}

function renderOutput(data) {
  placeholder.style.display = "none";
  outputContent.style.display = "block";

  // Explanation
  explanationBody.innerHTML = data.explanation || "<p>No explanation available.</p>";

  // Errors
  const errors = data.errors || [];
  errorCount.textContent = errors.length > 0 ? errors.length : "";

  if (errors.length === 0) {
    errorsBody.innerHTML = `
      <div class="no-errors">
        <div class="check">✅</div>
        <p>No errors found! Your code looks clean.</p>
      </div>
    `;
  } else {
    errorsBody.innerHTML = errors.map(err => `
      <div class="error-card">
        <div class="error-header">
          <span class="error-line">Line ${err.line}</span>
          <span class="error-type">${err.type || "Error"}</span>
        </div>
        <div class="error-desc">${err.description}</div>
        <div class="error-fix">${err.fix}</div>
      </div>
    `).join("");
  }

  // Corrected Code
  if (data.corrected_code) {
    correctedBody.innerHTML = `
      <div class="corrected-wrap">
        <div class="corrected-header">
          <span class="corrected-label">✅ Corrected Version</span>
          <button class="copy-btn" onclick="copyCode(this, \`${escapeBacktick(data.corrected_code)}\`)">Copy</button>
        </div>
        <pre class="corrected-code">${escapeHtml(data.corrected_code)}</pre>
      </div>
    `;
  } else {
    correctedBody.innerHTML = `<div class="no-correction">🎉 No corrections needed — your code is error-free!</div>`;
  }

  // Switch to explanation tab
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
  document.querySelector('[data-tab="explanation"]').classList.add("active");
  document.getElementById("tab-explanation").classList.add("active");
}

// ===== HISTORY =====
historyToggle.addEventListener("click", () => {
  openHistory();
});

closeSidebar.addEventListener("click", closeHistory);
sidebarOverlay.addEventListener("click", closeHistory);

function openHistory() {
  historySidebar.classList.add("open");
  sidebarOverlay.classList.add("show");
  loadHistory();
}

function closeHistory() {
  historySidebar.classList.remove("open");
  sidebarOverlay.classList.remove("show");
}

async function loadHistory() {
  historyList.innerHTML = `<div class="history-empty">Loading...</div>`;
  try {
    const res = await fetch(`${API_BASE}/api/history/${currentUserId}`);
    const data = await res.json();
    const items = data.history || [];

    if (items.length === 0) {
      historyList.innerHTML = `<div class="history-empty">No history yet. Analyze some code!</div>`;
      return;
    }

    historyList.innerHTML = items.map(item => `
      <div class="history-item" onclick="loadHistoryItem('${item.id}')">
        <div class="history-item-header">
          <span class="history-lang">${item.language}</span>
          <button class="history-del" onclick="deleteHistoryItem(event, '${item.id}')">✕</button>
        </div>
        <div class="history-summary">${item.summary || item.code_preview}
          ${item.has_errors ? '<span class="history-error-tag">Errors</span>' : ''}
        </div>
        <div class="history-time">${formatDate(item.created_at)}</div>
      </div>
    `).join("");
  } catch {
    historyList.innerHTML = `<div class="history-empty">Failed to load history</div>`;
  }
}

async function loadHistoryItem(id) {
  try {
    const res = await fetch(`${API_BASE}/api/history/${currentUserId}/${id}`);
    const data = await res.json();

    codeInput.value = data.code || "";
    langSelect.value = data.language || "";
    updateLineNumbers();
    renderOutput(data);
    closeHistory();
    showToast("History loaded!", "success");
  } catch {
    showToast("Failed to load history item", "error");
  }
}

async function deleteHistoryItem(e, id) {
  e.stopPropagation();
  try {
    await fetch(`${API_BASE}/api/history`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: currentUserId, history_id: id })
    });
    showToast("Deleted!", "success");
    loadHistory();
  } catch {
    showToast("Failed to delete", "error");
  }
}

clearAllHistory.addEventListener("click", async () => {
  if (!confirm("Delete all history? This cannot be undone.")) return;
  try {
    await fetch(`${API_BASE}/api/history`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: currentUserId })
    });
    showToast("All history cleared!", "success");
    loadHistory();
  } catch {
    showToast("Failed to clear history", "error");
  }
});

// ===== HELPERS =====
function copyCode(btn, code) {
  navigator.clipboard.writeText(code).then(() => {
    btn.textContent = "Copied!";
    setTimeout(() => btn.textContent = "Copy", 2000);
    showToast("Code copied!", "success");
  });
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeBacktick(str) {
  return str.replace(/`/g, "\\`").replace(/\$/g, "\\$");
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

let toastTimer;
function showToast(msg, type = "") {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.className = "toast show " + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

// ===== LANG CHIP CLICK =====
document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    langSelect.value = chip.dataset.lang;
    showToast(`${chip.textContent} selected`, "success");
  });
});
