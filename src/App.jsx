import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "./lib/api/supabase";
import { FarmDataProvider, useFarmData } from "./context/FarmDataContext";
import { RequireAuth, RequireRole, homePathForRole } from "./components/auth/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";
import LoginView from "./components/auth/LoginView";
import DashboardPage from "./pages/DashboardPage";
import InputPage from "./pages/InputPage";
import LogsPage from "./pages/LogsPage";
import TransactionsPage from "./pages/TransactionsPage";
import MyLogsPage from "./pages/MyLogsPage";
import TransactionEntryPage from "./pages/TransactionEntryPage";
import FeedRecapPage from "./pages/FeedRecapPage";
import TeamPage from "./pages/TeamPage";
import KandangPage from "./pages/KandangPage";
import AyamPage from "./pages/AyamPage";


function LoginRoute() {
  const { session, loading } = useFarmData();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-7 h-7 animate-spin text-primary-600" />
      </div>
    );
  }

  if (session) return <Navigate to="/" replace />;

  return <LoginView />;
}

function HomeRedirect() {
  const { member } = useFarmData();
  return <Navigate to={homePathForRole(member?.role)} replace />;
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white rounded-2xl border border-amber-200 p-6 space-y-2">
          <h1 className="text-lg font-bold text-slate-900">Konfigurasi Supabase Belum Diisi</h1>
          <p className="text-sm text-slate-600">
            Salin file <code>.env.example</code> menjadi <code>.env</code> lalu isi{" "}
            <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> dari dashboard
            Supabase Anda.
          </p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <FarmDataProvider>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route index element={<HomeRedirect />} />

              <Route element={<RequireRole role="super_admin" />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="produksi" element={<LogsPage />} />
                <Route path="keuangan" element={<TransactionsPage />} />
                <Route path="kandang" element={<KandangPage />} />
                <Route path="ayam" element={<AyamPage />} />
                <Route path="tim" element={<TeamPage />} />
              </Route>

              <Route element={<RequireRole role="pekerja" />}>
                <Route path="input" element={<InputPage />} />
                <Route path="transaksi" element={<TransactionEntryPage />} />
                <Route path="rekap-pakan" element={<FeedRecapPage />} />
                <Route path="riwayat-saya" element={<MyLogsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </FarmDataProvider>
    </BrowserRouter>
  );
}
