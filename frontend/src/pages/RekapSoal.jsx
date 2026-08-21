import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, Select, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { Bell, DownloadSimple } from "@phosphor-icons/react";

export default function RekapSoal() {
  const [ta, setTa] = useState([]);
  const [taId, setTaId] = useState("");
  const [periode, setPeriode] = useState("UTS");
  const [data, setData] = useState({ rows: [], total: 0, approved: 0, deadline: null });
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState({});

  useEffect(() => {
    api.get("/tahun_ajaran").then(r => {
      setTa(r.data);
      const active = r.data.find(x => x.active);
      if (active) setTaId(active.id);
      else if (r.data[0]) setTaId(r.data[0].id);
    });
  }, []);

  const load = async () => {
    if (!taId) return;
    setLoading(true);
    try {
      const r = await api.get(`/rekap-soal?tahun_ajaran_id=${taId}&periode=${periode}`);
      setData(r.data);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [taId, periode]);

  const belumIds = [...new Set(data.rows.filter(r => r.status === "belum" || r.status === "terlambat").map(r => r.guru_id))];
  const toReminderIds = Object.entries(selected).filter(([, v]) => v).map(([k]) => k);

  const kirimReminder = async () => {
    if (!toReminderIds.length) { toast.error("Pilih guru dulu"); return; }
    try {
      await api.post("/rekap-soal/reminder", { guru_ids: toReminderIds, periode, tahun_ajaran_id: taId });
      toast.success(`Pengingat dikirim ke ${toReminderIds.length} guru`);
      setSelected({});
    } catch (e) { toast.error(fmtError(e)); }
  };

  const exportPdf = async () => {
    const url = `${process.env.REACT_APP_BACKEND_URL}/api/export/rekap-soal.pdf?tahun_ajaran_id=${taId}&periode=${periode}`;
    try {
      const r = await api.get(`/export/rekap-soal.pdf?tahun_ajaran_id=${taId}&periode=${periode}`, { responseType: "blob" });
      const u = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = u; a.download = `rekap-soal-${periode}.pdf`; a.click();
      URL.revokeObjectURL(u);
    } catch (e) { toast.error(fmtError(e)); }
  };

  const progress = data.total ? Math.round((data.approved / data.total) * 100) : 0;
  const statusPill = (s) => {
    const m = { belum: "belum", menunggu_review: "menunggu", approved: "approved", rejected: "rejected", terlambat: "terlambat" };
    const l = { belum: "Belum", menunggu_review: "Menunggu Review", approved: "Approved", rejected: "Perlu Revisi", terlambat: "Terlambat" };
    return <Pill variant={m[s] || "belum"}>{l[s] || s}</Pill>;
  };

  return (
    <div>
      <Section
        title="Rekap Setor Soal UTS/UAS"
        subtitle="Pantau progres setoran per guru dan kirim pengingat"
        right={
          <div className="flex gap-2 flex-wrap items-end">
            <Select value={taId} onChange={(e) => setTaId(e.target.value)}>
              {ta.map(t => <option key={t.id} value={t.id}>{t.nama} - {t.semester}</option>)}
            </Select>
            <Select value={periode} onChange={(e) => setPeriode(e.target.value)}>
              <option>UTS</option><option>UAS</option>
            </Select>
            <Btn variant="outline" onClick={exportPdf} data-testid="rekap-export">
              <DownloadSimple size={16} weight="bold" /> Export PDF
            </Btn>
          </div>
        }
      >
        <div className="card-flat p-6 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-[#5c5a52]">Progres Setor</div>
              <div className="font-display text-3xl">{data.approved} <span className="text-[#5c5a52] text-lg">/ {data.total} Approved</span></div>
            </div>
            <div className="text-right">
              <div className="text-xs uppercase tracking-wider text-[#5c5a52]">Deadline Setor {periode}</div>
              <div className="font-display text-xl">{data.deadline || "Belum diatur"}</div>
            </div>
          </div>
          <div className="h-3 rounded-full bg-[#e2dccf] overflow-hidden">
            <div className="h-full bg-[#2B5238]" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="flex justify-end mb-3">
          <Btn onClick={kirimReminder} disabled={!toReminderIds.length} data-testid="rekap-reminder">
            <Bell size={16} weight="bold" /> Kirim Pengingat ({toReminderIds.length})
          </Btn>
        </div>

        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 w-10"></th>
                <th className="p-4 text-xs uppercase font-semibold">Guru</th>
                <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
                <th className="p-4 text-xs uppercase font-semibold">Kelas</th>
                <th className="p-4 text-xs uppercase font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
              {!loading && data.rows.map((r, i) => {
                const canRemind = r.status === "belum" || r.status === "terlambat";
                return (
                  <tr key={`${r.guru_id}-${r.mapel_id}-${r.kelas_id}`} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                    <td className="p-4">
                      {canRemind && (
                        <input
                          type="checkbox"
                          checked={!!selected[r.guru_id]}
                          onChange={(e) => setSelected({ ...selected, [r.guru_id]: e.target.checked })}
                          className="h-5 w-5"
                          data-testid={`rekap-check-${r.guru_id}`}
                        />
                      )}
                    </td>
                    <td className="p-4 font-medium">{r.guru_nama}</td>
                    <td className="p-4">{r.mapel_nama}</td>
                    <td className="p-4">{r.kelas_nama}</td>
                    <td className="p-4">{statusPill(r.status)}</td>
                  </tr>
                );
              })}
              {!loading && data.rows.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-[#5c5a52]">Belum ada jadwal untuk tahun ajaran ini</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
