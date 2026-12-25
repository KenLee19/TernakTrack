import React, { useState } from "react";
import { Lock, Mail, Loader2, Eye, EyeOff } from "lucide-react";
import { supabase } from "../lib/supabase";
import BrandMark from "./BrandMark";

export default function LoginView() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err.message || "Email atau password salah.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4 py-8">

      {/* Outer framed card */}
      <div className="w-full max-w-5xl rounded-[28px] border border-slate-200 bg-slate-50 p-2 shadow-xl shadow-slate-900/10 animate-scale-in delay-0">

        {/* Inner card — split panel */}
        <div className="flex flex-col md:flex-row w-full rounded-[20px] overflow-hidden min-h-[580px]">

          {/* ── MOBILE ONLY — Image banner atas ── */}
          <div className="md:hidden relative h-44 w-full overflow-hidden rounded-t-[18px] animate-fade-in delay-75">
            <img
              src="https://images.unsplash.com/photo-1548550023-2bdb3c5beed7?w=800&q=80"
              alt="Peternakan ayam"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent" />

            {/* Brand pill di atas gambar (mobile) */}
            <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/40 bg-white/20 backdrop-blur-sm">
              <span className="w-6 h-6 rounded-md bg-primary-600 flex items-center justify-center shrink-0">
                <BrandMark className="w-5 h-5" />
              </span>
              <span className="text-xs font-bold text-white tracking-wide">TernakTrack</span>
            </div>

            {/* Label bawah */}
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-white leading-tight">Sistem Manajemen Farm</p>
                <p className="text-[11px] text-white/70 mt-0.5">Produksi · Pakan · Keuangan · Ayam</p>
              </div>
              <div className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm rounded-full px-2.5 py-1 border border-white/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[11px] font-semibold text-white">Live</span>
              </div>
            </div>
          </div>

          {/* ── LEFT PANEL — Form ── */}
          <div className="w-full md:w-[43%] bg-white flex flex-col px-8 py-8 lg:px-10 lg:py-10">

            {/* Brand pill — desktop only */}
            <div className="hidden md:inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full border border-amber-200 bg-amber-50 mb-8 animate-fade-up delay-75">
              <span className="w-6 h-6 rounded-md bg-primary-600 flex items-center justify-center shrink-0">
                <BrandMark className="w-5 h-5" />
              </span>
              <span className="text-xs font-bold text-amber-800 tracking-wide">TernakTrack</span>
            </div>

            {/* Heading */}
            <div className="mb-6 animate-fade-up delay-150">
              <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 leading-tight">
                Selamat Datang
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Masuk untuk mengelola farm Anda
              </p>
            </div>

            {/* Divider tipis */}
            <div className="hidden md:block h-px bg-slate-100 mb-6 animate-fade-in delay-225" />

            {/* Error */}
            {error && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-2xl px-4 py-3">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="flex flex-col gap-4 flex-1">
              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 tracking-wide uppercase">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@farm.com"
                    className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary-500 focus:bg-white transition-colors"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 tracking-wide uppercase">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-11 pr-11 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary-500 focus:bg-white transition-colors"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full bg-primary-600 hover:bg-primary-700 active:bg-primary-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-sm py-3.5 rounded-2xl transition-all duration-150 flex items-center justify-center gap-2 shadow-sm shadow-primary-900/20"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? "Memproses..." : "Masuk"}</span>
              </button>

              {/* Fitur highlights — mengisi ruang di mobile */}
              <div className="mt-4 grid grid-cols-2 gap-2 md:hidden">
                {[
                  { emoji: "🥚", label: "Catat Produksi" },
                  { emoji: "🌾", label: "Kelola Pakan" },
                  { emoji: "💰", label: "Pantau Keuangan" },
                  { emoji: "🐔", label: "Data Ayam" },
                ].map((f) => (
                  <div key={f.label} className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                    <span className="text-base">{f.emoji}</span>
                    <span className="text-xs font-semibold text-slate-600">{f.label}</span>
                  </div>
                ))}
              </div>
            </form>

            {/* Footer */}
            <div className="mt-6">
              {/* Stat pills — desktop only */}
              <div className="hidden md:flex items-center gap-2 mb-4 flex-wrap">
                {[
                  { icon: "🥚", text: "Produksi Telur" },
                  { icon: "🌾", text: "Manajemen Pakan" },
                  { icon: "💰", text: "Arus Kas" },
                  { icon: "🐔", text: "Data Ayam" },
                ].map((s) => (
                  <span
                    key={s.text}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-100 text-[11px] font-medium text-slate-500"
                  >
                    <span>{s.icon}</span>
                    {s.text}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 text-center md:text-left">
                © {new Date().getFullYear()} TernakTrack · Sistem Manajemen Peternakan
              </p>
            </div>
          </div>

          {/* ── RIGHT PANEL — Visual ── */}
          <div className="hidden md:block w-full md:w-[57%] relative rounded-r-[16px] overflow-hidden">

            {/* Background image */}
            <img
              src="https://images.unsplash.com/photo-1548550023-2bdb3c5beed7?w=1200&q=80"
              alt="Peternakan ayam"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />

            {/* Overlay gelap tipis untuk kontras */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent" />

            {/* Floating card — atas kiri */}
            <div className="absolute top-6 left-6 flex items-center gap-2.5 bg-white/90 backdrop-blur-sm rounded-2xl px-3.5 py-2.5 shadow-lg shadow-slate-900/10 border border-white/60">
              <div className="w-7 h-7 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-800 leading-none">Farm Aktif</p>
                <p className="text-[10px] text-slate-500 mt-0.5">Semua kandang beroperasi</p>
              </div>
            </div>

            {/* Floating card — bawah kiri */}
            <div className="absolute bottom-6 left-6 right-6">
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl px-4 py-3.5 shadow-lg shadow-slate-900/15 border border-white/60">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Monitoring Real-time</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Produksi · Pakan · Keuangan · Ayam</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[11px] font-semibold text-emerald-700">Live</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
