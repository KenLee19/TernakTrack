import React, { useState } from "react";
import { CalendarDays, Download, Loader2, X } from "lucide-react";
import { buildDateRange } from "../../lib/domain/metrics";
import { todayIso } from "../../lib/utils/format";
import { isPermissionError } from "../../lib/utils/errors";

const SHEET_INFO = {
  super_admin:
    "Produksi, Keuangan, Rekap Pakan, Ayam, dan Kandang. Data Ayam dan Kandang memakai kondisi terkini.",
  pekerja:
    "Rekap Pakan seluruh farm dan Riwayat Saya. Data keuangan, ayam, dan kandang tidak disertakan."
};

export default function ExportAllModal({ role, farmName, onClose, onExport }) {
  const [from, setFrom] = useState(() => buildDateRange(30)[0]);
  const [to, setTo] = useState(() => todayIso());
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const invalidRange = Boolean(from && to && from > to);
  const canExport = Boolean(from && to && !invalidRange && !exporting);
  const sheetInfo = SHEET_INFO[role] || SHEET_INFO.pekerja;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canExport) return;

    setError("");
    setExporting(true);
    try {
      await onExport({ from, to });
      onClose();
    } catch (err) {
      setError(
        isPermissionError(err)
          ? "Anda tidak memiliki izin untuk mengekspor data ini."
          : err?.message || "Gagal membuat file Excel."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-all-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-lg w-full shadow-xl my-4"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 id="export-all-title" className="text-base font-bold text-slate-900">
              Export Semua Data
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{farmName || "-"}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            aria-label="Tutup dialog export"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600">
            Satu file <span className="font-semibold">.xlsx</span> berisi ringkasan dan rincian
            semua modul yang tersedia untuk role Anda.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="export-all-from"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Dari Tanggal
              </label>
              <input
                id="export-all-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                disabled={exporting}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
              />
            </div>
            <div>
              <label
                htmlFor="export-all-to"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Sampai Tanggal
              </label>
              <input
                id="export-all-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                disabled={exporting}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
              />
            </div>
          </div>

          {invalidRange && (
            <p className="text-xs text-rose-600">
              Tanggal akhir harus sama atau setelah tanggal awal.
            </p>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900">
            <CalendarDays className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Isi file</p>
              <p className="mt-0.5 leading-relaxed">{sheetInfo}</p>
              <p className="mt-1 text-emerald-700">
                Tanggal berlaku untuk data laporan, produksi, keuangan, pakan, dan riwayat.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!canExport}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{exporting ? "Menyiapkan..." : "Export Sekarang"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
