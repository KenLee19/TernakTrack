import React, { useMemo, useState } from "react";
import { Egg, HeartPulse, Loader2, Send, Wheat } from "lucide-react";
import { supabase } from "../lib/supabase";
import { todayIso } from "../lib/format";
import { KG_PER_SAK } from "../lib/feed";
import { isPermissionError } from "../lib/errors";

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
  const [eggsGoodPcs, setEggsGoodPcs] = useState(String(initialLog?.eggs_good_pcs ?? ""));
  const [eggsWeightKg, setEggsWeightKg] = useState(String(initialLog?.eggs_weight_kg ?? ""));
  const [eggsCrackedPcs, setEggsCrackedPcs] = useState(String(initialLog?.eggs_cracked_pcs ?? "0"));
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

  const preview = useMemo(() => {
    const pop = Number(activeKandang?.current_population || 0);
    const butir = Number(eggsGoodPcs) || 0;
    const kg = Number(eggsWeightKg) || 0;
    const pakan = Number(feedUsedKg) || 0;
    const hdp = pop > 0 ? (butir / pop) * 100 : 0;
    const fcr = kg > 0 ? pakan / kg : 0;
    const biayaPakan = pakan * Number(farm.default_feed_price_per_kg || 8500);
    return { hdp, fcr, biayaPakan };
  }, [activeKandang, eggsGoodPcs, eggsWeightKg, feedUsedKg, farm]);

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
    setEggsGoodPcs("");
    setEggsWeightKg("");
    setEggsCrackedPcs("0");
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

    setSaving(true);
    try {
      const payload = {
        farm_id: farm.id,
        kandang_id: activeKandang.id,
        log_date: logDate,
        eggs_good_pcs: Number(eggsGoodPcs) || 0,
        eggs_weight_kg: Number(eggsWeightKg) || 0,
        eggs_cracked_pcs: Number(eggsCrackedPcs) || 0,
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
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Egg className="w-4 h-4 text-amber-700" />
          <span>Hasil Panen Telur</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Telur Bagus (butir)</label>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              required
              value={eggsGoodPcs}
              onChange={(e) => setEggsGoodPcs(e.target.value)}
              placeholder="2500"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
            />
          </div>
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
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Telur Retak (butir)</label>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              required
              value={eggsCrackedPcs}
              onChange={(e) => setEggsCrackedPcs(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
            />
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
