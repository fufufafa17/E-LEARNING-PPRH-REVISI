import React, { useEffect, useState } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import {
  House,
  Users as UsersIcon,
  Database,
  Calendar,
  ChalkboardTeacher,
  FileText,
  ClipboardText,
  Envelope,
  ShieldCheck,
  Bell,
  SignOut,
  BookOpenText,
  List,
  X,
  ClipboardText as ClipList,
  CheckSquare,
  Eye,
  ChartBar,
  CalendarBlank,
} from "@phosphor-icons/react";

const NAV = [
  { to: "/dashboard", label: "Dasbor", icon: House, roles: ["admin", "guru"] },
  { to: "/users", label: "Pengguna", icon: UsersIcon, roles: ["admin"] },
  { to: "/master-data", label: "Data Master", icon: Database, roles: ["admin"] },
  { to: "/jadwal", label: "Jadwal", icon: Calendar, roles: ["admin", "guru"] },
  { to: "/kbm", label: "KBM Harian", icon: ChalkboardTeacher, roles: ["guru"] },
  { to: "/monitoring-kbm", label: "Monitoring KBM", icon: Eye, roles: ["admin"] },
  { to: "/absensi", label: "Absensi", icon: CheckSquare, roles: ["admin", "guru"] },
  { to: "/rekap-nilai", label: "Rekap Nilai", icon: ChartBar, roles: ["admin", "guru"] },
  { to: "/ujian", label: "Soal Ujian", icon: FileText, roles: ["guru", "admin"] },
  { to: "/rekap-soal", label: "Rekap Soal", icon: ClipboardText, roles: ["admin"] },
  { to: "/kalender-akademik", label: "Kalender Akademik", icon: CalendarBlank, roles: ["admin"] },
  { to: "/kelas", label: "Wali Kelas", icon: BookOpenText, roles: ["guru"] },
  { to: "/izin", label: "Izin Guru", icon: Envelope, roles: ["admin", "guru"] },
  { to: "/audit-log", label: "Audit Log", icon: ShieldCheck, roles: ["admin"] },
];

export default function Shell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [notifs, setNotifs] = useState([]);
  const [openNotif, setOpenNotif] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadNotif = async () => {
    try {
      const r = await api.get("/notifications");
      setNotifs(r.data);
    } catch {}
  };

  useEffect(() => {
    loadNotif();
    const iv = setInterval(loadNotif, 30000);
    return () => clearInterval(iv);
  }, []);

  const unread = notifs.filter((n) => !n.read).length;
  const items = NAV
    .filter((n) => n.roles.includes(user?.role))
    .filter((n) => !(n.to === "/kelas" && user?.role === "guru" && !user?.is_wali_kelas));

  return (
    <div className="min-h-screen bg-[#fafaf7] flex">
      {/* Sidebar desktop */}
      <aside className="hidden lg:flex flex-col w-64 bg-white border-r border-[#ececea] sticky top-0 h-screen">
        <div className="p-5 border-b border-[#ececea] flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#f4f2ec] flex items-center justify-center overflow-hidden shrink-0">
            <img src="/logo-pondok.png" alt="Logo Pondok Pesantren Riyadhul Huda" className="h-10 w-10 object-contain" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base leading-tight">Riyadhul Huda</div>
            <div className="text-[11px] text-[#6b6a63] leading-tight">E-Learning · TMI</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {items.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              data-testid={`nav-${n.to.replace("/", "")}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 h-12 rounded-lg text-sm transition-colors ${
                  isActive
                    ? "bg-[#2B5238] text-white font-semibold"
                    : "text-[#1a1916] hover:bg-[#f0ede4]"
                }`
              }
            >
              <n.icon size={20} weight="bold" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-[#e2dccf]">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-10 w-10 rounded-full bg-[#f0ede4] flex items-center justify-center font-semibold">
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{user?.name}</div>
              <div className="text-xs text-[#5c5a52] capitalize">
                {user?.role}
                {user?.is_wali_kelas ? " · Wali Kelas" : ""}
              </div>
            </div>
          </div>
          <button
            onClick={async () => {
              await logout();
              nav("/login");
            }}
            className="w-full h-11 rounded-lg border border-[#e2dccf] hover:bg-[#f0ede4] flex items-center justify-center gap-2 text-sm font-semibold"
            data-testid="logout-btn"
          >
            <SignOut size={18} weight="bold" />
            Keluar
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#ececea] h-16 flex items-center px-4 lg:px-8">
          <button
            className="lg:hidden mr-3 h-10 w-10 rounded-lg border border-[#e2dccf] flex items-center justify-center"
            onClick={() => setMobileOpen(true)}
            data-testid="open-menu"
          >
            <List size={20} weight="bold" />
          </button>
          <div className="lg:hidden flex items-center gap-2">
            <img src="/logo-pondok.png" alt="Logo" className="h-8 w-8 object-contain" />
            <div className="font-display text-base leading-tight">Riyadhul Huda</div>
          </div>
          <div className="flex-1" />
          <div className="relative">
            <button
              onClick={() => setOpenNotif((v) => !v)}
              className="h-11 w-11 rounded-lg border border-[#e2dccf] flex items-center justify-center relative"
              data-testid="notif-btn"
            >
              <Bell size={20} weight="bold" />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-[#d47b36] text-white text-[10px] font-bold flex items-center justify-center">
                  {unread}
                </span>
              )}
            </button>
            {openNotif && (
              <div className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] card-flat p-2 max-h-[70vh] overflow-y-auto z-50">
                <div className="flex items-center justify-between p-3">
                  <div className="font-display text-base">Notifikasi</div>
                  <button
                    className="text-xs text-[#2B5238] font-semibold"
                    onClick={async () => {
                      await api.put("/notifications/read-all");
                      loadNotif();
                    }}
                  >
                    Tandai semua dibaca
                  </button>
                </div>
                {notifs.length === 0 && (
                  <div className="p-6 text-center text-sm text-[#5c5a52]">
                    Tidak ada notifikasi
                  </div>
                )}
                {notifs.map((n) => (
                  <button
                    key={n.id}
                    onClick={async () => {
                      await api.put(`/notifications/${n.id}/read`);
                      loadNotif();
                      if (n.link) nav(n.link);
                      setOpenNotif(false);
                    }}
                    className={`w-full text-left px-3 py-3 rounded-lg mb-1 border ${n.read ? "border-transparent hover:bg-[#f0ede4]" : "border-[#e2dccf] bg-[#f0ede4]"}`}
                  >
                    <div className="text-sm font-semibold">{n.title}</div>
                    <div className="text-xs text-[#5c5a52]">{n.body}</div>
                    <div className="text-[10px] uppercase tracking-wider text-[#a6a39c] mt-1">
                      {new Date(n.at).toLocaleString("id-ID")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40" onClick={() => setMobileOpen(false)}>
          <div className="absolute left-0 top-0 bottom-0 w-72 bg-white border-r border-[#e2dccf] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-[#e2dccf] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[#f0ede4] ring-1 ring-[#e2dccf] flex items-center justify-center overflow-hidden">
                  <img src="/logo-pondok.png" alt="Logo" className="h-9 w-9 object-contain" />
                </div>
                <div className="font-display text-lg leading-tight">Riyadhul Huda</div>
              </div>
              <button onClick={() => setMobileOpen(false)} className="h-10 w-10 rounded-lg border border-[#e2dccf] flex items-center justify-center">
                <X size={18} weight="bold" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 h-12 rounded-lg text-sm ${isActive ? "bg-[#2B5238] text-white font-semibold" : "text-[#1a1916] hover:bg-[#f0ede4]"}`
                  }
                >
                  <n.icon size={20} weight="bold" />
                  {n.label}
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-[#e2dccf]">
              <button onClick={async () => { await logout(); nav("/login"); }} className="w-full h-11 rounded-lg border border-[#e2dccf] flex items-center justify-center gap-2 text-sm font-semibold">
                <SignOut size={18} weight="bold" />
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
