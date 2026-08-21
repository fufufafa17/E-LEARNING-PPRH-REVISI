# PRD — Sistem E-Learning TMI Riyadhul Huda

## Original Problem
Web app back-office pesantren untuk digitalisasi administrasi akademik. Santri tidak berinteraksi (dilarang bawa alat komunikasi); ujian/tugas tetap manual di kertas. Sistem menyimpan file soal, mengatur approval, dan menampung nilai akhir.

## Architecture
- **Frontend**: React 19 + TailwindCSS + Shadcn/UI. Fonts: Fraunces (display) + DM Sans. Palette: bone-white `#F5F3EC` + Deep Forest `#2B5238` + accent `#D47B36`. Icons: `@phosphor-icons/react`.
- **Backend**: FastAPI (single `server.py`) + Motor async MongoDB, JWT (PyJWT + bcrypt), ReportLab for PDF.
- **Storage**: Emergent Object Storage (path prefix `tmi-rh-elearning/`), soft-delete via DB metadata.
- **Auth**: Email/password JWT (1-day). Single active session per user (session_id in DB + JWT).
- **RBAC**: `admin` full-access; `guru` limited; `is_wali_kelas` flag adds read-only class rekap.

## User Personas
- **Admin (Kurikulum/TU)** — manage users, master data, approve soal, review izin, monitor rekap.
- **Guru** — daily KBM (selfie absen, absen santri, materi, tugas, nilai), setor soal ujian, ajukan izin.
- **Wali Kelas** — guru dengan hak baca rekap kelasnya (absensi/nilai) + export PDF.
- **Santri** — TIDAK punya akun.

## Implemented (2026-02-21)
- **Auth**: login/logout/me, single-session enforcement, admin seeded from `.env` (email = `salamalfi612@gmail.com`), password refresh-on-change.
- **User management**: CRUD Admin/Guru, flag wali kelas + kelas asuh.
- **Master data**: Tahun Ajaran (+ bobot Tugas/UTS/UAS + deadline setor UTS/UAS), Kelas, Mapel, Santri, Kalender Akademik (libur/hari penting), Jadwal.
- **KBM**: WebRTC selfie absen guru; absensi santri 5-status + shortcut "Semua Hadir" (audit-logged); tolak absen di tanggal libur; upload materi & tugas + input nilai.
- **Ujian UTS/UAS**: upload PDF wajib (JPG/PNG opsional, **DOCX ditolak** 400), 10MB cap, re-upload menimpa & reset status, alur review admin (approve / reject wajib catatan), download for print, input nilai per periode.
- **Rekap Soal**: tabel status per (guru,mapel,kelas) + progress bar, flag "Terlambat" otomatis via deadline, kirim pengingat in-app massal, filter periode/TA, export PDF.
- **Wali Kelas / Kelas view**: rekap absen 5-status + rata-rata tugas/UTS/UAS per santri, export PDF absensi & nilai.
- **Izin guru**: ajukan + lampiran, review admin (approve/reject + tunjuk pengganti), notifikasi ke guru & pengganti.
- **Notifikasi in-app**: bell + badge unread + mark-read/all.
- **Audit log**: user CRUD, master CRUD, absensi + shortcut, materi/tugas/nilai/ujian upload/review/download admin, izin, holiday-mark.
- **Export PDF**: rekap soal, rekap absensi, rekap nilai (ReportLab, brand-colored).
- **Backend tests**: 30/30 pass (`/app/backend/tests/backend_test.py`).

## Backlog / P0-P2
- **P1**: Tandai libur mendadak dari admin UI (endpoint `/api/kalender` sudah siap, cukup shortcut button di dashboard).
- **P1**: Filter guru/mapel/kelas di menu Rekap Soal (endpoint sudah return semua fields).
- **P2**: Retensi file otomatis (selfie 6bln, soal 2 tahun, tugas 1 semester, izin/materi 1 tahun) — perlu scheduled job.
- **P2**: Rate limiting login (brute force lockout).
- **P2**: Split `server.py` menjadi routers/ jika kode terus tumbuh.
- **Future**: Akun wali santri, notifikasi WhatsApp, bank soal terpusat, mobile app.

## Credentials
- Admin default: `salamalfi612@gmail.com` / `admin123` (di `/app/backend/.env`, dokumentasi di `/app/memory/test_credentials.md`).
