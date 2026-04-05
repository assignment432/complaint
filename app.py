"""
College Complaint Management System — Flask Backend (Railway)
=============================================================
Firebase Project: complaint-484fb

REQUIRED Railway environment variables:
  FIREBASE_CREDS        = <paste serviceAccountKey.json content>
  ADMIN_PASSWORD        = <your chosen admin password (plain text, stored as bcrypt hash on first boot)>
  DEBUG                 = false
"""

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import firebase_admin
from firebase_admin import credentials, firestore
import bcrypt
import datetime, os, json

# ─────────────────────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────────────────────
DEBUG_MODE     = os.environ.get("DEBUG", "false").lower() == "true"
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "").strip()

# ─────────────────────────────────────────────────────────────
# FLASK SETUP
# ─────────────────────────────────────────────────────────────
app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app, origins="*")

# ─────────────────────────────────────────────────────────────
# SERVE FRONTEND
# ─────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")

@app.route("/<path:path>")
def static_files(path):
    full_path = os.path.join(app.static_folder, path)
    if os.path.exists(full_path):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, "index.html")

# ─────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────
def err(message, status=400, code=None):
    payload = {"success": False, "message": message}
    if code:
        payload["code"] = code
    return jsonify(payload), status

def ok(data: dict):
    return jsonify({"success": True, **data})

def now_iso():
    return datetime.datetime.utcnow().isoformat()

def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(12)).decode("utf-8")

def check_password(plain: str, hashed: str) -> bool:
    if not plain or not hashed:
        return False
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

# ─────────────────────────────────────────────────────────────
# FIREBASE INIT
# ─────────────────────────────────────────────────────────────
FIREBASE_READY = False
db = None

def init_firebase():
    global db, FIREBASE_READY

    firebase_creds_json = os.environ.get("FIREBASE_CREDS")
    if firebase_creds_json:
        try:
            cred_dict = json.loads(firebase_creds_json)
            cred = credentials.Certificate(cred_dict)
            firebase_admin.initialize_app(cred, {"projectId": "complaint-484fb"})
            db = firestore.client()
            FIREBASE_READY = True
            print("✅ Firebase connected via FIREBASE_CREDS env var")
            return
        except Exception as e:
            print(f"⚠️  FIREBASE_CREDS parse failed: {e}")

    sa_path = os.path.join(os.path.dirname(__file__), "serviceAccountKey.json")
    if os.path.exists(sa_path):
        try:
            cred = credentials.Certificate(sa_path)
            firebase_admin.initialize_app(cred, {"projectId": "complaint-484fb"})
            db = firestore.client()
            FIREBASE_READY = True
            print("✅ Firebase connected via serviceAccountKey.json")
            return
        except Exception as e:
            print(f"⚠️  serviceAccountKey.json init failed: {e}")

    print("❌ Firebase not connected — set FIREBASE_CREDS env var on Railway")

init_firebase()

# ─────────────────────────────────────────────────────────────
# BOOTSTRAP ADMIN ACCOUNT (runs once on startup)
# ─────────────────────────────────────────────────────────────
def bootstrap_admin():
    if not FIREBASE_READY:
        return
    if not ADMIN_PASSWORD:
        print("⚠️  ADMIN_PASSWORD not set. Admin account not auto-seeded.")
        return

    admin_ref = db.collection("config").document("admin")
    doc = admin_ref.get()
    if doc.exists:
        existing = doc.to_dict()
        # Update hash if password env var changed
        if not check_password(ADMIN_PASSWORD, existing.get("passHash", "")):
            admin_ref.update({"passHash": hash_password(ADMIN_PASSWORD)})
            print("✅ Admin password updated from ADMIN_PASSWORD env var")
        else:
            print("✅ Admin account already bootstrapped")
        return

    admin_ref.set({
        "passHash":  hash_password(ADMIN_PASSWORD),
        "createdAt": now_iso(),
    })
    print("✅ Admin account bootstrapped from ADMIN_PASSWORD env var")

bootstrap_admin()

# ─────────────────────────────────────────────────────────────
# COMPLAINT FIELDS / CATEGORIES
# ─────────────────────────────────────────────────────────────
COMPLAINT_FIELDS = [
    "Food Safety & Canteen",
    "Campus Infrastructure",
    "Hostel & Accommodation",
    "Academic Issues",
    "Library Services",
    "Sports & Recreation",
    "Transportation",
    "Health & Medical",
    "Internet & IT Services",
    "Ragging & Harassment",
    "Fee & Finance",
    "Cleanliness & Hygiene",
    "Security & Safety",
    "Faculty & Staff Conduct",
    "Other",
]

@app.route("/api/fields", methods=["GET"])
def get_fields():
    return ok({"fields": COMPLAINT_FIELDS})

# ─────────────────────────────────────────────────────────────
# AUTH — Admin Login (password-based)
# ─────────────────────────────────────────────────────────────
@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    data     = request.get_json(silent=True) or {}
    password = data.get("password", "").strip()

    if not password:
        return err("Password is required", 400)

    admin_ref = db.collection("config").document("admin")
    doc = admin_ref.get()
    if not doc.exists:
        return err("Admin not configured", 503)

    stored_hash = doc.to_dict().get("passHash", "")
    if not check_password(password, stored_hash):
        return err("Invalid password", 401, "INVALID_CREDENTIALS")

    return ok({"role": "admin", "message": "Login successful"})

# ─────────────────────────────────────────────────────────────
# AUTH — User Google Login (verify Google UID exists, upsert profile)
# ─────────────────────────────────────────────────────────────
@app.route("/api/user/login", methods=["POST"])
def user_login():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    data     = request.get_json(silent=True) or {}
    uid      = data.get("uid", "").strip()
    email    = data.get("email", "").strip()
    name     = data.get("name", "").strip()
    photo    = data.get("photo", "").strip()

    if not uid or not email:
        return err("uid and email are required", 400)

    user_ref = db.collection("users").document(uid)
    user_ref.set({
        "uid":       uid,
        "email":     email,
        "name":      name,
        "photo":     photo,
        "lastLogin": now_iso(),
    }, merge=True)

    user_doc = user_ref.get().to_dict()
    return ok({"user": user_doc})

# ─────────────────────────────────────────────────────────────
# COMPLAINTS — Submit (User)
# ─────────────────────────────────────────────────────────────
@app.route("/api/complaints", methods=["POST"])
def submit_complaint():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    data    = request.get_json(silent=True) or {}
    uid     = data.get("uid", "").strip()
    field   = data.get("field", "").strip()
    subject = data.get("subject", "").strip()
    message = data.get("message", "").strip()
    name    = data.get("name", "").strip()
    email   = data.get("email", "").strip()

    if not uid:
        return err("Authentication required", 401)
    if not field or field not in COMPLAINT_FIELDS:
        return err("Valid field is required", 400)
    if not subject:
        return err("Subject is required", 400)
    if not message or len(message) < 10:
        return err("Message must be at least 10 characters", 400)

    complaint_id = "CMP" + str(int(datetime.datetime.utcnow().timestamp() * 1000))
    doc = {
        "id":          complaint_id,
        "uid":         uid,
        "userName":    name,
        "userEmail":   email,
        "field":       field,
        "subject":     subject,
        "message":     message,
        "status":      "pending",       # pending | in_progress | resolved | dismissed
        "adminReply":  None,
        "repliedAt":   None,
        "submittedAt": now_iso(),
        "updatedAt":   now_iso(),
    }
    db.collection("complaints").document(complaint_id).set(doc)
    return ok({"complaintId": complaint_id, "complaint": doc})

# ─────────────────────────────────────────────────────────────
# COMPLAINTS — My Complaints (User)
# ─────────────────────────────────────────────────────────────
@app.route("/api/complaints/mine", methods=["GET"])
def my_complaints():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    uid = request.headers.get("X-User-Id", "").strip()
    if not uid:
        return err("Authentication required", 401)

    docs = db.collection("complaints").where("uid", "==", uid).stream()
    complaints = [d.to_dict() for d in docs]
    complaints.sort(key=lambda x: x.get("submittedAt", ""), reverse=True)
    return ok({"complaints": complaints})

# ─────────────────────────────────────────────────────────────
# COMPLAINTS — All Complaints (Admin)
# ─────────────────────────────────────────────────────────────
@app.route("/api/admin/complaints", methods=["GET"])
def all_complaints():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    admin_token = request.headers.get("X-Admin-Token", "").strip()
    if admin_token != "admin_authenticated":
        return err("Unauthorized", 403)

    status_filter = request.args.get("status", "")
    field_filter  = request.args.get("field", "")

    query = db.collection("complaints")
    if status_filter:
        query = query.where("status", "==", status_filter)
    if field_filter:
        query = query.where("field", "==", field_filter)

    docs = query.stream()
    complaints = [d.to_dict() for d in docs]
    complaints.sort(key=lambda x: x.get("submittedAt", ""), reverse=True)
    return ok({"complaints": complaints})

# ─────────────────────────────────────────────────────────────
# COMPLAINTS — Admin Reply / Update Status
# ─────────────────────────────────────────────────────────────
@app.route("/api/admin/complaints/<complaint_id>", methods=["PATCH"])
def update_complaint(complaint_id):
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    admin_token = request.headers.get("X-Admin-Token", "").strip()
    if admin_token != "admin_authenticated":
        return err("Unauthorized", 403)

    data   = request.get_json(silent=True) or {}
    status = data.get("status", "").strip()
    reply  = data.get("adminReply", "").strip()

    valid_statuses = ["pending", "in_progress", "resolved", "dismissed"]
    if status and status not in valid_statuses:
        return err(f"Status must be one of: {', '.join(valid_statuses)}", 400)

    ref = db.collection("complaints").document(complaint_id)
    doc = ref.get()
    if not doc.exists:
        return err("Complaint not found", 404)

    updates = {"updatedAt": now_iso()}
    if status:
        updates["status"] = status
    if reply:
        updates["adminReply"] = reply
        updates["repliedAt"]  = now_iso()

    ref.update(updates)
    updated = ref.get().to_dict()
    return ok({"complaint": updated})

# ─────────────────────────────────────────────────────────────
# ADMIN — Stats
# ─────────────────────────────────────────────────────────────
@app.route("/api/admin/stats", methods=["GET"])
def admin_stats():
    if not FIREBASE_READY:
        return err("Firebase not connected", 503)

    admin_token = request.headers.get("X-Admin-Token", "").strip()
    if admin_token != "admin_authenticated":
        return err("Unauthorized", 403)

    docs = db.collection("complaints").stream()
    complaints = [d.to_dict() for d in docs]

    stats = {
        "total":       len(complaints),
        "pending":     sum(1 for c in complaints if c.get("status") == "pending"),
        "in_progress": sum(1 for c in complaints if c.get("status") == "in_progress"),
        "resolved":    sum(1 for c in complaints if c.get("status") == "resolved"),
        "dismissed":   sum(1 for c in complaints if c.get("status") == "dismissed"),
        "by_field":    {},
    }
    for c in complaints:
        f = c.get("field", "Other")
        stats["by_field"][f] = stats["by_field"].get(f, 0) + 1

    return ok({"stats": stats})

# ─────────────────────────────────────────────────────────────
# HEALTH CHECK
# ─────────────────────────────────────────────────────────────
@app.route("/api/health", methods=["GET"])
def health():
    return ok({
        "status":    "ok",
        "firebase":  FIREBASE_READY,
        "project":   "complaint-484fb",
        "timestamp": now_iso(),
    })

# ─────────────────────────────────────────────────────────────
# ENTRY POINT
# ─────────────────────────────────────────────────────────────
if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print(f"🚀 Complaint System — http://0.0.0.0:{port}")
    print(f"   Firebase : {'✅ Connected' if FIREBASE_READY else '❌ Not connected'}")
    app.run(host="0.0.0.0", debug=DEBUG_MODE, port=port)
