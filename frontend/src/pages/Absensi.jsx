import React, { useEffect, useState, useRef } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, Select, TextInput, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { X, MagnifyingGlass, CaretDown, Check } from "@phosphor-icons/react";

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const todayISO = () => new Date().toISOString().slice(0, 10);

export default function Absensi() {
  const { user } = useAuth();
  const [tab, setTab] = useState("guru");
  const canSeeRekapGuru = user?.role === "admin";
  const canSeeRekapSantri = user?.role === "admin" || (user?.role === "guru" && user?.is_wali_kelas);
  const ALL_TABS = [
    { key: "guru", label: user?.role === "guru" ? "Absensi Saya" : "Absensi Guru", allowed: true },
    { key: "santri", label: "Absensi Santri", allowed: true },
    { key: "rekap-guru", label: "Rekap Guru", allowed: canSeeRekapGuru },
    { key: "rekap-santri", label: "Rekap Santri", allowed: canSeeRekapSantri },
  ];
  const TABS = ALL_TABS.filter(t => t.allowed);
  return (
    <div>
      <Section title="Absensi" subtitle="Riwayat & rekap absensi guru & santri">
        <div className="card-flat p-2 mb-6 inline-flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              data-testid={`tab-absensi-${t.key}`}
              className={`px-4 h-11 rounded-lg text-sm font-semibold ${tab === t.key ? "bg-[#2B5238] text-white" : "hover:bg-[#f0ede4]"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "guru" && <AbsensiGuruTab user={user} />}
        {tab === "santri" && <AbsensiSantriTab user={user} />}
        {tab === "rekap-guru" && canSeeRekapGuru && <RekapGuruTab user={user} />}
        {tab === "rekap-santri" && canSeeRekapSantri && <RekapSantriTab user={user} />}
      </Section>
    </div>
  );
}

function GuruCombobox({ users, value, onChange, testId }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const selected = users.find(u => u.id === value);
  const filtered = users.filter(u => u.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div ref={ref} className="relative min-w-[220px]">
      <span className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">Guru</span>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full h-12 px-3 rounded-lg border border-[#e2dccf] bg-white flex items-center justify-between text-sm hover:bg-[#f0ede4]"
        data-testid={testId}
      >
        <span className={selected ? "" : "text-[#5c5a52]"}>{selected ? selected.name : "Semua Guru"}</span>
        <CaretDown size={14} weight="bold" className="text-[#5c5a52]" />
      </button>
      {open && (
        <div className="absolute z-40 mt-1 w-full card-flat p-2 max-h-80 overflow-y-auto">
          <div className="relative mb-2">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5c5a52]" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama guru…"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#e2dccf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2B5238]"
              data-testid="guru-search-input"
            />
          </div>
          <button
            type="button"
            onClick={() => { onChange(""); setOpen(false); setQ(""); }}
            className={`w-full text-left px-3 py-2 rounded-md text-sm ${value === "" ? "bg-[#f0ede4] font-semibold" : "hover:bg-[#f0ede4]"}`}
            data-testid="guru-option-all"
          >
            Semua Guru
          </button>
          {filtered.map(u => (
            <button
              key={u.id}
              type="button"
              onClick={() => { onChange(u.id); setOpen(false); setQ(""); }}
              className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between ${value === u.id ? "bg-[#f0ede4] font-semibold" : "hover:bg-[#f0ede4]"}`}
              data-testid={`guru-option-${u.id}`}
            >
              <span className="truncate">{u.name}</span>
              {value === u.id && <Check size={14} weight="bold" />}
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="p-4 text-center text-sm text-[#5c5a52]">Tidak ditemukan</div>
          )}
        </div>
      )}
    </div>
  );
}

function SelfieThumb({ path, onClick }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let active = true;
    let blobUrl;
    api.get(`/files?path=${encodeURIComponent(path)}`, { responseType: "blob" })
      .then((r) => { if (!active) return; blobUrl = URL.createObjectURL(r.data); setUrl(blobUrl); })
      .catch(() => {});
    return () => { active = false; if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [path]);
  if (!url) return <div className="h-14 w-14 rounded-lg bg-[#f0ede4] animate-pulse" />;
  return (
    <button type="button" onClick={() => onClick(url)} className="h-14 w-14 rounded-lg overflow-hidden ring-1 ring-[#e2dccf]" data-testid="selfie-thumb">
      <img src={url} alt="selfie" className="h-full w-full object-cover" />
    </button>
  );
}

function AbsensiGuruTab({ user }) {
  const [rows, setRows] = useState([]);
  const [tanggal, setTanggal] = useState(todayISO());
  const [guruFilter, setGuruFilter] = useState("");
  const [users, setUsers] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [kelas, setKelas] = useState([]);
  const [jadwal, setJadwal] = useState([]);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (tanggal) q.set("tanggal", tanggal);
      if (user.role === "admin" && guruFilter) q.set("guru_id", guruFilter);
      if (user.role !== "admin") q.set("guru_id", user.id);
      const [a, j, m, k] = await Promise.all([
        api.get(`/absensi-guru?${q.toString()}`),
        api.get("/jadwal"), api.get("/mapel"), api.get("/kelas"),
      ]);
      setRows(a.data); setJadwal(j.data); setMapel(m.data); setKelas(k.data);
      if (user.role === "admin") {
        const u = await api.get("/users");
        setUsers(u.data.filter(x => x.role === "guru"));
      }
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tanggal, guruFilter]);

  const info = (jid) => {
    const j = jadwal.find(x => x.id === jid);
    if (!j) return { mapel: "-", kelas: "-", jam: "-", jam_mulai: null };
    return {
      mapel: mapel.find(m => m.id === j.mapel_id)?.nama || "-",
      kelas: kelas.find(k => k.id === j.kelas_id)?.nama || "-",
      jam: `${j.jam_mulai} – ${j.jam_selesai}`,
      jam_mulai: j.jam_mulai,
    };
  };

  const computeStatus = (tgl, jam_mulai, created_at) => {
    if (!jam_mulai || !tgl || !created_at) return null;
    const sched = new Date(`${tgl}T${jam_mulai}:00+07:00`);
    const actual = new Date(created_at);
    const diff = Math.round((actual - sched) / 60000);
    if (diff <= 10) return { variant: "hadir", label: "Tepat Waktu" };
    return { variant: "terlambat", label: `Terlambat ${diff}m` };
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-end mb-4">
        <TextInput label="Tanggal" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} testId="absensi-guru-tanggal" />
        {user.role === "admin" && (
          <GuruCombobox
            users={users}
            value={guruFilter}
            onChange={setGuruFilter}
            testId="absensi-guru-filter"
          />
        )}
      </div>

      <div className="card-flat overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-[#f0ede4] text-left">
            <tr>
              <th className="p-4 text-xs uppercase font-semibold">Selfie</th>
              <th className="p-4 text-xs uppercase font-semibold">Guru</th>
              <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
              <th className="p-4 text-xs uppercase font-semibold">Kelas</th>
              <th className="p-4 text-xs uppercase font-semibold">Jam Jadwal</th>
              <th className="p-4 text-xs uppercase font-semibold">Waktu Absen</th>
              <th className="p-4 text-xs uppercase font-semibold">Status</th>
              <th className="p-4 text-xs uppercase font-semibold">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
            {!loading && rows.map((r, i) => {
              const info_ = info(r.jadwal_id);
              const st = computeStatus(r.tanggal, info_.jam_mulai, r.created_at);
              return (
                <tr key={r.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  <td className="p-4">
                    {r.selfie_path ? <SelfieThumb path={r.selfie_path} onClick={setZoom} /> : <span className="text-[#5c5a52] text-xs">-</span>}
                  </td>
                  <td className="p-4 font-medium">{r.guru_nama}</td>
                  <td className="p-4">{info_.mapel}</td>
                  <td className="p-4">{info_.kelas}</td>
                  <td className="p-4 text-xs text-[#5c5a52]">{info_.jam}</td>
                  <td className="p-4 text-xs text-[#5c5a52] whitespace-nowrap">{new Date(r.created_at).toLocaleString("id-ID")}</td>
                  <td className="p-4">{st ? <Pill variant={st.variant}>{st.label}</Pill> : <span className="text-xs text-[#5c5a52]">-</span>}</td>
                  <td className="p-4 text-xs">{r.keterangan || "-"}</td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-[#5c5a52]">Tidak ada absensi pada tanggal ini</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {zoom && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setZoom(null)}>
          <button className="absolute top-4 right-4 h-11 w-11 rounded-lg bg-white/10 text-white flex items-center justify-center" onClick={() => setZoom(null)}>
            <X size={22} weight="bold" />
          </button>
          <img src={zoom} alt="selfie" className="max-h-[90vh] max-w-[90vw] rounded-lg" />
        </div>
      )}
    </div>
  );
}

function AbsensiSantriTab({ user }) {
  const [kelas, setKelas] = useState([]);
  const [kelasId, setKelasId] = useState("");
  const [mapelId, setMapelId] = useState("");
  const [tanggal, setTanggal] = useState(todayISO());
  const [rows, setRows] = useState([]);
  const [santri, setSantri] = useState([]);
  const [jadwal, setJadwal] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const [k, s, j, m] = await Promise.all([
        api.get("/kelas"), api.get("/santri"), api.get("/jadwal"), api.get("/mapel"),
      ]);
      let allowedKelas = k.data;
      if (user.role === "guru") {
        const myJadwal = j.data.filter(x => x.guru_id === user.id);
        const ids = new Set(myJadwal.map(x => x.kelas_id));
        if (user.is_wali_kelas && user.wali_kelas_id) ids.add(user.wali_kelas_id);
        allowedKelas = k.data.filter(x => ids.has(x.id));
      }
      setKelas(allowedKelas);
      if (allowedKelas[0]) setKelasId(allowedKelas[0].id);
      setSantri(s.data); setJadwal(j.data); setMapel(m.data);
      if (user.role === "admin") {
        try { const u = await api.get("/users"); setUsers(u.data); } catch {}
      }
    })();
  }, [user]);

  const load = async () => {
    if (!kelasId) return;
    setLoading(true);
    try {
      const r = await api.get(`/absensi-santri?kelas_id=${kelasId}&tanggal=${tanggal}`);
      setRows(r.data);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [kelasId, tanggal]);

  const santriKelas = santri.filter(s => s.kelas_id === kelasId);
  // Aggregate per-santri status for the picked date (may have multiple sessions)
  const perSantri = {};
  rows.forEach(sess => {
    sess.items?.forEach(it => {
      if (!perSantri[it.santri_id]) perSantri[it.santri_id] = [];
      perSantri[it.santri_id].push({ status: it.status, sesi: sess.id, jadwal_id: sess.jadwal_id, guru_id: sess.guru_id, at: sess.created_at });
    });
  });

  const counts = { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0, Terlambat: 0 };
  const scopedRows = rows.filter(sess => {
    if (user.role !== "admin") {
      const isMyWK = user.is_wali_kelas && user.wali_kelas_id === kelasId;
      if (!isMyWK && sess.guru_id !== user.id) return false;
    }
    if (mapelId) {
      const j = jadwal.find(x => x.id === sess.jadwal_id);
      if (!j || j.mapel_id !== mapelId) return false;
    }
    return true;
  });
  const perSantri = {};
  scopedRows.forEach(sess => {
    sess.items?.forEach(it => {
      if (!perSantri[it.santri_id]) perSantri[it.santri_id] = [];
      perSantri[it.santri_id].push({ status: it.status, sesi: sess.id, jadwal_id: sess.jadwal_id, guru_id: sess.guru_id, at: sess.created_at });
    });
  });
  santriKelas.forEach(s => {
    const last = perSantri[s.id]?.[perSantri[s.id].length - 1];
    if (last && counts[last.status] != null) counts[last.status]++;
  });

  const pillFor = (st) => {
    const map = { Hadir: "hadir", Izin: "izin", Sakit: "sakit", Alpa: "alpa", Terlambat: "terlambat" };
    return <Pill variant={map[st] || "belum"}>{st}</Pill>;
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-end mb-4">
        <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} testId="absensi-santri-kelas">
          {kelas.length === 0 && <option value="">— Tidak ada kelas —</option>}
          {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
        </Select>
        <Select label="Mapel" value={mapelId} onChange={(e) => setMapelId(e.target.value)} testId="absensi-santri-mapel">
          <option value="">Semua Mapel</option>
          {(() => {
            const isMyWK = user.is_wali_kelas && user.wali_kelas_id === kelasId;
            const jd = jadwal.filter(j => j.kelas_id === kelasId && (user.role === "admin" || isMyWK || j.guru_id === user.id));
            const ids = [...new Set(jd.map(j => j.mapel_id))];
            return ids.map(mid => {
              const m = mapel.find(x => x.id === mid);
              return m ? <option key={m.id} value={m.id}>{m.nama}</option> : null;
            });
          })()}
        </Select>
        <TextInput label="Tanggal" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} testId="absensi-santri-tanggal" />
      </div>

      {kelasId && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          {["Hadir","Izin","Sakit","Alpa","Terlambat"].map(st => (
            <div key={st} className="card-flat p-4">
              <div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">{st}</div>
              <div className="font-display text-3xl mt-1">{counts[st]}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card-flat overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-[#f0ede4] text-left">
            <tr>
              <th className="p-4 text-xs uppercase font-semibold">Santri</th>
              <th className="p-4 text-xs uppercase font-semibold">NIS</th>
              <th className="p-4 text-xs uppercase font-semibold">Status</th>
              <th className="p-4 text-xs uppercase font-semibold">Sesi Absen</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={4} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
            {!loading && santriKelas.length === 0 && (
              <tr><td colSpan={4} className="p-8 text-center text-[#5c5a52]">Belum ada santri di kelas ini</td></tr>
            )}
            {!loading && santriKelas.map((s, i) => {
              const entries = perSantri[s.id] || [];
              const last = entries[entries.length - 1];
              return (
                <tr key={s.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  <td className="p-4 font-medium">{s.nama}</td>
                  <td className="p-4">{s.nis}</td>
                  <td className="p-4">{last ? pillFor(last.status) : <span className="text-xs text-[#5c5a52]">Belum diabsen</span>}</td>
                  <td className="p-4 text-xs text-[#5c5a52]">
                    {entries.length === 0 && "-"}
                    {entries.map((e, idx) => {
                      const j = jadwal.find(x => x.id === e.jadwal_id);
                      const mp = j ? (mapel.find(m => m.id === j.mapel_id)?.nama || "-") : "-";
                      const gr = user.role === "admin" ? (users.find(u => u.id === e.guru_id)?.name || "") : "";
                      return (
                        <div key={idx} className="whitespace-nowrap">
                          <span className="inline-block mr-2 font-semibold">{mp}</span>
                          {gr && <span className="mr-2">· {gr}</span>}
                          <span>· {e.status}</span>
                        </div>
                      );
                    })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}


// ============ Rekap Periode ============
function toISO(d) { return d.toISOString().slice(0, 10); }

function presetRange(key) {
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  if (key === "minggu-ini") {
    const day = today.getDay(); // 0=Sunday
    const monOffset = day === 0 ? -6 : 1 - day;
    const start = new Date(y, m, d + monOffset);
    return { from: toISO(start), to: toISO(today) };
  }
  if (key === "bulan-ini") {
    return { from: toISO(new Date(y, m, 1)), to: toISO(today) };
  }
  if (key === "7-hari") {
    return { from: toISO(new Date(y, m, d - 6)), to: toISO(today) };
  }
  if (key === "30-hari") {
    return { from: toISO(new Date(y, m, d - 29)), to: toISO(today) };
  }
  return null;
}

function PeriodPicker({ from, to, preset, onChange }) {
  const setPreset = (key) => {
    if (key === "custom") { onChange({ from, to, preset: "custom" }); return; }
    const r = presetRange(key);
    if (r) onChange({ ...r, preset: key });
  };
  const PRESETS = [
    { k: "minggu-ini", l: "Minggu Ini" },
    { k: "bulan-ini", l: "Bulan Ini" },
    { k: "7-hari", l: "7 Hari" },
    { k: "30-hari", l: "30 Hari" },
    { k: "custom", l: "Custom" },
  ];
  return (
    <div className="card-flat p-4 mb-4">
      <div className="flex flex-wrap gap-2 mb-3">
        {PRESETS.map(p => (
          <button
            key={p.k}
            onClick={() => setPreset(p.k)}
            data-testid={`preset-${p.k}`}
            className={`px-4 h-10 rounded-full text-sm font-semibold border ${preset === p.k ? "bg-[#2B5238] text-white border-transparent" : "border-[#e2dccf] hover:bg-[#f0ede4]"}`}
          >
            {p.l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 items-end">
        <TextInput label="Dari" type="date" value={from} onChange={(e) => onChange({ from: e.target.value, to, preset: "custom" })} testId="rekap-from" />
        <TextInput label="Sampai" type="date" value={to} onChange={(e) => onChange({ from, to: e.target.value, preset: "custom" })} testId="rekap-to" />
      </div>
    </div>
  );
}

function RekapGuruTab({ user }) {
  const init = presetRange("minggu-ini");
  const [range, setRange] = useState({ ...init, preset: "minggu-ini" });
  const [rows, setRows] = useState([]);
  const [users, setUsers] = useState([]);
  const [guruFilter, setGuruFilter] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user.role === "admin") api.get("/users").then(r => setUsers(r.data.filter(u => u.role === "guru"))).catch(() => {});
  }, [user]);

  const load = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ from: range.from, to: range.to });
      if (user.role === "admin" && guruFilter) q.set("guru_id", guruFilter);
      const r = await api.get(`/rekap-absensi-guru?${q.toString()}`);
      setRows(r.data.rows);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [range.from, range.to, guruFilter]);

  const exportPdf = async () => {
    const q = new URLSearchParams({ from: range.from, to: range.to });
    if (user.role === "admin" && guruFilter) q.set("guru_id", guruFilter);
    try {
      const r = await api.get(`/export/rekap-absensi-guru.pdf?${q.toString()}`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = url; a.download = `rekap-absensi-guru-${range.from}_${range.to}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(fmtError(e)); }
  };

  const totalSesi = rows.reduce((a, r) => a + r.total_sesi, 0);
  const totalSudah = rows.reduce((a, r) => a + r.sudah_absen, 0);
  const totalPersen = totalSesi ? Math.round((totalSudah / totalSesi) * 100) : 0;

  return (
    <div>
      <PeriodPicker from={range.from} to={range.to} preset={range.preset} onChange={setRange} />

      {user.role === "admin" && (
        <div className="mb-4">
          <GuruCombobox users={users} value={guruFilter} onChange={setGuruFilter} testId="rekap-guru-filter" />
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="card-flat p-4"><div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">Periode</div><div className="font-display text-lg mt-1">{range.from} — {range.to}</div></div>
        <div className="card-flat p-4"><div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">Total Sesi</div><div className="font-display text-3xl mt-1">{totalSesi}</div></div>
        <div className="card-flat p-4"><div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">Sudah Absen</div><div className="font-display text-3xl mt-1">{totalSudah}</div></div>
        <div className="card-flat p-4"><div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">% Kehadiran</div><div className="font-display text-3xl mt-1 text-[#2B5238]">{totalPersen}%</div></div>
      </div>

      <div className="flex justify-end mb-3">
        <Btn variant="outline" onClick={exportPdf} data-testid="rekap-guru-export">Export PDF</Btn>
      </div>

      <div className="card-flat overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-[#f0ede4] text-left">
            <tr>
              <th className="p-4 text-xs uppercase font-semibold">Guru</th>
              <th className="p-4 text-xs uppercase font-semibold">Total Sesi</th>
              <th className="p-4 text-xs uppercase font-semibold">Sudah Absen</th>
              <th className="p-4 text-xs uppercase font-semibold">Tepat Waktu</th>
              <th className="p-4 text-xs uppercase font-semibold">Terlambat</th>
              <th className="p-4 text-xs uppercase font-semibold">Belum</th>
              <th className="p-4 text-xs uppercase font-semibold">% Hadir</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
            {!loading && rows.map((r, i) => (
              <tr key={r.guru_id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                <td className="p-4 font-medium">{r.guru_nama}</td>
                <td className="p-4">{r.total_sesi}</td>
                <td className="p-4">{r.sudah_absen}</td>
                <td className="p-4 text-emerald-700 font-semibold">{r.on_time ?? "-"}</td>
                <td className="p-4 text-orange-700 font-semibold">{r.late ?? "-"}</td>
                <td className="p-4 text-[#872727]">{r.belum_absen}</td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 rounded-full bg-[#e2dccf] overflow-hidden">
                      <div className="h-full bg-[#2B5238]" style={{ width: `${r.persen}%` }} />
                    </div>
                    <span className="text-xs font-semibold">{r.persen}%</span>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-[#5c5a52]">Tidak ada data</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RekapSantriTab({ user }) {
  const init = presetRange("bulan-ini");
  const [range, setRange] = useState({ ...init, preset: "bulan-ini" });
  const [kelas, setKelas] = useState([]);
  const [kelasId, setKelasId] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const [k, j] = await Promise.all([api.get("/kelas"), api.get("/jadwal")]);
      let allowed = k.data;
      if (user.role === "guru") {
        const ids = new Set(j.data.filter(x => x.guru_id === user.id).map(x => x.kelas_id));
        if (user.is_wali_kelas && user.wali_kelas_id) ids.add(user.wali_kelas_id);
        allowed = k.data.filter(x => ids.has(x.id));
      }
      setKelas(allowed);
      if (allowed[0]) setKelasId(allowed[0].id);
    })();
  }, [user]);

  const load = async () => {
    if (!kelasId) return;
    setLoading(true);
    try {
      const q = new URLSearchParams({ from: range.from, to: range.to, kelas_id: kelasId });
      const r = await api.get(`/rekap-absensi-santri?${q.toString()}`);
      setRows(r.data.rows);
    } catch (e) { toast.error(fmtError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [range.from, range.to, kelasId]);

  const exportPdf = async () => {
    if (!kelasId) return;
    const q = new URLSearchParams({ from: range.from, to: range.to, kelas_id: kelasId });
    try {
      const r = await api.get(`/export/rekap-absensi-santri.pdf?${q.toString()}`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = url; a.download = `rekap-absensi-santri-${range.from}_${range.to}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(fmtError(e)); }
  };

  const totals = rows.reduce((acc, r) => {
    ["Hadir","Izin","Sakit","Alpa","Terlambat"].forEach(s => acc[s] += r[s]);
    return acc;
  }, { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0, Terlambat: 0 });

  return (
    <div>
      <PeriodPicker from={range.from} to={range.to} preset={range.preset} onChange={setRange} />

      <div className="mb-4">
        <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} testId="rekap-santri-kelas">
          {kelas.length === 0 && <option value="">— Tidak ada kelas —</option>}
          {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
        </Select>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
        {["Hadir","Izin","Sakit","Alpa","Terlambat"].map(st => (
          <div key={st} className="card-flat p-4">
            <div className="text-[10px] uppercase tracking-wider text-[#5c5a52]">{st}</div>
            <div className="font-display text-3xl mt-1">{totals[st]}</div>
          </div>
        ))}
      </div>

      <div className="flex justify-end mb-3">
        <Btn variant="outline" onClick={exportPdf} data-testid="rekap-santri-export">Export PDF</Btn>
      </div>

      <div className="card-flat overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-[#f0ede4] text-left">
            <tr>
              <th className="p-4 text-xs uppercase font-semibold">Santri</th>
              <th className="p-4 text-xs uppercase font-semibold">NIS</th>
              <th className="p-4 text-xs uppercase font-semibold">Hadir</th>
              <th className="p-4 text-xs uppercase font-semibold">Izin</th>
              <th className="p-4 text-xs uppercase font-semibold">Sakit</th>
              <th className="p-4 text-xs uppercase font-semibold">Alpa</th>
              <th className="p-4 text-xs uppercase font-semibold">Telat</th>
              <th className="p-4 text-xs uppercase font-semibold">% Hadir</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
            {!loading && rows.map((r, i) => (
              <tr key={r.santri_id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                <td className="p-4 font-medium">{r.nama}</td>
                <td className="p-4">{r.nis}</td>
                <td className="p-4">{r.Hadir}</td>
                <td className="p-4">{r.Izin}</td>
                <td className="p-4">{r.Sakit}</td>
                <td className="p-4 text-[#872727]">{r.Alpa}</td>
                <td className="p-4">{r.Terlambat}</td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-2 rounded-full bg-[#e2dccf] overflow-hidden">
                      <div className="h-full bg-[#2B5238]" style={{ width: `${r.persen_hadir}%` }} />
                    </div>
                    <span className="text-xs font-semibold">{r.persen_hadir}%</span>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={8} className="p-8 text-center text-[#5c5a52]">Tidak ada data</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
