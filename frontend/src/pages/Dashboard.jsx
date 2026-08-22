import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Card, Section, Pill } from "@/components/kit";
import { Link } from "react-router-dom";
import {
  Users,
  BookOpenText,
  ClipboardText,
  Envelope,
  ChalkboardTeacher,
  FileText,
  ArrowRight,
} from "@phosphor-icons/react";

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({});

  useEffect(() => {
    api.get("/dashboard/stats").then((r) => setStats(r.data)).catch(() => {});
  }, []);

  if (user?.role === "admin") return <AdminDash stats={stats} />;
  return <GuruDash stats={stats} user={user} />;
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="card-flat p-5">
      <div className="flex items-center gap-3 text-[#5c5a52] text-xs uppercase tracking-wider mb-3">
        <Icon size={18} weight="bold" />
        {label}
      </div>
      <div className={`font-display text-4xl ${accent ? "text-[#d47b36]" : ""}`}>{value ?? "—"}</div>
    </div>
  );
}

function AdminDash({ stats }) {
  return (
    <div>
      <Section title="Dasbor Admin" subtitle="Ringkasan aktivitas hari ini">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard icon={Users} label="Total Guru" value={stats.total_guru} />
          <StatCard icon={BookOpenText} label="Total Kelas" value={stats.total_kelas} />
          <StatCard icon={FileText} label="Total Mapel" value={stats.total_mapel} />
          <StatCard icon={ClipboardText} label="Soal Menunggu Review" value={stats.ujian_menunggu} accent />
          <StatCard icon={Envelope} label="Izin Menunggu" value={stats.izin_menunggu} accent />
          <StatCard icon={ChalkboardTeacher} label="Guru Sudah Absen Hari Ini" value={stats.absensi_guru_hari_ini} />
        </div>
      </Section>
      <Section title="Aksi Cepat">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { to: "/users", title: "Kelola Pengguna", desc: "Tambah guru & wali kelas" },
            { to: "/master-data", title: "Data Master", desc: "Tahun ajaran, kelas, mapel, bobot nilai" },
            { to: "/rekap-soal", title: "Rekap Setor Soal", desc: "Pantau progres UTS/UAS" },
            { to: "/ujian", title: "Review Soal", desc: "Approve atau minta revisi" },
            { to: "/izin", title: "Izin Guru", desc: "Setujui izin & tunjuk pengganti" },
            { to: "/audit-log", title: "Audit Log", desc: "Jejak semua aksi sensitif" },
          ].map((a) => (
            <Link key={a.to} to={a.to} className="card-flat p-6 hover:-translate-y-0.5 transition-transform">
              <div className="flex items-center justify-between mb-2">
                <div className="font-display text-lg">{a.title}</div>
                <ArrowRight size={18} weight="bold" />
              </div>
              <div className="text-sm text-[#5c5a52]">{a.desc}</div>
            </Link>
          ))}
        </div>
      </Section>
    </div>
  );
}

function GuruDash({ stats, user }) {
  return (
    <div>
      <Section
        title={`Assalamu'alaikum, ${user?.name || "Ustadz"}`}
        subtitle={user?.is_wali_kelas ? "Anda juga terdaftar sebagai Wali Kelas" : "Selamat mengajar hari ini"}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={ChalkboardTeacher} label="Jadwal Saya" value={stats.jadwal_hari_ini} />
          <StatCard icon={FileText} label="Soal Terupload" value={stats.ujian_saya} />
          <StatCard icon={ClipboardText} label="Soal Approved" value={stats.ujian_approved} />
          <StatCard icon={Envelope} label="Notif Baru" value={stats.notif_belum_dibaca} accent />
        </div>
      </Section>

      <Section title="Aksi Harian" subtitle="Ketuk salah satu untuk mulai">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Link to="/kbm" className="card-flat p-8 hover:-translate-y-0.5 transition-transform bg-[#2B5238] text-white border-transparent">
            <ChalkboardTeacher size={32} weight="bold" className="mb-3" />
            <div className="font-display text-2xl mb-1">KBM Harian</div>
            <div className="text-sm text-white/80">Absen selfie, absen santri, materi & tugas</div>
          </Link>
          <Link to="/ujian" className="card-flat p-8 hover:-translate-y-0.5 transition-transform">
            <FileText size={32} weight="bold" className="mb-3 text-[#d47b36]" />
            <div className="font-display text-2xl mb-1">Setor Soal UTS/UAS</div>
            <div className="text-sm text-[#5c5a52]">Upload soal untuk direview admin</div>
          </Link>
          <Link to="/kelas" className="card-flat p-8 hover:-translate-y-0.5 transition-transform">
            <BookOpenText size={32} weight="bold" className="mb-3" />
            <div className="font-display text-2xl mb-1">Wali Kelas</div>
            <div className="text-sm text-[#5c5a52]">Rekap absensi & nilai per kelas</div>
          </Link>
          <Link to="/izin" className="card-flat p-8 hover:-translate-y-0.5 transition-transform">
            <Envelope size={32} weight="bold" className="mb-3" />
            <div className="font-display text-2xl mb-1">Ajukan Izin</div>
            <div className="text-sm text-[#5c5a52]">Kirim ajuan + lampiran</div>
          </Link>
        </div>
      </Section>
    </div>
  );
}
