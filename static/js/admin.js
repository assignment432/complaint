// admin.js — Admin screen: manage complaints + stats

import { showToast, setLoading, showScreen, switchTab, apiFetch, formatDate, statusColor, statusLabel, escHtml } from "./utils.js";

const ADMIN_TOKEN = "admin_authenticated";

// ─────────────────────────────────────────────
// ENTER ADMIN SCREEN
// ─────────────────────────────────────────────
export function enterAdminScreen() {
  showScreen("admin");
  populateFieldFilter();
  loadAdminComplaints();
}

// ─────────────────────────────────────────────
// POPULATE CATEGORY FILTER DROPDOWN
// ─────────────────────────────────────────────
async function populateFieldFilter() {
  try {
    const { data } = await apiFetch("/api/fields");
    if (!data.fields) return;

    const sel = document.getElementById("filter-field");
    sel.innerHTML = '<option value="">All Categories</option>';
    data.fields.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

// ─────────────────────────────────────────────
// LOAD ALL COMPLAINTS (with optional filters)
// ─────────────────────────────────────────────
export async function loadAdminComplaints() {
  const list = document.getElementById("admin-complaints-list");
  list.innerHTML = '<div class="empty-state"><div class="spinner" style="margin:0 auto 16px;"></div>Loading…</div>';

  const status = document.getElementById("filter-status")?.value || "";
  const field  = document.getElementById("filter-field")?.value  || "";
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (field)  params.set("field",  field);

  try {
    const { ok, data } = await apiFetch(`/api/admin/complaints?${params}`, {
      headers: { "X-Admin-Token": ADMIN_TOKEN },
    });
    if (!ok) throw new Error(data.message);
    renderAdminComplaints(data.complaints || []);
  } catch (e) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>Error</h3><p>${e.message}</p></div>`;
  }
}

// ─────────────────────────────────────────────
// RENDER COMPLAINT CARDS (admin view)
// ─────────────────────────────────────────────
function renderAdminComplaints(complaints) {
  const list = document.getElementById("admin-complaints-list");

  if (!complaints.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <h3>No complaints found</h3>
        <p>No complaints match your current filters.</p>
      </div>`;
    return;
  }

  list.innerHTML = complaints
    .map(
      (c) => `
    <div class="complaint-card" id="card-${c.id}" style="--status-color:${statusColor(c.status)}">

      <div class="cc-header">
        <div class="cc-meta">
          <div class="cc-id">${c.id} · ${formatDate(c.submittedAt)}</div>
          <div class="cc-subject">${escHtml(c.subject)}</div>
          <div class="cc-user">👤 ${escHtml(c.userName || "Unknown")} · ${escHtml(c.userEmail || "")}</div>
        </div>
        <span class="status-pill status-${c.status}">${statusLabel(c.status)}</span>
      </div>

      <span class="field-tag">📂 ${escHtml(c.field)}</span>
      <div class="cc-message">${escHtml(c.message)}</div>

      ${
        c.adminReply
          ? `<div class="cc-reply-box">
               <div class="cc-reply-label">Your Reply · ${formatDate(c.repliedAt)}</div>
               ${escHtml(c.adminReply)}
             </div>`
          : ""
      }

      <!-- Inline reply form (hidden by default) -->
      <div class="reply-form" id="reply-form-${c.id}">
        <textarea
          class="reply-textarea"
          id="reply-text-${c.id}"
          placeholder="Type your reply to the student…"
        >${escHtml(c.adminReply || "")}</textarea>
        <div style="display:flex;gap:8px;">
          <button class="btn-sm btn-reply"   onclick="sendReply('${c.id}')">Send Reply</button>
          <button class="btn-sm btn-dismiss" onclick="toggleReplyForm('${c.id}')">Cancel</button>
        </div>
      </div>

      <!-- Action buttons -->
      <div class="cc-actions">
        <button class="btn-sm btn-reply" onclick="toggleReplyForm('${c.id}')">💬 Reply</button>
        ${c.status !== "in_progress" ? `<button class="btn-sm btn-progress" onclick="updateStatus('${c.id}','in_progress')">🔄 In Progress</button>` : ""}
        ${c.status !== "resolved"    ? `<button class="btn-sm btn-resolve"  onclick="updateStatus('${c.id}','resolved')">✅ Resolve</button>` : ""}
        ${c.status !== "dismissed"   ? `<button class="btn-sm btn-dismiss"  onclick="updateStatus('${c.id}','dismissed')">❌ Dismiss</button>` : ""}
        <span class="cc-date">Updated ${formatDate(c.updatedAt)}</span>
      </div>

    </div>`
    )
    .join("");
}

// ─────────────────────────────────────────────
// TOGGLE REPLY TEXTAREA
// ─────────────────────────────────────────────
export function toggleReplyForm(id) {
  document.getElementById("reply-form-" + id).classList.toggle("open");
}

// ─────────────────────────────────────────────
// SEND REPLY
// ─────────────────────────────────────────────
export async function sendReply(id) {
  const reply = document.getElementById("reply-text-" + id).value.trim();
  if (!reply) { showToast("Enter a reply before sending", "error"); return; }
  await patchComplaint(id, { adminReply: reply });
}

// ─────────────────────────────────────────────
// UPDATE STATUS
// ─────────────────────────────────────────────
export async function updateStatus(id, status) {
  await patchComplaint(id, { status });
}

// ─────────────────────────────────────────────
// PATCH COMPLAINT (shared helper)
// ─────────────────────────────────────────────
async function patchComplaint(id, payload) {
  setLoading(true);
  try {
    const { ok, data } = await apiFetch(`/api/admin/complaints/${id}`, {
      method:  "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Token": ADMIN_TOKEN,
      },
      body: JSON.stringify(payload),
    });
    if (!ok) throw new Error(data.message);
    showToast("Complaint updated!", "success");
    loadAdminComplaints();
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setLoading(false);
  }
}

// ─────────────────────────────────────────────
// STATS
// ─────────────────────────────────────────────
export async function loadAdminStats() {
  const el = document.getElementById("stats-content");
  el.innerHTML = '<div class="empty-state"><div class="spinner" style="margin:0 auto 16px;"></div>Loading…</div>';

  try {
    const { ok, data } = await apiFetch("/api/admin/stats", {
      headers: { "X-Admin-Token": ADMIN_TOKEN },
    });
    if (!ok) throw new Error(data.message);
    renderStats(data.stats);
  } catch (e) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>${e.message}</h3></div>`;
  }
}

function renderStats(s) {
  const el = document.getElementById("stats-content");
  const byField = Object.entries(s.by_field || {}).sort((a, b) => b[1] - a[1]);

  el.innerHTML = `
    <div class="stats-grid fade-in">
      <div class="stat-card" style="--accent-color:#a78bfa">
        <div class="stat-num">${s.total}</div>
        <div class="stat-label">Total Complaints</div>
      </div>
      <div class="stat-card" style="--accent-color:#fbbf24">
        <div class="stat-num">${s.pending}</div>
        <div class="stat-label">Pending</div>
      </div>
      <div class="stat-card" style="--accent-color:#60a5fa">
        <div class="stat-num">${s.in_progress}</div>
        <div class="stat-label">In Progress</div>
      </div>
      <div class="stat-card" style="--accent-color:#4ade80">
        <div class="stat-num">${s.resolved}</div>
        <div class="stat-label">Resolved</div>
      </div>
      <div class="stat-card" style="--accent-color:#f87171">
        <div class="stat-num">${s.dismissed}</div>
        <div class="stat-label">Dismissed</div>
      </div>
    </div>

    <div class="page-title" style="font-size:20px;margin-bottom:16px;">By Category</div>
    <div class="complaints-list fade-in">
      ${
        byField.length
          ? byField
              .map(
                ([f, n]) => `
          <div class="complaint-card" style="--status-color:var(--accent);padding:16px 24px;">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="field-tag" style="margin:0">📂 ${escHtml(f)}</span>
              <span style="font-family:var(--font-head);font-size:24px;font-weight:800">${n}</span>
            </div>
            <div style="margin-top:10px;background:var(--surface2);border-radius:4px;height:6px;overflow:hidden">
              <div style="background:var(--accent);height:100%;width:${Math.round((n / s.total) * 100)}%;border-radius:4px;transition:.5s"></div>
            </div>
          </div>`
              )
              .join("")
          : '<div class="empty-state"><div class="empty-icon">📊</div><h3>No data yet</h3></div>'
      }
    </div>`;
}

// ─────────────────────────────────────────────
// EXPOSE TO HTML onclick attributes
// ─────────────────────────────────────────────
window.loadAdminComplaints = loadAdminComplaints;
window.loadAdminStats      = loadAdminStats;
window.toggleReplyForm     = toggleReplyForm;
window.sendReply           = sendReply;
window.updateStatus        = updateStatus;
window.switchTab           = switchTab;
