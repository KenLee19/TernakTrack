import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  MinusCircle,
  Pencil,
  Plus,
  RefreshCw,
  Users,
  Warehouse,
  Wheat,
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
import { getKandangCapacity } from "../lib/domain/ayam";
import { KG_PER_SAK, estimateFeedDaysLeft } from "../lib/domain/feed";
import SummaryCard from "../components/ui/SummaryCard";
import ConfirmDialog from "../components/modals/ConfirmDialog";
import KandangForm from "../components/forms/KandangForm";
import KurangiAyamModal from "../components/modals/KurangiAyamModal";

export default function KandangPage() {
  const { farm, kandangs, refresh, refreshing, showToast } = useFarmData();
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [deactivatingLoading, setDeactivatingLoading] = useState(false);
  const [reducing, setReducing] = useState(null);

  const summary = useMemo(() => {
    let population = 0;
    let stock = 0;
    let critical = 0;
    let totalRecorded = 0;
    let totalCapacity = 0;

    kandangs.forEach((k) => {
      population += Number(k.current_population || 0);
      stock += Number(k.feed_stock_kg || 0);
      const capacity = getKandangCapacity(k);
      totalRecorded += capacity.used;
      totalCapacity += capacity.max;
      const daysLeft = estimateFeedDaysLeft(k);
      if (daysLeft !== null && daysLeft < 3.5) critical += 1;
    });

    return { total: kandangs.length, population, stock, critical, totalRecorded, totalCapacity };
  }, [kandangs]);

  function closeForm() {
    setShowCreate(false);
    setEditing(null);
  }

  async function handleDeactivate() {
    if (!deactivating) return;

    if (kandangs.length <= 1) {
      showToast("Minimal harus ada satu kandang aktif di farm.", "error");
      return;
    }

    setDeactivatingLoading(true);
    try {
      const { error } = await supabase
        .from("kandangs")
        .update({ is_active: false })
        .eq("id", deactivating.id);
      if (error) throw error;

      showToast(`Kandang "${deactivating.name}" dinonaktifkan.`);
      setDeactivating(null);
      await refresh();
    } catch (err) {
      showToast(err.message || "Gagal menonaktifkan kandang.", "error");
    } finally {
      setDeactivatingLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Kelola Kandang</h1>
          <p className="text-sm text-slate-500">
            Konfigurasi kandang, populasi, kapasitas, dan stok pakan {farm.name}.
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Kapasitas terpakai menghitung seluruh ayam tercatat di kandang (aktif, mati, afkir,
            dijual).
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
            <span>Tambah Kandang</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          label="Total Kandang"
          value={summary.total.toLocaleString("id-ID")}
          sub="Kandang aktif"
          icon={Warehouse}
          tone="slate"
        />
        <SummaryCard
          label="Total Populasi"
          value={summary.population.toLocaleString("id-ID")}
          sub={
            summary.totalCapacity > 0
              ? `${summary.totalRecorded.toLocaleString("id-ID")} tercatat dari ${summary.totalCapacity.toLocaleString("id-ID")} ekor`
              : "Ekor ayam aktif"
          }
          icon={Users}
          tone="blue"
        />
        <SummaryCard
          label="Stok Pakan"
          value={`${summary.stock.toLocaleString("id-ID")} kg`}
          sub={`≈ ${(summary.stock / KG_PER_SAK).toFixed(1)} sak`}
          icon={Wheat}
          tone="amber"
        />
        <SummaryCard
          label="Kandang Kritis"
          value={summary.critical.toLocaleString("id-ID")}
          sub="Stok pakan < 3,5 hari"
          icon={AlertTriangle}
          tone="rose"
          valueClassName={summary.critical > 0 ? "text-rose-600" : "text-slate-900"}
        />
      </div>

      {kandangs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Warehouse className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Belum Ada Kandang</h2>
          <p className="text-sm text-slate-500">
            Tambahkan kandang pertama agar pekerja dapat mulai mencatat laporan harian.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl transition"
          >
            <Plus className="w-4 h-4" />
            Tambah Kandang
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {kandangs.map((k) => {
            const population = Number(k.current_population || 0);
            const stock = Number(k.feed_stock_kg || 0);
            const daysLeft = estimateFeedDaysLeft(k);
            const isCritical = daysLeft !== null && daysLeft < 3.5;
            const ratio = daysLeft === null ? 0 : Math.min(daysLeft / 7, 1);
            const barColor =
              daysLeft === null
                ? "bg-slate-400"
                : daysLeft < 3.5
                  ? "bg-rose-500"
                  : daysLeft < 7
                    ? "bg-amber-600"
                    : "bg-emerald-500";
            const capacity = getKandangCapacity(k);
            const capacityPercent = capacity.hasLimit
              ? Math.round((capacity.used / capacity.max) * 100)
              : null;
            const capacityRatio = capacity.hasLimit
              ? Math.min((capacity.used / capacity.max) * 100, 100)
              : 0;
            const capacityWarning = capacity.isFull || (capacityPercent ?? 0) >= 80;
            const capacityBarColor =
              !capacity.hasLimit
                ? "bg-slate-400"
                : capacity.isOver
                  ? "bg-rose-500"
                  : capacityWarning
                    ? "bg-amber-600"
                    : "bg-emerald-500";
            const capacityTextColor =
              !capacity.hasLimit
                ? "text-slate-400"
                : capacity.isOver
                  ? "text-rose-600"
                  : capacityWarning
                    ? "text-amber-700"
                    : "text-emerald-700";

            return (
              <div
                key={k.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900 truncate">{k.name}</h3>
                      {isCritical && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">
                          Stok Kritis
                        </span>
                      )}
                      {population <= 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                          Populasi Kosong
                        </span>
                      )}
                      {capacity.isFull && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            capacity.isOver
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {capacity.isOver ? "Melebihi Kapasitas" : "Kapasitas Penuh"}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">Umur {k.age_weeks} minggu</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditing(k)}
                      title="Sunting kandang"
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeactivating(k)}
                      title="Nonaktifkan kandang"
                      className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 rounded-xl px-3 py-2">
                    <div className="text-[11px] text-slate-500">Populasi Aktif</div>
                    <div className="text-sm font-bold text-slate-900">
                      {population.toLocaleString("id-ID")}{" "}
                      <span className="text-xs font-normal text-slate-500">ekor</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl px-3 py-2">
                    <div className="text-[11px] text-slate-500">Stok Pakan</div>
                    <div className="text-sm font-bold text-slate-900">
                      {stock.toLocaleString("id-ID")}{" "}
                      <span className="text-xs font-normal text-slate-500">kg</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Kapasitas terisi</span>
                    <span className={`font-semibold ${capacityTextColor}`}>
                      {capacity.hasLimit
                        ? `${capacity.used.toLocaleString("id-ID")} / ${capacity.max.toLocaleString("id-ID")} ekor`
                        : "-"}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${capacityBarColor} transition-all`}
                      style={{ width: `${capacityRatio}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                    <span>
                      {capacity.hasLimit
                        ? `${capacityPercent}% terisi`
                        : "Kapasitas belum diatur"}
                    </span>
                    <span
                      className={
                        capacity.isFull
                          ? `font-semibold ${capacity.isOver ? "text-rose-600" : "text-amber-700"}`
                          : ""
                      }
                    >
                      {!capacity.hasLimit
                        ? "-"
                        : capacity.isOver
                          ? `Melebihi ${(capacity.used - capacity.max).toLocaleString("id-ID")} ekor`
                          : capacity.remaining > 0
                            ? `Sisa ${capacity.remaining.toLocaleString("id-ID")} ekor`
                            : "Kapasitas penuh"}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Ketahanan pakan</span>
                    <span
                      className={`font-semibold ${
                        daysLeft === null
                          ? "text-slate-400"
                          : daysLeft < 3.5
                            ? "text-rose-600"
                            : daysLeft < 7
                              ? "text-amber-700"
                              : "text-emerald-700"
                      }`}
                    >
                      {daysLeft === null ? "-" : `≈ ${daysLeft.toFixed(1)} hari`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${barColor} transition-all`}
                      style={{ width: `${ratio * 100}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReducing(k)}
                    title="Kurangi ayam di kandang ini"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 hover:border-rose-300 transition"
                  >
                    <MinusCircle className="w-4 h-4" />
                    <span>Kurangi Ayam</span>
                  </button>
                  <Link
                    to={`/ayam?kandang=${k.id}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition"
                  >
                    <ChickenIcon className="w-4 h-4 text-amber-700" />
                    <span>Lihat Ayam</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(showCreate || editing) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Sunting Kandang" : "Tambah Kandang Baru"}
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
              <KandangForm
                key={editing?.id || "create"}
                farm={farm}
                mode={editing ? "edit" : "create"}
                initialKandang={editing}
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

      {reducing && (
        <KurangiAyamModal
          farm={farm}
          kandang={reducing}
          kandangs={kandangs}
          onClose={() => setReducing(null)}
          onDone={async () => {
            setReducing(null);
            await refresh();
          }}
          showToast={showToast}
        />
      )}

      <ConfirmDialog
        open={Boolean(deactivating)}
        title="Nonaktifkan Kandang?"
        description={
          deactivating
            ? `Kandang "${deactivating.name}" akan disembunyikan dari input harian. Riwayat laporan tetap tersimpan.`
            : ""
        }
        confirmLabel="Nonaktifkan"
        loading={deactivatingLoading}
        onCancel={() => setDeactivating(null)}
        onConfirm={handleDeactivate}
      />
    </div>
  );
}
