import React, { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Egg, Wheat, Wallet, Calculator, AlertTriangle, Warehouse, Settings2 } from "lucide-react";
import Chart from "chart.js/auto";
import { formatRp, formatShortRp, formatDate } from "../../lib/utils/format";
import { computeDashboard, buildChartSeries } from "../../lib/domain/metrics";
import { computeFarmGradePrices } from "../../lib/domain/eggs";
import EggPriceSettingsModal from "./EggPriceSettingsModal";

export default function SuperAdminView({ farm, kandangs, logs, transactions, showToast, onFarmUpdated }) {
  const [filterKandang, setFilterKandang] = useState("ALL");
  const [filterDays, setFilterDays] = useState(7);
  const [showPriceModal, setShowPriceModal] = useState(false);

  const prodCanvasRef = useRef(null);
  const keuCanvasRef = useRef(null);
  const prodChartRef = useRef(null);
  const keuChartRef = useRef(null);

  const feedPrice = Number(farm.default_feed_price_per_kg || 8500);
  const eggPrices = useMemo(() => computeFarmGradePrices(farm), [farm]);

  const { targetDates, filteredLogs, filteredTrx, kpis, alerts } = useMemo(
    () =>
      computeDashboard({
        logs,
        transactions,
        kandangs,
        filterKandang,
        filterDays,
        feedPrice,
        eggPrices
      }),
    [logs, transactions, kandangs, filterKandang, filterDays, feedPrice, eggPrices]
  );

  useEffect(() => {
    const popRef =
      (filterKandang === "ALL"
        ? kandangs.reduce((acc, k) => acc + Number(k.current_population || 0), 0)
        : Number(kandangs.find((k) => k.id === filterKandang)?.current_population || 0)) || 1;

    const { labels, prodKg, eggValueArr, hdpArr, pendArr, pengArr } = buildChartSeries({
      targetDates,
      filteredLogs,
      filteredTrx,
      population: popRef,
      eggPrices,
      feedPrice
    });

    const maxHdp = Math.max(0, ...hdpArr);
    const hdpAxisMax = Math.max(100, Math.ceil((maxHdp * 1.1) / 10) * 10);
    const pointRadius = labels.length > 14 ? 2.5 : 3.5;

    if (prodChartRef.current) prodChartRef.current.destroy();
    if (prodCanvasRef.current) {
      prodChartRef.current = new Chart(prodCanvasRef.current, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Telur (kg)",
              data: prodKg,
              borderColor: "#B47811",
              backgroundColor: "rgba(180, 120, 17, 0.12)",
              pointBackgroundColor: "#B47811",
              pointRadius,
              pointHoverRadius: 5,
              pointHitRadius: 12,
              borderWidth: 2.5,
              fill: true,
              tension: 0.3,
              yAxisID: "y"
            },
            {
              label: "HDP (%)",
              data: hdpArr,
              borderColor: "#0F5C4A",
              backgroundColor: "rgba(15, 92, 74, 0.08)",
              pointBackgroundColor: "#0F5C4A",
              pointRadius,
              pointHoverRadius: 5,
              pointHitRadius: 12,
              borderWidth: 2.5,
              fill: true,
              tension: 0.3,
              yAxisID: "y1"
            },
            {
              label: "Target HDP 76%",
              data: labels.map(() => 76),
              borderColor: "#64748B",
              borderDash: [6, 6],
              borderWidth: 1.5,
              pointRadius: 0,
              pointHoverRadius: 0,
              pointHitRadius: 0,
              fill: false,
              tension: 0,
              yAxisID: "y1"
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          layout: { padding: { top: 8 } },
          plugins: {
            legend: { labels: { color: "#40382E" } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex;
                  return idx == null ? "" : formatDate(targetDates[idx]);
                },
                label: (ctx) => {
                  const value = Number(ctx.parsed.y ?? 0);
                  if (ctx.dataset.label === "Telur (kg)") {
                    return `Produksi: ${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg`;
                  }
                  if (ctx.dataset.label === "HDP (%)") {
                    return `HDP: ${value.toFixed(1)}%`;
                  }
                  return "Target minimal HDP: 76%";
                },
                afterBody: (items) => {
                  const idx = items[0]?.dataIndex;
                  return idx == null ? "" : `Nilai telur: ${formatRp(eggValueArr[idx] || 0)}`;
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: "#554C3F", autoSkip: true, maxRotation: 0 },
              grid: { color: "#F1ECE2" }
            },
            y: {
              beginAtZero: true,
              grace: "10%",
              ticks: { color: "#554C3F" },
              grid: { color: "#DDD4C6" }
            },
            y1: {
              position: "right",
              min: 0,
              max: hdpAxisMax,
              grid: { drawOnChartArea: false },
              ticks: {
                color: "#554C3F",
                maxTicksLimit: 6,
                callback: (value) => `${value}%`
              }
            }
          }
        }
      });
    }

    if (keuChartRef.current) keuChartRef.current.destroy();
    if (keuCanvasRef.current) {
      keuChartRef.current = new Chart(keuCanvasRef.current, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Pendapatan",
              data: pendArr,
              borderColor: "#18703A",
              backgroundColor: "rgba(24, 112, 58, 0.14)",
              pointBackgroundColor: "#18703A",
              pointRadius,
              pointHoverRadius: 5,
              pointHitRadius: 12,
              borderWidth: 2.5,
              fill: true,
              tension: 0.3
            },
            {
              label: "Pengeluaran",
              data: pengArr,
              borderColor: "#A92D23",
              backgroundColor: "rgba(169, 45, 35, 0.1)",
              pointBackgroundColor: "#A92D23",
              pointRadius,
              pointHoverRadius: 5,
              pointHitRadius: 12,
              borderWidth: 2.5,
              fill: true,
              tension: 0.3
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          layout: { padding: { top: 8 } },
          plugins: {
            legend: { labels: { color: "#40382E" } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex;
                  return idx == null ? "" : formatDate(targetDates[idx]);
                },
                label: (ctx) => `${ctx.dataset.label}: ${formatRp(ctx.parsed.y)}`,
                afterBody: (items) => {
                  const idx = items[0]?.dataIndex;
                  if (idx == null) return "";
                  return `Selisih: ${formatRp((pendArr[idx] || 0) - (pengArr[idx] || 0))}`;
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: "#554C3F", autoSkip: true, maxRotation: 0 },
              grid: { color: "#F1ECE2" }
            },
            y: {
              beginAtZero: true,
              grace: "10%",
              ticks: { color: "#554C3F", callback: (v) => formatShortRp(v) },
              grid: { color: "#DDD4C6" }
            }
          }
        }
      });
    }

    return () => {
      if (prodChartRef.current) prodChartRef.current.destroy();
      if (keuChartRef.current) keuChartRef.current.destroy();
    };
  }, [targetDates, filteredLogs, filteredTrx, kandangs, filterKandang, eggPrices, feedPrice]);

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Dashboard Super Admin</h1>
          <p className="text-sm text-slate-500">Monitoring produksi telur, efisiensi pakan, dan arus kas {farm.name}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={filterKandang} onChange={(e) => setFilterKandang(e.target.value)} className="bg-white border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2">
            <option value="ALL">Semua Kandang ({kandangs.length})</option>
            {kandangs.map((k) => (
              <option key={k.id} value={k.id}>{k.name}</option>
            ))}
          </select>
          <select value={filterDays} onChange={(e) => setFilterDays(Number(e.target.value))} className="bg-white border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2">
            <option value={7}>7 Hari Terakhir</option>
            <option value={14}>14 Hari Terakhir</option>
            <option value={30}>30 Hari Terakhir</option>
          </select>
          <button
            type="button"
            onClick={() => setShowPriceModal(true)}
            className="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Settings2 className="w-4 h-4" />
            <span>Harga Telur</span>
          </button>
          <Link
            to="/kandang"
            className="inline-flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition"
          >
            <Warehouse className="w-4 h-4" />
            <span>Kelola Kandang</span>
          </Link>
        </div>
      </div>

      {/* Early Warning */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((msg, idx) => (
            <div key={idx} className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs sm:text-sm flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Produksi Hari Terakhir</span>
            <Egg className="w-4 h-4 text-amber-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{kpis.latestKg.toFixed(1)} kg</span>
            <span className="text-xs text-slate-500">({kpis.latestButir.toLocaleString("id-ID")} btr)</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-700">HDP {kpis.latestHdp.toFixed(1)}%</span>
            <span className="text-slate-500">
              A {kpis.latestGradeTotals.A.toLocaleString("id-ID")} • B {kpis.latestGradeTotals.B.toLocaleString("id-ID")} • C {kpis.latestGradeTotals.C.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            Harga: A {formatRp(kpis.eggPrices.A)} • B {formatRp(kpis.eggPrices.B)} • C {formatRp(kpis.eggPrices.C)}/kg
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">FCR &amp; Pakan</span>
            <Wheat className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{kpis.avgFcr.toFixed(2)}</span>
            <span className="text-xs text-slate-500">({(kpis.periodPakanKg / 50).toFixed(1)} sak)</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Ideal: &le; 2.25</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Margin Bersih</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className={`mt-3 text-2xl font-bold ${kpis.margin >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
            {formatRp(kpis.margin)}
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-500">
            <span>Masuk: <strong className="text-emerald-700">{formatShortRp(kpis.estPendapatan)}</strong></span>
            <span>Keluar: <strong className="text-rose-600">{formatShortRp(kpis.totalPengeluaran)}</strong></span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">HPP &amp; Populasi</span>
            <Calculator className="w-4 h-4 text-primary-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-900">{formatRp(kpis.hpp)}</span>
            <span className="text-xs text-slate-500">/ kg</span>
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-500">
            <span>Populasi: <strong>{kpis.totalPop.toLocaleString("id-ID")}</strong></span>
            <span>Mati/Afkir: <strong className="text-rose-600">{kpis.periodMortalitas}</strong></span>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">Tren Produksi Telur &amp; HDP</h2>
          <div className="relative h-[24rem] w-full sm:h-[28rem]">
            <canvas ref={prodCanvasRef} />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">Pendapatan vs Pengeluaran Harian</h2>
          <div className="relative h-[24rem] w-full sm:h-[28rem]">
            <canvas ref={keuCanvasRef} />
          </div>
        </div>
      </div>

      {/* Tabel Kandang */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Status Kandang</h2>
          <Link
            to="/kandang"
            className="text-xs font-semibold text-amber-700 hover:text-amber-800"
          >
            Kelola Kandang →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Kandang</th>
                <th className="py-3 px-4">Umur</th>
                <th className="py-3 px-4">Populasi</th>
                <th className="py-3 px-4">Sisa Stok Pakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {kandangs.map((k) => (
                <tr key={k.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{k.name}</td>
                  <td className="py-3 px-4 text-slate-600">{k.age_weeks} minggu</td>
                  <td className="py-3 px-4 text-slate-700">{Number(k.current_population).toLocaleString("id-ID")} ekor</td>
                  <td className="py-3 px-4 text-slate-700">{Number(k.feed_stock_kg).toLocaleString("id-ID")} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showPriceModal && (
        <EggPriceSettingsModal
          open={showPriceModal}
          onClose={() => setShowPriceModal(false)}
          farm={farm}
          onSaved={onFarmUpdated}
          showToast={showToast}
        />
      )}
    </div>
  );
}
