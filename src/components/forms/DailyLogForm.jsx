import React, { useMemo, useState } from "react";
import { Egg, HeartPulse, Loader2, Send, Wheat } from "lucide-react";
import { supabase } from "../../lib/api/supabase";
import { formatDate, formatRp, todayIso } from "../../lib/utils/format";
import { KG_PER_SAK } from "../../lib/domain/feed";
import { isPermissionError } from "../../lib/utils/errors";
import {
  EGG_GRADES,
  computeEggValues,
  computeFarmGradePrices,
  getLogGradeCounts,
  getLogGradePrices
} from "../../lib/domain/eggs";

export default function DailyLogForm({
  farm,
  kandangs,
  userId,
  mode = "create",
  initialLog = null,
  onSaved,
  onCancel,
  showToast,
  lockDate = false
}) {
  const isEdit = mode === "edit";

  const [logDate, setLogDate] = useState(initialLog?.log_date || todayIso());
  const [kandangId, setKandangId] = useState(initialLog?.kandang_id || kandangs[0]?.id || "");
  const [eggInput, setEggInput] = useState(() => {
    const counts = initialLog ? getLogGradeCounts(initialLog) : { A: 0, B: 0, C: 0 };
    return {
      A: initialLog ? String(counts.A) : "",
      B: initialLog ? String(counts.B) : "",
      C: initialLog ? String(counts.C) : ""
    };
  });
  const [eggsWeightKg, setEggsWeightKg] = useState(String(initialLog?.eggs_weight_kg ?? ""));
  const [feedSak, setFeedSak] = useState(
    initialLog?.feed_used_kg != null
      ? (Number(initialLog.feed_used_kg) / KG_PER_SAK).toFixed(1)
      : ""
  );
  const [feedUsedKg, setFeedUsedKg] = useState(String(initialLog?.feed_used_kg ?? ""));
  const [mortalityCount, setMortalityCount] = useState(String(initialLog?.mortality_count ?? "0"));
  const [culledCount, setCulledCount] = useState(String(initialLog?.culled_count ?? "0"));
  const [extraCostRp, setExtraCostRp] = useState(String(initialLog?.extra_cost_rp ?? "0"));
  const [notes, setNotes] = useState(initialLog?.notes || "");
  const [saving, setSaving] = useState(false);

  const activeKandang = useMemo(
    () => kandangs.find((k) => k.id === kandangId) || null,
    [kandangs, kandangId]
  );

  const farmPrices = useMemo(() => computeFarmGradePrices(farm), [farm]);
  const formPrices = useMemo(
    () => (isEdit && initialLog ? getLogGradePrices(initialLog, farmPrices) : farmPrices),
    [isEdit, initialLog, farmPrices]
  );
  const gradeCounts = useMemo(
    () => ({
      A: Number(eggInput.A) || 0,
      B: Number(eggInput.B) || 0,
      C: Number(eggInput.C) || 0
    }),
    [eggInput]
  );
  const eggValue = useMemo(() => computeEggValues(gradeCounts, formPrices), [gradeCounts, formPrices]);

  const preview = useMemo(() => {
    const pop = Number(activeKandang?.current_population || 0);
    const kg = Number(eggsWeightKg) || 0;
    const pakan = Number(feedUsedKg) || 0;
    const hdp = pop > 0 ? (eggValue.goodPcs / pop) * 100 : 0;
    const fcr = kg > 0 ? pakan / kg : 0;
    const biayaPakan = pakan * Number(farm.default_feed_price_per_kg || 8500);
    return { hdp, fcr, biayaPakan };
  }, [activeKandang, eggValue.goodPcs, eggsWeightKg, feedUsedKg, farm]);

  function handleSakChange(val) {
    setFeedSak(val);
    const num = Number(val);
    setFeedUsedKg(
      Number.isFinite(num) && val !== "" ? (num * KG_PER_SAK).toFixed(1) : ""
    );
  }

  function handleKgChange(val) {
    setFeedUsedKg(val);
    const num = Number(val);
    setFeedSak(
      Number.isFinite(num) && val !== "" ? (num / KG_PER_SAK).toFixed(1) : ""
    );
  }

  function resetFields() {
    setEggInput({ A: "", B: "", C: "" });
    setEggsWeightKg("");
    setFeedSak("");
    setFeedUsedKg("");
    setMortalityCount("0");
    setCulledCount("0");
    setExtraCostRp("0");
    setNotes("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!activeKandang) {
      showToast("Pilih kandang terlebih dahulu.", "error");
      return;
    }
    if (eggValue.totalPcs <= 0) {
      showToast("Isi minimal salah satu jumlah telur Grade A, B, atau C.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        farm_id: farm.id,
        kandang_id: activeKandang.id,
        log_date: logDate,
        eggs_grade_a_pcs: gradeCounts.A,
        eggs_grade_b_pcs: gradeCounts.B,
        eggs_grade_c_pcs: gradeCounts.C,
        egg_price_grade_a_per_kg: formPrices.A,
        egg_price_grade_b_per_kg: formPrices.B,
        egg_price_grade_c_per_kg: formPrices.C,
        eggs_good_pcs: gradeCounts.A + gradeCounts.B,
        eggs_weight_kg: Number(eggsWeightKg) || 0,
        eggs_cracked_pcs: gradeCounts.C,
        feed_used_kg: Number(feedUsedKg) || 0,
        mortality_count: Number(mortalityCount) || 0,
        culled_count: Number(culledCount) || 0,
        extra_cost_rp: Number(extraCostRp) || 0,
        notes: notes.trim() || null
      };

      const { error } = isEdit
        ? await supabase.from("daily_logs").update(payload).eq("id", initialLog.id)
        : await supabase.from("daily_logs").insert({ ...payload, created_by: userId });

      if (error) throw error;

      showToast(isEdit ? "Laporan berhasil diperbarui." : "Laporan berhasil disimpan.");
      await onSaved?.();

      if (isEdit) onCancel?.();
      else resetFields();
    } catch (err) {
      const message = isPermissionError(err)
        ? isEdit
          ? "Anda hanya dapat mengubah laporan milik Anda pada hari ini."
          : "Anda tidak memiliki izin untuk menyimpan laporan."
        : err.message || "Gagal menyimpan laporan.";
      showToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tanggal Laporan</label>
          <input
            type="date"
            required
            value={logDate}
            disabled={lockDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pilih Kandang</label>
          <select
            value={kandangId}
            onChange={(e) => setKandangId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            {kandangs.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.age_weeks} Mgg)
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            Populasi aktif: {(activeKandang?.current_population || 0).toLocaleString("id-ID")} ekor
          </p>
        </div>
      </div>

      <div className="bg-amber-50/60 rounded-xl p-4 border border-amber-100 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Egg className="w-4 h-4 text-amber-700" />
            <span>Hasil Panen Telur</span>
          </div>
          <div className="text-[11px] text-slate-500 text-left sm:text-right">
            {isEdit ? (
              <span>Harga mengikuti snapshot laporan ini.</span>
            ) : (
              <span>
                Acuan {formPrices.source || "PIHPS Bank Indonesia"}
                {formPrices.referenceDate ? ` • ${formatDate(formPrices.referenceDate)}` : ""}
              </span>
            )}
            <div>16 butir = 1 kg; Grade C termasuk telur retak/afkir.</div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EGG_GRADES.map((grade) => {
            const detail = eggValue.detail[grade.key];
            return (
              <div key={grade.key}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {grade.label} (butir)
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={eggInput[grade.key]}
                  onChange={(e) =>
                    setEggInput((prev) => ({ ...prev, [grade.key]: e.target.value }))
                  }
                  placeholder={grade.key === "A" ? "2500" : "0"}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  {formatRp(eggValue.prices[grade.key])}/kg •{" "}
                  {formatRp(detail.pricePerButir)}/butir
                </p>
                <p className="text-[11px] font-semibold text-amber-800">
                  Nilai: {formatRp(detail.value)}
                </p>
              </div>
            );
          })}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Berat Total (kg)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              inputMode="decimal"
              required
              value={eggsWeightKg}
              onChange={(e) => setEggsWeightKg(e.target.value)}
              placeholder="156.5"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Total butir: {eggValue.totalPcs.toLocaleString("id-ID")} •{" "}
              {eggValue.totalKgEquivalent.toFixed(2)} kg ekuivalen
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-blue-50/60 rounded-xl p-4 border border-blue-100 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Wheat className="w-4 h-4 text-blue-600" />
              <span>Pakan Keluar</span>
            </div>
            <span className="text-[11px] text-slate-500">1 sak = {KG_PER_SAK} kg</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Jumlah Sak</label>
              <input
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                required
                value={feedSak}
                onChange={(e) => handleSakChange(e.target.value)}
                placeholder="6.5"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Total (kg)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                inputMode="decimal"
                required
                value={feedUsedKg}
                onChange={(e) => handleKgChange(e.target.value)}
                placeholder="325"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              />
            </div>
          </div>
        </div>

        <div className="bg-rose-50/60 rounded-xl p-4 border border-rose-100 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <HeartPulse className="w-4 h-4 text-rose-600" />
            <span>Populasi &amp; Kesehatan</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ayam Mati (ekor)</label>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                required
                value={mortalityCount}
                onChange={(e) => setMortalityCount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ayam Afkir (ekor)</label>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                required
                value={culledCount}
                onChange={(e) => setCulledCount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Biaya Obat / Vitamin / Ops (Rp)
          </label>
          <input
            type="number"
            min="0"
            step="1000"
            inputMode="numeric"
            value={extraCostRp}
            onChange={(e) => setExtraCostRp(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Catatan Pekerja</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Pemberian vitamin pagi"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-200">
          Preview Kalkulasi:
          <div className="mt-1 flex flex-wrap gap-4 text-sm font-semibold text-white">
            <span>
              HDP: <span className="text-amber-400">{preview.hdp.toFixed(1)}%</span>
            </span>
            <span>
              FCR: <span className="text-blue-300">{preview.fcr.toFixed(2)}</span>
            </span>
            <span>
              Biaya Pakan:{" "}
              <span className="text-rose-300">
                Rp{Math.round(preview.biayaPakan).toLocaleString("id-ID")}
              </span>
            </span>
            <span>
              Estimasi Nilai Telur:{" "}
              <span className="text-emerald-300">{formatRp(eggValue.totalValue)}</span>
            </span>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-100 bg-white/10 hover:bg-white/20 disabled:opacity-60 transition"
            >
              Batal
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-primary-950 font-bold text-sm px-5 py-2.5 rounded-xl transition flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>
              {saving ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Laporan Harian"}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
