import React, { useEffect, useState } from "react";
import { api, fmtError, filePreviewUrl } from "@/lib/api";
import { Section, Btn, Select, Pill, EmptyState, TextInput } from "@/components/kit";
import { toast } from "sonner";
import { UploadSimple, FileText, DownloadSimple, Eye, CheckCircle, XCircle } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

export default function Ujian() {
  const { user } = useAuth();
  const [ujians, setUjians] = useState([]);
  const [ta, setTa] = useState([]);
  const [kelas, setKelas] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [santri, setSantri] = useState([]);
  const [showUpload, setShowUpload] = useState(false);
  const [preview, setPreview] = useState(null);
  const [review, setReview] = useState(null);
  const [nilai, setNilai] = useState(null);

  const load = async () => {
    const [u, t, k, m, s] = await Promise.all([
      api.get("/ujian"), api.get("/tahun_ajaran"),
      api.get("/kelas"), api.get("/mapel"), api.get("/santri"),
    ]);
    setUjians(u.data); setTa(t.data); setKelas(k.data); setMapel(m.data); setSantri(s.data);
  };
  useEffect(() => { load(); }, []);

  const download = async (uj) => {
    try {
      const r = await api.get(`/ujian/${uj.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url; a.download = uj.file_name || "soal.pdf"; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(fmtError(e)); }
  };

  const statusPill = (s) => {
    const map = { menunggu_review: "menunggu", approved: "approved", rejected: "rejected", terlambat: "terlambat", belum: "belum" };
    const label = { menunggu_review: "Menunggu Review", approved: "Approved", rejected: "Perlu Revisi", terlambat: "Terlambat", belum: "Belum" };
    return <Pill variant={map[s] || "belum"}>{label[s] || s}</Pill>;
  };

  return (
    <div>
      <Section
        title="Soal Ujian UTS/UAS"
        subtitle={user.role === "admin" ? "Review dan approve soal dari guru" : "Setor soal ujian Anda"}
        right={
          user.role !== "admin" && (
            <Btn onClick={() => setShowUpload(true)} data-testid="upload-soal-btn">
              <UploadSimple size={16} weight="bold" /> Setor Soal
            </Btn>
          )
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                {user.role === "admin" && <th className="p-4 text-xs uppercase font-semibold">Guru</th>}
                <th className="p-4 text-xs uppercase font-semibold">Periode</th>
                <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
                <th className="p-4 text-xs uppercase font-semibold">Kelas</th>
                <th className="p-4 text-xs uppercase font-semibold">Status</th>
                <th className="p-4 text-xs uppercase font-semibold">Catatan</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {ujians.map((u, i) => (
                <tr key={u.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  {user.role === "admin" && <td className="p-4">{u.guru_nama}</td>}
                  <td className="p-4"><Pill variant={u.periode === "UTS" ? "sakit" : "terlambat"}>{u.periode}</Pill></td>
                  <td className="p-4">{mapel.find(m => m.id === u.mapel_id)?.nama || "-"}</td>
                  <td className="p-4">{kelas.find(k => k.id === u.kelas_id)?.nama || "-"}</td>
                  <td className="p-4">{statusPill(u.status)}</td>
                  <td className="p-4 text-xs text-[#5c5a52] max-w-xs truncate">{u.review_note || "-"}</td>
                  <td className="p-4">
                    <div className="inline-flex gap-2 flex-wrap justify-end">
                      <button className="h-9 w-9 rounded-lg border border-[#e2dccf] flex items-center justify-center" onClick={() => setPreview(u)} title="Preview" data-testid={`ujian-preview-${u.id}`}>
                        <Eye size={16} weight="bold" />
                      </button>
                      {user.role === "admin" ? (
                        <>
                          {u.status === "menunggu_review" && (
                            <Btn onClick={() => setReview(u)} className="!h-9 !px-3 !text-xs" data-testid={`ujian-review-${u.id}`}>Review</Btn>
                          )}
                          {u.status === "approved" && (
                            <Btn variant="outline" onClick={() => download(u)} className="!h-9 !px-3 !text-xs" data-testid={`ujian-download-${u.id}`}>
                              <DownloadSimple size={14} weight="bold" /> Print
                            </Btn>
                          )}
                        </>
                      ) : (
                        u.status === "approved" && (
                          <Btn variant="outline" onClick={() => setNilai(u)} className="!h-9 !px-3 !text-xs" data-testid={`ujian-nilai-${u.id}`}>
                            Input Nilai
                          </Btn>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {ujians.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-[#5c5a52]">Belum ada soal ujian</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onDone={() => { setShowUpload(false); load(); }} ta={ta} kelas={kelas} mapel={mapel} />}
      {preview && <PreviewModal ujian={preview} onClose={() => setPreview(null)} />}
      {review && <ReviewModal ujian={review} onClose={() => setReview(null)} onDone={() => { setReview(null); load(); }} />}
      {nilai && <NilaiUjianModal ujian={nilai} santri={santri.filter(s => s.kelas_id === nilai.kelas_id)} onClose={() => setNilai(null)} />}
    </div>
  );
}

function UploadModal({ onClose, onDone, ta, kelas, mapel }) {
  const [f, setF] = useState({ tahun_ajaran_id: "", kelas_id: "", mapel_id: "", periode: "UTS" });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!file) { toast.error("Pilih file soal"); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      fd.append("file", file);
      await api.post("/ujian", fd);
      toast.success("Soal terkirim, menunggu review Admin"); onDone();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg">
        <h3 className="font-display text-2xl mb-4">Setor Soal Ujian</h3>
        <div className="grid grid-cols-2 gap-4">
          <Select label="Tahun Ajaran" value={f.tahun_ajaran_id} onChange={(e) => setF({ ...f, tahun_ajaran_id: e.target.value })} required>
            <option value="">—</option>
            {ta.map(t => <option key={t.id} value={t.id}>{t.nama} - {t.semester}</option>)}
          </Select>
          <Select label="Periode" value={f.periode} onChange={(e) => setF({ ...f, periode: e.target.value })}>
            <option>UTS</option><option>UAS</option>
          </Select>
          <Select label="Kelas" value={f.kelas_id} onChange={(e) => setF({ ...f, kelas_id: e.target.value })} required>
            <option value="">—</option>
            {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
          </Select>
          <Select label="Mapel" value={f.mapel_id} onChange={(e) => setF({ ...f, mapel_id: e.target.value })} required>
            <option value="">—</option>
            {mapel.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
          </Select>
        </div>
        <div className="mt-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">File Soal (PDF wajib, JPG/PNG opsional · DOCX ditolak · maks 10MB)</label>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files[0])} className="w-full text-sm" data-testid="upload-soal-file" />
          <div className="text-xs text-[#5c5a52] mt-2">Jika sudah pernah upload untuk kombinasi ini, file akan ditimpa & status kembali "Menunggu Review".</div>
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit" disabled={saving} data-testid="upload-soal-save">Kirim untuk Review</Btn>
        </div>
      </form>
    </div>
  );
}

function PreviewModal({ ujian, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [type, setType] = useState("");
  useEffect(() => {
    api.get(`/ujian/${ujian.id}/download`, { responseType: "blob" })
      .then((r) => { setBlobUrl(URL.createObjectURL(r.data)); setType(r.data.type); })
      .catch(() => toast.error("Gagal memuat preview"));
    return () => { if (blobUrl) URL.revokeObjectURL(blobUrl); };
    // eslint-disable-next-line
  }, [ujian.id]);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-4 w-full max-w-4xl h-[90vh] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="font-display text-xl">{ujian.file_name}</div>
            <div className="text-xs text-[#5c5a52]">{ujian.guru_nama} · {ujian.periode}</div>
          </div>
          <Btn variant="outline" onClick={onClose}>Tutup</Btn>
        </div>
        <div className="flex-1 bg-black/5 rounded-lg overflow-hidden">
          {blobUrl && (type.startsWith("image/") ? (
            <img src={blobUrl} alt="soal" className="w-full h-full object-contain" />
          ) : (
            <iframe title="preview" src={blobUrl} className="w-full h-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ReviewModal({ ujian, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const doReview = async (action) => {
    if (action === "reject" && !note.trim()) { toast.error("Wajib isi catatan revisi"); return; }
    setSaving(true);
    try {
      await api.put(`/ujian/${ujian.id}/review`, { action, note });
      toast.success(action === "approve" ? "Soal disetujui" : "Ditolak, guru diminta revisi");
      onDone();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-6 w-full max-w-md">
        <h3 className="font-display text-2xl mb-4">Review Soal</h3>
        <div className="text-sm text-[#5c5a52] mb-4">
          <div><span className="font-semibold">Guru:</span> {ujian.guru_nama}</div>
          <div><span className="font-semibold">Periode:</span> {ujian.periode}</div>
          <div><span className="font-semibold">File:</span> {ujian.file_name}</div>
        </div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">Catatan (wajib jika reject)</label>
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full p-3 rounded-lg border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238]" data-testid="review-note" />
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="danger" onClick={() => doReview("reject")} disabled={saving} data-testid="review-reject">
            <XCircle size={16} weight="bold" /> Minta Revisi
          </Btn>
          <Btn onClick={() => doReview("approve")} disabled={saving} data-testid="review-approve">
            <CheckCircle size={16} weight="bold" /> Approve
          </Btn>
        </div>
      </div>
    </div>
  );
}

function NilaiUjianModal({ ujian, santri, onClose }) {
  const [map, setMap] = useState({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const entries = Object.entries(map).filter(([, v]) => v !== "").map(([sid, v]) => ({ santri_id: sid, nilai: Number(v) }));
      if (!entries.length) { toast.error("Isi minimal 1 nilai"); setSaving(false); return; }
      await api.post("/ujian/nilai", { ujian_id: ujian.id, entries });
      toast.success("Nilai tersimpan"); onClose();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-6 w-full max-w-2xl max-h-[90vh] flex flex-col">
        <h3 className="font-display text-2xl mb-2">Input Nilai {ujian.periode}</h3>
        <div className="text-sm text-[#5c5a52] mb-4">Setelah santri ujian di kertas & Anda koreksi</div>
        <div className="overflow-y-auto flex-1 -mx-2 px-2">
          {santri.map(s => (
            <div key={s.id} className="flex items-center gap-3 py-2 border-b border-[#e2dccf]">
              <div className="flex-1 truncate font-medium">{s.nama}</div>
              <input
                type="number" min="0" max="100" step="0.5"
                className="w-28 h-11 px-3 rounded-lg border border-[#e2dccf] bg-white"
                value={map[s.id] || ""}
                onChange={(e) => setMap({ ...map, [s.id]: e.target.value })}
                data-testid={`nilai-ujian-${s.id}`}
              />
            </div>
          ))}
          {santri.length === 0 && <EmptyState title="Kelas ini belum punya santri" hint="Tambahkan di Data Master" />}
        </div>
        <div className="flex gap-3 justify-end mt-4">
          <Btn variant="outline" onClick={onClose}>Batal</Btn>
          <Btn onClick={save} disabled={saving}>Simpan Nilai</Btn>
        </div>
      </div>
    </div>
  );
}
