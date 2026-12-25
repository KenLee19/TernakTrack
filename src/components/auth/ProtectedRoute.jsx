import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2, LogOut } from "lucide-react";
import { useFarmData } from "../../context/FarmDataContext";

export function homePathForRole(role) {
  return role === "super_admin" ? "/dashboard" : "/input";
}

export function RequireAuth() {
  const { session, member, farm, loading, signOut } = useFarmData();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-7 h-7 animate-spin text-primary-600" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!member || !farm) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4">
          <h1 className="text-lg font-bold text-slate-900">Akun Belum Terhubung ke Farm</h1>
          <p className="text-sm text-slate-600">
            User ID Anda (<code>{session.user.id}</code>) belum didaftarkan di tabel{" "}
            <code>farm_members</code> Supabase.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold transition"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

export function RequireRole({ role }) {
  const { member } = useFarmData();

  if (member?.role !== role) {
    return <Navigate to={homePathForRole(member?.role)} replace />;
  }

  return <Outlet />;
}
