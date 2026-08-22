import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, TextInput, Select, Pill } from "@/components/kit";
import { toast } from "sonner";
import { Plus, PencilSimple, Trash } from "@phosphor-icons/react";

const JENIS_OPTIONS = [
  { value: "libur", label: "Libur", variant: "izin" },
  { value: "uts", label: "UTS", variant: "sakit" },
  { value: "uas", label: "UAS", variant: "terlambat" },
  { value: "rapot", label: "Pembagian Rapot", variant: "hadir" },
  { value: "kegiatan", label: "Kegiatan", variant: "menunggu" },
  { value: "penting", label: "Hari Penting", variant: "hadir" },
];

export default function KalenderAkademik() {
  const [rows, setRows] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [edit, setEdit] = useState(null);

  const load = async () => {
    const r = await api.get("/kalender");
    setRows([...r.data].sort((a, b) => (a.tanggal > b.tanggal ? 1 : -1)));
  };
  useEffect(() => { load(); }, []);

  const save = async (payload) => {
    try {
      if (edit) await api.put(`/kalender/${edit.id}`, payload);
      else await api.post("/kalender", payload);
      toast.success("Tersimpan");
      setShowForm(false); setEdit(null); load();
    } catch (e) { toast.error(fmtError(e)); }
  };

  const del = async (id) => {
    if (!window.confirm("Hapus event kalender?")) return;
    try { await api.delete(`/kalender/${id}`); toast.success("Dihapus"); load(); }
    catch (e) { toast.error(fmtError(e)); }
  };

  return (
    <div>
      <Section
        title="Kalender Akademik"
        subtitle="Jadwalkan UTS, UAS, pembagian rapot, libur, & kegiatan penting sepanjang tahun ajaran"
        right={
          <Btn onClick={() => { setEdit(null); setShowForm(true); }} data-testid="kalender-add">
            <Plus size={16} weight="bold" /> Tambah Event
          </Btn>
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Tanggal</th>
                <th className="p-4 text-xs uppercase font-semibold">Jenis</th>
                <th className="p-4 text-xs uppercase font-semibold">Keterangan</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const j = JENIS_OPTIONS.find(x => x.value === r.jenis) || { label: r.jenis, variant: "belum" };
                return (
                  <tr key={r.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                    <td className="p-4 font-mono">{r.tanggal}</td>
                    <td className="p-4"><Pill variant={j.variant}>{j.label}</Pill></td>
                    <td className="p-4">{r.keterangan}</td>
                    <td className="p-4 text-right">
                      <div className="inline-flex gap-2">
                        <button className="h-9 w-9 rounded-lg border border-[#e2dccf] flex items-center justify-center" onClick={() => { setEdit(r); setShowForm(true); }}>
                          <PencilSimple size={16} weight="bold" />
                        </button>
                        <button className="h-9 w-9 rounded-lg border border-[#e2dccf] text-[#872727] flex items-center justify-center" onClick={() => del(r.id)}>
                          <Trash size={16} weight="bold" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="p-8 text-center text-[#5c5a52]">Belum ada event kalender akademik</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showForm && (
        <KalenderForm
          initial={edit || { tanggal: "", jenis: "libur", keterangan: "" }}
          onClose={() => { setShowForm(false); setEdit(null); }}
          onSave={save}
        />
      )}
    </div>
  );
}

function KalenderForm({ initial, onClose, onSave }) {
  const [f, setF] = useState(initial);
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSave(f); }} className="card-flat p-6 w-full max-w-lg" data-testid="kalender-form">
        <h3 className="font-display text-2xl mb-5">{initial.id ? "Ubah" : "Tambah"} Event</h3>
        <div className="grid grid-cols-2 gap-4">
          <TextInput label="Tanggal" type="date" value={f.tanggal} onChange={s("tanggal")} required testId="kalender-tanggal" />
          <Select label="Jenis" value={f.jenis} onChange={s("jenis")} testId="kalender-jenis">
            {JENIS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <div className="col-span-2">
            <TextInput label="Keterangan" required value={f.keterangan} onChange={s("keterangan")} />
          </div>
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit" data-testid="kalender-save">Simpan</Btn>
        </div>
      </form>
    </div>
  );
}
