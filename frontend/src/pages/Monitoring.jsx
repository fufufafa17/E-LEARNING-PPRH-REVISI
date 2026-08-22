import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, TextInput, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { ArrowClockwise, Eye, CheckCircle, Warning, Clock, MoonStars } from "@phosphor-icons/react";

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function Monitoring() {
  const [tanggal, setTanggal] = useState(todayISO());
  const [data, setData] = useState({ rows: [], summary: {}, threshold_min: 10 });
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get(`/monitoring-kbm?tanggal=${tanggal}`);
      setData(r.data);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tanggal]);
  useEffect(() => {
    if (tanggal !== todayISO()) return;
    const iv = setInterval(load, 60000);
    return () => clearInterval(iv);
    // eslint-disable-next-line
  }, [tanggal]);

  const s = data.summary || {};
  const pill = (st, mins) => {
    if (st === "on_time") return <Pill variant="hadir"><CheckCircle size={12} weight="bold" /> Tepat Waktu</Pill>;
    if (st === "late") return <Pill variant="terlambat"><Warning size={12} weight="bold" /> Terlambat {mins}m</Pill>;
    if (st === "belum_absen") return <Pill variant="rejected"><Warning size={12} weight="bold" /> Belum Absen</Pill>;
    if (st === "missed") return <Pill variant="rejected">Lewat / Tidak Absen</Pill>;
    if (st === "belum_mulai") return <Pill variant="belum"><Clock size={12} weight="bold" /> Belum Mulai</Pill>;
    return <Pill variant="belum">-</Pill>;
  };

  return (
    <div>
      <Section
        title="Monitoring KBM"
        subtitle={`Pantau kehadiran guru hari ini. Threshold terlambat: > ${data.threshold_min} menit`}
        right={
          <div className="flex gap-2 items-end">
            <TextInput type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} testId="monitoring-tanggal" />
            <Btn variant="outline" onClick={load}><ArrowClockwise size={16} weight="bold" /> Refresh</Btn>
          </div>
        }
      >
        {data.libur && (
          <div className="card-flat p-6 mb-6 border-l-4 border-l-[#eab308]">
            <div className="flex items-center gap-3">
              <MoonStars size={24} weight="bold" className="text-[#eab308]" />
              <div>
                <div className="font-display text-lg">Hari Libur</div>
                <div className="text-sm text-[#6b6a63]">{data.libur_keterangan}</div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          {[
            { k: "on_time", label: "Tepat Waktu", val: s.on_time || 0, color: "text-emerald-600" },
            { k: "late", label: "Terlambat", val: s.late || 0, color: "text-orange-600" },
            { k: "belum_absen", label: "Belum Absen", val: s.belum_absen || 0, color: "text-rose-600" },
            { k: "belum_mulai", label: "Belum Mulai", val: s.belum_mulai || 0, color: "text-zinc-500" },
            { k: "total", label: "Total Jadwal", val: s.total || 0, color: "text-[#2B5238]" },
          ].map(c => (
            <div key={c.k} className="card-flat p-4">
              <div className="text-[10px] uppercase tracking-wider text-[#6b6a63]">{c.label}</div>
              <div className={`font-display text-4xl mt-1 ${c.color}`}>{c.val}</div>
            </div>
          ))}
        </div>

        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-[#f4f2ec] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Jam</th>
                <th className="p-4 text-xs uppercase font-semibold">Guru</th>
                <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
                <th className="p-4 text-xs uppercase font-semibold">Kelas</th>
                <th className="p-4 text-xs uppercase font-semibold">Status</th>
                <th className="p-4 text-xs uppercase font-semibold">Absen Pukul</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="p-8 text-center text-[#6b6a63]">Memuat…</td></tr>}
              {!loading && data.rows.map((r, i) => (
                <tr key={r.jadwal_id} className={i % 2 ? "bg-[#fafaf7]" : "bg-white"}>
                  <td className="p-4 font-mono text-sm whitespace-nowrap">{r.jam_mulai} – {r.jam_selesai}</td>
                  <td className="p-4 font-medium">{r.guru_nama}</td>
                  <td className="p-4">{r.mapel_nama}</td>
                  <td className="p-4">{r.kelas_nama}</td>
                  <td className="p-4">{pill(r.status, r.minutes_late)}</td>
                  <td className="p-4 text-xs text-[#6b6a63] whitespace-nowrap">
                    {r.absen_at ? new Date(r.absen_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-"}
                  </td>
                  <td className="p-4">
                    {r.selfie_path && (
                      <button
                        className="h-9 w-9 rounded-lg border border-[#ececea] flex items-center justify-center"
                        onClick={() => setPreview(r.selfie_path)}
                        data-testid={`monitor-selfie-${r.jadwal_id}`}
                      >
                        <Eye size={16} weight="bold" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && data.rows.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-[#6b6a63]">
                  {data.libur ? "Hari libur — tidak ada jadwal aktif" : "Tidak ada jadwal pada hari ini"}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {preview && <SelfieOverlay path={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function SelfieOverlay({ path, onClose }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let u;
    api.get(`/files?path=${encodeURIComponent(path)}`, { responseType: "blob" })
      .then((r) => { u = URL.createObjectURL(r.data); setUrl(u); })
      .catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [path]);
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      {url && <img src={url} alt="selfie" className="max-h-[90vh] max-w-[90vw] rounded-lg" />}
    </div>
  );
}
