import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ClipboardList,
  Info,
  Loader2,
  RefreshCw,
  Wallet,
  Wheat
} from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import { buildDateRange } from "../lib/domain/metrics";
import { formatDate, formatRp, todayIso } from "../lib/utils/format";
import { kgToSak, summarizeFeed } from "../lib/domain/feed";
import { isPermissionError } from "../lib/utils/errors";
import { fetchRecapLogs } from "../lib/export/exportData";
import Pagination from "../components/ui/Pagination";
import SummaryCard from "../components/ui/SummaryCard";

const PAGE_SIZE = 10;

export default function FeedRecapPage() {
  const { farm, kandangs, showToast } = useFarmData();
  const [filterKandang, setFilterKandang] = useState("ALL");
  const [from, setFrom] = useState(() => buildDateRange(30)[0]);
  const [to, setTo] = useState(() => todayIso());
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [page, setPage] = useState(1);
  const requestIdRef = useRef(0);

  const farmId = farm?.id;

  const loadRecap = useCallback(
    async ({ silent = false } = {}) => {
      if (!farmId) return;
      const requestId = ++requestIdRef.current;

      if (from && to && from > to) {
        setLogs([]);
        setLoadError("Tanggal akhir harus sama atau setelah tanggal awal.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (silent) setRefreshing(true);
      else setLoading(true);
      setLoadError("");

      try {
        const rows = await fetchRecapLogs({
          farmId,
          from,
          to,
          kandangId: filterKandang
        });
        if (requestId !== requestIdRef.current) return;
        setLogs(rows);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        const message = isPermissionError(err)
          ? "Anda tidak memiliki izin membaca rekap pakan farm."
          : err.message || "Gagal memuat rekap pakan.";
        setLoadError(message);
        if (silent) showToast(message, "error");
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [farmId, from, to, filterKandang, showToast]
  );

  useEffect(() => {
    loadRecap();
  }, [loadRecap]);

  useEffect(() => {
    setPage(1);
  }, [filterKandang, from, to]);

  const kandangMap = useMemo(() => {
    const map = {};
    kandangs.forEach((k) => {
      map[k.id] = k;
    });
    return map;
  }, [kandangs]);

  const feedPrice = Number(farm?.default_feed_price_per_kg || 0);

  const summary = useMemo(() => summarizeFeed(logs), [logs]);

  const breakdown = useMemo(() => {
    const map = new Map();
    logs.forEach((log) => {
      const current = map.get(log.kandang_id) || {
        id: log.kandang_id,
        name: kandangMap[log.kandang_id]?.name || "Kandang tidak aktif",
        totalKg: 0,
        reportCount: 0
      };
      current.totalKg += Number(log.feed_used_kg || 0);
      current.reportCount += 1;
      map.set(log.kandang_id, current);
    });

    return [...map.values()].sort((a, b) => b.totalKg - a.totalKg);
  }, [logs, kandangMap]);

  const maxKandangKg = breakdown.reduce((max, item) => Math.max(max, item.totalKg), 0);
  const totalCost = summary.totalKg * feedPrice;

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = logs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function resetFilters() {
    setFilterKandang("ALL");
    setFrom(buildDateRange(30)[0]);
    setTo(todayIso());
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Rekap Total Pakan</h1>
          <p className="text-sm text-slate-500">
            Total pakan keluar dari seluruh laporan harian farm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadRecap({ silent: true })}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60 text-sm font-medium px-3.5 py-2 rounded-lg transition"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
        <span>
          Rekap ini hanya untuk dibaca dan dihitung dari seluruh laporan harian farm, bukan hanya
          laporan Anda. Gunakan menu Riwayat untuk melihat laporan milik sendiri.
        </span>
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

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
          <p className="text-sm">Memuat rekap pakan...</p>
        </div>
      ) : loadError ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Rekap pakan gagal dimuat</p>
              <p className="text-xs sm:text-sm mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadRecap()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-rose-200 text-rose-700 text-sm font-semibold hover:bg-rose-100/40 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <SummaryCard
              label="Total Pakan"
              value={`${summary.totalKg.toFixed(1)} kg`}
              sub={`≈ ${summary.totalSak.toFixed(1)} sak`}
              icon={Wheat}
              tone="blue"
            />
            <SummaryCard
              label="Rata-rata per Hari"
              value={`${summary.averagePerDayKg.toFixed(1)} kg`}
              sub={`Dari ${summary.activeDays.toLocaleString("id-ID")} hari tercatat`}
              icon={CalendarDays}
              tone="amber"
            />
            <SummaryCard
              label="Jumlah Laporan"
              value={summary.reportCount.toLocaleString("id-ID")}
              sub={`${breakdown.length.toLocaleString("id-ID")} kandang terlibat`}
              icon={ClipboardList}
              tone="slate"
            />
            <SummaryCard
              label="Estimasi Biaya Pakan"
              value={formatRp(totalCost)}
              sub={
                feedPrice > 0
                  ? `Harga ${formatRp(feedPrice)}/kg`
                  : "Harga pakan default belum diatur"
              }
              icon={Wallet}
              tone="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">Pakan per Kandang</h2>
                <p className="text-xs text-slate-500">Kontribusi tiap kandang pada rentang terpilih.</p>
              </div>
              {breakdown.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-slate-500">
                  Belum ada data pakan pada filter ini.
                </div>
              ) : (
                <div className="p-4 sm:p-5 space-y-4">
                  {breakdown.map((item) => {
                    const width = maxKandangKg > 0 ? (item.totalKg / maxKandangKg) * 100 : 0;
                    const share =
                      summary.totalKg > 0 ? (item.totalKg / summary.totalKg) * 100 : 0;
                    return (
                      <div key={item.id}>
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-semibold text-slate-800 truncate">{item.name}</span>
                          <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                            {item.totalKg.toFixed(1)} kg
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            {item.reportCount.toLocaleString("id-ID")} laporan •{" "}
                            {kgToSak(item.totalKg).toFixed(1)} sak
                          </span>
                          <span className="tabular-nums">{share.toFixed(1)}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">Rincian Pakan Harian</h2>
                <p className="text-xs text-slate-500">
                  {logs.length.toLocaleString("id-ID")} laporan pada rentang tanggal terpilih.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Kandang</th>
                      <th className="py-3 px-4 text-right">Pakan</th>
                      <th className="py-3 px-4 text-right">Setara Sak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 px-4 text-center text-sm text-slate-500">
                          Belum ada laporan pakan pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      rows.map((log) => {
                        const kg = Number(log.feed_used_kg || 0);
                        return (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                              {formatDate(log.log_date)}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                              {kandangMap[log.kandang_id]?.name || "Kandang tidak aktif"}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                              {kg.toFixed(1)} kg
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                              {kgToSak(kg).toFixed(1)} sak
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
                totalItems={logs.length}
                pageSize={PAGE_SIZE}
                label="laporan"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
