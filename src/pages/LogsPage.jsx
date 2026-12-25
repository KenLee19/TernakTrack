import React, { useEffect, useMemo, useState } from "react";
import { Activity, Egg, Gauge, Pencil, Plus, RefreshCw, Trash2, Wheat, X } from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { buildDateRange, computeFcr, computeHdp } from "../lib/domain/metrics";
import { formatDate, formatRp, todayIso } from "../lib/utils/format";
import { computeFarmGradePrices, computeLogEggs } from "../lib/domain/eggs";
import { supabase } from "../lib/api/supabase";
import Pagination from "../components/ui/Pagination";
import SummaryCard from "../components/ui/SummaryCard";
import DailyLogForm from "../components/forms/DailyLogForm";
import ConfirmDialog from "../components/modals/ConfirmDialog";

const PAGE_SIZE = 10;

export default function LogsPage() {
  const { farm, session, kandangs, logs, refresh, refreshing, showToast } = useFarmData();
  const [filterKandang, setFilterKandang] = useState("ALL");
  const [from, setFrom] = useState(() => buildDateRange(30)[0]);
  const [to, setTo] = useState(() => todayIso());
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [editingLog, setEditingLog] = useState(null);
  const [deletingLog, setDeletingLog] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const kandangMap = useMemo(() => {
    const map = {};
    kandangs.forEach((k) => {
      map[k.id] = k;
    });
    return map;
  }, [kandangs]);

  const filtered = useMemo(() => {
    return logs
      .filter((l) => {
        if (filterKandang !== "ALL" && l.kandang_id !== filterKandang) return false;
        if (from && l.log_date < from) return false;
        if (to && l.log_date > to) return false;
        return true;
      })
      .sort((a, b) => b.log_date.localeCompare(a.log_date));
  }, [logs, filterKandang, from, to]);

  useEffect(() => {
    setPage(1);
  }, [filterKandang, from, to]);

  const eggPrices = useMemo(() => computeFarmGradePrices(farm), [farm]);

  const summary = useMemo(() => {
    let butir = 0;
    let gradeA = 0;
    let gradeB = 0;
    let gradeC = 0;
    let nilaiTelur = 0;
    let kg = 0;
    let pakan = 0;
    let ops = 0;
    let mortalitas = 0;
    let hdpSum = 0;
    let hdpCount = 0;
    let fcrSum = 0;
    let fcrCount = 0;

    filtered.forEach((l) => {
      const egg = computeLogEggs(l, eggPrices);
      butir += egg.totalPcs;
      gradeA += egg.counts.A;
      gradeB += egg.counts.B;
      gradeC += egg.counts.C;
      nilaiTelur += egg.totalValue;
      kg += Number(l.eggs_weight_kg || 0);
      pakan += Number(l.feed_used_kg || 0);
      ops += Number(l.extra_cost_rp || 0);
      mortalitas += Number(l.mortality_count || 0) + Number(l.culled_count || 0);

      const pop = Number(kandangMap[l.kandang_id]?.current_population || 0);
      if (pop > 0) {
        hdpSum += computeHdp(egg.goodPcs, pop);
        hdpCount += 1;
      }
      if (Number(l.eggs_weight_kg || 0) > 0) {
        fcrSum += computeFcr(l.feed_used_kg, l.eggs_weight_kg);
        fcrCount += 1;
      }
    });

    return {
      butir,
      gradeA,
      gradeB,
      gradeC,
      nilaiTelur,
      kg,
      pakan,
      ops,
      mortalitas,
      avgHdp: hdpCount > 0 ? hdpSum / hdpCount : 0,
      avgFcr: fcrCount > 0 ? fcrSum / fcrCount : 0
    };
  }, [filtered, kandangMap, eggPrices]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasData = filtered.length > 0;

  function resetFilters() {
    setFilterKandang("ALL");
    setFrom(buildDateRange(30)[0]);
    setTo(todayIso());
  }

  function closeForm() {
    setShowCreate(false);
    setEditingLog(null);
  }

  async function handleDelete() {
    if (!deletingLog) return;
    setDeleteLoading(true);
    try {
      const { error } = await supabase.from("daily_logs").delete().eq("id", deletingLog.id);
      if (error) throw error;
      showToast("Laporan berhasil dihapus.");
      setDeletingLog(null);
      await refresh();
    } catch (err) {
      showToast(err.message || "Gagal menghapus laporan.", "error");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Riwayat Produksi</h1>
          <p className="text-sm text-slate-500">
            Laporan harian telur, pakan, dan mortalitas seluruh kandang.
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
            <span>Tambah Laporan</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          label="Total Telur"
          value={`${summary.kg.toFixed(1)} kg`}
          sub={`A ${summary.gradeA.toLocaleString("id-ID")} • B ${summary.gradeB.toLocaleString("id-ID")} • C ${summary.gradeC.toLocaleString("id-ID")}`}
          icon={Egg}
          tone="amber"
        />
        <SummaryCard
          label="Total Pakan"
          value={`${summary.pakan.toFixed(1)} kg`}
          sub={`≈ ${(summary.pakan / 50).toFixed(1)} sak`}
          icon={Wheat}
          tone="blue"
        />
        <SummaryCard
          label="Rata-rata HDP"
          value={`${summary.avgHdp.toFixed(1)}%`}
          sub="Target minimal 76%"
          icon={Activity}
          tone="violet"
          valueClassName={hasData && summary.avgHdp < 76 ? "text-rose-600" : "text-slate-900"}
        />
        <SummaryCard
          label="Rata-rata FCR"
          value={summary.avgFcr.toFixed(2)}
          sub="Batas maksimal 2,35"
          icon={Gauge}
          tone="emerald"
          valueClassName={hasData && summary.avgFcr > 2.35 ? "text-rose-600" : "text-slate-900"}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kandang</label>
            <select
              value={filterKandang}
              onChange={(e) => setFilterKandang(e.target.value)}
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
              className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition"
            >
              Reset Filter
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Riwayat Laporan Harian</h2>
          <p className="text-xs text-slate-500">
            {filtered.length} laporan • {summary.mortalitas.toLocaleString("id-ID")} ekor mati/afkir
            • Estimasi nilai telur {formatRp(summary.nilaiTelur)} • Biaya ops{" "}
            {formatRp(summary.ops)} • Grade C termasuk telur retak/afkir
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1380px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Kandang</th>
                <th className="py-3 px-4 text-right">Grade A</th>
                <th className="py-3 px-4 text-right">Grade B</th>
                <th className="py-3 px-4 text-right">Grade C</th>
                <th className="py-3 px-4 text-right">Berat</th>
                <th className="py-3 px-4 text-right">Nilai Telur</th>
                <th className="py-3 px-4 text-right">Pakan</th>
                <th className="py-3 px-4 text-center">HDP</th>
                <th className="py-3 px-4 text-center">FCR</th>
                <th className="py-3 px-4 text-right">Mati/Afkir</th>
                <th className="py-3 px-4 text-right">Biaya Ops</th>
                <th className="py-3 px-4">Catatan</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-12 px-4 text-center text-sm text-slate-500">
                    Tidak ada laporan pada rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                rows.map((l) => {
                  const k = kandangMap[l.kandang_id];
                  const pop = Number(k?.current_population || 0);
                  const eggKg = Number(l.eggs_weight_kg || 0);
                  const egg = computeLogEggs(l, eggPrices);
                  const hdp = pop > 0 ? computeHdp(egg.goodPcs, pop) : null;
                  const fcr = eggKg > 0 ? computeFcr(l.feed_used_kg, eggKg) : null;
                  const mortality =
                    Number(l.mortality_count || 0) + Number(l.culled_count || 0);

                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                        {formatDate(l.log_date)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {k?.name || "-"}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {egg.counts.A.toLocaleString("id-ID")}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {egg.counts.B.toLocaleString("id-ID")}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {egg.counts.C.toLocaleString("id-ID")}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {eggKg.toFixed(1)} kg
                      </td>
                      <td
                        className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap"
                        title={`Harga/kg — A: ${formatRp(egg.prices.A)}, B: ${formatRp(egg.prices.B)}, C: ${formatRp(egg.prices.C)}`}
                      >
                        {formatRp(egg.totalValue)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {Number(l.feed_used_kg || 0).toFixed(1)} kg
                      </td>
                      <td className="py-3 px-4 text-center">
                        {hdp === null ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                              hdp < 76 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {hdp.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {fcr === null ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                              fcr > 2.35 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {fcr.toFixed(2)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <span className={mortality > 0 ? "text-rose-600 font-semibold" : "text-slate-500"}>
                          {mortality.toLocaleString("id-ID")}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                        {Number(l.extra_cost_rp || 0) > 0 ? formatRp(l.extra_cost_rp) : "-"}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {l.notes ? (
                          <span className="block max-w-[180px] truncate" title={l.notes}>
                            {l.notes}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingLog(l)}
                            title="Sunting laporan"
                            className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingLog(l)}
                            title="Hapus laporan"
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
          label="laporan"
        />
      </div>

      {(showCreate || editingLog) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingLog ? "Sunting Laporan Harian" : "Tambah Laporan Harian"}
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
              <DailyLogForm
                key={editingLog?.id || "create"}
                farm={farm}
                kandangs={kandangs}
                userId={session?.user?.id}
                mode={editingLog ? "edit" : "create"}
                initialLog={editingLog}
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
        open={Boolean(deletingLog)}
        title="Hapus Laporan?"
        description={
          deletingLog
            ? `${kandangMap[deletingLog.kandang_id]?.name || "Kandang"} • ${formatDate(
                deletingLog.log_date
              )}. Data yang dihapus tidak dapat dikembalikan.`
            : ""
        }
        loading={deleteLoading}
        onCancel={() => setDeletingLog(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
