import React, { useEffect, useRef, useState } from "react";
import { api, fmtError, filePreviewUrl } from "@/lib/api";
import { Section, Btn, Select, TextInput, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { Camera, CheckCircle, UploadSimple, Plus } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const todayISO = () => new Date().toISOString().slice(0, 10);
const todayHari = () => HARI[new Date().getDay()];

export default function KBM() {
  const { user } = useAuth();
  const [tanggal, setTanggal] = useState(todayISO());
  const [jadwals, setJadwals] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [kelas, setKelas] = useState([]);
  const [selected, setSelected] = useState(null);
  const [absensiGuru, setAbsensiGuru] = useState([]);
  const [absensiSantri, setAbsensiSantri] = useState([]);

  const load = async () => {
    const [j, m, k, a, s] = await Promise.all([
      api.get("/jadwal"), api.get("/mapel"), api.get("/kelas"),
      api.get(`/absensi-guru?tanggal=${tanggal}&guru_id=${user.id}`),
      api.get(`/absensi-santri?tanggal=${tanggal}`),
    ]);
    setJadwals(j.data.filter(x => x.guru_id === user.id));
    setMapel(m.data); setKelas(k.data);
    setAbsensiGuru(a.data);
    setAbsensiSantri(s.data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tanggal]);

  const hariIni = HARI[new Date(tanggal).getDay()];
  const jadwalHariIni = jadwals.filter(j => j.hari === hariIni);

  const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };
  const isPastToday = tanggal < todayISO();
  const isFuture = tanggal > todayISO();

  return (
    <div>
      <Section
        title="KBM Harian"
        subtitle="Absen diri, absen santri, unggah materi & tugas per jadwal"
        right={<TextInput label="" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} testId="kbm-tanggal" />}
      >
        {jadwalHariIni.length === 0 ? (
          <EmptyState title="Tidak ada jadwal" hint={`Tidak ada jadwal ${hariIni} untuk Anda`} />
        ) : (
          <div className="grid gap-4">
            {jadwalHariIni.map(j => {
              const isAbsen = absensiGuru.some(a => a.jadwal_id === j.id);
              const isAbsenSantriDone = absensiSantri.some(a => a.jadwal_id === j.id);
              const jadwalEnded = isPastToday || (tanggal === todayISO() && nowHM() > j.jam_selesai);
              const jadwalNotStarted = isFuture || (tanggal === todayISO() && nowHM() < j.jam_mulai);
              const m = mapel.find(x => x.id === j.mapel_id);
              const k = kelas.find(x => x.id === j.kelas_id);
              const guruBtnDisabled = isAbsen || jadwalEnded || jadwalNotStarted;
              const santriBtnDisabled = isAbsenSantriDone || jadwalEnded || jadwalNotStarted;
              return (
                <div key={j.id} className="card-flat p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs uppercase tracking-wider text-[#5c5a52] mb-1">{j.jam_mulai} – {j.jam_selesai}</div>
                      <div className="font-display text-2xl">{m?.nama || "-"}</div>
                      <div className="text-sm text-[#5c5a52]">Kelas {k?.nama || "-"}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {jadwalEnded && <Pill variant="belum">Sesi Selesai</Pill>}
                      {jadwalNotStarted && <Pill variant="belum">Belum Mulai</Pill>}
                      {isAbsen ? (
                        <Pill variant="hadir"><CheckCircle size={14} weight="bold" /> Guru: Sudah Absen</Pill>
                      ) : !jadwalEnded && (
                        <Pill variant="menunggu">Guru: Belum Absen</Pill>
                      )}
                      {isAbsenSantriDone && <Pill variant="hadir">Santri: Sudah Diabsen</Pill>}
                    </div>
                  </div>
                  <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <Btn
                      onClick={() => !guruBtnDisabled && setSelected({ mode: "absen-guru", jadwal: j })}
                      disabled={guruBtnDisabled}
                      className={guruBtnDisabled ? "opacity-50 cursor-not-allowed" : ""}
                      data-testid={`absen-guru-${j.id}`}
                    >
                      <Camera size={16} weight="bold" /> {isAbsen ? "Selfie Terkirim" : "Absen Diri (Selfie)"}
                    </Btn>
                    <Btn
                      variant="outline"
                      onClick={() => !santriBtnDisabled && setSelected({ mode: "absen-santri", jadwal: j, kelas_id: j.kelas_id })}
                      disabled={santriBtnDisabled}
                      className={santriBtnDisabled ? "opacity-50 cursor-not-allowed" : ""}
                      data-testid={`absen-santri-${j.id}`}
                    >
                      {isAbsenSantriDone ? "Santri Sudah Diabsen" : "Absen Santri"}
                    </Btn>
                    <Btn variant="outline" onClick={() => setSelected({ mode: "materi", jadwal: j })} data-testid={`materi-${j.id}`}>
                      <UploadSimple size={16} weight="bold" /> Materi
                    </Btn>
                    <Btn variant="outline" onClick={() => setSelected({ mode: "tugas", jadwal: j })} data-testid={`tugas-${j.id}`}>
                      <Plus size={16} weight="bold" /> Tugas
                    </Btn>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {selected?.mode === "absen-guru" && <SelfieModal tanggal={tanggal} jadwalId={selected.jadwal.id} onClose={() => setSelected(null)} onDone={() => { setSelected(null); load(); }} />}
      {selected?.mode === "absen-santri" && <AbsenSantriModal tanggal={tanggal} kelasId={selected.kelas_id} jadwalId={selected.jadwal.id} onClose={() => setSelected(null)} />}
      {selected?.mode === "materi" && <MateriModal jadwalId={selected.jadwal.id} onClose={() => setSelected(null)} />}
      {selected?.mode === "tugas" && <TugasModal jadwalId={selected.jadwal.id} kelasId={selected.jadwal.kelas_id} onClose={() => setSelected(null)} />}
    </div>
  );
}

function SelfieModal({ tanggal, jadwalId, onClose, onDone }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [snap, setSnap] = useState(null);
  const [saving, setSaving] = useState(false);
  const [ket, setKet] = useState("");
  const [stream, setStream] = useState(null);

  useEffect(() => {
    let s;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
      .then((st) => { s = st; setStream(st); if (videoRef.current) videoRef.current.srcObject = st; })
      .catch(() => toast.error("Tidak bisa akses kamera. Izinkan kamera pada browser."));
    return () => { if (s) s.getTracks().forEach(t => t.stop()); };
  }, []);

  const capture = () => {
    const v = videoRef.current, c = canvasRef.current;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => setSnap(b), "image/jpeg", 0.9);
  };
  const retake = () => setSnap(null);

  const save = async () => {
    if (!snap) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("file", new File([snap], "selfie.jpg", { type: "image/jpeg" }));
      const up = await api.post("/absensi-guru/selfie", fd);
      await api.post("/absensi-guru", { tanggal, jadwal_id: jadwalId, selfie_path: up.data.path, keterangan: ket });
      toast.success("Absensi tersimpan");
      if (stream) stream.getTracks().forEach(t => t.stop());
      onDone();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="card-flat p-6 w-full max-w-lg">
        <h3 className="font-display text-2xl mb-4">Absensi Diri — Selfie</h3>
        <div className="rounded-lg overflow-hidden bg-black aspect-video mb-4">
          {!snap ? (
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
          ) : (
            <img alt="selfie" src={URL.createObjectURL(snap)} className="w-full h-full object-cover" />
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />
        <TextInput label="Keterangan (opsional)" value={ket} onChange={(e) => setKet(e.target.value)} />
        <div className="flex gap-3 justify-end mt-4">
          <Btn variant="outline" onClick={() => { if (stream) stream.getTracks().forEach(t => t.stop()); onClose(); }}>Batal</Btn>
          {!snap ? (
            <Btn onClick={capture} data-testid="selfie-capture"><Camera size={16} weight="bold" /> Jepret</Btn>
          ) : (
            <>
              <Btn variant="outline" onClick={retake}>Ulang</Btn>
              <Btn onClick={save} disabled={saving} data-testid="selfie-save">Simpan Absensi</Btn>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AbsenSantriModal({ tanggal, kelasId, jadwalId, onClose }) {
  const [santri, setSantri] = useState([]);
  const [status, setStatus] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/santri").then((r) => {
      const list = r.data.filter(s => s.kelas_id === kelasId);
      setSantri(list);
      const init = {}; list.forEach(s => init[s.id] = "Hadir");
      setStatus(init);
    });
  }, [kelasId]);

  const setAll = (val) => {
    const n = {}; santri.forEach(s => n[s.id] = val); setStatus(n);
  };
  const save = async (shortcut = false) => {
    setSaving(true);
    try {
      await api.post("/absensi-santri", {
        tanggal, jadwal_id: jadwalId, kelas_id: kelasId,
        items: santri.map(s => ({ santri_id: s.id, status: status[s.id] })),
        shortcut_semua_hadir: shortcut,
      });
      toast.success("Absensi santri tersimpan");
      onClose();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };

  const STATUSES = ["Hadir", "Izin", "Sakit", "Alpa", "Terlambat"];
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-6 w-full max-w-2xl max-h-[90vh] flex flex-col">
        <h3 className="font-display text-2xl mb-2">Absensi Santri — {tanggal}</h3>
        <div className="flex gap-2 mb-4 flex-wrap">
          <Btn variant="outline" onClick={() => { setAll("Hadir"); save(true); }} data-testid="semua-hadir">Semua Hadir (Shortcut)</Btn>
          <Btn variant="outline" onClick={() => setAll("Hadir")}>Reset ke Hadir</Btn>
        </div>
        {santri.length === 0 && <EmptyState title="Belum ada santri" hint="Tambahkan santri di Data Master" />}
        <div className="overflow-y-auto flex-1 -mx-2 px-2">
          {santri.map(s => (
            <div key={s.id} className="flex items-center gap-3 py-3 border-b border-[#e2dccf]">
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{s.nama}</div>
                <div className="text-xs text-[#5c5a52]">NIS: {s.nis}</div>
              </div>
              <div className="flex gap-1 flex-wrap">
                {STATUSES.map(st => (
                  <button
                    key={st}
                    onClick={() => setStatus({ ...status, [s.id]: st })}
                    className={`px-3 h-9 rounded-lg text-xs font-semibold border ${status[s.id] === st ? "bg-[#2B5238] text-white border-transparent" : "border-[#e2dccf] hover:bg-[#f0ede4]"}`}
                    data-testid={`absen-${s.id}-${st}`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-3 justify-end mt-4">
          <Btn variant="outline" onClick={onClose}>Batal</Btn>
          <Btn onClick={() => save(false)} disabled={saving || santri.length === 0} data-testid="absen-santri-save">Simpan</Btn>
        </div>
      </div>
    </div>
  );
}

function MateriModal({ jadwalId, onClose }) {
  const [f, setF] = useState({ judul: "", deskripsi: "" });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!file) { toast.error("Pilih file materi"); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("file", file); fd.append("jadwal_id", jadwalId);
      fd.append("judul", f.judul); fd.append("deskripsi", f.deskripsi);
      await api.post("/materi", fd);
      toast.success("Materi tersimpan"); onClose();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg">
        <h3 className="font-display text-2xl mb-4">Unggah Materi</h3>
        <div className="space-y-4">
          <TextInput label="Judul" required value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} />
          <TextInput label="Deskripsi" value={f.deskripsi} onChange={(e) => setF({ ...f, deskripsi: e.target.value })} />
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">File (PDF/JPG/PNG · maks 10MB)</label>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files[0])} className="w-full text-sm" data-testid="materi-file" />
          </div>
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit" disabled={saving}>Unggah</Btn>
        </div>
      </form>
    </div>
  );
}

function TugasModal({ jadwalId, kelasId, onClose }) {
  const [f, setF] = useState({ judul: "", deadline: "" });
  const [file, setFile] = useState(null);
  const [santri, setSantri] = useState([]);
  const [nilaiMap, setNilaiMap] = useState({});
  const [tugasId, setTugasId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(1);

  useEffect(() => {
    api.get("/santri").then(r => setSantri(r.data.filter(s => s.kelas_id === kelasId)));
  }, [kelasId]);

  const upload = async (e) => {
    e.preventDefault();
    if (!file) { toast.error("Pilih file tugas"); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("file", file); fd.append("jadwal_id", jadwalId);
      fd.append("judul", f.judul); fd.append("deadline", f.deadline);
      const r = await api.post("/tugas", fd);
      setTugasId(r.data.id);
      toast.success("Tugas terupload — sekarang input nilai");
      setStep(2);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };

  const submitNilai = async () => {
    setSaving(true);
    try {
      const entries = Object.entries(nilaiMap)
        .filter(([, v]) => v !== "" && v != null)
        .map(([sid, v]) => ({ santri_id: sid, nilai: Number(v) }));
      if (!entries.length) { toast.error("Isi minimal 1 nilai"); setSaving(false); return; }
      await api.post(`/tugas/${tugasId}/nilai`, entries);
      toast.success("Nilai tersimpan");
      onClose();
    } catch (e) { toast.error(fmtError(e)); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card-flat p-6 w-full max-w-2xl max-h-[90vh] flex flex-col">
        {step === 1 ? (
          <form onSubmit={upload}>
            <h3 className="font-display text-2xl mb-4">Tambah Tugas Harian</h3>
            <div className="space-y-4">
              <TextInput label="Judul Tugas" required value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} />
              <TextInput label="Deadline (opsional)" type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} />
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">File Soal (PDF/JPG/PNG · maks 10MB)</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files[0])} className="w-full text-sm" data-testid="tugas-file" />
              </div>
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
              <Btn type="submit" disabled={saving}>Unggah & Input Nilai</Btn>
            </div>
          </form>
        ) : (
          <>
            <h3 className="font-display text-2xl mb-4">Input Nilai — {f.judul}</h3>
            <div className="overflow-y-auto flex-1 -mx-2 px-2">
              {santri.map(s => (
                <div key={s.id} className="flex items-center gap-3 py-2 border-b border-[#e2dccf]">
                  <div className="flex-1 truncate font-medium">{s.nama}</div>
                  <input
                    type="number" min="0" max="100" step="0.5"
                    className="w-28 h-11 px-3 rounded-lg border border-[#e2dccf] bg-white"
                    value={nilaiMap[s.id] || ""}
                    onChange={(e) => setNilaiMap({ ...nilaiMap, [s.id]: e.target.value })}
                    data-testid={`nilai-tugas-${s.id}`}
                  />
                </div>
              ))}
              {santri.length === 0 && <EmptyState title="Kelas ini belum memiliki santri" hint="Tambahkan di Data Master" />}
            </div>
            <div className="flex gap-3 justify-end mt-4">
              <Btn variant="outline" onClick={onClose}>Selesai Nanti</Btn>
              <Btn onClick={submitNilai} disabled={saving} data-testid="nilai-tugas-save">Simpan Nilai</Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
