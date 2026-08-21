import React, { useState } from "react";
import { useAuth } from "@/lib/auth";
import { fmtError } from "@/lib/api";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import { Envelope, Lock, ArrowRight } from "@phosphor-icons/react";

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Selamat datang");
    } catch (err) {
      toast.error(fmtError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafaf7] flex flex-col">
      {/* Top bar */}
      <header className="h-16 flex items-center justify-between px-6 lg:px-10 border-b border-[#ececea]">
        <div className="flex items-center gap-3">
          <img src="/logo-pondok.png" alt="Logo" className="h-9 w-9 object-contain" />
          <div className="text-sm">
            <div className="font-semibold leading-tight">Riyadhul Huda</div>
            <div className="text-[11px] text-[#6b6a63] leading-tight">Sistem E-Learning</div>
          </div>
        </div>
        <div className="text-xs text-[#6b6a63] hidden sm:block">Back-office · Admin & Guru</div>
      </header>

      {/* Main split */}
      <div className="flex-1 flex items-stretch">
        {/* Left – message */}
        <div className="hidden lg:flex flex-col justify-center w-1/2 px-16 xl:px-24 relative">
          <div className="max-w-lg">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#6b6a63] mb-8">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2B5238]" />
              Pondok Pesantren TMI Riyadhul Huda
            </div>
            <h1 className="font-display text-5xl xl:text-6xl mb-6">
              Administrasi pesantren, dalam satu tempat.
            </h1>
            <p className="text-[#6b6a63] text-lg leading-relaxed">
              Kelola absensi, materi, ujian, dan nilai dengan tenang. Semua data
              tersimpan aman dan mudah dibagikan.
            </p>
          </div>
          <div className="absolute bottom-8 left-16 xl:left-24 text-xs text-[#a6a39c]">
            © {new Date().getFullYear()} Riyadhul Huda
          </div>
        </div>

        {/* Right – form */}
        <div className="flex-1 flex items-center justify-center p-6 lg:p-12 bg-white lg:border-l lg:border-[#ececea]">
          <form
            onSubmit={submit}
            className="w-full max-w-sm"
            data-testid="login-form"
          >
            <h2 className="font-display text-3xl mb-2">Masuk</h2>
            <p className="text-[#6b6a63] text-sm mb-8">
              Gunakan akun Admin atau Guru yang telah dibuatkan.
            </p>

            <label className="block text-xs font-semibold uppercase tracking-wide text-[#6b6a63] mb-2">
              Email
            </label>
            <div className="relative mb-5">
              <Envelope
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6b6a63]"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-14 pl-12 pr-4 rounded-2xl border border-[#ececea] bg-[#fafaf7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] focus:border-transparent"
                placeholder="nama@pesantren.id"
                data-testid="login-email"
              />
            </div>

            <label className="block text-xs font-semibold uppercase tracking-wide text-[#6b6a63] mb-2">
              Kata Sandi
            </label>
            <div className="relative mb-8">
              <Lock
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6b6a63]"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-14 pl-12 pr-4 rounded-2xl border border-[#ececea] bg-[#fafaf7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] focus:border-transparent"
                placeholder="••••••••"
                data-testid="login-password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-brand w-full h-14 rounded-2xl font-semibold text-base disabled:opacity-60 inline-flex items-center justify-center gap-2"
              data-testid="login-submit"
            >
              {loading ? "Memproses…" : (<>Masuk <ArrowRight size={18} weight="bold" /></>)}
            </button>

            <div className="mt-8 text-xs text-[#a6a39c] text-center">
              Santri tidak memiliki akun · Ujian tetap manual
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
