import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowRightToLine,
  CheckCircle2,
  CircleSlash,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X
} from "lucide-react";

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
import { useFarmData } from "../context/FarmDataContext";
import { supabase } from "../lib/api/supabase";
import {
  AYAM_STATUS_KEYS,
  AYAM_STATUS_META,
  ayamErrorMessage,
  formatAgeWeeks,
  getKandangCapacity
} from "../lib/domain/ayam";
import { formatDate, todayIso } from "../lib/utils/format";
import SummaryCard from "../components/ui/SummaryCard";
import Pagination from "../components/ui/Pagination";
import ConfirmDialog from "../components/modals/ConfirmDialog";
import AyamForm from "../components/forms/AyamForm";

const PAGE_SIZE = 25;
const EMPTY_SUMMARY = { aktif: 0, mati: 0, afkir: 0, dijual: 0 };

const SUMMARY_CARDS = [
  { status: "aktif", label: "Ayam Aktif", sub: "Sedang dipelihara", icon: ChickenIcon, tone: "emerald" },
  { status: "mati", label: "Ayam Mati", sub: "Tercatat mati", icon: CircleSlash, tone: "rose" },
  { status: "afkir", label: "Ayam Afkir", sub: "Tidak produktif", icon: ArrowRightLeft, tone: "amber" },
  { status: "dijual", label: "Ayam Dijual", sub: "Sudah dijual", icon: ArrowRightToLine, tone: "blue" }
];

function SelectAllCheckbox({ checked, indeterminate, onChange, disabled }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate);
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      aria-label="Pilih semua ayam di halaman ini"
      className="w-4 h-4 rounded border-slate-300 accent-primary-600 disabled:opacity-40"
    />
  );
}

function deleteDialogDescription(ids, rows) {
  if (!ids?.length) return "";
  if (ids.length > 1) {
    return `${ids.length.toLocaleString("id-ID")} ayam terpilih akan dihapus permanen. Populasi kandang akan dihitung ulang otomatis. Tindakan ini tidak dapat dibatalkan.`;
  }
  const row = rows.find((r) => r.id === ids[0]);
  const label = row
    ? `${row.kode}${row.kandang?.name ? ` (${row.kandang.name})` : ""}`
    : "Ayam terpilih";
  return `${label} akan dihapus permanen. Populasi kandang akan dihitung ulang otomatis. Tindakan ini tidak dapat dibatalkan.`;
}

export default function AyamPage() {
  const { farm, kandangs, refresh, refreshing, showToast } = useFarmData();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedKandang = searchParams.get("kandang") || "ALL";
  const effectiveKandang = useMemo(() => {
    if (requestedKandang === "ALL") return "ALL";
    return kandangs.some((k) => k.id === requestedKandang) ? requestedKandang : "ALL";
  }, [requestedKandang, kandangs]);

  const [filterStatus, setFilterStatus] = useState("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState([]);

  const [showCreate, setShowCreate] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [editingAyam, setEditingAyam] = useState(null);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveKandangId, setMoveKandangId] = useState("");
  const [moveSaving, setMoveSaving] = useState(false);

  const [deletingIds, setDeletingIds] = useState(null);
  const [marking, setMarking] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [debouncedSearch]);

  useEffect(() => {
    if (!farm?.id) return;
    let cancelled = false;

    async function loadList() {
      setLoadingList(true);
      setListError("");
      let adjustingPage = false;

      try {
        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from("ayam")
          .select("*, kandang:kandangs(id, name, is_active, max_population, total_population)", {
            count: "exact"
          })
          .eq("farm_id", farm.id);

        if (effectiveKandang !== "ALL") query = query.eq("kandang_id", effectiveKandang);
        if (filterStatus !== "ALL") query = query.eq("status", filterStatus);
        if (debouncedSearch) query = query.ilike("kode", `%${debouncedSearch}%`);

        const { data, error, count } = await query
          .order("kode", { ascending: true })
          .range(from, to);

        if (cancelled) return;

        if (error) {
          setRows([]);
          setTotal(0);
          setListError(ayamErrorMessage(error));
          return;
        }

        const totalCount = count ?? 0;
        const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
        if (page > totalPages) {
          adjustingPage = true;
          setPage(totalPages);
          return;
        }

        setRows(data || []);
        setTotal(totalCount);
      } catch (err) {
        if (!cancelled) {
          setRows([]);
          setTotal(0);
          setListError(ayamErrorMessage(err));
        }
      } finally {
        if (!cancelled && !adjustingPage) setLoadingList(false);
      }
    }

    loadList();
    return () => {
      cancelled = true;
    };
  }, [farm?.id, effectiveKandang, filterStatus, debouncedSearch, page, reloadKey]);

  useEffect(() => {
    if (!farm?.id) return;
    let cancelled = false;

    async function loadSummary() {
      setSummaryLoading(true);
      try {
        const results = await Promise.all(
          AYAM_STATUS_KEYS.map(async (status) => {
            let query = supabase
              .from("ayam")
              .select("id", { count: "exact", head: true })
              .eq("farm_id", farm.id)
              .eq("status", status);
            if (effectiveKandang !== "ALL") query = query.eq("kandang_id", effectiveKandang);
            const { count, error } = await query;
            return { status, count: error ? 0 : count || 0 };
          })
        );

        if (cancelled) return;
        const next = { ...EMPTY_SUMMARY };
        results.forEach((r) => {
          next[r.status] = r.count;
        });
        setSummary(next);
      } catch {
        if (!cancelled) setSummary({ ...EMPTY_SUMMARY });
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    }

    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [farm?.id, effectiveKandang, reloadKey]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = rows.length > 0 && rows.every((r) => selectedSet.has(r.id));
  const someSelected = rows.some((r) => selectedSet.has(r.id)) && !allSelected;
  const hasFilters =
    effectiveKandang !== "ALL" || filterStatus !== "ALL" || Boolean(debouncedSearch);
  const canAdd = kandangs.length > 0;

  const moveTarget = kandangs.find((k) => k.id === moveKandangId) || null;
  const moveCapacity = getKandangCapacity(moveTarget);
  const moveIncoming = useMemo(
    () =>
      selectedIds.filter((id) => {
        const row = rows.find((r) => r.id === id);
        return row && row.kandang_id !== moveKandangId;
      }).length,
    [selectedIds, rows, moveKandangId]
  );
  const moveExceeds = moveCapacity.hasLimit && moveIncoming > moveCapacity.remaining;

  async function afterMutation() {
    setSelectedIds([]);
    setReloadKey((k) => k + 1);
    await refresh();
  }

  async function handleRefresh() {
    setSelectedIds([]);
    setReloadKey((k) => k + 1);
    await refresh();
  }

  function handleKandangChange(value) {
    if (value === "ALL") setSearchParams({}, { replace: true });
    else setSearchParams({ kandang: value }, { replace: true });
    setPage(1);
    setSelectedIds([]);
  }

  function handleStatusChange(value) {
    setFilterStatus(value);
    setPage(1);
    setSelectedIds([]);
  }

  function handleSearchChange(value) {
    setSearchInput(value);
    setPage(1);
    setSelectedIds([]);
  }

  function resetFilters() {
    setSearchParams({}, { replace: true });
    setFilterStatus("ALL");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
    setSelectedIds([]);
  }

  function toggleRow(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !rows.some((r) => r.id === id)));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        rows.forEach((r) => next.add(r.id));
        return [...next];
      });
    }
  }

  function closeForm() {
    setShowCreate(false);
    setShowBulk(false);
    setEditingAyam(null);
  }

  async function applyStatus(ids, nextStatus) {
    const targets = ids.filter((id) =>
      rows.some((r) => r.id === id && r.status !== nextStatus)
    );

    if (targets.length === 0) {
      const label = AYAM_STATUS_META[nextStatus]?.label?.toLowerCase() || nextStatus;
      showToast(`Semua ayam terpilih sudah berstatus ${label}.`);
      return;
    }

    const payload =
      nextStatus === "aktif"
        ? { status: nextStatus, tanggal_keluar: null, daily_log_id: null }
        : { status: nextStatus, tanggal_keluar: todayIso(), daily_log_id: null };

    const { error } = await supabase
      .from("ayam")
      .update(payload)
      .in("id", targets)
      .eq("farm_id", farm.id);
    if (error) throw error;

    const countLabel = targets.length.toLocaleString("id-ID");
    const label = AYAM_STATUS_META[nextStatus]?.label?.toLowerCase() || nextStatus;
    showToast(
      nextStatus === "aktif"
        ? `${countLabel} ayam diaktifkan kembali.`
        : `${countLabel} ayam ditandai ${label}.`
    );
    await afterMutation();
  }

  async function handleConfirmMark() {
    if (!marking) return;
    setActionLoading(true);
    try {
      await applyStatus(marking.ids, marking.status);
      setMarking(null);
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleActivateSelected() {
    if (selectedIds.length === 0 || actionLoading) return;
    setActionLoading(true);
    try {
      await applyStatus(selectedIds, "aktif");
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingIds?.length) return;
    setActionLoading(true);
    try {
      const count = deletingIds.length;
      const { error } = await supabase
        .from("ayam")
        .delete()
        .in("id", deletingIds)
        .eq("farm_id", farm.id);
      if (error) throw error;

      showToast(
        count === 1 ? "Ayam berhasil dihapus." : `${count.toLocaleString("id-ID")} ayam berhasil dihapus.`
      );
      setDeletingIds(null);
      await afterMutation();
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setActionLoading(false);
    }
  }

  function openMoveModal() {
    const sourceKandangIds = new Set(
      selectedIds.map((id) => rows.find((r) => r.id === id)?.kandang_id).filter(Boolean)
    );
    const preferred = kandangs.find((k) => !sourceKandangIds.has(k.id)) || kandangs[0];
    setMoveKandangId(preferred?.id || "");
    setMoveOpen(true);
  }

  async function handleMove() {
    if (!moveKandangId) {
      showToast("Pilih kandang tujuan.", "error");
      return;
    }

    setMoveSaving(true);
    try {
      const targets = selectedIds.filter((id) =>
        rows.some((r) => r.id === id && r.kandang_id !== moveKandangId)
      );
      if (targets.length === 0) {
        showToast("Semua ayam terpilih sudah berada di kandang tujuan.");
        setMoveOpen(false);
        return;
      }

      const target = kandangs.find((k) => k.id === moveKandangId) || null;
      const targetCapacity = getKandangCapacity(target);
      if (targetCapacity.hasLimit && targets.length > targetCapacity.remaining) {
        if (targetCapacity.remaining <= 0) {
          showToast(
            `Kandang tujuan "${target.name}" sudah penuh (${targetCapacity.used.toLocaleString("id-ID")}/${targetCapacity.max.toLocaleString("id-ID")} ayam tercatat).`,
            "error"
          );
        } else {
          showToast(
            `Kapasitas kandang tujuan "${target.name}" tidak cukup. Sisa ${targetCapacity.remaining.toLocaleString("id-ID")} ekor, ${targets.length.toLocaleString("id-ID")} ayam akan dipindahkan.`,
            "error"
          );
        }
        return;
      }

      const { error } = await supabase
        .from("ayam")
        .update({ kandang_id: moveKandangId })
        .in("id", targets)
        .eq("farm_id", farm.id);
      if (error) throw error;

      showToast(
        `${targets.length.toLocaleString("id-ID")} ayam berhasil dipindahkan ke ${target?.name || "kandang tujuan"}.`
      );
      setMoveOpen(false);
      await afterMutation();
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setMoveSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Kelola Ayam</h1>
          <p className="text-sm text-slate-500">
            Data ayam per ekor untuk setiap kandang di {farm.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loadingList || refreshing}
            className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60 text-sm font-medium px-3.5 py-2 rounded-lg transition"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingList || refreshing ? "animate-spin" : ""}`}
            />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulk(true)}
            disabled={!canAdd}
            title={canAdd ? undefined : "Tambahkan kandang aktif terlebih dahulu."}
            className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Massal</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            disabled={!canAdd}
            title={canAdd ? undefined : "Tambahkan kandang aktif terlebih dahulu."}
            className="inline-flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Ayam</span>
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900">
        <ChickenIcon className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
        <p>
          <span className="font-semibold">Sinkronisasi otomatis:</span> status mati dan afkir ayam
          aktif diperbarui dari laporan harian pekerja berdasarkan urutan kode ayam. Koreksi atau
          hapus laporan akan mengembalikan ayam yang tertaut menjadi aktif.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {SUMMARY_CARDS.map((card) => {
          const Icon = card.icon;
          const count = Number(summary[card.status] || 0);
          const valueClassName =
            card.status === "mati" && count > 0
              ? "text-rose-600"
              : card.status === "afkir" && count > 0
                ? "text-amber-700"
                : "text-slate-900";

          return (
            <SummaryCard
              key={card.status}
              label={card.label}
              value={summaryLoading ? "..." : count.toLocaleString("id-ID")}
              sub={card.sub}
              icon={Icon}
              tone={card.tone}
              valueClassName={valueClassName}
            />
          );
        })}
      </div>

      {listError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{listError}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="ayam-search"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Cari Kode
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="ayam-search"
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Contoh: AYM-00001"
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="ayam-filter-kandang"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Kandang
            </label>
            <select
              id="ayam-filter-kandang"
              value={effectiveKandang}
              onChange={(e) => handleKandangChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="ALL">Semua Kandang ({kandangs.length})</option>
              {kandangs.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="ayam-filter-status"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Status
            </label>
            <select
              id="ayam-filter-status"
              value={filterStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="ALL">Semua Status</option>
              {AYAM_STATUS_KEYS.map((key) => (
                <option key={key} value={key}>
                  {AYAM_STATUS_META[key].label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition"
            >
              Reset Filter
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Daftar Ayam</h2>
          <p className="text-xs text-slate-500">
            {loadingList && total === 0
              ? "Memuat data ayam..."
              : `${total.toLocaleString("id-ID")} ayam${selectedIds.length > 0 ? ` • ${selectedIds.length.toLocaleString("id-ID")} dipilih` : ""}`}
          </p>
        </div>

        {selectedIds.length > 0 && (
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-amber-50/70 flex flex-col lg:flex-row lg:items-center gap-2 justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {selectedIds.length.toLocaleString("id-ID")} ayam dipilih
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openMoveModal}
                disabled={actionLoading || kandangs.length < 2}
                title={
                  kandangs.length < 2
                    ? "Butuh minimal dua kandang aktif untuk memindahkan ayam."
                    : undefined
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Pindah Kandang</span>
              </button>
              <button
                type="button"
                onClick={() => setMarking({ status: "mati", ids: selectedIds })}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <CircleSlash className="w-3.5 h-3.5" />
                <span>Tandai Mati</span>
              </button>
              <button
                type="button"
                onClick={() => setMarking({ status: "afkir", ids: selectedIds })}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Tandai Afkir</span>
              </button>
              <button
                type="button"
                onClick={handleActivateSelected}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Aktifkan</span>
              </button>
              <button
                type="button"
                onClick={() => setDeletingIds(selectedIds)}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-3 pl-4 pr-2 w-10">
                  <SelectAllCheckbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={toggleAll}
                    disabled={loadingList || rows.length === 0}
                  />
                </th>
                <th className="py-3 px-3">Kode</th>
                <th className="py-3 px-3">Kandang</th>
                <th className="py-3 px-3">Jenis</th>
                <th className="py-3 px-3">Umur</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Catatan</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingList ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <span className="inline-flex items-center gap-2 text-sm text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Memuat data ayam...
                    </span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    {listError ? (
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-700">
                          Data ayam belum dapat dimuat.
                        </p>
                        <p className="text-xs text-slate-500">
                          Periksa pesan kesalahan di atas, lalu tekan Muat Ulang.
                        </p>
                      </div>
                    ) : hasFilters ? (
                      <div className="space-y-3">
                        <p className="text-sm text-slate-500">
                          Tidak ada ayam yang cocok dengan filter.
                        </p>
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                        >
                          Reset Filter
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                          <ChickenIcon className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            Belum Ada Data Ayam
                          </h3>
                          <p className="mt-1 text-sm text-slate-500">
                            {kandangs.length === 0
                              ? "Tambahkan kandang aktif terlebih dahulu sebelum mencatat ayam per ekor."
                              : "Tambahkan ayam pertama untuk mulai mencatat populasi per ekor di kandang."}
                          </p>
                        </div>
                        {kandangs.length === 0 ? (
                          <Link
                            to="/kandang"
                            className="inline-flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl transition"
                          >
                            <span>Kelola Kandang</span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowCreate(true)}
                            className="inline-flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl transition"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Tambah Ayam</span>
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((a) => {
                  const meta = AYAM_STATUS_META[a.status] || AYAM_STATUS_META.aktif;
                  const selected = selectedSet.has(a.id);
                  const kandangName = a.kandang?.name || "Kandang tidak ditemukan";

                  return (
                    <tr key={a.id} className={selected ? "bg-amber-50/60" : "hover:bg-slate-50/70"}>
                      <td className="py-3 pl-4 pr-2 align-top">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleRow(a.id)}
                          aria-label={`Pilih ayam ${a.kode}`}
                          className="w-4 h-4 rounded border-slate-300 accent-primary-600"
                        />
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {a.kode}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="font-medium text-slate-800">{kandangName}</span>
                        {a.kandang && a.kandang.is_active === false && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">
                            Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top text-slate-600">{a.jenis || "-"}</td>
                      <td className="py-3 px-3 align-top whitespace-nowrap text-slate-700">
                        <span
                          title={
                            a.doc_date
                              ? `Tanggal masuk (DOC): ${formatDate(a.doc_date)}`
                              : "Tanggal masuk belum diisi"
                          }
                        >
                          ± {formatAgeWeeks(a.doc_date)}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${meta.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                        {a.status !== "aktif" && a.tanggal_keluar && (
                          <span className="block mt-1 text-[10px] text-slate-400">
                            Keluar {formatDate(a.tanggal_keluar)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top text-slate-500">
                        {a.catatan ? (
                          <span
                            className="block max-w-[180px] truncate"
                            title={a.catatan}
                          >
                            {a.catatan}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingAyam(a)}
                            title="Sunting ayam"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingIds([a.id])}
                            disabled={actionLoading}
                            title="Hapus ayam"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 disabled:cursor-not-allowed transition"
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

        <Pagination
          page={currentPage}
          totalPages={totalPages}
          onChange={(nextPage) => {
            setPage(nextPage);
            setSelectedIds([]);
          }}
          totalItems={total}
          pageSize={PAGE_SIZE}
          label="ayam"
        />
      </div>

      {(showCreate || showBulk || editingAyam) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingAyam
                  ? "Sunting Ayam"
                  : showBulk
                    ? "Tambah Ayam Massal"
                    : "Tambah Ayam Baru"}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <AyamForm
                key={editingAyam?.id || (showBulk ? "bulk" : "single")}
                farm={farm}
                kandangs={kandangs}
                mode={editingAyam ? "edit" : showBulk ? "bulk" : "create"}
                initialAyam={editingAyam}
                defaultKandangId={effectiveKandang !== "ALL" ? effectiveKandang : undefined}
                onSaved={async () => {
                  closeForm();
                  await afterMutation();
                }}
                onCancel={closeForm}
                showToast={showToast}
              />
            </div>
          </div>
        </div>
      )}

      {moveOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Pindah Kandang</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedIds.length.toLocaleString("id-ID")} ayam terpilih akan dipindahkan ke
                  kandang tujuan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !moveSaving && setMoveOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="move-kandang"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Kandang Tujuan
              </label>
              <select
                id="move-kandang"
                value={moveKandangId}
                onChange={(e) => setMoveKandangId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                {kandangs.map((k) => {
                  const capacity = getKandangCapacity(k);
                  const capacityLabel = capacity.hasLimit
                    ? `${capacity.used.toLocaleString("id-ID")}/${capacity.max.toLocaleString("id-ID")} ekor`
                    : `${Number(k.current_population || 0).toLocaleString("id-ID")} ekor aktif`;
                  return (
                    <option key={k.id} value={k.id}>
                      {k.name} ({capacityLabel})
                    </option>
                  );
                })}
              </select>
              {moveTarget && moveIncoming === 0 ? (
                <p className="mt-1.5 text-[11px] text-amber-700">
                  Semua ayam terpilih sudah berada di kandang tujuan.
                </p>
              ) : moveTarget ? (
                <p
                  className={`mt-1.5 text-[11px] ${
                    moveExceeds ? "text-rose-600 font-medium" : "text-slate-500"
                  }`}
                >
                  {moveCapacity.hasLimit
                    ? moveExceeds
                      ? `Kapasitas tidak cukup: sisa ${moveCapacity.remaining.toLocaleString("id-ID")} ekor, ${moveIncoming.toLocaleString("id-ID")} ayam akan dipindahkan.`
                      : `Kapasitas tujuan: ${moveCapacity.used.toLocaleString("id-ID")}/${moveCapacity.max.toLocaleString("id-ID")} ekor • sisa ${moveCapacity.remaining.toLocaleString("id-ID")} ekor.`
                    : "Kapasitas kandang tujuan belum diatur."}
                </p>
              ) : null}
              <p className="mt-1.5 text-[11px] text-slate-500">
                Populasi aktif kandang asal dan tujuan akan dihitung ulang otomatis. Kapasitas
                dihitung dari seluruh ayam tercatat di kandang.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                disabled={moveSaving}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleMove}
                disabled={
                  moveSaving || !moveKandangId || moveIncoming === 0 || moveExceeds
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                {moveSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Pindahkan
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingIds?.length)}
        title={deletingIds?.length > 1 ? "Hapus Ayam Terpilih?" : "Hapus Ayam?"}
        description={deleteDialogDescription(deletingIds, rows)}
        confirmLabel={
          deletingIds?.length > 1
            ? `Hapus ${deletingIds.length.toLocaleString("id-ID")} Ayam`
            : "Hapus"
        }
        loading={actionLoading}
        onCancel={() => {
          if (!actionLoading) setDeletingIds(null);
        }}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={Boolean(marking)}
        title={marking?.status === "mati" ? "Tandai Ayam Mati?" : "Tandai Ayam Afkir?"}
        description={
          marking
            ? `${marking.ids.length.toLocaleString("id-ID")} ayam terpilih akan ditandai ${marking.status === "mati" ? "mati" : "afkir"} dengan tanggal keluar hari ini. Tautan ke laporan harian sebelumnya akan dilepas.`
            : ""
        }
        confirmLabel={marking?.status === "mati" ? "Tandai Mati" : "Tandai Afkir"}
        loading={actionLoading}
        onCancel={() => {
          if (!actionLoading) setMarking(null);
        }}
        onConfirm={handleConfirmMark}
      />
    </div>
  );
}
