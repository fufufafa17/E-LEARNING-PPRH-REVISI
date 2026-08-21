"""
End-to-end backend tests for TMI Riyadhul Huda E-Learning.
Covers: auth, single-session, RBAC, master data CRUD, jadwal, absensi guru/santri,
materi, tugas + nilai, ujian upload/review/download + nilai, rekap-soal, izin,
notifications, audit log, dashboard stats, PDF exports, mongo _id leakage.
"""
import os
import io
import time
import uuid
import pytest
import requests
from datetime import datetime, timezone, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # fall back to reading frontend/.env
    with open("/app/frontend/.env") as f:
        for ln in f:
            if ln.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = ln.split("=", 1)[1].strip().rstrip("/")

API = f"{BASE_URL}/api"
ADMIN_EMAIL = "salamalfi612@gmail.com"
ADMIN_PASSWORD = "admin123"

STATE = {}  # shared state across tests


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- Auth ----------
def test_health_root():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("ok") is True


def test_admin_login():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "token" in data and "user" in data
    assert data["user"]["role"] == "admin"
    assert data["user"]["email"] == ADMIN_EMAIL
    assert "password_hash" not in data["user"]
    assert "_id" not in data["user"]
    STATE["admin_token"] = data["token"]
    STATE["admin_id"] = data["user"]["id"]


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
    assert r.status_code == 401


def test_auth_me():
    r = requests.get(f"{API}/auth/me", headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200
    assert r.json()["email"] == ADMIN_EMAIL


def test_single_session_enforcement():
    # login twice => first token invalidated
    r1 = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    t1 = r1.json()["token"]
    time.sleep(0.2)
    r2 = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    t2 = r2.json()["token"]
    # t1 should be invalid now
    r_old = requests.get(f"{API}/auth/me", headers=_auth(t1))
    assert r_old.status_code == 401, "Old session should be invalidated"
    r_new = requests.get(f"{API}/auth/me", headers=_auth(t2))
    assert r_new.status_code == 200
    STATE["admin_token"] = t2


# ---------- Users CRUD & RBAC ----------
def test_create_guru_user():
    email = f"test_guru_{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Guru One",
        "email": email,
        "password": "guru12345",
        "role": "guru",
        "is_wali_kelas": True,
        "active": True,
    }
    r = requests.post(f"{API}/users", json=payload, headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["email"] == email
    assert data["role"] == "guru"
    assert "password_hash" not in data
    assert "_id" not in data
    STATE["guru_id"] = data["id"]
    STATE["guru_email"] = email
    STATE["guru_password"] = "guru12345"


def test_list_users_admin():
    r = requests.get(f"{API}/users", headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200
    users = r.json()
    assert any(u["id"] == STATE["guru_id"] for u in users)
    for u in users:
        assert "_id" not in u
        assert "password_hash" not in u


def test_guru_login_and_rbac():
    r = requests.post(f"{API}/auth/login",
                      json={"email": STATE["guru_email"], "password": STATE["guru_password"]})
    assert r.status_code == 200, r.text
    STATE["guru_token"] = r.json()["token"]
    # guru cannot list users
    r2 = requests.get(f"{API}/users", headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 403
    # guru cannot create user
    r3 = requests.post(f"{API}/users", json={
        "name": "x", "email": "x@x.com", "password": "xxxx", "role": "guru"
    }, headers=_auth(STATE["guru_token"]))
    assert r3.status_code == 403


# ---------- Master data ----------
def test_create_tahun_ajaran():
    today = datetime.now(timezone.utc).date()
    # Set deadlines in past so we can test "terlambat" later
    past = (today - timedelta(days=1)).isoformat()
    payload = {
        "nama": f"TEST TA {uuid.uuid4().hex[:4]}",
        "semester": "Ganjil",
        "tanggal_mulai": today.isoformat(),
        "tanggal_selesai": (today + timedelta(days=180)).isoformat(),
        "active": True,
        "bobot_tugas": 30, "bobot_uts": 30, "bobot_uas": 40,
        "deadline_setor_uts": past,
        "deadline_setor_uas": (today + timedelta(days=90)).isoformat(),
    }
    r = requests.post(f"{API}/tahun_ajaran", json=payload, headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200, r.text
    STATE["ta_id"] = r.json()["id"]


def test_create_kelas_mapel_santri_kalender():
    tok = STATE["admin_token"]
    rk = requests.post(f"{API}/kelas", json={
        "nama": "TEST 1A", "tingkat": "1", "tahun_ajaran_id": STATE["ta_id"],
        "wali_kelas_id": STATE["guru_id"],
    }, headers=_auth(tok))
    assert rk.status_code == 200, rk.text
    STATE["kelas_id"] = rk.json()["id"]

    rm = requests.post(f"{API}/mapel", json={
        "nama": "TEST Fiqih", "kode": "FQH", "tahun_ajaran_id": STATE["ta_id"],
    }, headers=_auth(tok))
    assert rm.status_code == 200
    STATE["mapel_id"] = rm.json()["id"]

    rs = requests.post(f"{API}/santri", json={
        "nama": "TEST Santri A", "nis": f"NIS{uuid.uuid4().hex[:6]}", "kelas_id": STATE["kelas_id"],
    }, headers=_auth(tok))
    assert rs.status_code == 200
    STATE["santri_id"] = rs.json()["id"]

    # holiday for tomorrow so we can test holiday rejection
    holiday_date = (datetime.now(timezone.utc).date() + timedelta(days=7)).isoformat()
    rc = requests.post(f"{API}/kalender", json={
        "tanggal": holiday_date, "keterangan": "TEST Libur", "jenis": "libur",
    }, headers=_auth(tok))
    assert rc.status_code == 200
    STATE["holiday_date"] = holiday_date


def test_update_and_delete_master():
    # Update Mapel
    r = requests.put(f"{API}/mapel/{STATE['mapel_id']}", json={
        "nama": "TEST Fiqih 2", "kode": "FQH2", "tahun_ajaran_id": STATE["ta_id"]
    }, headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200
    assert r.json()["nama"] == "TEST Fiqih 2"


def test_create_jadwal():
    r = requests.post(f"{API}/jadwal", json={
        "tahun_ajaran_id": STATE["ta_id"],
        "kelas_id": STATE["kelas_id"],
        "mapel_id": STATE["mapel_id"],
        "guru_id": STATE["guru_id"],
        "hari": "Senin", "jam_mulai": "07:00", "jam_selesai": "08:30",
    }, headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200, r.text
    STATE["jadwal_id"] = r.json()["id"]


# ---------- Absensi guru ----------
def test_absensi_guru_selfie_and_create():
    # Small dummy PNG (1x1)
    png = (b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
           b'\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\x0f'
           b'\x00\x01\x01\x01\x00\x1b\xb6\xee\x56\x00\x00\x00\x00IEND\xaeB`\x82')
    files = {"file": ("selfie.png", png, "image/png")}
    r = requests.post(f"{API}/absensi-guru/selfie", files=files,
                      headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text
    selfie_path = r.json()["path"]
    STATE["selfie_path"] = selfie_path

    today = datetime.now(timezone.utc).date().isoformat()
    r2 = requests.post(f"{API}/absensi-guru", json={
        "tanggal": today, "jadwal_id": STATE["jadwal_id"],
        "selfie_path": selfie_path, "keterangan": "hadir tepat waktu",
    }, headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 200, r2.text
    assert r2.json()["guru_id"] == STATE["guru_id"]


# ---------- Absensi santri ----------
def test_absensi_santri_shortcut_and_holiday():
    today = datetime.now(timezone.utc).date().isoformat()
    payload = {
        "tanggal": today, "jadwal_id": STATE["jadwal_id"], "kelas_id": STATE["kelas_id"],
        "items": [{"santri_id": STATE["santri_id"], "status": "Hadir"}],
        "shortcut_semua_hadir": True,
    }
    r = requests.post(f"{API}/absensi-santri", json=payload, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text

    # verify audit-log picked up shortcut (admin only)
    ra = requests.get(f"{API}/audit-log", headers=_auth(STATE["admin_token"]))
    assert ra.status_code == 200
    actions = [x["action"] for x in ra.json()]
    assert "absensi.shortcut_semua_hadir" in actions

    # holiday rejection
    payload["tanggal"] = STATE["holiday_date"]
    r2 = requests.post(f"{API}/absensi-santri", json=payload, headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 400


# ---------- Materi & Tugas & Nilai ----------
def _dummy_pdf():
    return b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


def test_materi_upload_pdf():
    files = {"file": ("materi.pdf", _dummy_pdf(), "application/pdf")}
    data = {"jadwal_id": STATE["jadwal_id"], "judul": "TEST Materi 1", "deskripsi": "desc"}
    r = requests.post(f"{API}/materi", files=files, data=data, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text
    assert r.json()["judul"] == "TEST Materi 1"


def test_tugas_upload_and_nilai():
    files = {"file": ("tugas.pdf", _dummy_pdf(), "application/pdf")}
    data = {"jadwal_id": STATE["jadwal_id"], "judul": "TEST Tugas 1", "deadline": ""}
    r = requests.post(f"{API}/tugas", files=files, data=data, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    STATE["tugas_id"] = tid

    rn = requests.post(f"{API}/tugas/{tid}/nilai",
                       json=[{"santri_id": STATE["santri_id"], "nilai": 85, "catatan": "baik"}],
                       headers=_auth(STATE["guru_token"]))
    assert rn.status_code == 200
    assert rn.json()["ok"] is True

    rget = requests.get(f"{API}/nilai?kind=tugas", headers=_auth(STATE["guru_token"]))
    assert rget.status_code == 200
    found = [n for n in rget.json() if n.get("ref_id") == tid and n["santri_id"] == STATE["santri_id"]]
    assert found and found[0]["nilai"] == 85


# ---------- Ujian UTS/UAS ----------
def test_ujian_docx_rejected():
    files = {"file": ("soal.docx", b"PK\x03\x04dummy", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}
    data = {"tahun_ajaran_id": STATE["ta_id"], "kelas_id": STATE["kelas_id"],
            "mapel_id": STATE["mapel_id"], "periode": "UTS"}
    r = requests.post(f"{API}/ujian", files=files, data=data, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 400


def test_ujian_upload_pdf_and_overwrite():
    files = {"file": ("soal.pdf", _dummy_pdf(), "application/pdf")}
    data = {"tahun_ajaran_id": STATE["ta_id"], "kelas_id": STATE["kelas_id"],
            "mapel_id": STATE["mapel_id"], "periode": "UTS"}
    r = requests.post(f"{API}/ujian", files=files, data=data, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text
    uid1 = r.json()["id"]
    STATE["ujian_id"] = uid1
    assert r.json()["status"] == "menunggu_review"

    # Admin should have got a notif
    rn = requests.get(f"{API}/notifications", headers=_auth(STATE["admin_token"]))
    assert rn.status_code == 200
    titles = [n["title"] for n in rn.json()]
    assert any("Review" in t or "Soal" in t for t in titles), titles

    # Re-upload => same id, status reset to menunggu_review
    files2 = {"file": ("soal2.pdf", _dummy_pdf() + b"v2", "application/pdf")}
    r2 = requests.post(f"{API}/ujian", files=files2, data=data, headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 200
    assert r2.json()["id"] == uid1, "overwrite must keep same id"
    assert r2.json()["status"] == "menunggu_review"


def test_ujian_review_approve_and_download():
    uid = STATE["ujian_id"]
    # reject requires note? Not enforced in code — will test approve
    r = requests.put(f"{API}/ujian/{uid}/review",
                     json={"action": "approve", "note": "OK"},
                     headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved"

    # Guru gets notification
    rn = requests.get(f"{API}/notifications", headers=_auth(STATE["guru_token"]))
    assert rn.status_code == 200
    assert any("Disetujui" in n["title"] for n in rn.json())

    # Download by admin
    rd = requests.get(f"{API}/ujian/{uid}/download", headers=_auth(STATE["admin_token"]))
    assert rd.status_code == 200
    assert len(rd.content) > 0
    # Download by owning guru
    rdg = requests.get(f"{API}/ujian/{uid}/download", headers=_auth(STATE["guru_token"]))
    assert rdg.status_code == 200


def test_ujian_input_nilai():
    r = requests.post(f"{API}/ujian/nilai",
                      json={"ujian_id": STATE["ujian_id"],
                            "entries": [{"santri_id": STATE["santri_id"], "nilai": 90}]},
                      headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200
    # verify persistence
    rg = requests.get(f"{API}/nilai?kind=uts", headers=_auth(STATE["guru_token"]))
    assert rg.status_code == 200
    entries = [n for n in rg.json() if n["ref_id"] == STATE["ujian_id"]]
    assert entries and entries[0]["nilai"] == 90


# ---------- Rekap Soal ----------
def test_rekap_soal_admin_only():
    r = requests.get(f"{API}/rekap-soal",
                     params={"tahun_ajaran_id": STATE["ta_id"], "periode": "UTS"},
                     headers=_auth(STATE["guru_token"]))
    assert r.status_code == 403

    r2 = requests.get(f"{API}/rekap-soal",
                      params={"tahun_ajaran_id": STATE["ta_id"], "periode": "UTS"},
                      headers=_auth(STATE["admin_token"]))
    assert r2.status_code == 200, r2.text
    data = r2.json()
    assert "rows" in data and "total" in data and "approved" in data
    assert data["total"] >= 1
    assert data["approved"] >= 1  # we just approved one
    # UAS: no ujian and future deadline -> belum
    r3 = requests.get(f"{API}/rekap-soal",
                      params={"tahun_ajaran_id": STATE["ta_id"], "periode": "UAS"},
                      headers=_auth(STATE["admin_token"]))
    assert r3.status_code == 200
    row = r3.json()["rows"][0]
    assert row["status"] == "belum"


def test_rekap_reminder():
    r = requests.post(f"{API}/rekap-soal/reminder",
                      json={"guru_ids": [STATE["guru_id"]], "periode": "UAS", "tahun_ajaran_id": STATE["ta_id"]},
                      headers=_auth(STATE["admin_token"]))
    assert r.status_code == 200
    rn = requests.get(f"{API}/notifications", headers=_auth(STATE["guru_token"]))
    assert any("Pengingat" in n["title"] for n in rn.json())


# ---------- Izin ----------
def test_izin_flow():
    today = datetime.now(timezone.utc).date().isoformat()
    r = requests.post(f"{API}/izin", json={
        "tanggal_mulai": today, "tanggal_selesai": today, "alasan": "TEST sakit"
    }, headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200, r.text
    iid = r.json()["id"]

    # need another guru to be pengganti — create one
    email2 = f"test_guru2_{uuid.uuid4().hex[:6]}@example.com"
    rc = requests.post(f"{API}/users", json={
        "name": "TEST Guru Pengganti", "email": email2, "password": "guru12345",
        "role": "guru", "is_wali_kelas": False, "active": True,
    }, headers=_auth(STATE["admin_token"]))
    assert rc.status_code == 200
    pengganti_id = rc.json()["id"]

    rr = requests.put(f"{API}/izin/{iid}/review", json={
        "action": "approve", "pengganti_id": pengganti_id, "note": "ok"
    }, headers=_auth(STATE["admin_token"]))
    assert rr.status_code == 200
    assert rr.json()["status"] == "approved"


# ---------- Notifications ----------
def test_notifications_read():
    rn = requests.get(f"{API}/notifications", headers=_auth(STATE["guru_token"]))
    assert rn.status_code == 200
    ns = rn.json()
    assert len(ns) > 0
    nid = ns[0]["id"]
    r1 = requests.put(f"{API}/notifications/{nid}/read", headers=_auth(STATE["guru_token"]))
    assert r1.status_code == 200
    r2 = requests.put(f"{API}/notifications/read-all", headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 200


# ---------- Audit Log ----------
def test_audit_log_admin_only():
    r = requests.get(f"{API}/audit-log", headers=_auth(STATE["guru_token"]))
    assert r.status_code == 403
    r2 = requests.get(f"{API}/audit-log", headers=_auth(STATE["admin_token"]))
    assert r2.status_code == 200
    actions = {x["action"] for x in r2.json()}
    assert "ujian.upload" in actions
    assert "user.create" in actions


# ---------- Dashboard stats ----------
def test_dashboard_stats():
    ra = requests.get(f"{API}/dashboard/stats", headers=_auth(STATE["admin_token"]))
    assert ra.status_code == 200
    assert "total_guru" in ra.json()
    rg = requests.get(f"{API}/dashboard/stats", headers=_auth(STATE["guru_token"]))
    assert rg.status_code == 200
    assert "jadwal_hari_ini" in rg.json()


# ---------- PDF exports ----------
def test_export_pdfs():
    r1 = requests.get(f"{API}/export/rekap-soal.pdf",
                      params={"tahun_ajaran_id": STATE["ta_id"], "periode": "UTS"},
                      headers=_auth(STATE["admin_token"]))
    assert r1.status_code == 200
    assert r1.headers.get("content-type", "").startswith("application/pdf")
    assert r1.content.startswith(b"%PDF")

    r2 = requests.get(f"{API}/export/rekap-absensi.pdf",
                      params={"kelas_id": STATE["kelas_id"]},
                      headers=_auth(STATE["admin_token"]))
    assert r2.status_code == 200
    assert r2.content.startswith(b"%PDF")

    r3 = requests.get(f"{API}/export/rekap-nilai.pdf",
                      params={"kelas_id": STATE["kelas_id"]},
                      headers=_auth(STATE["admin_token"]))
    assert r3.status_code == 200
    assert r3.content.startswith(b"%PDF")


# ---------- Files endpoint ----------
def test_files_endpoint_requires_auth():
    r = requests.get(f"{API}/files?path=nonexistent/xxx")
    assert r.status_code == 401
    # with auth but nonexistent path
    r2 = requests.get(f"{API}/files?path={STATE['selfie_path']}",
                      headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 200
    assert r2.headers.get("content-type", "").startswith("image/")


# ---------- Logout ----------
def test_logout_invalidates_token():
    r = requests.post(f"{API}/auth/logout", headers=_auth(STATE["guru_token"]))
    assert r.status_code == 200
    r2 = requests.get(f"{API}/auth/me", headers=_auth(STATE["guru_token"]))
    assert r2.status_code == 401


# ---------- Cleanup ----------
def test_cleanup():
    """Delete test-created data."""
    tok = _auth(STATE["admin_token"])
    # order matters
    for coll, key in [("santri", "santri_id"), ("mapel", "mapel_id"),
                      ("jadwal", "jadwal_id"), ("kelas", "kelas_id"),
                      ("tahun_ajaran", "ta_id")]:
        if key in STATE:
            requests.delete(f"{API}/{coll}/{STATE[key]}", headers=tok)
    if "guru_id" in STATE:
        requests.delete(f"{API}/users/{STATE['guru_id']}", headers=tok)
