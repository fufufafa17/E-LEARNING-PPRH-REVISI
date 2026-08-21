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
  return (
    <div>
      <Section title="Absensi" subtitle="Riwayat absensi guru & santri">
        <div className="card-flat p-2 mb-6 inline-flex flex-wrap gap-1">
          <button
            onClick={() => setTab("guru")}
            data-testid="tab-absensi-guru"
            className={`px-4 h-11 rounded-lg text-sm font-semibold ${tab === "guru" ? "bg-[#2B5238] text-white" : "hover:bg-[#f0ede4]"}`}
          >
            Absensi Guru
          </button>
          <button
            onClick={() => setTab("santri")}
            data-testid="tab-absensi-santri"
            className={`px-4 h-11 rounded-lg text-sm font-semibold ${tab === "santri" ? "bg-[#2B5238] text-white" : "hover:bg-[#f0ede4]"}`}
          >
            Absensi Santri
          </button>
        </div>
        {tab === "guru" ? <AbsensiGuruTab user={user} /> : <AbsensiSantriTab user={user} />}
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
    if (!j) return { mapel: "-", kelas: "-", jam: "-" };
    return {
      mapel: mapel.find(m => m.id === j.mapel_id)?.nama || "-",
      kelas: kelas.find(k => k.id === j.kelas_id)?.nama || "-",
      jam: `${j.jam_mulai} – ${j.jam_selesai}`,
    };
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
              <th className="p-4 text-xs uppercase font-semibold">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="p-8 text-center text-[#5c5a52]">Memuat…</td></tr>}
            {!loading && rows.map((r, i) => {
              const info_ = info(r.jadwal_id);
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
                  <td className="p-4 text-xs">{r.keterangan || "-"}</td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-[#5c5a52]">Tidak ada absensi pada tanggal ini</td></tr>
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
