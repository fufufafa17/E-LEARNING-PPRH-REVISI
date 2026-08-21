import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, TextInput, Select, Pill } from "@/components/kit";
import { toast } from "sonner";
import { Plus, CheckCircle, XCircle } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

export default function Izin() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [users, setUsers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [review, setReview] = useState(null);

  const load = async () => {
    const r = await api.get("/izin");
    setRows(r.data);
    if (user.role === "admin") {
      const u = await api.get("/users");
      setUsers(u.data.filter(x => x.role === "guru"));
    }
  };
  useEffect(() => { load(); }, []);

  const statusPill = (s) => {
    if (s === "approved") return <Pill variant="approved">Disetujui</Pill>;
    if (s === "rejected") return <Pill variant="rejected">Ditolak</Pill>;
    return <Pill variant="menunggu">Menunggu</Pill>;
  };

  return (
    <div>
      <Section
        title="Izin Guru"
        subtitle={user.role === "admin" ? "Review ajuan izin & tunjuk pengganti" : "Ajuan izin Anda"}
        right={
          user.role !== "admin" && (
            <Btn onClick={() => setShowForm(true)} data-testid="izin-add-btn">
              <Plus size={16} weight="bold" /> Ajukan Izin
            </Btn>
          )
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                {user.role === "admin" && <th className="p-4 text-xs uppercase font-semibold">Guru</th>}
                <th className="p-4 text-xs uppercase font-semibold">Tanggal</th>
                <th className="p-4 text-xs uppercase font-semibold">Alasan</th>
                <th className="p-4 text-xs uppercase font-semibold">Status</th>
                <th className="p-4 text-xs uppercase font-semibold">Pengganti</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  {user.role === "admin" && <td className="p-4 font-medium">{r.guru_nama}</td>}
                  <td className="p-4">{r.tanggal_mulai} — {r.tanggal_selesai}</td>
                  <td className="p-4 text-[#5c5a52] max-w-xs truncate">{r.alasan}</td>
                  <td className="p-4">{statusPill(r.status)}</td>
                  <td className="p-4">{users.find(u => u.id === r.pengganti_id)?.name || "-"}</td>
                  <td className="p-4 text-right">
                    {user.role === "admin" && r.status === "menunggu" && (
                      <Btn onClick={() => setReview(r)} className="!h-9 !px-3 !text-xs" data-testid={`izin-review-${r.id}`}>Review</Btn>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-[#5c5a52]">Belum ada ajuan izin</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showForm && <IzinForm onClose={() => setShowForm(false)} onDone={() => { setShowForm(false); load(); }} />}
      {review && <ReviewIzin izin={review} guru={users} onClose={() => setReview(null)} onDone={() => { setReview(null); load(); }} />}
    </div>
  );
}

function IzinForm({ onClose, onDone }) {
  const [f, setF] = useState({ tanggal_mulai: "", tanggal_selesai: "", alasan: "" });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let lampiran = null;
      if (file) {
        const fd = new FormData(); fd.append("file", file);
        const r = await api.post("/izin/upload", fd);
        lampiran = r.data.path;
      }
      await api.post("/izin", { ...f, lampiran_path: lampiran });
      toast.success("Ajuan izin terkirim"); onDone();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg">
        <h3 className="font-display text-2xl mb-4">Ajukan Izin</h3>
        <div className="grid grid-cols-2 gap-4">
          <TextInput label="Tanggal Mulai" type="date" required value={f.tanggal_mulai} onChange={(e) => setF({ ...f, tanggal_mulai: e.target.value })} testId="izin-mulai" />
          <TextInput label="Tanggal Selesai" type="date" required value={f.tanggal_selesai} onChange={(e) => setF({ ...f, tanggal_selesai: e.target.value })} testId="izin-selesai" />
        </div>
        <div className="mt-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">Alasan</label>
          <textarea required rows={3} value={f.alasan} onChange={(e) => setF({ ...f, alasan: e.target.value })} className="w-full p-3 rounded-lg border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238]" data-testid="izin-alasan" />
        </div>
        <div className="mt-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">Lampiran (opsional · PDF/JPG/PNG · maks 10MB)</label>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files[0])} className="w-full text-sm" />
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit" disabled={saving} data-testid="izin-save">Kirim</Btn>
        </div>
      </form>
    </div>
  );
}

function ReviewIzin({ izin, guru, onClose, onDone }) {
  const [pengganti, setPengganti] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const doit = async (action) => {
    setSaving(true);
    try {
      await api.put(`/izin/${izin.id}/review`, { action, pengganti_id: pengganti || null, note });
      toast.success(action === "approve" ? "Izin disetujui" : "Izin ditolak");
      onDone();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-6 w-full max-w-md">
        <h3 className="font-display text-2xl mb-4">Review Izin</h3>
        <div className="text-sm text-[#5c5a52] mb-4 space-y-1">
          <div><b>Guru:</b> {izin.guru_nama}</div>
          <div><b>Tanggal:</b> {izin.tanggal_mulai} — {izin.tanggal_selesai}</div>
          <div><b>Alasan:</b> {izin.alasan}</div>
        </div>
        <Select label="Tunjuk Guru Pengganti (opsional)" value={pengganti} onChange={(e) => setPengganti(e.target.value)} testId="izin-pengganti">
          <option value="">— Tidak ditunjuk —</option>
          {guru.filter(g => g.id !== izin.guru_id).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
        <div className="mt-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">Catatan</label>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full p-3 rounded-lg border border-[#e2dccf]" />
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="danger" onClick={() => doit("reject")} disabled={saving}><XCircle size={16} weight="bold" /> Tolak</Btn>
          <Btn onClick={() => doit("approve")} disabled={saving}><CheckCircle size={16} weight="bold" /> Setujui</Btn>
        </div>
      </div>
    </div>
  );
}
