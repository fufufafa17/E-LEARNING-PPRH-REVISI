import React, { useEffect, useState, useMemo } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, Select, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

export default function RekapNilai() {
  const { user } = useAuth();
  const [kelas, setKelas] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [jadwal, setJadwal] = useState([]);
  const [kelasId, setKelasId] = useState("");
  const [mapelId, setMapelId] = useState("");
  const [kind, setKind] = useState("all");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const [k, m, j] = await Promise.all([api.get("/kelas"), api.get("/mapel"), api.get("/jadwal")]);
      setKelas(k.data); setMapel(m.data); setJadwal(j.data);
    })();
  }, []);

  const allowedKelas = useMemo(() => {
    if (user.role === "admin") return kelas;
    const myJadwal = jadwal.filter(j => j.guru_id === user.id);
    const ids = new Set(myJadwal.map(j => j.kelas_id));
    if (user.is_wali_kelas && user.wali_kelas_id) ids.add(user.wali_kelas_id);
    return kelas.filter(k => ids.has(k.id));
  }, [kelas, jadwal, user]);

  const allowedMapel = useMemo(() => {
    if (!kelasId) return mapel;
    if (user.role === "admin") return mapel;
    if (user.is_wali_kelas && user.wali_kelas_id === kelasId) {
      const ids = new Set(jadwal.filter(j => j.kelas_id === kelasId).map(j => j.mapel_id));
      return mapel.filter(m => ids.has(m.id));
    }
    const myMapel = new Set(jadwal.filter(j => j.guru_id === user.id && j.kelas_id === kelasId).map(j => j.mapel_id));
    return mapel.filter(m => myMapel.has(m.id));
  }, [mapel, jadwal, kelasId, user]);

  useEffect(() => { if (allowedKelas.length && !kelasId) setKelasId(allowedKelas[0].id); }, [allowedKelas, kelasId]);
  useEffect(() => { if (mapelId && !allowedMapel.find(m => m.id === mapelId)) setMapelId(""); }, [allowedMapel, mapelId]);

  const load = async () => {
    if (!kelasId) return;
    setLoading(true);
    try {
      const q = new URLSearchParams({ kelas_id: kelasId });
      if (mapelId) q.set("mapel_id", mapelId);
      const r = await api.get(`/rekap-nilai?${q.toString()}`);
      setRows(r.data.rows);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [kelasId, mapelId]);

  const filteredRows = rows.filter(r => kind === "all" || r.kind === kind);
  const perSantri = useMemo(() => {
    const map = {};
    for (const r of filteredRows) {
      if (!map[r.santri_id]) map[r.santri_id] = { nama: r.santri_nama, nis: r.santri_nis, entries: {} };
      const key = `${r.mapel_nama}::${r.kind}`;
      if (!map[r.santri_id].entries[key]) map[r.santri_id].entries[key] = { mapel: r.mapel_nama, kind: r.kind, values: [] };
      map[r.santri_id].entries[key].values.push(r.nilai);
    }
    return Object.values(map).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [filteredRows]);

  if (allowedKelas.length === 0) {
    return <EmptyState title="Belum ada kelas yang diampu" hint="Admin belum menugaskan Anda ke kelas manapun" />;
  }

  return (
    <div>
      <Section
        title="Rekap Nilai"
        subtitle={
          user.role === "admin"
            ? "Semua nilai — filter per kelas, mapel, jenis"
            : (user.is_wali_kelas ? "Kelas asuh (semua mapel) + mapel yang Anda ampu di kelas lain" : "Hanya kelas & mapel yang Anda ampu")
        }
        right={
          <div className="flex gap-2 flex-wrap items-end">
            <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} testId="rekap-nilai-kelas">
              {allowedKelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
            </Select>
            <Select label="Mapel" value={mapelId} onChange={(e) => setMapelId(e.target.value)} testId="rekap-nilai-mapel">
              <option value="">Semua Mapel</option>
              {allowedMapel.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
            </Select>
            <Select label="Jenis" value={kind} onChange={(e) => setKind(e.target.value)} testId="rekap-nilai-kind">
              <option value="all">Semua</option>
              <option value="tugas">Tugas</option>
              <option value="uts">UTS</option>
              <option value="uas">UAS</option>
            </Select>
          </div>
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Santri</th>
                <th className="p-4 text-xs uppercase font-semibold">NIS</th>
                <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
                <th className="p-4 text-xs uppercase font-semibold">Jenis</th>
                <th className="p-4 text-xs uppercase font-semibold">Rata-Rata</th>
                <th className="p-4 text-xs uppercase font-semibold">Jumlah Entri</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
              {!loading && perSantri.flatMap((s, si) => Object.values(s.entries).map((e, ei) => {
                const avg = (e.values.reduce((a, b) => a + b, 0) / e.values.length).toFixed(1);
                const idx = si * 100 + ei;
                const pv = e.kind === "tugas" ? "hadir" : e.kind === "uts" ? "sakit" : "terlambat";
                return (
                  <tr key={`${s.nis}-${e.mapel}-${e.kind}`} className={idx % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                    <td className="p-4 font-medium">{s.nama}</td>
                    <td className="p-4">{s.nis}</td>
                    <td className="p-4">{e.mapel}</td>
                    <td className="p-4"><Pill variant={pv}>{e.kind.toUpperCase()}</Pill></td>
                    <td className="p-4 font-semibold">{avg}</td>
                    <td className="p-4 text-xs text-[#5c5a52]">{e.values.length}</td>
                  </tr>
                );
              }))}
              {!loading && perSantri.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-[#5c5a52]">Belum ada nilai yang cocok filter</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
