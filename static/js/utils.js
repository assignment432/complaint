// utils.js — Shared utility functions

/**
 * Show a toast notification.
 * @param {string} msg
 * @param {'info'|'success'|'error'} type
 */
export function showToast(msg, type = "info") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  const icons = { success: "✅", error: "❌", info: "ℹ️" };
  toast.innerHTML = `<span>${icons[type] || "ℹ️"}</span> ${msg}`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/** Toggle the full-screen loading spinner */
export function setLoading(show) {
  document.getElementById("loading-overlay").classList.toggle("show", show);
}

/** Show a named screen, hide all others */
export function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById("screen-" + name).classList.add("active");
}

/** Open a modal overlay by logical name (e.g. "user-login") */
export function openModal(name) {
  document.getElementById("modal-" + name).classList.add("open");
}

/** Close a modal overlay by logical name */
export function closeModal(name) {
  document.getElementById("modal-" + name).classList.remove("open");
}

/**
 * Switch visible tab within a screen.
 * @param {string} tabId  — the part after "tab-" in the element id
 * @param {HTMLElement} btn — the clicked tab button
 */
export function switchTab(tabId, btn) {
  const screen = btn.closest(".screen");
  screen.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  screen.querySelectorAll(".tab-content").forEach((t) => t.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("tab-" + tabId).classList.add("active");
}

/**
 * Fetch wrapper that always returns { ok, status, data }.
 * Assumes JSON responses.
 */
export async function apiFetch(path, options = {}) {
  const res  = await fetch(path, options);
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

/** Format an ISO date string into a human-readable local date/time */
export function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/** Map a complaint status key to its accent colour */
export function statusColor(s) {
  return (
    { pending: "#fbbf24", in_progress: "#60a5fa", resolved: "#4ade80", dismissed: "#f87171" }[s] ||
    "#717694"
  );
}

/** Map a status key to a display label */
export function statusLabel(s) {
  return (
    { pending: "Pending", in_progress: "In Progress", resolved: "Resolved", dismissed: "Dismissed" }[s] ||
    s
  );
}

/** Escape HTML to prevent XSS when inserting user content */
export function escHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
