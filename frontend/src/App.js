import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/lib/auth";
import Login from "@/pages/Login";
import Shell from "@/components/Shell";
import Dashboard from "@/pages/Dashboard";
import Users from "@/pages/Users";
import MasterData from "@/pages/MasterData";
import Jadwal from "@/pages/Jadwal";
import KBM from "@/pages/KBM";
import Ujian from "@/pages/Ujian";
import RekapSoal from "@/pages/RekapSoal";
import Izin from "@/pages/Izin";
import AuditLog from "@/pages/AuditLog";
import KelasView from "@/pages/KelasView";
import Absensi from "@/pages/Absensi";
import Monitoring from "@/pages/Monitoring";
import RekapNilai from "@/pages/RekapNilai";
import KalenderAkademik from "@/pages/KalenderAkademik";

function Guard({ children, roles }) {
  const { user } = useAuth();
  if (user === undefined)
    return (
      <div className="min-h-screen flex items-center justify-center text-[#5c5a52]">
        Memuat…
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role))
    return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <Guard>
                <Shell />
              </Guard>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route
              path="users"
              element={
                <Guard roles={["admin"]}>
                  <Users />
                </Guard>
              }
            />
            <Route
              path="master-data"
              element={
                <Guard roles={["admin"]}>
                  <MasterData />
                </Guard>
              }
            />
            <Route path="jadwal" element={<Jadwal />} />
            <Route path="absensi" element={<Absensi />} />
            <Route path="kbm" element={<Guard roles={["guru"]}><KBM /></Guard>} />
            <Route path="monitoring-kbm" element={<Guard roles={["admin"]}><Monitoring /></Guard>} />
            <Route path="rekap-nilai" element={<RekapNilai />} />
            <Route path="kalender-akademik" element={<Guard roles={["admin"]}><KalenderAkademik /></Guard>} />
            <Route path="ujian" element={<Ujian />} />
            <Route
              path="rekap-soal"
              element={
                <Guard roles={["admin"]}>
                  <RekapSoal />
                </Guard>
              }
            />
            <Route path="izin" element={<Izin />} />
            <Route path="kelas" element={<Guard roles={["guru"]}><KelasView /></Guard>} />
            <Route
              path="audit-log"
              element={
                <Guard roles={["admin"]}>
                  <AuditLog />
                </Guard>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
