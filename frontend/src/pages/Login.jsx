import React, { useState } from "react";
import { useAuth } from "@/lib/auth";
import { fmtError } from "@/lib/api";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import { BookOpenText, Envelope, Lock } from "@phosphor-icons/react";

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
    <div className="min-h-screen grain bg-[#f5f3ec] flex items-stretch">
      <div className="hidden lg:flex flex-col justify-between w-1/2 relative overflow-hidden bg-[#2B5238] text-white p-14">
        <div className="flex items-center gap-4 relative z-10">
          <div className="h-16 w-16 rounded-full bg-white ring-2 ring-white/30 flex items-center justify-center overflow-hidden shrink-0">
            <img src="/logo-pondok.png" alt="Logo Pondok Pesantren Riyadhul Huda" className="h-14 w-14 object-contain" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-white/70">
              Pondok Pesantren
            </div>
            <div className="font-display text-2xl leading-tight">Riyadhul Huda</div>
            <div className="text-white/60 text-xs mt-0.5">Sistem E-Learning · TMI</div>
          </div>
        </div>
        <div className="relative z-10 max-w-md">
          <div className="text-white/60 text-sm uppercase tracking-wider mb-4">
            Back-office
          </div>
          <h1 className="font-display text-5xl leading-tight mb-6">
            Administrasi pesantren yang tenang & tertata.
          </h1>
          <p className="text-white/75 text-lg leading-relaxed">
            Kelola absensi, materi, dan setoran soal ujian — semua di satu
            tempat, tanpa ribet.
          </p>
        </div>
        <div className="relative z-10 text-white/50 text-sm">
          © {new Date().getFullYear()} Riyadhul Huda
        </div>
        <div className="absolute -right-20 -bottom-20 w-96 h-96 rounded-full border border-white/10" />
        <div className="absolute -right-32 -bottom-32 w-[520px] h-[520px] rounded-full border border-white/10" />
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <form
          onSubmit={submit}
          className="w-full max-w-md card-flat p-8 sm:p-10"
          data-testid="login-form"
        >
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="h-12 w-12 rounded-full bg-[#f0ede4] ring-1 ring-[#e2dccf] flex items-center justify-center overflow-hidden">
              <img src="/logo-pondok.png" alt="Logo Pondok Pesantren Riyadhul Huda" className="h-11 w-11 object-contain" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-[#5c5a52]">
                Pondok Pesantren
              </div>
              <div className="font-display text-lg leading-tight">Riyadhul Huda</div>
            </div>
          </div>

          <h2 className="font-display text-3xl mb-2">Masuk</h2>
          <p className="text-[#5c5a52] text-sm mb-8">
            Gunakan akun Admin atau Guru yang telah dibuatkan.
          </p>

          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">
            Email
          </label>
          <div className="relative mb-5">
            <Envelope
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5c5a52]"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-14 pl-12 pr-4 rounded-xl border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] focus:border-transparent"
              placeholder="nama@pesantren.id"
              data-testid="login-email"
            />
          </div>

          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">
            Kata Sandi
          </label>
          <div className="relative mb-8">
            <Lock
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5c5a52]"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-14 pl-12 pr-4 rounded-xl border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] focus:border-transparent"
              placeholder="••••••••"
              data-testid="login-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-brand w-full h-14 rounded-xl font-semibold text-base disabled:opacity-60"
            data-testid="login-submit"
          >
            {loading ? "Memproses…" : "Masuk"}
          </button>

          <div className="mt-8 text-xs text-[#5c5a52] text-center">
            Sistem back-office · Santri tidak memiliki akun
          </div>
        </form>
      </div>
    </div>
  );
}
