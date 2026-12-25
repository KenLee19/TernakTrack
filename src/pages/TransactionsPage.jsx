import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Wallet,
  X
} from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { buildDateRange } from "../lib/domain/metrics";
import { formatDate, formatRp, todayIso } from "../lib/utils/format";
import { supabase } from "../lib/api/supabase";
import Pagination from "../components/ui/Pagination";
import SummaryCard from "../components/ui/SummaryCard";
import TransactionForm from "../components/forms/TransactionForm";
import ConfirmDialog from "../components/modals/ConfirmDialog";

const PAGE_SIZE = 10;

export default function TransactionsPage() {
  const { farm, session, kandangs, transactions, refresh, refreshing, showToast } = useFarmData();
  const [filterType, setFilterType] = useState("ALL");
  const [filterKandang, setFilterKandang] = useState("ALL");
  const [from, setFrom] = useState(() => buildDateRange(30)[0]);
  const [to, setTo] = useState(() => todayIso());
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [editingTrx, setEditingTrx] = useState(null);
  const [deletingTrx, setDeletingTrx] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const kandangMap = useMemo(() => {
    const map = {};
    kandangs.forEach((k) => {
      map[k.id] = k;
    });
    return map;
  }, [kandangs]);

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => {
        if (filterType !== "ALL" && t.type !== filterType) return false;
        if (filterKandang !== "ALL" && t.kandang_id !== filterKandang) return false;
        if (from && t.trx_date < from) return false;
        if (to && t.trx_date > to) return false;
        return true;
      })
      .sort((a, b) => b.trx_date.localeCompare(a.trx_date));
  }, [transactions, filterType, filterKandang, from, to]);

  useEffect(() => {
    setPage(1);
  }, [filterType, filterKandang, from, to]);

  const summary = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let masukCount = 0;
    let keluarCount = 0;

    filtered.forEach((t) => {
      const amount = Number(t.amount_rp || 0);
      if (t.type === "PEMASUKAN") {
        masuk += amount;
        masukCount += 1;
      } else if (t.type === "PENGELUARAN") {
        keluar += amount;
        keluarCount += 1;
      }
    });

    return { masuk, keluar, masukCount, keluarCount, selisih: masuk - keluar };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function resetFilters() {
    setFilterType("ALL");
    setFilterKandang("ALL");
    setFrom(buildDateRange(30)[0]);
    setTo(todayIso());
  }

  function closeForm() {
    setShowCreate(false);
    setEditingTrx(null);
  }

  async function handleDelete() {
    if (!deletingTrx) return;
    setDeleteLoading(true);
    try {
      const { error } = await supabase
        .from("financial_transactions")
        .delete()
        .eq("id", deletingTrx.id);
      if (error) throw error;
      showToast("Transaksi berhasil dihapus.");
      setDeletingTrx(null);
      await refresh();
    } catch (err) {
      showToast(err.message || "Gagal menghapus transaksi.", "error");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Riwayat Keuangan</h1>
          <p className="text-sm text-slate-500">
            Arus kas pemasukan dan pengeluaran farm per transaksi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60 text-sm font-medium px-3.5 py-2 rounded-lg transition"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Transaksi</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          label="Jumlah Transaksi"
          value={filtered.length.toLocaleString("id-ID")}
          sub={`${summary.masukCount} masuk • ${summary.keluarCount} keluar`}
          icon={Receipt}
          tone="slate"
        />
        <SummaryCard
          label="Total Pemasukan"
          value={formatRp(summary.masuk)}
          icon={ArrowDownLeft}
          tone="emerald"
          valueClassName="text-emerald-700"
        />
        <SummaryCard
          label="Total Pengeluaran"
          value={formatRp(summary.keluar)}
          icon={ArrowUpRight}
          tone="rose"
          valueClassName="text-rose-600"
        />
        <SummaryCard
          label="Selisih Kas"
          value={formatRp(summary.selisih)}
          icon={Wallet}
          tone="violet"
          valueClassName={summary.selisih >= 0 ? "text-emerald-700" : "text-rose-600"}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Jenis</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="PEMASUKAN">Pemasukan</option>
              <option value="PENGELUARAN">Pengeluaran</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kandang</label>
            <select
              value={filterKandang}
              onChange={(e) => setFilterKandang(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="ALL">Semua Kandang</option>
              {kandangs.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Dari Tanggal</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Sampai Tanggal</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition"
            >
              Reset Filter
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Daftar Transaksi</h2>
          <p className="text-xs text-slate-500">
            {filtered.length} transaksi pada rentang tanggal terpilih.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Kandang</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                    Tidak ada transaksi pada rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                rows.map((t) => {
                  const isIncome = t.type === "PEMASUKAN";
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                        {formatDate(t.trx_date)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isIncome
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {isIncome ? "Pemasukan" : "Pengeluaran"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{t.category || "-"}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {t.kandang_id ? kandangMap[t.kandang_id]?.name || "-" : "Umum"}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                          isIncome ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {formatRp(Math.abs(Number(t.amount_rp || 0)))}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {t.description ? (
                          <span
                            className="block max-w-[240px] truncate"
                            title={t.description}
                          >
                            {t.description}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTrx(t)}
                            title="Sunting transaksi"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTrx(t)}
                            title="Hapus transaksi"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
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
          onChange={setPage}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          label="transaksi"
        />
      </div>

      {(showCreate || editingTrx) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingTrx ? "Sunting Transaksi" : "Tambah Transaksi"}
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
              <TransactionForm
                key={editingTrx?.id || "create"}
                farm={farm}
                kandangs={kandangs}
                userId={session?.user?.id}
                mode={editingTrx ? "edit" : "create"}
                initialTrx={editingTrx}
                onSaved={async () => {
                  closeForm();
                  await refresh();
                }}
                onCancel={closeForm}
                showToast={showToast}
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTrx)}
        title="Hapus Transaksi?"
        description={
          deletingTrx
            ? `${deletingTrx.category || "Transaksi"} • ${formatRp(
                deletingTrx.amount_rp
              )}. Data yang dihapus tidak dapat dikembalikan.`
            : ""
        }
        loading={deleteLoading}
        onCancel={() => setDeletingTrx(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
