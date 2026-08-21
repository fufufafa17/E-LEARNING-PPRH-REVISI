import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, Select, TextInput, Pill } from "@/components/kit";
import { toast } from "sonner";
import { Plus, Trash } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export default function Jadwal() {
  const { user } = useAuth();
  const [jadwals, setJadwals] = useState([]);
  const [ta, setTa] = useState([]);
  const [kelas, setKelas] = useState([]);
  const [mapel, setMapel] = useState([]);
  const [guru, setGuru] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [filterHari, setFilterHari] = useState("");

  const load = async () => {
    const [j, t, k, m] = await Promise.all([
      api.get("/jadwal"), api.get("/tahun_ajaran"), api.get("/kelas"), api.get("/mapel"),
    ]);
    setJadwals(j.data); setTa(t.data); setKelas(k.data); setMapel(m.data);
    if (user?.role === "admin") {
      const u = await api.get("/users");
      setGuru(u.data.filter(x => x.role === "guru"));
    } else {
      setGuru([user]);
    }
  };
  useEffect(() => { load(); }, []);

  const canAdd = user?.role === "admin";

  const del = async (id) => {
    if (!window.confirm("Hapus jadwal?")) return;
    try { await api.delete(`/jadwal/${id}`); load(); }
    catch (e) { toast.error(fmtError(e)); }
  };

  const filtered = jadwals
    .filter(j => user?.role === "admin" || j.guru_id === user?.id)
    .filter(j => !filterHari || j.hari === filterHari);

  return (
    <div>
      <Section
        title="Jadwal Mengajar"
        subtitle={user?.role === "admin" ? "Kelola jadwal seluruh guru" : "Jadwal Anda"}
        right={
          <div className="flex gap-2 items-end">
            <Select value={filterHari} onChange={(e) => setFilterHari(e.target.value)} className="!h-11">
              <option value="">Semua Hari</option>
              {HARI.map(h => <option key={h}>{h}</option>)}
            </Select>
            {canAdd && (
              <Btn onClick={() => setShowForm(true)} data-testid="jadwal-add">
                <Plus size={16} weight="bold" /> Tambah
              </Btn>
            )}
          </div>
        }
      >
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Hari</th>
                <th className="p-4 text-xs uppercase font-semibold">Jam</th>
                <th className="p-4 text-xs uppercase font-semibold">Mapel</th>
                <th className="p-4 text-xs uppercase font-semibold">Kelas</th>
                <th className="p-4 text-xs uppercase font-semibold">Guru</th>
                {canAdd && <th className="p-4"></th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((j, i) => (
                <tr key={j.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  <td className="p-4"><Pill variant="hadir">{j.hari}</Pill></td>
                  <td className="p-4">{j.jam_mulai} – {j.jam_selesai}</td>
                  <td className="p-4">{mapel.find(m => m.id === j.mapel_id)?.nama || "-"}</td>
                  <td className="p-4">{kelas.find(k => k.id === j.kelas_id)?.nama || "-"}</td>
                  <td className="p-4">{guru.find(g => g.id === j.guru_id)?.name || "-"}</td>
                  {canAdd && (
                    <td className="p-4 text-right">
                      <button className="h-9 w-9 rounded-lg border border-[#e2dccf] text-[#872727] flex items-center justify-center" onClick={() => del(j.id)}>
                        <Trash size={16} weight="bold" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-[#5c5a52]">Belum ada jadwal</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showForm && canAdd && (
        <JadwalForm
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load(); }}
          ta={ta} kelas={kelas} mapel={mapel} guru={guru}
        />
      )}
    </div>
  );
}

function JadwalForm({ onClose, onSaved, ta, kelas, mapel, guru }) {
  const [f, setF] = useState({ tahun_ajaran_id: "", kelas_id: "", mapel_id: "", guru_id: "", hari: "Senin", jam_mulai: "07:00", jam_selesai: "08:30" });
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/jadwal", f); toast.success("Tersimpan"); onSaved(); }
    catch (err) { toast.error(fmtError(err)); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg">
        <h3 className="font-display text-2xl mb-5">Tambah Jadwal</h3>
        <div className="grid grid-cols-2 gap-4">
          <Select label="Tahun Ajaran" value={f.tahun_ajaran_id} onChange={s("tahun_ajaran_id")} required>
            <option value="">—</option>
            {ta.map(t => <option key={t.id} value={t.id}>{t.nama} - {t.semester}</option>)}
          </Select>
          <Select label="Hari" value={f.hari} onChange={s("hari")}>
            {HARI.map(h => <option key={h}>{h}</option>)}
          </Select>
          <Select label="Kelas" value={f.kelas_id} onChange={s("kelas_id")} required>
            <option value="">—</option>
            {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
          </Select>
          <Select label="Mapel" value={f.mapel_id} onChange={s("mapel_id")} required>
            <option value="">—</option>
            {mapel.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
          </Select>
          <Select label="Guru" value={f.guru_id} onChange={s("guru_id")} required>
            <option value="">—</option>
            {guru.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
          <div />
          <TextInput label="Jam Mulai" type="time" value={f.jam_mulai} onChange={s("jam_mulai")} required />
          <TextInput label="Jam Selesai" type="time" value={f.jam_selesai} onChange={s("jam_selesai")} required />
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit">Simpan</Btn>
        </div>
      </form>
    </div>
  );
}
