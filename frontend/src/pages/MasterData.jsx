import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Btn, TextInput, Select, Pill, EmptyState } from "@/components/kit";
import { toast } from "sonner";
import { Plus, PencilSimple, Trash } from "@phosphor-icons/react";

const TABS = [
  { key: "tahun_ajaran", label: "Tahun Ajaran" },
  { key: "kelas", label: "Kelas" },
  { key: "mapel", label: "Mapel" },
  { key: "santri", label: "Santri" },
  { key: "kalender", label: "Kalender & Libur" },
];

export default function MasterData() {
  const [tab, setTab] = useState("tahun_ajaran");
  return (
    <div>
      <Section title="Data Master" subtitle="Kelola tahun ajaran, kelas, mapel, santri, dan kalender akademik">
        <div className="card-flat p-2 mb-6 inline-flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              data-testid={`tab-${t.key}`}
              className={`px-4 h-11 rounded-lg text-sm font-semibold ${tab === t.key ? "bg-[#2B5238] text-white" : "hover:bg-[#f0ede4]"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "tahun_ajaran" && <TahunAjaranTab />}
        {tab === "kelas" && <KelasTab />}
        {tab === "mapel" && <MapelTab />}
        {tab === "santri" && <SantriTab />}
        {tab === "kalender" && <KalenderTab />}
      </Section>
    </div>
  );
}

function CrudTable({ endpoint, columns, defaultForm, FormBody, dataTestPrefix, sortKey }) {
  const [rows, setRows] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [edit, setEdit] = useState(null);

  const load = async () => {
    const r = await api.get(`/${endpoint}`);
    let data = r.data;
    if (sortKey) data = [...data].sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : -1));
    setRows(data);
  };
  useEffect(() => { load(); }, []);

  const save = async (payload) => {
    try {
      if (edit) await api.put(`/${endpoint}/${edit.id}`, payload);
      else await api.post(`/${endpoint}`, payload);
      toast.success("Tersimpan");
      setShowForm(false); setEdit(null); load();
    } catch (e) { toast.error(fmtError(e)); }
  };
  const del = async (id) => {
    if (!window.confirm("Yakin hapus?")) return;
    try { await api.delete(`/${endpoint}/${id}`); toast.success("Dihapus"); load(); }
    catch (e) { toast.error(fmtError(e)); }
  };

  return (
    <div>
      <div className="flex justify-end mb-4">
        <Btn onClick={() => { setEdit(null); setShowForm(true); }} data-testid={`${dataTestPrefix}-add`}>
          <Plus size={16} weight="bold" /> Tambah
        </Btn>
      </div>
      <div className="card-flat overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead className="bg-[#f0ede4] text-left">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="p-4 font-semibold text-xs uppercase tracking-wide">{c.label}</th>
              ))}
              <th className="p-4"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                {columns.map((c) => (
                  <td key={c.key} className="p-4">{c.render ? c.render(r) : r[c.key]}</td>
                ))}
                <td className="p-4 text-right">
                  <div className="inline-flex gap-2">
                    <button className="h-9 w-9 rounded-lg border border-[#e2dccf] flex items-center justify-center" onClick={() => { setEdit(r); setShowForm(true); }} data-testid={`${dataTestPrefix}-edit-${r.id}`}>
                      <PencilSimple size={16} weight="bold" />
                    </button>
                    <button className="h-9 w-9 rounded-lg border border-[#e2dccf] text-[#872727] flex items-center justify-center" onClick={() => del(r.id)} data-testid={`${dataTestPrefix}-del-${r.id}`}>
                      <Trash size={16} weight="bold" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={columns.length + 1} className="p-8 text-center text-[#5c5a52]">Belum ada data</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {showForm && (
        <FormModal
          onClose={() => { setShowForm(false); setEdit(null); }}
          onSubmit={save}
          initial={edit || defaultForm}
          FormBody={FormBody}
          dataTestPrefix={dataTestPrefix}
        />
      )}
    </div>
  );
}

function FormModal({ onClose, onSubmit, initial, FormBody, dataTestPrefix }) {
  const [form, setForm] = useState(initial);
  useEffect(() => { setForm(initial); }, [initial]);
  const submit = (e) => { e.preventDefault(); onSubmit(form); };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto" data-testid={`${dataTestPrefix}-form`}>
        <h3 className="font-display text-2xl mb-5">{initial.id ? "Ubah" : "Tambah"}</h3>
        <FormBody form={form} setForm={setForm} />
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onClose}>Batal</Btn>
          <Btn type="submit" data-testid={`${dataTestPrefix}-save`}>Simpan</Btn>
        </div>
      </form>
    </div>
  );
}

function TahunAjaranTab() {
  return (
    <CrudTable
      endpoint="tahun_ajaran"
      dataTestPrefix="ta"
      defaultForm={{ nama: "", semester: "Ganjil", tanggal_mulai: "", tanggal_selesai: "", active: false, bobot_tugas: 30, bobot_uts: 30, bobot_uas: 40, deadline_setor_uts: "", deadline_setor_uas: "" }}
      columns={[
        { key: "nama", label: "Nama" },
        { key: "semester", label: "Semester" },
        { key: "tanggal_mulai", label: "Mulai" },
        { key: "tanggal_selesai", label: "Selesai" },
        { key: "bobot", label: "Bobot (Tgs/UTS/UAS)", render: (r) => `${r.bobot_tugas}/${r.bobot_uts}/${r.bobot_uas}` },
        { key: "active", label: "Aktif", render: (r) => r.active ? <Pill variant="hadir">Aktif</Pill> : <Pill variant="belum">Non</Pill> },
      ]}
      FormBody={({ form, setForm }) => {
        const s = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" ? Number(e.target.value) : e.target.value });
        return (
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="Nama (mis. 2025/2026)" required value={form.nama} onChange={s("nama")} testId="ta-nama" />
            <Select label="Semester" value={form.semester} onChange={s("semester")}>
              <option>Ganjil</option><option>Genap</option>
            </Select>
            <TextInput label="Tanggal Mulai" type="date" value={form.tanggal_mulai} onChange={s("tanggal_mulai")} required />
            <TextInput label="Tanggal Selesai" type="date" value={form.tanggal_selesai} onChange={s("tanggal_selesai")} required />
            <TextInput label="Bobot Tugas %" type="number" value={form.bobot_tugas} onChange={s("bobot_tugas")} />
            <TextInput label="Bobot UTS %" type="number" value={form.bobot_uts} onChange={s("bobot_uts")} />
            <TextInput label="Bobot UAS %" type="number" value={form.bobot_uas} onChange={s("bobot_uas")} />
            <div />
            <TextInput label="Deadline Setor UTS" type="date" value={form.deadline_setor_uts || ""} onChange={s("deadline_setor_uts")} />
            <TextInput label="Deadline Setor UAS" type="date" value={form.deadline_setor_uas || ""} onChange={s("deadline_setor_uas")} />
            <label className="col-span-2 flex items-center gap-3 text-sm">
              <input type="checkbox" checked={form.active} onChange={s("active")} className="h-5 w-5" />
              Tahun ajaran aktif
            </label>
          </div>
        );
      }}
    />
  );
}

function KelasTab() {
  const [ta, setTa] = useState([]);
  const [users, setUsers] = useState([]);
  useEffect(() => {
    api.get("/tahun_ajaran").then((r) => setTa(r.data));
    api.get("/users").then((r) => setUsers(r.data.filter(u => u.role === "guru"))).catch(() => {});
  }, []);
  return (
    <CrudTable
      endpoint="kelas"
      dataTestPrefix="kelas"
      defaultForm={{ nama: "", tingkat: "1", tahun_ajaran_id: "", wali_kelas_id: null }}
      columns={[
        { key: "nama", label: "Nama Kelas" },
        { key: "tingkat", label: "Tingkat" },
        { key: "tahun_ajaran_id", label: "Tahun Ajaran", render: (r) => ta.find(t => t.id === r.tahun_ajaran_id)?.nama || "-" },
        { key: "wali_kelas_id", label: "Wali Kelas", render: (r) => users.find(u => u.id === r.wali_kelas_id)?.name || "-" },
      ]}
      FormBody={({ form, setForm }) => {
        const s = (k) => (e) => setForm({ ...form, [k]: e.target.value });
        return (
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="Nama Kelas" required value={form.nama} onChange={s("nama")} testId="kelas-nama" />
            <TextInput label="Tingkat" required value={form.tingkat} onChange={s("tingkat")} />
            <Select label="Tahun Ajaran" value={form.tahun_ajaran_id} onChange={s("tahun_ajaran_id")} required testId="kelas-ta">
              <option value="">— Pilih —</option>
              {ta.map(t => <option key={t.id} value={t.id}>{t.nama} - {t.semester}</option>)}
            </Select>
            <Select label="Wali Kelas (opsional)" value={form.wali_kelas_id || ""} onChange={s("wali_kelas_id")}>
              <option value="">— Tidak ada —</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </div>
        );
      }}
    />
  );
}

function MapelTab() {
  const [ta, setTa] = useState([]);
  useEffect(() => { api.get("/tahun_ajaran").then((r) => setTa(r.data)); }, []);
  return (
    <CrudTable
      endpoint="mapel"
      dataTestPrefix="mapel"
      defaultForm={{ nama: "", kode: "", tahun_ajaran_id: "" }}
      columns={[
        { key: "nama", label: "Nama Mapel" },
        { key: "kode", label: "Kode" },
        { key: "tahun_ajaran_id", label: "Tahun Ajaran", render: (r) => ta.find(t => t.id === r.tahun_ajaran_id)?.nama || "-" },
      ]}
      FormBody={({ form, setForm }) => {
        const s = (k) => (e) => setForm({ ...form, [k]: e.target.value });
        return (
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="Nama Mapel" required value={form.nama} onChange={s("nama")} testId="mapel-nama" />
            <TextInput label="Kode" required value={form.kode} onChange={s("kode")} />
            <Select label="Tahun Ajaran" value={form.tahun_ajaran_id} onChange={s("tahun_ajaran_id")} required>
              <option value="">— Pilih —</option>
              {ta.map(t => <option key={t.id} value={t.id}>{t.nama} - {t.semester}</option>)}
            </Select>
          </div>
        );
      }}
    />
  );
}

function SantriTab() {
  const [kelas, setKelas] = useState([]);
  useEffect(() => { api.get("/kelas").then((r) => setKelas(r.data)); }, []);
  return (
    <CrudTable
      endpoint="santri"
      dataTestPrefix="santri"
      sortKey="nama"
      defaultForm={{ nama: "", nis: "", kelas_id: "" }}
      columns={[
        { key: "nama", label: "Nama" },
        { key: "nis", label: "NIS" },
        { key: "kelas_id", label: "Kelas", render: (r) => kelas.find(k => k.id === r.kelas_id)?.nama || "-" },
      ]}
      FormBody={({ form, setForm }) => {
        const s = (k) => (e) => setForm({ ...form, [k]: e.target.value });
        return (
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="Nama Santri" required value={form.nama} onChange={s("nama")} testId="santri-nama" />
            <TextInput label="NIS" required value={form.nis} onChange={s("nis")} />
            <Select label="Kelas" value={form.kelas_id} onChange={s("kelas_id")} required>
              <option value="">— Pilih —</option>
              {kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
            </Select>
          </div>
        );
      }}
    />
  );
}

function KalenderTab() {
  return (
    <CrudTable
      endpoint="kalender"
      dataTestPrefix="kalender"
      sortKey="tanggal"
      defaultForm={{ tanggal: "", keterangan: "", jenis: "libur" }}
      columns={[
        { key: "tanggal", label: "Tanggal" },
        { key: "keterangan", label: "Keterangan" },
        { key: "jenis", label: "Jenis", render: (r) => <Pill variant={r.jenis === "libur" ? "izin" : "hadir"}>{r.jenis}</Pill> },
      ]}
      FormBody={({ form, setForm }) => {
        const s = (k) => (e) => setForm({ ...form, [k]: e.target.value });
        return (
          <div className="grid grid-cols-2 gap-4">
            <TextInput label="Tanggal" type="date" value={form.tanggal} onChange={s("tanggal")} required testId="kalender-tanggal" />
            <Select label="Jenis" value={form.jenis} onChange={s("jenis")}>
              <option value="libur">Libur</option>
              <option value="penting">Hari Penting</option>
            </Select>
            <div className="col-span-2">
              <TextInput label="Keterangan" required value={form.keterangan} onChange={s("keterangan")} />
            </div>
          </div>
        );
      }}
    />
  );
}
