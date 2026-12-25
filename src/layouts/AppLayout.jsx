import React, { useState, useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Download,
  Egg,
  LayoutDashboard,
  ClipboardList,
  Wallet,
  Warehouse,
  Users,
  History,
  Wheat,
  LogOut,
  Maximize,
  Minimize,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen
} from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { exportAllWorkbook } from "../lib/export/exportAll";
import ExportAllModal from "../components/modals/ExportAllModal";
import BrandMark from "../components/brand/BrandMark";

function ChickenIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <ellipse cx="12" cy="14" rx="6" ry="5" />
      <circle cx="17" cy="8" r="2.5" />
      <path d="M17 5.5 C17 4 18.5 4 18.5 5.5 C18.5 4 20 4 20 5.5" />
      <path d="M19.2 8.2 L21 8.5 L19.2 9" />
      <path d="M6.5 13 C5 11 4 9 6 8 C8 9 9 11 8 13" />
      <line x1="10" y1="19" x2="9" y2="22" />
      <line x1="14" y1="19" x2="15" y2="22" />
      <line x1="9" y1="22" x2="7.5" y2="22" />
      <line x1="9" y1="22" x2="9" y2="23.5" />
      <line x1="15" y1="22" x2="16.5" y2="22" />
      <line x1="15" y1="22" x2="15" y2="23.5" />
    </svg>
  );
}

const SUPER_ADMIN_NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/ayam",      label: "Ayam",      icon: ChickenIcon },
  { to: "/kandang",   label: "Kandang",   icon: Warehouse },
  { to: "/produksi",  label: "Produksi",  icon: Egg },
  { to: "/keuangan",  label: "Keuangan",  icon: Wallet },
  { to: "/tim",       label: "Tim",       icon: Users }
];

const PEKERJA_NAV = [
  { to: "/input",        label: "Input Harian", icon: ClipboardList },
  { to: "/transaksi",    label: "Transaksi",    icon: Wallet },
  { to: "/rekap-pakan",  label: "Rekap Pakan",  icon: Wheat },
  { to: "/riwayat-saya", label: "Riwayat",      icon: History }
];

const SIDEBAR_STORAGE_KEY = "ternaktrack.sidebar-collapsed";

function readSidebarCollapsed() {
  try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"; }
  catch { return false; }
}

function DesktopNavItem({ to, label, icon: Icon, collapsed }) {
  return (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={({ isActive }) =>
        `flex items-center rounded-xl font-semibold transition-all duration-150 ${
          collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-3"
        } ${isActive ? "bg-white/25 text-white shadow-sm" : "text-white/80 hover:bg-white/15 hover:text-white"}`
      }
    >
      <Icon className="w-5 h-5 shrink-0" />
      <span className={`text-[15px] ${collapsed ? "sr-only" : ""}`}>{label}</span>
    </NavLink>
  );
}

function DrawerNavItem({ to, label, icon: Icon, onClose }) {
  return (
    <NavLink
      to={to}
      onClick={onClose}
      className={({ isActive }) =>
        `flex items-center gap-3.5 px-4 py-3.5 rounded-xl font-semibold transition-all duration-150 ${
          isActive ? "bg-white/25 text-white shadow-sm" : "text-white/80 hover:bg-white/15 hover:text-white"
        }`
      }
    >
      <Icon className="w-5 h-5 shrink-0" />
      <span className="text-base">{label}</span>
    </NavLink>
  );
}

function MobileNavItem({ to, label, icon: Icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative flex-1 flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition ${
          isActive ? "text-primary-600" : "text-slate-500"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`absolute top-0 h-0.5 w-10 rounded-full transition-colors ${isActive ? "bg-primary-600" : "bg-transparent"}`} />
          <Icon className="w-6 h-6" />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function AppLayout() {
  const { farm, member, session, toast, showToast, signOut } = useFarmData();
  const [exportOpen, setExportOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const location = useLocation();

  const isAdmin = member?.role === "super_admin";
  const navItems = isAdmin ? SUPER_ADMIN_NAV : PEKERJA_NAV;
  const roleLabel = isAdmin ? "Super Admin" : "Pekerja";
  const initial = String(member?.full_name || "?").trim().charAt(0).toUpperCase() || "?";

  // Tutup drawer saat navigasi
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  // Lock scroll saat drawer terbuka
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  // Sync state fullscreen dengan browser
  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next)); } catch {}
  }

  async function handleExportAll({ from, to }) {
    await exportAllWorkbook({ role: member?.role, farm, member, from, to, userId: session?.user?.id });
    showToast("File Excel berisi semua data berhasil diunduh.");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-20 lg:bottom-4 right-4 z-50 px-5 py-3.5 rounded-2xl shadow-lg text-base font-semibold text-white ${toast.type === "error" ? "bg-rose-700" : "bg-primary-700"}`}>
          {toast.msg}
        </div>
      )}

      {/* ── Sidebar Desktop ── */}
      <aside
        id="desktop-sidebar"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-primary-600 transition-[width] duration-200 ease-out motion-reduce:transition-none ${sidebarCollapsed ? "w-20" : "w-64"}`}
      >
        <div className={`flex items-center border-b border-primary-500 shrink-0 ${sidebarCollapsed ? "justify-center px-2 py-4" : "gap-3 px-4 py-4"}`}>
          <div
            className="w-11 h-11 flex items-center justify-center shrink-0 rounded-2xl border border-white/25 bg-white/10"
            aria-label={sidebarCollapsed ? "TernakTrack" : undefined}
            title={sidebarCollapsed ? "TernakTrack" : undefined}
          >
            <BrandMark className="w-7 h-7" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="font-extrabold text-white text-base leading-tight">TernakTrack</div>
            </div>
          )}
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto px-2 py-3 space-y-0.5" aria-label="Navigasi utama">
          {navItems.map((item) => (
            <DesktopNavItem key={item.to} {...item} collapsed={sidebarCollapsed} />
          ))}
        </nav>

        <div className="border-t border-primary-500 shrink-0 p-2 space-y-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                disabled={!farm?.id}
                title={sidebarCollapsed ? "Export Semua" : undefined}
                className={`w-full inline-flex items-center rounded-xl border border-white/25 bg-white/10 text-[15px] font-semibold text-white hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed transition ${sidebarCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5"}`}
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? "sr-only" : undefined}>Export Semua</span>
              </button>
              <div className="border-t border-white/10" />
            </>
          )}
          <div className={`flex items-center min-w-0 rounded-xl border border-white/10 bg-white/10 ${sidebarCollapsed ? "flex-col justify-center gap-1.5 py-2" : "gap-2.5 px-2.5 py-2"}`}>
            <div
              aria-hidden="true"
              title={sidebarCollapsed ? `${member.full_name} • ${farm?.name}` : undefined}
              className="w-9 h-9 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0 text-sm font-extrabold"
            >
              {initial}
            </div>
            {sidebarCollapsed ? (
              <span className="sr-only">{member.full_name} • {farm?.name}</span>
            ) : (
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{member.full_name}</p>
                <p className="text-xs text-primary-200 truncate">{farm.name}</p>
              </div>
            )}
            <button
              type="button"
              onClick={signOut}
              aria-label="Keluar"
              title="Keluar"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white/70 hover:text-white hover:bg-rose-500/25 transition shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Toggle collapse (desktop) ── */}
      <button
        type="button"
        onClick={toggleSidebar}
        aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
        className={`hidden lg:inline-flex fixed top-5 z-50 h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md hover:bg-slate-50 transition-[left] duration-200 ease-out ${sidebarCollapsed ? "left-[62px]" : "left-[238px]"}`}
      >
        {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
      </button>

      {/* ── Mobile Drawer (super_admin) ── */}
      {isAdmin && (
        <>
          {/* Backdrop */}
          <div
            className={`lg:hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm transition-opacity duration-200 ${drawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer panel */}
          <aside
            className={`lg:hidden fixed inset-y-0 left-0 z-50 flex flex-col bg-primary-600 w-72 transition-transform duration-250 ease-out ${drawerOpen ? "translate-x-0" : "-translate-x-full"}`}
            aria-label="Menu navigasi"
          >
            {/* Header drawer */}
            <div className="flex items-center justify-between px-4 py-4 border-b border-primary-500 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 flex items-center justify-center shrink-0 rounded-2xl border border-white/25 bg-white/10">
                  <BrandMark className="w-7 h-7" />
                </div>
                <div>
                  <div className="font-extrabold text-white text-base leading-tight">TernakTrack</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nav items */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {navItems.map((item) => (
                <DrawerNavItem key={item.to} {...item} onClose={() => setDrawerOpen(false)} />
              ))}
            </nav>

            {/* Footer drawer */}
            <div className="border-t border-primary-500 shrink-0 p-3 space-y-2">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => { setDrawerOpen(false); setExportOpen(true); }}
                    disabled={!farm?.id}
                    className="w-full inline-flex items-center gap-3 px-4 py-3 rounded-xl border border-white/25 bg-white/10 text-base font-semibold text-white hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Export Semua</span>
                  </button>
                  <div className="border-t border-white/10" />
                </>
              )}
              <div className="flex items-center gap-3 px-2.5 py-2 min-w-0 rounded-xl border border-white/10 bg-white/10">
                <div className="w-9 h-9 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0 text-sm font-extrabold">
                  {initial}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{member.full_name}</p>
                  <p className="text-xs text-primary-200 truncate">{farm.name}</p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label="Keluar"
                  title="Keluar"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white/70 hover:text-white hover:bg-rose-500/25 transition shrink-0"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* ── Konten utama ── */}
      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 ease-out ${sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"}`}>

        {/* Header mobile */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 lg:hidden">
          <div className="px-4 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Hamburger — super_admin mobile only */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Buka menu"
                  className="p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 transition shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
              )}
              <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <BrandMark className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-slate-900 text-base">TernakTrack</span>
                <p className="text-xs text-slate-500 truncate">{farm.name} • {member.full_name}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Keluar fullscreen" : "Fullscreen"}
                title={isFullscreen ? "Keluar fullscreen" : "Fullscreen"}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className={`flex-1 w-full min-w-0 px-4 sm:px-6 lg:px-8 py-6 lg:pb-6 ${isAdmin ? "pb-6" : "pb-28"}`}>
          <Outlet />
        </main>
      </div>

      {/* ── Bottom nav mobile — pekerja only ── */}
      {!isAdmin && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
          <div className="flex">
            {navItems.map((item) => (
              <MobileNavItem key={item.to} {...item} />
            ))}
          </div>
        </nav>
      )}

      {isAdmin && exportOpen && (
        <ExportAllModal
          role={member?.role}
          farmName={farm?.name}
          onClose={() => setExportOpen(false)}
          onExport={handleExportAll}
        />
      )}
    </div>
  );
}
