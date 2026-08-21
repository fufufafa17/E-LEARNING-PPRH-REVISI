import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Select, Pill, Btn, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { DownloadSimple } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

export default function KelasView() {
  const { user } = useAuth();
  const [kelas, setKelas] = useState([]);
  const [selected, setSelected] = useState("");
  const [santri, setSantri] = useState([]);
  const [absen, setAbsen] = useState([]);
  const [nilai, setNilai] = useState([]);

  useEffect(() => {
    api.get("/kelas").then(r => {
      let list = r.data;
      if (user.role === "guru") {
        if (user.is_wali_kelas && user.wali_kelas_id) list = list.filter(k => k.id === user.wali_kelas_id);
      }
      setKelas(list);
      if (list[0]) setSelected(list[0].id);
    });
  }, [user]);

  const load = async () => {
    if (!selected) return;
    const [s, a, n] = await Promise.all([
      api.get("/santri"),
      api.get(`/absensi-santri?kelas_id=${selected}`),
      api.get("/nilai"),
    ]);
    setSantri(s.data.filter(x => x.kelas_id === selected));
    setAbsen(a.data);
    setNilai(n.data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [selected]);

  const rekapAbsen = (santriId) => {
    const counts = { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0, Terlambat: 0 };
    absen.forEach(a => a.items?.forEach(it => { if (it.santri_id === santriId && counts[it.status] != null) counts[it.status]++; }));
    return counts;
  };
  const rekapNilai = (santriId) => {
    const t = nilai.filter(n => n.santri_id === santriId);
    const avg = (kind) => {
      const vals = t.filter(n => n.kind === kind).map(n => n.nilai);
      return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : "-";
    };
    return { tugas: avg("tugas"), uts: avg("uts"), uas: avg("uas") };
  };

  const exportAbsensi = async () => {
    try {
      const r = await api.get(`/export/rekap-absensi.pdf?kelas_id=${selected}`, { responseType: "blob" });
      const u = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = u; a.download = "rekap-absensi.pdf"; a.click();
      URL.revokeObjectURL(u);
    } catch (e) { toast.error(fmtError(e)); }
  };
  const exportNilai = async () => {
    try {
      const r = await api.get(`/export/rekap-nilai.pdf?kelas_id=${selected}`, { responseType: "blob" });
      const u = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = u; a.download = "rekap-nilai.pdf"; a.click();
      URL.revokeObjectURL(u);
    } catch (e) { toast.error(fmtError(e)); }
  };

  if (!kelas.length) return <EmptyState title="Belum ada kelas yang ditugaskan" hint="Jika Anda Wali Kelas, pastikan kelas Anda sudah di-set oleh Admin." />;

  return (
    <div>
      <Section
        title="Rekap Kelas"
        subtitle="Absensi & nilai per santri (read-only)"
        right={
          <div className="flex gap-2 items-end">
            <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
              {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
            </Select>
            <Btn variant="outline" onClick={exportAbsensi}><DownloadSimple size={16} weight="bold" /> PDF Absensi</Btn>
            <Btn variant="outline" onClick={exportNilai}><DownloadSimple size={16} weight="bold" /> PDF Nilai</Btn>
          </div>
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Santri</th>
                <th className="p-4 text-xs uppercase font-semibold">NIS</th>
                <th className="p-4 text-xs uppercase font-semibold">Hadir / Izin / Sakit / Alpa / Telat</th>
                <th className="p-4 text-xs uppercase font-semibold">Rata Tugas</th>
                <th className="p-4 text-xs uppercase font-semibold">Rata UTS</th>
                <th className="p-4 text-xs uppercase font-semibold">Rata UAS</th>
              </tr>
            </thead>
            <tbody>
              {santri.map((s, i) => {
                const a = rekapAbsen(s.id), n = rekapNilai(s.id);
                return (
                  <tr key={s.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                    <td className="p-4 font-medium">{s.nama}</td>
                    <td className="p-4">{s.nis}</td>
                    <td className="p-4 text-xs">
                      <span className="mr-2">{a.Hadir}</span>·
                      <span className="mx-2">{a.Izin}</span>·
                      <span className="mx-2">{a.Sakit}</span>·
                      <span className="mx-2 text-[#872727]">{a.Alpa}</span>·
                      <span className="mx-2">{a.Terlambat}</span>
                    </td>
                    <td className="p-4">{n.tugas}</td>
                    <td className="p-4">{n.uts}</td>
                    <td className="p-4">{n.uas}</td>
                  </tr>
                );
              })}
              {santri.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-[#5c5a52]">Kelas ini belum memiliki santri</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
