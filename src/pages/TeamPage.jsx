import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X
} from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { supabase } from "../lib/api/supabase";
import SummaryCard from "../components/ui/SummaryCard";
import ConfirmDialog from "../components/modals/ConfirmDialog";

const ROLE_LABEL = {
  super_admin: "Super Admin",
  pekerja: "Pekerja"
};

const FUNCTIONS_URL = import.meta.env.VITE_SUPABASE_FUNCTIONS_URL ||
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

function RoleBadge({ role }) {
  const isAdmin = role === "super_admin";
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
        isAdmin ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"
      }`}
    >
      {ROLE_LABEL[role] || role}
    </span>
  );
}

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const EMPTY_ADD = { full_name: "", email: "", password: "", role: "pekerja" };

export default function TeamPage() {
  const { farm, member: currentMember, session, refresh, showToast } = useFarmData();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  // --- Add User modal ---
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_ADD);
  const [showPassword, setShowPassword] = useState(false);
  const [adding, setAdding] = useState(false);

  // --- Edit modal ---
  const [editingMember, setEditingMember] = useState(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("pekerja");
  const [saving, setSaving] = useState(false);

  // --- Delete dialog ---
  const [deletingMember, setDeletingMember] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadMembers = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const { data, error } = await supabase
          .from("farm_members")
          .select("*")
          .eq("farm_id", farm.id)
          .order("full_name");
        if (error) throw error;
        setMembers(data || []);
      } catch (err) {
        showToast(err.message || "Gagal memuat anggota tim.", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [farm.id, showToast]
  );

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const summary = useMemo(() => {
    const adminCount = members.filter((m) => m.role === "super_admin").length;
    return { total: members.length, admin: adminCount, worker: members.length - adminCount };
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      String(m.full_name || "").toLowerCase().includes(q)
    );
  }, [members, search]);

  // ── Add User ──────────────────────────────────────────────
  function openAdd() {
    setAddForm(EMPTY_ADD);
    setShowPassword(false);
    setAddOpen(true);
  }

  function handleAddChange(e) {
    const { name, value } = e.target;
    setAddForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleAddSubmit(e) {
    e.preventDefault();
    const { full_name, email, password, role } = addForm;

    if (!full_name.trim()) return showToast("Nama lengkap wajib diisi.", "error");
    if (!email.trim()) return showToast("Email wajib diisi.", "error");
    if (password.length < 6) return showToast("Password minimal 6 karakter.", "error");

    setAdding(true);
    try {
      const token = session?.access_token;
      const res = await fetch(`${FUNCTIONS_URL}/create-worker`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ||
                  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ""
        },
        body: JSON.stringify({ full_name: full_name.trim(), email: email.trim(), password, role })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal membuat akun.");
      }

      showToast(`Akun ${full_name.trim()} berhasil dibuat.`);
      setAddOpen(false);
      await loadMembers({ silent: true });
    } catch (err) {
      showToast(err.message || "Gagal membuat akun.", "error");
    } finally {
      setAdding(false);
    }
  }

  // ── Edit ──────────────────────────────────────────────────
  function openEdit(member) {
    setEditingMember(member);
    setEditName(member.full_name || "");
    setEditRole(member.role || "pekerja");
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!editingMember) return;

    const name = editName.trim();
    if (!name) return showToast("Nama anggota wajib diisi.", "error");

    const isSelf = editingMember.user_id === currentMember.user_id;
    if (isSelf && editRole !== editingMember.role)
      return showToast("Anda tidak dapat mengubah peran akun sendiri.", "error");
    if (editingMember.role === "super_admin" && editRole !== "super_admin" && summary.admin <= 1)
      return showToast("Minimal harus ada satu Super Admin di farm.", "error");

    setSaving(true);
    try {
      const { error } = await supabase
        .from("farm_members")
        .update({ full_name: name, role: editRole })
        .eq("id", editingMember.id);
      if (error) throw error;

      showToast("Data anggota berhasil diperbarui.");
      setEditingMember(null);
      await loadMembers({ silent: true });
      if (isSelf) await refresh();
    } catch (err) {
      showToast(err.message || "Gagal memperbarui anggota.", "error");
    } finally {
      setSaving(false);
    }
  }

  // ── Delete ────────────────────────────────────────────────
  async function handleDelete() {
    if (!deletingMember) return;
    if (deletingMember.user_id === currentMember.user_id)
      return showToast("Anda tidak dapat menghapus akun sendiri.", "error");
    if (deletingMember.role === "super_admin" && summary.admin <= 1)
      return showToast("Minimal harus ada satu Super Admin di farm.", "error");

    setDeleting(true);
    try {
      const { error } = await supabase
        .from("farm_members")
        .delete()
        .eq("id", deletingMember.id);
      if (error) throw error;

      showToast("Anggota berhasil dihapus dari farm.");
      setDeletingMember(null);
      await loadMembers({ silent: true });
    } catch (err) {
      showToast(err.message || "Gagal menghapus anggota.", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function copyUserId(userId) {
    try {
      await navigator.clipboard.writeText(userId);
      showToast("User ID disalin.");
    } catch {
      showToast("Gagal menyalin User ID.", "error");
    }
  }

  // ── Render ────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Manajemen Tim</h1>
          <p className="text-sm text-slate-500">
            Kelola anggota dan hak akses akun tim di {farm.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadMembers({ silent: true })}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60 text-sm font-medium px-3.5 py-2 rounded-lg transition"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Anggota</span>
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <SummaryCard
          label="Total Anggota"
          value={summary.total.toLocaleString("id-ID")}
          sub="Terdaftar di farm ini"
          icon={Users}
          tone="slate"
        />
        <SummaryCard
          label="Super Admin"
          value={summary.admin.toLocaleString("id-ID")}
          sub="Akses penuh"
          icon={ShieldCheck}
          tone="amber"
        />
        <SummaryCard
          label="Pekerja"
          value={summary.worker.toLocaleString("id-ID")}
          sub="Akses input harian"
          icon={UserRound}
          tone="blue"
        />
      </div>

      {/* Tabel anggota */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Anggota Farm</h2>
            <p className="text-xs text-slate-500">{members.length} anggota terdaftar.</p>
          </div>
          <div className="w-full sm:w-64">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-3 px-4">Nama</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={3} className="py-12 px-4 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-primary-600 mx-auto" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-12 px-4 text-center text-sm text-slate-500">
                    {members.length === 0
                      ? "Belum ada anggota terdaftar di farm ini."
                      : "Tidak ada anggota yang cocok dengan pencarian."}
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const isSelf = m.user_id === currentMember.user_id;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold shrink-0">
                            {initials(m.full_name)}
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">
                              {m.full_name || "-"}
                            </span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 shrink-0">
                                Anda
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <RoleBadge role={m.role} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => copyUserId(m.user_id)}
                            title="Salin User ID"
                            className="p-2.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            title="Sunting anggota"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMember(m)}
                            disabled={isSelf}
                            title={isSelf ? "Tidak dapat menghapus akun sendiri" : "Hapus anggota"}
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:cursor-not-allowed transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modal: Tambah Anggota ── */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-modal-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 id="add-modal-title" className="text-base font-bold text-slate-900">
                Tambah Anggota Baru
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                disabled={adding}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {/* Info */}
              <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl px-3.5 py-3 text-xs flex items-start gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-blue-600" />
                <span>
                  Akun baru langsung aktif dan dapat digunakan untuk login ke aplikasi.
                </span>
              </div>

              {/* Nama */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="full_name"
                  required
                  autoFocus
                  value={addForm.full_name}
                  onChange={handleAddChange}
                  placeholder="cth. Budi Santoso"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  value={addForm.email}
                  onChange={handleAddChange}
                  placeholder="budi@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    required
                    minLength={6}
                    value={addForm.password}
                    onChange={handleAddChange}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Role */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Peran</label>
                <select
                  name="role"
                  value={addForm.role}
                  onChange={handleAddChange}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="pekerja">Pekerja — input harian</option>
                  <option value="super_admin">Super Admin — akses penuh</option>
                </select>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  disabled={adding}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold disabled:opacity-60 transition"
                >
                  {adding && <Loader2 className="w-4 h-4 animate-spin" />}
                  {adding ? "Membuat..." : "Buat Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Sunting Anggota ── */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Sunting Anggota</h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Peran</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  disabled={editingMember.user_id === currentMember.user_id}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="super_admin">Super Admin — akses penuh</option>
                  <option value="pekerja">Pekerja — input harian</option>
                </select>
                {editingMember.user_id === currentMember.user_id && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Anda tidak dapat mengubah peran akun sendiri.
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold disabled:opacity-60 transition"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Confirm Delete ── */}
      <ConfirmDialog
        open={Boolean(deletingMember)}
        title="Hapus Anggota?"
        description={
          deletingMember
            ? `${deletingMember.full_name || "Anggota"} akan dihapus dari farm ini dan tidak dapat mengakses data farm.`
            : ""
        }
        loading={deleting}
        onCancel={() => setDeletingMember(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
