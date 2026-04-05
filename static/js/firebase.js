// firebase.js — Firebase SDK initialisation + Google Auth
// Loaded as type="module" in index.html

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey:            "AIzaSyBDreswrzr_n-xO_WcJBcHkcgu18S8ILhQ",
  authDomain:        "complaint-484fb.firebaseapp.com",
  projectId:         "complaint-484fb",
  storageBucket:     "complaint-484fb.firebasestorage.app",
  messagingSenderId: "1002591195916",
  appId:             "1:1002591195916:web:a6c552357d1674c25caf29",
};

const firebaseApp = initializeApp(firebaseConfig);
const auth        = getAuth(firebaseApp);
const provider    = new GoogleAuthProvider();

// Expose to non-module scripts via window
window.__auth             = auth;
window.__provider         = provider;
window.__signInWithPopup  = signInWithPopup;
window.__signOut          = signOut;
window.__onAuthStateChanged = onAuthStateChanged;
window.__firebaseReady    = true;

document.dispatchEvent(new Event("firebase-ready"));
