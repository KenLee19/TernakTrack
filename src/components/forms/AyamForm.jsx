import React, { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { supabase } from "../../lib/api/supabase";
import {
  AYAM_STATUS_KEYS,
  AYAM_STATUS_META,
  ayamErrorMessage,
  formatAgeWeeks,
  getKandangCapacity
} from "../../lib/domain/ayam";
import { todayIso } from "../../lib/utils/format";

const BULK_CHUNK_SIZE = 500;
const MAX_BULK = 5000;

export default function AyamForm({
  farm,
  kandangs,
  mode = "create",
  initialAyam = null,
  defaultKandangId,
  onSaved,
  onCancel,
  showToast
}) {
  const isEdit = mode === "edit";
  const isBulk = mode === "bulk";

  const optionKandangs = [...kandangs];
  if (initialAyam?.kandang_id && !optionKandangs.some((k) => k.id === initialAyam.kandang_id)) {
    optionKandangs.push(
      initialAyam.kandang || {
        id: initialAyam.kandang_id,
        name: "Kandang saat ini",
        is_active: false
      }
    );
  }

  const [kandangId, setKandangId] = useState(
    initialAyam?.kandang_id || defaultKandangId || kandangs[0]?.id || ""
  );
  const [kode, setKode] = useState(initialAyam?.kode || "");
  const [jenis, setJenis] = useState(initialAyam?.jenis || "");
  const [docDate, setDocDate] = useState(initialAyam?.doc_date || todayIso());
  const [status, setStatus] = useState(initialAyam?.status || "aktif");
  const [catatan, setCatatan] = useState(initialAyam?.catatan || "");
  const [quantity, setQuantity] = useState("100");
  const [saving, setSaving] = useState(false);

  const statusChanged = isEdit && initialAyam && status !== initialAyam.status;
  const selectedKandang = optionKandangs.find((k) => k.id === kandangId) || null;
  const selectedCapacity = getKandangCapacity(selectedKandang);
  const selectedCapacityPercent = selectedCapacity.hasLimit
    ? Math.round((selectedCapacity.used / selectedCapacity.max) * 100)
    : 0;
  const selectedCapacityWarning =
    selectedCapacity.hasLimit &&
    (selectedCapacity.isFull || selectedCapacity.used / selectedCapacity.max >= 0.8);

  async function handleSubmit(e) {
    e.preventDefault();

    if (!kandangId) {
      showToast("Pilih kandang terlebih dahulu.", "error");
      return;
    }

    const trimmedKode = kode.trim();
    if (isEdit && !trimmedKode) {
      showToast("Kode ayam wajib diisi.", "error");
      return;
    }

    let qty = null;
    if (isBulk) {
      qty = Number(quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_BULK) {
        showToast(`Jumlah ayam harus antara 1 dan ${MAX_BULK.toLocaleString("id-ID")} ekor.`, "error");
        return;
      }
    }

    const addedCount = isBulk
      ? qty
      : isEdit
        ? kandangId !== initialAyam?.kandang_id
          ? 1
          : 0
        : 1;

    if (
      addedCount > 0 &&
      selectedKandang &&
      selectedCapacity.hasLimit &&
      addedCount > selectedCapacity.remaining
    ) {
      if (selectedCapacity.remaining <= 0) {
        showToast(
          `Kandang "${selectedKandang.name}" sudah penuh (${selectedCapacity.used.toLocaleString("id-ID")}/${selectedCapacity.max.toLocaleString("id-ID")} ayam tercatat).`,
          "error"
        );
      } else {
        showToast(
          `Kapasitas kandang "${selectedKandang.name}" tidak cukup. Sisa ${selectedCapacity.remaining.toLocaleString("id-ID")} ekor, dibutuhkan ${addedCount.toLocaleString("id-ID")} ekor.`,
          "error"
        );
      }
      return;
    }

    const base = {
      kandang_id: kandangId,
      jenis: jenis.trim() || null,
      doc_date: docDate || null,
      status,
      catatan: catatan.trim() || null
    };

    setSaving(true);
    try {
      if (isBulk) {
        const rows = Array.from({ length: qty }, () => ({
          ...base,
          farm_id: farm.id
        }));
        let inserted = 0;

        for (let i = 0; i < rows.length; i += BULK_CHUNK_SIZE) {
          const chunk = rows.slice(i, i + BULK_CHUNK_SIZE);
          const { error } = await supabase.from("ayam").insert(chunk);
          if (error) {
            if (inserted > 0) {
              showToast(
                `Berhasil menambahkan ${inserted.toLocaleString("id-ID")} ayam, sisanya gagal: ${ayamErrorMessage(error)}`,
                "error"
              );
              await onSaved?.();
              return;
            }
            throw error;
          }
          inserted += chunk.length;
        }

        showToast(`${qty.toLocaleString("id-ID")} ayam berhasil ditambahkan.`);
        await onSaved?.();
        return;
      }

      if (isEdit) {
        const now = todayIso();
        const payload = {
          ...base,
          kode: trimmedKode,
          daily_log_id: statusChanged ? null : initialAyam.daily_log_id ?? null,
          tanggal_keluar:
            status === "aktif"
              ? null
              : statusChanged
                ? now
                : initialAyam.tanggal_keluar || now
        };

        const { error } = await supabase.from("ayam").update(payload).eq("id", initialAyam.id);
        if (error) throw error;

        showToast("Data ayam berhasil diperbarui.");
        await onSaved?.();
        return;
      }

      const payload = {
        ...base,
        farm_id: farm.id
      };
      if (trimmedKode) payload.kode = trimmedKode;

      const { error } = await supabase.from("ayam").insert(payload);
      if (error) throw error;

      showToast("Ayam berhasil ditambahkan.");
      await onSaved?.();
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isBulk ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-xs text-amber-900">
            Kode ayam akan dibuat otomatis (<span className="font-mono font-semibold">AYM-00001</span>,{" "}
            <span className="font-mono font-semibold">AYM-00002</span>, dst). Maksimal{" "}
            {MAX_BULK.toLocaleString("id-ID")} ekor per proses.
          </div>
          <div className="sm:w-1/2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jumlah Ayam (ekor)
            </label>
            <input
              type="number"
              min="1"
              max={MAX_BULK}
              step="1"
              inputMode="numeric"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="100"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kode Ayam</label>
            <input
              type="text"
              required={isEdit}
              value={kode}
              onChange={(e) => setKode(e.target.value)}
              placeholder="Otomatis (AYM-00001)"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              {isEdit
                ? "Kode ayam harus unik di dalam farm."
                : "Biarkan kosong agar kode dibuat otomatis oleh sistem."}
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jenis / Ras (opsional)
            </label>
            <input
              type="text"
              value={jenis}
              onChange={(e) => setJenis(e.target.value)}
              placeholder="Contoh: ISA Brown"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kandang</label>
          <select
            required
            value={kandangId}
            onChange={(e) => setKandangId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            {optionKandangs.length === 0 && <option value="">Belum ada kandang aktif</option>}
            {optionKandangs.map((k) => {
              const capacity = getKandangCapacity(k);
              return (
                <option key={k.id} value={k.id}>
                  {k.name}
                  {k.is_active === false
                    ? " (nonaktif)"
                    : capacity.hasLimit
                      ? ` (${capacity.used.toLocaleString("id-ID")}/${capacity.max.toLocaleString("id-ID")} ekor)`
                      : ` (${Number(k.current_population || 0).toLocaleString("id-ID")} ekor aktif)`}
                </option>
              );
            })}
          </select>
          {selectedKandang && (
            <p
              className={`mt-1 text-[11px] ${
                selectedCapacity.isFull
                  ? "text-rose-600 font-medium"
                  : selectedCapacityWarning
                    ? "text-amber-700 font-medium"
                    : "text-slate-500"
              }`}
            >
              {selectedCapacity.hasLimit
                ? `Kapasitas terisi ${selectedCapacity.used.toLocaleString("id-ID")}/${selectedCapacity.max.toLocaleString("id-ID")} ayam (${selectedCapacityPercent}%) • ${
                    selectedCapacity.remaining > 0
                      ? `sisa ${selectedCapacity.remaining.toLocaleString("id-ID")} ekor`
                      : selectedCapacity.isOver
                        ? "melebihi kapasitas"
                        : "kapasitas penuh"
                  }.`
                : "Kapasitas kandang belum diatur. Jalankan migrasi 0003_kandang_capacity.sql di Supabase SQL Editor."}
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Tanggal Masuk (DOC)
          </label>
          <input
            type="date"
            required
            value={docDate}
            onChange={(e) => setDocDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            {AYAM_STATUS_KEYS.map((key) => (
              <option key={key} value={key}>
                {AYAM_STATUS_META[key].label}
              </option>
            ))}
          </select>
        </div>
        {!isBulk && (
          <div>
            <div className="block text-xs font-semibold text-slate-700 mb-1.5">
              Umur (otomatis)
            </div>
            <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
              ± {formatAgeWeeks(docDate)}
            </div>
          </div>
        )}
      </div>

      {isEdit && initialAyam?.daily_log_id && statusChanged && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
          Status ayam ini sebelumnya tertaut ke laporan harian. Mengubah status secara manual
          akan melepas tautan tersebut dari laporan.
        </p>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Catatan (opsional)
        </label>
        <textarea
          rows={2}
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          placeholder="Contoh: bibit dari supplier ABC"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm resize-none"
        />
      </div>

      <p className="text-[11px] text-slate-500">
        {isBulk
          ? "Semua ayam akan dibuat dengan status dan tanggal DOC yang sama. Jumlah ayam dibatasi sisa kapasitas kandang tujuan."
          : "Umur ayam dihitung otomatis dari tanggal masuk. Populasi aktif, umur kandang, dan kapasitas terpakai ikut diperbarui oleh database. Penambahan atau pemindahan ayam dibatasi kapasitas maksimal kandang."}
      </p>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          disabled={saving || optionKandangs.length === 0}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>
            {saving
              ? "Menyimpan..."
              : isEdit
                ? "Simpan Perubahan"
                : isBulk
                  ? "Tambah Ayam"
                  : "Simpan Ayam"}
          </span>
        </button>
      </div>
    </form>
  );
}
