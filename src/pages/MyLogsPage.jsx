import React, { useEffect, useMemo, useState } from "react";
import { Activity, ClipboardList, Egg, Info, Lock, Pencil, RefreshCw, Wheat, X } from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { buildDateRange, computeFcr, computeHdp } from "../lib/domain/metrics";
import { formatDate, formatRp, todayIso } from "../lib/utils/format";
import { KG_PER_SAK } from "../lib/domain/feed";
import { computeFarmGradePrices, computeLogEggs } from "../lib/domain/eggs";
import Pagination from "../components/ui/Pagination";
import SummaryCard from "../components/ui/SummaryCard";
import DailyLogForm from "../components/forms/DailyLogForm";

const PAGE_SIZE = 10;

export default function MyLogsPage() {
  const { farm, session, kandangs, logs, refresh, refreshing, showToast } = useFarmData();
  const userId = session.user.id;
  const [filterKandang, setFilterKandang] = useState("ALL");
  const [from, setFrom] = useState(() => buildDateRange(30)[0]);
  const [to, setTo] = useState(() => todayIso());
  const [page, setPage] = useState(1);
  const [editingLog, setEditingLog] = useState(null);

  const kandangMap = useMemo(() => {
    const map = {};
    kandangs.forEach((k) => {
      map[k.id] = k;
    });
    return map;
  }, [kandangs]);

  const myLogs = useMemo(() => logs.filter((l) => l.created_by === userId), [logs, userId]);

  const filtered = useMemo(() => {
    return myLogs
      .filter((l) => {
        if (filterKandang !== "ALL" && l.kandang_id !== filterKandang) return false;
        if (from && l.log_date < from) return false;
        if (to && l.log_date > to) return false;
        return true;
      })
      .sort((a, b) => b.log_date.localeCompare(a.log_date));
  }, [myLogs, filterKandang, from, to]);

  useEffect(() => {
    setPage(1);
  }, [filterKandang, from, to]);

  const eggPrices = useMemo(() => computeFarmGradePrices(farm), [farm]);

  const summary = useMemo(() => {
    let gradeA = 0;
    let gradeB = 0;
    let gradeC = 0;
    let nilaiTelur = 0;
    let kg = 0;
    let pakan = 0;
    let hdpSum = 0;
    let hdpCount = 0;

    filtered.forEach((l) => {
      const egg = computeLogEggs(l, eggPrices);
      gradeA += egg.counts.A;
      gradeB += egg.counts.B;
      gradeC += egg.counts.C;
      nilaiTelur += egg.totalValue;
      kg += Number(l.eggs_weight_kg || 0);
      pakan += Number(l.feed_used_kg || 0);

      const pop = Number(kandangMap[l.kandang_id]?.current_population || 0);
      if (pop > 0) {
        hdpSum += computeHdp(egg.goodPcs, pop);
        hdpCount += 1;
      }
    });

    return {
      gradeA,
      gradeB,
      gradeC,
      nilaiTelur,
      kg,
      pakan,
      avgHdp: hdpCount > 0 ? hdpSum / hdpCount : 0
    };
  }, [filtered, kandangMap, eggPrices]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const today = todayIso();

  function resetFilters() {
    setFilterKandang("ALL");
    setFrom(buildDateRange(30)[0]);
    setTo(todayIso());
  }

  function openEdit(log) {
    if (log.created_by !== userId || log.log_date !== today) {
      showToast("Hanya laporan hari ini milik Anda yang dapat disunting.", "error");
      return;
    }
    setEditingLog(log);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Riwayat Saya</h1>
          <p className="text-sm text-slate-500">
            Laporan harian kandang yang Anda catat sendiri.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60 text-sm font-medium px-3.5 py-2 rounded-lg transition"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
        <span>
          Anda hanya dapat menyunting laporan milik Anda pada tanggal berjalan (hari ini). Laporan
          tanggal sebelumnya terkunci.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          label="Jumlah Laporan"
          value={filtered.length.toLocaleString("id-ID")}
          sub={`Total ${myLogs.length.toLocaleString("id-ID")} laporan tercatat`}
          icon={ClipboardList}
          tone="slate"
        />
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
          sub={`≈ ${(summary.pakan / KG_PER_SAK).toFixed(1)} sak`}
          icon={Wheat}
          tone="blue"
        />
        <SummaryCard
          label="Rata-rata HDP"
          value={`${summary.avgHdp.toFixed(1)}%`}
          sub="Target minimal 76%"
          icon={Activity}
          tone="violet"
          valueClassName={
            filtered.length > 0 && summary.avgHdp < 76 ? "text-rose-600" : "text-slate-900"
          }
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
          <h2 className="text-base font-bold text-slate-900">Laporan Saya</h2>
          <p className="text-xs text-slate-500">
            {filtered.length} laporan pada rentang tanggal terpilih • Estimasi nilai telur{" "}
            {formatRp(summary.nilaiTelur)} • Grade C termasuk telur retak/afkir.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1220px] text-left border-collapse">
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
                <th className="py-3 px-4">Catatan</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 px-4 text-center text-sm text-slate-500">
                    Belum ada laporan milik Anda pada rentang tanggal ini.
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
                        <div className="flex items-center gap-2">
                          <span>{formatDate(l.log_date)}</span>
                          {l.log_date === today && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                              Hari ini
                            </span>
                          )}
                        </div>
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
                      <td className="py-3 px-4 text-slate-500">
                        {l.notes ? (
                          <span className="block max-w-[200px] truncate" title={l.notes}>
                            {l.notes}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center">
                          {l.created_by === userId && l.log_date === today ? (
                            <button
                              type="button"
                              onClick={() => openEdit(l)}
                              title="Sunting laporan hari ini"
                              className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          ) : (
                            <span
                              title="Hanya laporan hari ini yang dapat disunting"
                              className="p-2.5 text-slate-300"
                            >
                              <Lock className="w-4 h-4" />
                            </span>
                          )}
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

      {editingLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Sunting Laporan Hari Ini</h3>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <DailyLogForm
                key={editingLog.id}
                farm={farm}
                kandangs={kandangs}
                userId={userId}
                mode="edit"
                initialLog={editingLog}
                lockDate
                onSaved={async () => {
                  setEditingLog(null);
                  await refresh();
                }}
                onCancel={() => setEditingLog(null)}
                showToast={showToast}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
