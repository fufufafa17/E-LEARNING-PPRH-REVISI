"""Tests for /api/monitoring-kbm and rekap-absensi-guru on_time/late fields."""
import os
import uuid
from datetime import date, datetime, timedelta, timezone
import requests
import pytest


def _read_env():
    try:
        with open("/app/frontend/.env") as fh:
            for ln in fh:
                if ln.startswith("REACT_APP_BACKEND_URL="):
                    return ln.split("=", 1)[1].strip()
    except FileNotFoundError:
        return None


BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or _read_env()).rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "salamalfi612@gmail.com", "password": "admin123"}
HARI_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
WIB = timezone(timedelta(hours=7))


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/auth/login", json=ADMIN)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture(scope="module")
def guru(admin_h):
    email = f"testmon_{uuid.uuid4().hex[:6]}@example.com"
    password = "guru12345"
    r = requests.post(f"{API}/users", headers=admin_h, json={
        "email": email, "password": password, "name": "TEST Monitor Guru",
        "role": "guru", "is_wali_kelas": False,
    })
    assert r.status_code in (200, 201), r.text
    uid = r.json()["id"]
    lg = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    return {"id": uid, "email": email, "token": lg.json()["token"]}


@pytest.fixture(scope="module")
def context_ids(admin_h):
    # Reuse or seed tahun_ajaran, kelas, mapel
    def _first_or_create(path, payload):
        r = requests.get(f"{API}/{path}", headers=admin_h)
        arr = r.json() if r.status_code == 200 else []
        if arr:
            return arr[0]["id"]
        cr = requests.post(f"{API}/{path}", headers=admin_h, json=payload)
        assert cr.status_code in (200, 201), cr.text
        return cr.json()["id"]

    ta_id = _first_or_create("tahun_ajaran", {
        "nama": "TEST_TA_MON", "semester": "Ganjil",
        "tanggal_mulai": "2099-01-01", "tanggal_selesai": "2099-06-30",
        "active": False,
    })
    kelas_id = _first_or_create("kelas", {
        "nama": "TEST_Kelas_MON", "tingkat": "1", "tahun_ajaran_id": ta_id,
    })
    mapel_id = _first_or_create("mapel", {
        "nama": "TEST_Mapel_MON", "kode": "TMN", "tahun_ajaran_id": ta_id,
    })
    return {"ta_id": ta_id, "kelas_id": kelas_id, "mapel_id": mapel_id}


def _mk_jadwal(admin_h, guru_id, ctx, jam_mulai_dt: datetime):
    hari = HARI_ID[jam_mulai_dt.weekday()]
    jm = jam_mulai_dt.strftime("%H:%M")
    jse = (jam_mulai_dt + timedelta(hours=1)).strftime("%H:%M")
    r = requests.post(f"{API}/jadwal", headers=admin_h, json={
        "tahun_ajaran_id": ctx["ta_id"], "kelas_id": ctx["kelas_id"],
        "mapel_id": ctx["mapel_id"], "guru_id": guru_id,
        "hari": hari, "jam_mulai": jm, "jam_selesai": jse,
    })
    assert r.status_code in (200, 201), r.text
    return r.json()


# ----------- Schema and role tests -----------
class TestMonitoringSchema:
    def test_admin_default_today(self, admin_h):
        r = requests.get(f"{API}/monitoring-kbm", headers=admin_h)
        assert r.status_code == 200, r.text
        d = r.json()
        today_wib = datetime.now(WIB).date().isoformat()
        assert d["tanggal"] == today_wib
        assert d["hari"] in HARI_ID
        assert isinstance(d["libur"], bool)
        assert "libur_keterangan" in d
        assert isinstance(d["rows"], list)
        assert isinstance(d["summary"], dict)
        for k in ["on_time", "late", "belum_absen", "missed", "belum_mulai", "total"]:
            assert k in d["summary"]
        assert d["summary"]["total"] == len(d["rows"])
        assert d["threshold_min"] == int(os.environ.get("LATE_THRESHOLD_MINUTES", "10"))
        assert "now" in d
        # row schema check on any row
        for row in d["rows"]:
            for k in ["jadwal_id", "hari", "jam_mulai", "jam_selesai", "guru_id",
                     "guru_nama", "mapel_nama", "kelas_nama", "absen_at",
                     "selfie_path", "status", "minutes_late"]:
                assert k in row, f"missing {k} in row"
            assert row["status"] in ("on_time", "late", "belum_absen", "missed", "belum_mulai")

    def test_non_admin_forbidden(self, guru):
        h = {"Authorization": f"Bearer {guru['token']}"}
        r = requests.get(f"{API}/monitoring-kbm", headers=h)
        assert r.status_code == 403

    def test_unauth(self):
        r = requests.get(f"{API}/monitoring-kbm")
        assert r.status_code in (401, 403)


# ----------- Date scenarios -----------
class TestMonitoringDates:
    def test_past_date_no_absen_is_missed(self, admin_h, guru, context_ids):
        # Create jadwal for a past weekday (5 days ago) - should show 'missed'
        past_dt = datetime.now(WIB) - timedelta(days=5)
        past_dt = past_dt.replace(hour=8, minute=0, second=0, microsecond=0)
        _mk_jadwal(admin_h, guru["id"], context_ids, past_dt)
        r = requests.get(f"{API}/monitoring-kbm",
                        params={"tanggal": past_dt.date().isoformat()},
                        headers=admin_h)
        assert r.status_code == 200
        rows = [row for row in r.json()["rows"] if row["guru_id"] == guru["id"]]
        assert len(rows) >= 1
        assert all(row["status"] == "missed" for row in rows), rows

    def test_future_date_is_belum_mulai(self, admin_h, guru, context_ids):
        future_dt = datetime.now(WIB) + timedelta(days=5)
        future_dt = future_dt.replace(hour=8, minute=0, second=0, microsecond=0)
        _mk_jadwal(admin_h, guru["id"], context_ids, future_dt)
        r = requests.get(f"{API}/monitoring-kbm",
                        params={"tanggal": future_dt.date().isoformat()},
                        headers=admin_h)
        assert r.status_code == 200
        rows = [row for row in r.json()["rows"] if row["guru_id"] == guru["id"]]
        assert len(rows) >= 1
        assert all(row["status"] == "belum_mulai" for row in rows), rows

    def test_holiday_flag(self, admin_h):
        # Seed a holiday and query it
        d = (datetime.now(WIB) + timedelta(days=400)).date().isoformat()
        # Try to insert kalender entry
        cr = requests.post(f"{API}/kalender", headers=admin_h, json={
            "tanggal": d, "keterangan": "TEST Libur Monitoring", "jenis": "libur",
        })
        if cr.status_code not in (200, 201):
            pytest.skip(f"Cannot seed kalender: {cr.status_code}")
        try:
            r = requests.get(f"{API}/monitoring-kbm", params={"tanggal": d}, headers=admin_h)
            assert r.status_code == 200
            j = r.json()
            assert j["libur"] is True
            assert j["libur_keterangan"] == "TEST Libur Monitoring"
        finally:
            requests.delete(f"{API}/kalender/{cr.json()['id']}", headers=admin_h)


# ----------- on_time / late computation via live post -----------
class TestOnTimeLate:
    def test_on_time_when_absensi_within_threshold(self, admin_h, guru, context_ids):
        # Set jam_mulai = now WIB (so diff ~0 -> on_time)
        now_wib = datetime.now(WIB).replace(second=0, microsecond=0)
        j = _mk_jadwal(admin_h, guru["id"], context_ids, now_wib)
        gh = {"Authorization": f"Bearer {guru['token']}"}
        today = now_wib.date().isoformat()
        pr = requests.post(f"{API}/absensi-guru", headers=gh, json={
            "tanggal": today, "jadwal_id": j["id"],
            "selfie_path": "dummy/path.jpg",
        })
        assert pr.status_code in (200, 201), pr.text
        r = requests.get(f"{API}/monitoring-kbm", params={"tanggal": today}, headers=admin_h)
        assert r.status_code == 200
        row = next((x for x in r.json()["rows"]
                   if x["jadwal_id"] == j["id"]), None)
        assert row is not None
        assert row["status"] == "on_time", row
        assert row["minutes_late"] <= 10

    def test_late_when_over_threshold(self, admin_h, guru, context_ids):
        # jam_mulai = 20 minutes ago -> absen now = late
        past_wib = (datetime.now(WIB) - timedelta(minutes=20)).replace(second=0, microsecond=0)
        j = _mk_jadwal(admin_h, guru["id"], context_ids, past_wib)
        gh = {"Authorization": f"Bearer {guru['token']}"}
        today = past_wib.date().isoformat()
        pr = requests.post(f"{API}/absensi-guru", headers=gh, json={
            "tanggal": today, "jadwal_id": j["id"],
            "selfie_path": "dummy/late.jpg",
        })
        assert pr.status_code in (200, 201), pr.text
        r = requests.get(f"{API}/monitoring-kbm", params={"tanggal": today}, headers=admin_h)
        assert r.status_code == 200
        row = next((x for x in r.json()["rows"]
                   if x["jadwal_id"] == j["id"]), None)
        assert row is not None
        assert row["status"] == "late", row
        assert 15 <= row["minutes_late"] <= 30, row

    def test_rekap_absensi_guru_ontime_late_counts(self, admin_h, guru):
        # The two posts above (one on_time, one late) should reflect in rekap
        today = datetime.now(WIB).date().isoformat()
        from_ = (datetime.now(WIB) - timedelta(days=1)).date().isoformat()
        r = requests.get(f"{API}/rekap-absensi-guru",
                       params={"from": from_, "to": today, "guru_id": guru["id"]},
                       headers=admin_h)
        assert r.status_code == 200
        rows = r.json()["rows"]
        assert len(rows) == 1
        row = rows[0]
        assert "on_time" in row and "late" in row
        assert row["on_time"] >= 1, row
        assert row["late"] >= 1, row
