"""Tests for new Rekap Periode endpoints (Absensi Guru/Santri weekly/monthly)."""
import os
import uuid
from datetime import date, timedelta
import requests
import pytest

def _read_frontend_env():
    try:
        with open("/app/frontend/.env") as fh:
            for ln in fh:
                if ln.startswith("REACT_APP_BACKEND_URL="):
                    return ln.split("=", 1)[1].strip()
    except FileNotFoundError:
        pass
    return None

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or _read_frontend_env()).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "salamalfi612@gmail.com"
ADMIN_PASS = "admin123"


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_h(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="module")
def guru_creds(admin_h):
    email = f"testrekap_{uuid.uuid4().hex[:6]}@example.com"
    password = "guru12345"
    r = requests.post(f"{API}/users", headers=admin_h, json={
        "email": email, "password": password, "name": "TEST Rekap Guru",
        "role": "guru", "is_wali_kelas": False,
    })
    assert r.status_code in (200, 201), r.text
    user = r.json()
    login = requests.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return {"id": user["id"], "email": email, "token": login.json()["token"]}


def _range_7d():
    today = date.today()
    return (today - timedelta(days=6)).isoformat(), today.isoformat()


def _range_bulan_ini():
    today = date.today()
    return today.replace(day=1).isoformat(), today.isoformat()


# ------- rekap-absensi-guru -------
class TestRekapAbsensiGuru:
    def test_missing_from(self, admin_h):
        _, to = _range_7d()
        r = requests.get(f"{API}/rekap-absensi-guru", params={"to": to}, headers=admin_h)
        assert r.status_code == 422

    def test_admin_7hari(self, admin_h):
        f, t = _range_7d()
        r = requests.get(f"{API}/rekap-absensi-guru", params={"from": f, "to": t}, headers=admin_h)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["from"] == f and d["to"] == t
        assert isinstance(d["rows"], list)
        for row in d["rows"]:
            for k in ["guru_id", "guru_nama", "total_sesi", "sudah_absen", "belum_absen", "persen"]:
                assert k in row
            assert row["belum_absen"] == max(0, row["total_sesi"] - row["sudah_absen"])
            # persen consistency
            if row["total_sesi"]:
                assert row["persen"] == round((row["sudah_absen"] / row["total_sesi"]) * 100, 1)
            else:
                assert row["persen"] == 0.0

    def test_admin_bulan_ini(self, admin_h):
        f, t = _range_bulan_ini()
        r = requests.get(f"{API}/rekap-absensi-guru", params={"from": f, "to": t}, headers=admin_h)
        assert r.status_code == 200
        assert r.json()["from"] == f

    def test_admin_filter_guru_id(self, admin_h, guru_creds):
        f, t = _range_7d()
        r = requests.get(f"{API}/rekap-absensi-guru",
                         params={"from": f, "to": t, "guru_id": guru_creds["id"]}, headers=admin_h)
        assert r.status_code == 200
        rows = r.json()["rows"]
        assert len(rows) == 1
        assert rows[0]["guru_id"] == guru_creds["id"]

    def test_guru_sees_only_self(self, guru_creds):
        f, t = _range_7d()
        h = {"Authorization": f"Bearer {guru_creds['token']}"}
        r = requests.get(f"{API}/rekap-absensi-guru", params={"from": f, "to": t}, headers=h)
        assert r.status_code == 200
        rows = r.json()["rows"]
        assert len(rows) == 1 and rows[0]["guru_id"] == guru_creds["id"]

    def test_guru_ignores_guru_id_filter(self, admin_h, guru_creds):
        # Non-self guru_id from guru should still return only self
        f, t = _range_7d()
        h = {"Authorization": f"Bearer {guru_creds['token']}"}
        # find another guru id (admin)
        me = requests.get(f"{API}/auth/me", headers=h).json()
        r = requests.get(f"{API}/rekap-absensi-guru",
                         params={"from": f, "to": t, "guru_id": "some-other-id"}, headers=h)
        assert r.status_code == 200
        rows = r.json()["rows"]
        assert all(row["guru_id"] == me["id"] for row in rows)

    def test_unauth(self):
        f, t = _range_7d()
        r = requests.get(f"{API}/rekap-absensi-guru", params={"from": f, "to": t})
        assert r.status_code in (401, 403)


# ------- rekap-absensi-santri -------
class TestRekapAbsensiSantri:
    @pytest.fixture(scope="class")
    def some_kelas_id(self, admin_h):
        r = requests.get(f"{API}/kelas", headers=admin_h)
        kelas = r.json() if r.status_code == 200 else []
        if kelas:
            return kelas[0]["id"]
        ta = requests.post(f"{API}/tahun_ajaran", headers=admin_h,
                          json={"nama": "TEST_TA_2099", "semester": "Ganjil",
                                "tanggal_mulai": "2099-01-01", "tanggal_selesai": "2099-06-30",
                                "active": False})
        if ta.status_code not in (200, 201):
            pytest.skip(f"Cannot seed tahun_ajaran: {ta.status_code} {ta.text}")
        kr = requests.post(f"{API}/kelas", headers=admin_h,
                          json={"nama": "TEST_Kelas", "tingkat": "1",
                                "tahun_ajaran_id": ta.json()["id"]})
        if kr.status_code not in (200, 201):
            pytest.skip(f"Cannot seed kelas: {kr.status_code} {kr.text}")
        return kr.json()["id"]

    def test_requires_kelas_id(self, admin_h):
        f, t = _range_7d()
        r = requests.get(f"{API}/rekap-absensi-santri",
                         params={"from": f, "to": t}, headers=admin_h)
        assert r.status_code == 422

    def test_ok(self, admin_h, some_kelas_id):
        f, t = _range_bulan_ini()
        r = requests.get(f"{API}/rekap-absensi-santri",
                         params={"from": f, "to": t, "kelas_id": some_kelas_id}, headers=admin_h)
        assert r.status_code == 200
        d = r.json()
        assert d["from"] == f and d["to"] == t
        assert isinstance(d["rows"], list)
        for row in d["rows"]:
            for k in ["santri_id", "nama", "nis", "Hadir", "Izin", "Sakit",
                      "Alpa", "Terlambat", "total_sesi", "persen_hadir"]:
                assert k in row
            total = row["Hadir"] + row["Izin"] + row["Sakit"] + row["Alpa"] + row["Terlambat"]
            assert row["total_sesi"] == total
            if total:
                assert row["persen_hadir"] == round(row["Hadir"] / total * 100, 1)


# ------- PDF exports -------
class TestExportPDF:
    @pytest.fixture(scope="class")
    def some_kelas_id(self, admin_h):
        r = requests.get(f"{API}/kelas", headers=admin_h)
        kelas = r.json() if r.status_code == 200 else []
        if not kelas:
            # seed one
            ta = requests.post(f"{API}/tahun_ajaran", headers=admin_h,
                              json={"nama": "TEST_TA", "aktif": True})
            if ta.status_code not in (200, 201):
                pytest.skip("No kelas seeded and cannot create")
            kr = requests.post(f"{API}/kelas", headers=admin_h,
                              json={"nama": "TEST_Kelas", "tahun_ajaran_id": ta.json()["id"]})
            if kr.status_code not in (200, 201):
                pytest.skip("Cannot seed kelas")
            return kr.json()["id"]
        return kelas[0]["id"]

    def test_export_guru_pdf(self, admin_h):
        f, t = _range_7d()
        r = requests.get(f"{API}/export/rekap-absensi-guru.pdf",
                        params={"from": f, "to": t}, headers=admin_h)
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/pdf")
        assert r.content[:4] == b"%PDF"

    def test_export_guru_pdf_with_guru_id(self, admin_h, guru_creds):
        f, t = _range_7d()
        r = requests.get(f"{API}/export/rekap-absensi-guru.pdf",
                        params={"from": f, "to": t, "guru_id": guru_creds["id"]}, headers=admin_h)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"

    def test_export_santri_pdf(self, admin_h, some_kelas_id):
        f, t = _range_bulan_ini()
        r = requests.get(f"{API}/export/rekap-absensi-santri.pdf",
                        params={"from": f, "to": t, "kelas_id": some_kelas_id}, headers=admin_h)
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/pdf")
        assert r.content[:4] == b"%PDF"


# ------- non-zero computation verification with real jadwal -------
class TestComputationWithJadwal:
    def test_total_sesi_computed_correctly(self, admin_h, guru_creds):
        """Create a jadwal on today's weekday and verify total_sesi >= 1 for 7-day range."""
        HARI_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
        today = date.today()
        hari_today = HARI_ID[today.weekday()]

        # Get or seed lookup data
        kelas = requests.get(f"{API}/kelas", headers=admin_h).json() or []
        mapel = requests.get(f"{API}/mapel", headers=admin_h).json() or []
        ta = requests.get(f"{API}/tahun_ajaran", headers=admin_h).json() or []
        if not ta:
            tr = requests.post(f"{API}/tahun_ajaran", headers=admin_h,
                              json={"nama": "TEST_TA_2099", "semester": "Ganjil",
                                    "tanggal_mulai": "2099-01-01", "tanggal_selesai": "2099-06-30"})
            if tr.status_code not in (200, 201):
                pytest.skip(f"seed ta failed: {tr.text}")
            ta = [tr.json()]
        if not kelas:
            kr = requests.post(f"{API}/kelas", headers=admin_h,
                              json={"nama": "TEST_Kelas", "tingkat": "1",
                                    "tahun_ajaran_id": ta[0]["id"]})
            if kr.status_code not in (200, 201):
                pytest.skip(f"seed kelas failed: {kr.text}")
            kelas = [kr.json()]
        if not mapel:
            mr = requests.post(f"{API}/mapel", headers=admin_h,
                              json={"nama": "TEST_Mapel", "kode": "TST",
                                    "tahun_ajaran_id": ta[0]["id"]})
            if mr.status_code not in (200, 201):
                pytest.skip(f"seed mapel failed: {mr.text}")
            mapel = [mr.json()]

        jadwal_payload = {
            "hari": hari_today,
            "jam_mulai": "07:00", "jam_selesai": "08:00",
            "kelas_id": kelas[0]["id"], "mapel_id": mapel[0]["id"],
            "guru_id": guru_creds["id"], "tahun_ajaran_id": ta[0]["id"],
        }
        jr = requests.post(f"{API}/jadwal", headers=admin_h, json=jadwal_payload)
        if jr.status_code not in (200, 201):
            pytest.skip(f"Could not create jadwal: {jr.status_code} {jr.text}")
        jadwal_id = jr.json().get("id")

        try:
            f, t = _range_7d()
            r = requests.get(f"{API}/rekap-absensi-guru",
                             params={"from": f, "to": t, "guru_id": guru_creds["id"]},
                             headers=admin_h)
            assert r.status_code == 200
            row = r.json()["rows"][0]
            # today is in range, one weekday match -> at least 1 sesi (unless today is 'libur')
            assert row["total_sesi"] >= 1, f"Expected total_sesi>=1, got {row}"
            assert row["belum_absen"] == max(0, row["total_sesi"] - row["sudah_absen"])
        finally:
            if jadwal_id:
                requests.delete(f"{API}/jadwal/{jadwal_id}", headers=admin_h)


@pytest.fixture(scope="module", autouse=True)
def _cleanup(request, admin_h):
    yield
    # best-effort delete test guru
    try:
        gc = request.node.session._fixture_manager  # noqa - no simple hook; skip
    except Exception:
        pass
