import React, { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { supabase } from "../../lib/api/supabase";

export default function KandangForm({
  farm,
  mode = "create",
  initialKandang = null,
  onSaved,
  onCancel,
  showToast
}) {
  const isEdit = mode === "edit";
  const recordedCount = Number(initialKandang?.total_population ?? 0);

  const [name, setName] = useState(initialKandang?.name || "");
  const [feedStock, setFeedStock] = useState(String(initialKandang?.feed_stock_kg ?? ""));
  const [maxPopulation, setMaxPopulation] = useState(
    initialKandang?.max_population != null ? String(initialKandang.max_population) : "1000"
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      showToast("Nama kandang wajib diisi.", "error");
      return;
    }

    const maxPop = Number(maxPopulation);
    if (!Number.isInteger(maxPop) || maxPop < 1) {
      showToast("Kapasitas maksimal harus berupa angka bulat minimal 1 ekor.", "error");
      return;
    }
    if (isEdit && maxPop < recordedCount) {
      showToast(
        `Kapasitas maksimal tidak boleh lebih kecil dari jumlah ayam tercatat saat ini (${recordedCount.toLocaleString("id-ID")} ekor).`,
        "error"
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmed,
        feed_stock_kg: Number(feedStock) || 0,
        max_population: maxPop
      };

      const { error } = isEdit
        ? await supabase.from("kandangs").update(payload).eq("id", initialKandang.id)
        : await supabase.from("kandangs").insert({
            ...payload,
            farm_id: farm.id,
            age_weeks: 0,
            current_population: 0,
            is_active: true
          });

      if (error) throw error;

      showToast(
        isEdit ? "Kandang berhasil diperbarui." : `Kandang "${trimmed}" berhasil ditambahkan.`
      );
      await onSaved?.();

      if (isEdit) onCancel?.();
      else {
        setName("");
        setFeedStock("");
        setMaxPopulation("1000");
      }
    } catch (err) {
      const message = err?.message || "";
      if (err?.code === "42703" || /max_population/.test(message)) {
        showToast(
          "Kolom kapasitas kandang belum tersedia. Jalankan file supabase/migrations/0003_kandang_capacity.sql di Supabase SQL Editor.",
          "error"
        );
      } else {
        showToast(message || "Gagal menyimpan kandang.", "error");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="kandang-name"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Nama Kandang
        </label>
        <input
          id="kandang-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: Kandang D"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="kandang-max-population"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Kapasitas Maksimal (ekor)
          </label>
          <input
            id="kandang-max-population"
            type="number"
            min={isEdit ? Math.max(recordedCount, 1) : 1}
            step="1"
            inputMode="numeric"
            required
            value={maxPopulation}
            onChange={(e) => setMaxPopulation(e.target.value)}
            placeholder="1000"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {isEdit
              ? `Terisi ${recordedCount.toLocaleString("id-ID")} ayam tercatat. Kapasitas tidak boleh lebih kecil dari jumlah tersebut.`
              : "Batas maksimal ayam yang boleh tercatat di kandang ini."}
          </p>
        </div>
        <div>
          <label
            htmlFor="kandang-feed-stock"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Stok Pakan (kg)
          </label>
          <input
            id="kandang-feed-stock"
            type="number"
            min="0"
            inputMode="numeric"
            required
            value={feedStock}
            onChange={(e) => setFeedStock(e.target.value)}
            placeholder="1500"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Populasi aktif dan umur kandang dihitung otomatis dari data ayam di menu Kelola Ayam.
        Kapasitas terpakai dihitung dari seluruh ayam tercatat di kandang (aktif, mati, afkir,
        dijual). Stok pakan dapat disesuaikan manual.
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
          disabled={saving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Kandang"}</span>
        </button>
      </div>
    </form>
  );
}
