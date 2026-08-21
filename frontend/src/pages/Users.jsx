import React, { useEffect, useState } from "react";
import { api, fmtError } from "@/lib/api";
import { Section, Card, Btn, TextInput, Select, Pill } from "@/components/kit";
import { toast } from "sonner";
import { Plus, PencilSimple, Trash } from "@phosphor-icons/react";

export default function Users() {
  const [users, setUsers] = useState([]);
  const [kelas, setKelas] = useState([]);
  const [edit, setEdit] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    const [u, k] = await Promise.all([api.get("/users"), api.get("/kelas")]);
    setUsers(u.data);
    setKelas(k.data);
  };
  useEffect(() => { load(); }, []);

  const save = async (form) => {
    try {
      if (edit) await api.put(`/users/${edit.id}`, form);
      else await api.post("/users", form);
      toast.success("Tersimpan");
      setShowForm(false);
      setEdit(null);
      load();
    } catch (e) {
      toast.error(fmtError(e));
    }
  };

  const del = async (u) => {
    if (!window.confirm(`Hapus akun ${u.name}?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      toast.success("Dihapus");
      load();
    } catch (e) { toast.error(fmtError(e)); }
  };

  return (
    <div>
      <Section
        title="Pengguna"
        subtitle="Kelola akun Admin, Guru, dan Wali Kelas"
        right={
          <Btn data-testid="user-add-btn" onClick={() => { setEdit(null); setShowForm(true); }}>
            <Plus size={16} weight="bold" /> Tambah Pengguna
          </Btn>
        }
      >
        <div className="card-flat overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 font-semibold text-xs uppercase tracking-wide">Nama</th>
                <th className="p-4 font-semibold text-xs uppercase tracking-wide">Email</th>
                <th className="p-4 font-semibold text-xs uppercase tracking-wide">Peran</th>
                <th className="p-4 font-semibold text-xs uppercase tracking-wide">Wali Kelas</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u, i) => (
                <tr key={u.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  <td className="p-4 font-medium">{u.name}</td>
                  <td className="p-4">{u.email}</td>
                  <td className="p-4"><Pill variant={u.role === "admin" ? "menunggu" : "hadir"}>{u.role}</Pill></td>
                  <td className="p-4">{u.is_wali_kelas ? (kelas.find(k => k.id === u.wali_kelas_id)?.nama || "✓") : "-"}</td>
                  <td className="p-4 text-right">
                    <div className="inline-flex gap-2">
                      <button className="h-9 w-9 rounded-lg border border-[#e2dccf] flex items-center justify-center" onClick={() => { setEdit(u); setShowForm(true); }} data-testid={`user-edit-${u.id}`}>
                        <PencilSimple size={16} weight="bold" />
                      </button>
                      <button className="h-9 w-9 rounded-lg border border-[#e2dccf] text-[#872727] flex items-center justify-center" onClick={() => del(u)} data-testid={`user-del-${u.id}`}>
                        <Trash size={16} weight="bold" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-[#5c5a52]">Belum ada pengguna</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showForm && (
        <UserForm
          initial={edit}
          kelas={kelas}
          onCancel={() => { setShowForm(false); setEdit(null); }}
          onSave={save}
        />
      )}
    </div>
  );
}

function UserForm({ initial, kelas, onSave, onCancel }) {
  const [form, setForm] = useState(
    initial
      ? { ...initial, password: "" }
      : { name: "", email: "", password: "", role: "guru", is_wali_kelas: false, wali_kelas_id: "", active: true }
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const payload = { ...form, wali_kelas_id: form.wali_kelas_id || null };
    if (!payload.password) delete payload.password;
    onSave(payload);
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onCancel}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="card-flat p-6 w-full max-w-lg" data-testid="user-form">
        <h3 className="font-display text-2xl mb-5">{initial ? "Ubah Pengguna" : "Tambah Pengguna"}</h3>
        <div className="space-y-4">
          <TextInput label="Nama" required value={form.name} onChange={set("name")} testId="user-name" />
          <TextInput label="Email" type="email" required value={form.email} onChange={set("email")} testId="user-email" />
          <TextInput label={initial ? "Password (kosong = tidak ubah)" : "Password"} type="password" value={form.password} onChange={set("password")} testId="user-password" />
          <Select label="Peran" value={form.role} onChange={set("role")} testId="user-role">
            <option value="admin">Admin</option>
            <option value="guru">Guru</option>
          </Select>
          {form.role === "guru" && (
            <>
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={!!form.is_wali_kelas} onChange={set("is_wali_kelas")} className="h-5 w-5" data-testid="user-iswk" />
                Juga Wali Kelas
              </label>
              {form.is_wali_kelas && (
                <Select label="Kelas Asuh" value={form.wali_kelas_id || ""} onChange={set("wali_kelas_id")} testId="user-wk-kelas">
                  <option value="">— Pilih Kelas —</option>
                  {kelas.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                </Select>
              )}
            </>
          )}
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <Btn variant="outline" type="button" onClick={onCancel}>Batal</Btn>
          <Btn type="submit" data-testid="user-save">Simpan</Btn>
        </div>
      </form>
    </div>
  );
}
