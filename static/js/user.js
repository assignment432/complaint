// user.js — User screen: submit complaints + view my complaints

import { showToast, setLoading, showScreen, switchTab, apiFetch, formatDate, statusColor, statusLabel, escHtml } from "./utils.js";
import { state } from "./auth.js";

// ─────────────────────────────────────────────
// ENTER USER SCREEN
// ─────────────────────────────────────────────
export function enterUserScreen(fbUser) {
  document.getElementById("user-avatar").src = fbUser.photoURL || "";
  document.getElementById("user-name").textContent = fbUser.displayName || fbUser.email;
  showScreen("user");
  loadFields();
}

// ─────────────────────────────────────────────
// LOAD COMPLAINT FIELDS INTO DROPDOWN
// ─────────────────────────────────────────────
async function loadFields() {
  try {
    const { data } = await apiFetch("/api/fields");
    if (!data.fields) return;

    const sel = document.getElementById("complaint-field");
    // Clear previous options except placeholder
    sel.innerHTML = '<option value="">Select a category…</option>';
    data.fields.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

// ─────────────────────────────────────────────
// SUBMIT A NEW COMPLAINT
// ─────────────────────────────────────────────
export async function submitComplaint() {
  const field   = document.getElementById("complaint-field").value;
  const subject = document.getElementById("complaint-subject").value.trim();
  const message = document.getElementById("complaint-message").value.trim();

  if (!field)            { showToast("Please select a category", "error"); return; }
  if (!subject)          { showToast("Please enter a subject", "error");   return; }
  if (message.length < 10) { showToast("Complaint must be at least 10 characters", "error"); return; }

  setLoading(true);
  try {
    const fbUser = state.currentUser;
    const { ok, data } = await apiFetch("/api/complaints", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uid:     fbUser.uid,
        email:   fbUser.email,
        name:    fbUser.displayName || fbUser.email,
        field,
        subject,
        message,
      }),
    });
    if (!ok) throw new Error(data.message || "Submission failed");

    showToast(`Complaint submitted! ID: ${data.complaintId}`, "success");

    // Reset form
    document.getElementById("complaint-field").value   = "";
    document.getElementById("complaint-subject").value = "";
    document.getElementById("complaint-message").value = "";
    document.getElementById("msg-count").textContent   = "0";
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setLoading(false);
  }
}

// ─────────────────────────────────────────────
// LOAD + RENDER MY COMPLAINTS
// ─────────────────────────────────────────────
export async function loadMyComplaints() {
  const list = document.getElementById("my-complaints-list");
  list.innerHTML = '<div class="empty-state"><div class="spinner" style="margin:0 auto 16px;"></div>Loading…</div>';

  try {
    const { ok, data } = await apiFetch("/api/complaints/mine", {
      headers: { "X-User-Id": state.currentUser.uid },
    });
    if (!ok) throw new Error(data.message);
    renderMyComplaints(data.complaints || []);
  } catch (e) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>Error</h3><p>${e.message}</p></div>`;
  }
}

function renderMyComplaints(complaints) {
  const list = document.getElementById("my-complaints-list");

  if (!complaints.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <h3>No complaints yet</h3>
        <p>Use the "New Complaint" tab to raise your first complaint.</p>
      </div>`;
    return;
  }

  list.innerHTML = complaints
    .map(
      (c) => `
    <div class="complaint-card" style="--status-color:${statusColor(c.status)}">
      <div class="cc-header">
        <div class="cc-meta">
          <div class="cc-id">${c.id} · ${formatDate(c.submittedAt)}</div>
          <div class="cc-subject">${escHtml(c.subject)}</div>
        </div>
        <span class="status-pill status-${c.status}">${statusLabel(c.status)}</span>
      </div>
      <span class="field-tag">📂 ${escHtml(c.field)}</span>
      <div class="cc-message">${escHtml(c.message)}</div>
      ${
        c.adminReply
          ? `<div class="cc-reply-box">
               <div class="cc-reply-label">🛡️ Admin Response · ${formatDate(c.repliedAt)}</div>
               ${escHtml(c.adminReply)}
             </div>`
          : ""
      }
    </div>`
    )
    .join("");
}

// ─────────────────────────────────────────────
// EXPOSE TO HTML onclick attributes
// ─────────────────────────────────────────────
window.submitComplaint  = submitComplaint;
window.loadMyComplaints = loadMyComplaints;
window.switchTab        = switchTab;

// Character counter for message textarea
document.addEventListener("DOMContentLoaded", () => {
  const msgBox = document.getElementById("complaint-message");
  if (msgBox) {
    msgBox.addEventListener("input", function () {
      document.getElementById("msg-count").textContent = this.value.length;
    });
  }
});
