// auth.js — Login / logout logic for user (Google) and admin (password)

import { showToast, setLoading, showScreen, closeModal, openModal, apiFetch } from "./utils.js";
import { enterUserScreen }  from "./user.js";
import { enterAdminScreen } from "./admin.js";

// Shared app state — other modules read these
export const state = {
  currentUser: null,   // Firebase user object
  currentRole: null,   // 'user' | 'admin'
};

// ─────────────────────────────────────────────
// GOOGLE SIGN-IN  (students / staff)
// ─────────────────────────────────────────────
export async function googleSignIn() {
  if (!window.__firebaseReady) {
    showToast("Firebase not ready, please wait…", "error");
    return;
  }
  setLoading(true);
  try {
    const result = await window.__signInWithPopup(window.__auth, window.__provider);
    const fbUser = result.user;

    // Upsert user profile on backend
    const { ok, data } = await apiFetch("/api/user/login", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uid:   fbUser.uid,
        email: fbUser.email,
        name:  fbUser.displayName || fbUser.email,
        photo: fbUser.photoURL   || "",
      }),
    });
    if (!ok) throw new Error(data.message || "Login failed");

    state.currentUser = fbUser;
    state.currentRole = "user";

    closeModal("user-login");
    enterUserScreen(fbUser);
    showToast(`Welcome, ${fbUser.displayName || fbUser.email}!`, "success");
  } catch (e) {
    showToast(e.message || "Google sign-in failed", "error");
  } finally {
    setLoading(false);
  }
}

// ─────────────────────────────────────────────
// ADMIN PASSWORD LOGIN
// ─────────────────────────────────────────────
export async function adminLogin() {
  const pw = document.getElementById("admin-password").value.trim();
  if (!pw) { showToast("Enter your password", "error"); return; }

  setLoading(true);
  try {
    const { ok, data } = await apiFetch("/api/admin/login", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    if (!ok) throw new Error(data.message || "Invalid password");

    state.currentRole = "admin";
    document.getElementById("admin-password").value = "";
    closeModal("admin-login");
    enterAdminScreen();
    showToast("Welcome, Admin!", "success");
  } catch (e) {
    showToast(e.message || "Login failed", "error");
  } finally {
    setLoading(false);
  }
}

// ─────────────────────────────────────────────
// LOGOUT
// ─────────────────────────────────────────────
export async function logout() {
  if (state.currentRole === "user" && window.__auth) {
    try { await window.__signOut(window.__auth); } catch (_) {}
  }
  state.currentUser = null;
  state.currentRole = null;
  showScreen("landing");
  showToast("Logged out", "info");
}

// ─────────────────────────────────────────────
// EXPOSE TO HTML onclick attributes
// ─────────────────────────────────────────────
window.googleSignIn = googleSignIn;
window.adminLogin   = adminLogin;
window.logout       = logout;
window.openModal    = openModal;
window.closeModal   = closeModal;
