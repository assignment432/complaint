// app.js — Entry point: wires up modal overlay clicks + firebase auth persistence

import "./firebase.js";
import "./auth.js";
import "./user.js";
import "./admin.js";

// Close any modal when clicking the dark overlay behind it
document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });
});
