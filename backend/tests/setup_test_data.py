"""Setup script: creates test users (regular guru + wali_kelas guru),
kelas, mapel, jadwals (ended/future/active), and pre-submits absensi
for the 'active' jadwal. Prints out credentials + jadwal ids.
Run via: python /app/backend/tests/setup_test_data.py
"""
import os, sys, requests, uuid, datetime as dt, json

BASE = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE:
    # fallback: read frontend/.env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE = line.split("=",1)[1].strip().rstrip("/")
API = BASE + "/api"

ADMIN_EMAIL = "salamalfi612@gmail.com"
ADMIN_PASS = "admin123"

def login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    r.raise_for_status()
    return r.json()["token"]

def H(t): return {"Authorization": f"Bearer {t}"}

def now_hm_offset(delta_min):
    d = dt.datetime.now() + dt.timedelta(minutes=delta_min)
    return d.strftime("%H:%M")

def today_hari():
    HARI = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"]
    return HARI[dt.datetime.now().weekday() + 1 if dt.datetime.now().weekday() < 6 else 0]

def main():
    admin_tok = login(ADMIN_EMAIL, ADMIN_PASS)
    ah = H(admin_tok)

    # tahun ajaran - reuse active or create
    tas = requests.get(f"{API}/tahun_ajaran", headers=ah).json()
    ta = next((t for t in tas if t.get("active")), tas[0] if tas else None)
    if not ta:
        r = requests.post(f"{API}/tahun_ajaran", headers=ah, json={
            "nama": "TEST_TA_2025/2026", "semester": "Ganjil",
            "tanggal_mulai": "2025-07-01", "tanggal_selesai": "2026-06-30", "active": True,
        })
        ta = r.json()
    ta_id = ta["id"]

    # kelas - create unique
    suffix = uuid.uuid4().hex[:6]
    r = requests.post(f"{API}/kelas", headers=ah, json={
        "nama": f"TEST_K_{suffix}", "tingkat": "1", "tahun_ajaran_id": ta_id,
    })
    kelas = r.json(); kelas_id = kelas["id"]

    # mapel
    r = requests.post(f"{API}/mapel", headers=ah, json={
        "nama": f"TEST_M_{suffix}", "kode": f"TM{suffix}", "tahun_ajaran_id": ta_id,
    })
    mapel = r.json(); mapel_id = mapel["id"]

    # Regular guru
    reg_email = f"test_reg_{suffix}@example.com"
    r = requests.post(f"{API}/users", headers=ah, json={
        "name": f"TEST_RegularGuru_{suffix}", "email": reg_email, "password": "guru12345",
        "role": "guru", "is_wali_kelas": False, "active": True,
    })
    reg_guru = r.json(); reg_id = reg_guru["id"]

    # Wali kelas guru
    wk_email = f"test_wk_{suffix}@example.com"
    r = requests.post(f"{API}/users", headers=ah, json={
        "name": f"TEST_WaliKelas_{suffix}", "email": wk_email, "password": "guru12345",
        "role": "guru", "is_wali_kelas": True, "wali_kelas_id": kelas_id, "active": True,
    })
    wk_guru = r.json(); wk_id = wk_guru["id"]

    # Determine today's hari (Sun=0 in JS getDay)
    py_dow = dt.datetime.now().weekday()  # Mon=0
    # Convert to JS getDay: Mon=1..Sat=6, Sun=0
    js_dow = (py_dow + 1) % 7
    HARI = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"]
    hari = HARI[js_dow]

    # Create 3 jadwals for regular guru: ended, future, active-now
    now_min = dt.datetime.now().hour * 60 + dt.datetime.now().minute

    # Ended: e.g., 60 minutes ago to 30 minutes ago (avoid negative & <00:00)
    ended_start = max(60, now_min - 120)
    ended_end = max(90, now_min - 30)
    ended = {
        "jam_mulai": f"{ended_start//60:02d}:{ended_start%60:02d}",
        "jam_selesai": f"{ended_end//60:02d}:{ended_end%60:02d}",
    }
    # Future: 60-120 minutes ahead (avoid >23:59)
    future_start = min(23*60, now_min + 60)
    future_end = min(23*60+58, now_min + 120)
    future = {
        "jam_mulai": f"{future_start//60:02d}:{future_start%60:02d}",
        "jam_selesai": f"{future_end//60:02d}:{future_end%60:02d}",
    }
    # Active: 5 min ago to 60 min ahead
    active_start = max(0, now_min - 5)
    active_end = min(23*60+59, now_min + 60)
    active = {
        "jam_mulai": f"{active_start//60:02d}:{active_start%60:02d}",
        "jam_selesai": f"{active_end//60:02d}:{active_end%60:02d}",
    }

    jadwal_ids = {}
    for label, times in [("ended", ended), ("future", future), ("active", active)]:
        r = requests.post(f"{API}/jadwal", headers=ah, json={
            "tahun_ajaran_id": ta_id, "kelas_id": kelas_id, "mapel_id": mapel_id,
            "guru_id": reg_id, "hari": hari,
            "jam_mulai": times["jam_mulai"], "jam_selesai": times["jam_selesai"],
        })
        jadwal_ids[label] = r.json()["id"]

    # Also add 1 jadwal for wali_kelas guru today (active) so they see something in KBM
    r = requests.post(f"{API}/jadwal", headers=ah, json={
        "tahun_ajaran_id": ta_id, "kelas_id": kelas_id, "mapel_id": mapel_id,
        "guru_id": wk_id, "hari": hari,
        "jam_mulai": active["jam_mulai"], "jam_selesai": active["jam_selesai"],
    })
    jadwal_ids["wk_active"] = r.json()["id"]

    # Login as regular guru; submit absensi-guru + absensi-santri for the "active" jadwal
    reg_tok = login(reg_email, "guru12345")
    rh = H(reg_tok)
    today = dt.date.today().isoformat()

    # absensi-guru (skip real selfie upload - use placeholder path)
    r = requests.post(f"{API}/absensi-guru", headers=rh, json={
        "tanggal": today, "jadwal_id": jadwal_ids["active"],
        "selfie_path": "TEST_placeholder/selfie.jpg", "keterangan": "test",
    })
    ag_ok = r.status_code < 400
    # absensi-santri - items may be empty since no santri in kelas yet
    r = requests.post(f"{API}/absensi-santri", headers=rh, json={
        "tanggal": today, "jadwal_id": jadwal_ids["active"], "kelas_id": kelas_id,
        "items": [], "shortcut_semua_hadir": False,
    })
    as_ok = r.status_code < 400

    out = {
        "reg_guru": {"email": reg_email, "password": "guru12345", "id": reg_id},
        "wk_guru": {"email": wk_email, "password": "guru12345", "id": wk_id},
        "kelas_id": kelas_id,
        "jadwal_ids": jadwal_ids,
        "jadwal_times": {"ended": ended, "future": future, "active": active},
        "hari": hari,
        "absensi_guru_posted": ag_ok,
        "absensi_santri_posted": as_ok,
    }
    print(json.dumps(out, indent=2))
    with open("/app/test_reports/setup_data.json", "w") as f:
        json.dump(out, f, indent=2)

if __name__ == "__main__":
    main()
