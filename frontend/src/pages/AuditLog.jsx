import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Section, Pill } from "@/components/kit";

export default function AuditLog() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/audit-log?limit=300").then(r => setRows(r.data)); }, []);
  const pill = (act) => {
    if (act.includes("delete") || act.includes("reject")) return "rejected";
    if (act.includes("approve") || act.includes("create")) return "approved";
    if (act.includes("shortcut")) return "terlambat";
    return "menunggu";
  };
  return (
    <div>
      <Section title="Audit Log" subtitle="Jejak semua aksi sensitif — hanya baca">
        <div className="card-flat overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-[#f0ede4] text-left">
              <tr>
                <th className="p-4 text-xs uppercase font-semibold">Waktu</th>
                <th className="p-4 text-xs uppercase font-semibold">Aktor</th>
                <th className="p-4 text-xs uppercase font-semibold">Aksi</th>
                <th className="p-4 text-xs uppercase font-semibold">Target</th>
                <th className="p-4 text-xs uppercase font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={i % 2 ? "bg-[#f5f3ec]" : "bg-white"}>
                  <td className="p-4 whitespace-nowrap text-xs text-[#5c5a52]">{new Date(r.at).toLocaleString("id-ID")}</td>
                  <td className="p-4">{r.actor_name} <span className="text-xs text-[#5c5a52]">({r.actor_role})</span></td>
                  <td className="p-4"><Pill variant={pill(r.action)}>{r.action}</Pill></td>
                  <td className="p-4 text-xs text-[#5c5a52]">{r.target || "-"}</td>
                  <td className="p-4 text-xs text-[#5c5a52]">{Object.keys(r.detail || {}).length ? JSON.stringify(r.detail) : "-"}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-[#5c5a52]">Belum ada log</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
