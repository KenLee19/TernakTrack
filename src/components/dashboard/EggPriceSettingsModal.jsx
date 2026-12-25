import React, { useEffect, useMemo, useState } from "react";
import { Egg, Loader2, RefreshCw, Save, X } from "lucide-react";
import { supabase } from "../../lib/api/supabase";
import { formatDate, formatRp, todayIso } from "../../lib/utils/format";
import { BUTIR_PER_KG, computeFarmGradePrices } from "../../lib/domain/eggs";

export default function EggPriceSettingsModal({ open, onClose, farm, onSaved, showToast }) {
  const [referencePrice, setReferencePrice] = useState("");
  const [referenceDate, setReferenceDate] = useState("");
  const [source, setSource] = useState("PIHPS Bank Indonesia");
  const [sourceUrl, setSourceUrl] = useState("");
  const [bPercent, setBPercent] = useState("95");
  const [cPercent, setCPercent] = useState("85");
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    const prices = computeFarmGradePrices(farm);
    setReferencePrice(String(prices.reference));
    setReferenceDate(prices.referenceDate || todayIso());
    setSource(prices.source || "PIHPS Bank Indonesia");
    setSourceUrl("");
    setBPercent(String(prices.bPercent));
    setCPercent(String(prices.cPercent));
    setErrorMessage("");
  }, [open, farm]);

  const preview = useMemo(() => {
    const ref = Number(referencePrice) || 0;
    const b = Number(bPercent) || 0;
    const c = Number(cPercent) || 0;
    return {
      reference: Math.round(ref),
      B: Math.round((ref * b) / 100),
      C: Math.round((ref * c) / 100)
    };
  }, [referencePrice, bPercent, cPercent]);

  if (!open) return null;

  async function handleSync() {
    setSyncing(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase.functions.invoke("sync-egg-price", {
        body: { farm_id: farm.id }
      });

      if (error) {
        let message = error.message || "Gagal mengambil harga dari PIHPS.";
        try {
          const errorContext = error.context;
          const contextBody = await errorContext?.json?.();
          if (contextBody?.error) message = contextBody.error;
        } catch {
          // Gunakan pesan error bawaan jika body tidak dapat dibaca.
        }
        throw new Error(message);
      }
      if (!data?.success) {
        throw new Error(data?.error || "Gagal mengambil harga dari PIHPS.");
      }

      setReferencePrice(String(data.price_per_kg));
      setReferenceDate(data.price_date);
      setSource(data.source || "PIHPS Bank Indonesia");
      setSourceUrl(data.source_url || "");
      showToast?.(
        `Harga PIHPS ${formatRp(data.price_per_kg)}/kg (${formatDate(data.price_date)}) berhasil diambil.`,
        "success"
      );
    } catch (err) {
      const message = err?.message || "Gagal mengambil harga dari PIHPS.";
      setErrorMessage(`${message} Anda tetap dapat mengisi harga secara manual.`);
      showToast?.(message, "error");
    } finally {
      setSyncing(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const price = Number(referencePrice);
    const b = Number(bPercent);
    const c = Number(cPercent);

    if (!Number.isFinite(price) || price <= 0) {
      showToast?.("Harga acuan Grade A harus lebih dari 0.", "error");
      return;
    }
    if (!Number.isFinite(b) || b < 0 || b > 100) {
      showToast?.("Persentase Grade B harus antara 0 sampai 100.", "error");
      return;
    }
    if (!Number.isFinite(c) || c < 0 || c > 100) {
      showToast?.("Persentase Grade C harus antara 0 sampai 100.", "error");
      return;
    }
    if (c > b) {
      showToast?.("Persentase Grade C tidak boleh lebih besar dari Grade B.", "error");
      return;
    }

    setSaving(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc("tt_update_farm_egg_pricing", {
        p_farm_id: farm.id,
        p_reference_price: price,
        p_reference_date: referenceDate || null,
        p_grade_b_percent: b,
        p_grade_c_percent: c,
        p_source: source.trim() || "PIHPS Bank Indonesia"
      });
      if (error) throw error;

      await onSaved?.();
      showToast?.("Pengaturan harga telur berhasil disimpan.", "success");
      onClose?.();
    } catch (err) {
      const message = err?.message || "Gagal menyimpan pengaturan harga telur.";
      setErrorMessage(message);
      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Egg className="w-4 h-4 text-amber-700" />
              Pengaturan Harga Telur
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Grade A memakai harga acuan resmi; Grade B dan C dihitung otomatis dari persentase.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || syncing}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-amber-900">
                <div className="font-semibold">Sumber Resmi: PIHPS Bank Indonesia</div>
                <div>Komoditas Telur Ayam Ras, pasar tradisional, tingkat konsumen.</div>
              </div>
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing || saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{syncing ? "Mengambil..." : "Ambil Harga Resmi (PIHPS)"}</span>
              </button>
            </div>
            {sourceUrl && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-[11px] font-medium text-amber-800 underline"
              >
                Buka halaman sumber PIHPS
              </a>
            )}
            {errorMessage && (
              <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                {errorMessage}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Harga Acuan Grade A (Rp/kg)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                required
                value={referencePrice}
                onChange={(e) => setReferencePrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Acuan Harga
              </label>
              <input
                type="date"
                required
                value={referenceDate}
                onChange={(e) => setReferenceDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Grade B (% dari Grade A)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                required
                value={bPercent}
                onChange={(e) => setBPercent(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Grade C (% dari Grade A)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                required
                value={cPercent}
                onChange={(e) => setCPercent(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Sumber Harga
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              Pratinjau Harga per Grade (1 kg = {BUTIR_PER_KG} butir)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
                <div className="font-semibold text-slate-800">Grade A</div>
                <div className="mt-0.5 font-bold text-amber-800">{formatRp(preview.reference)}/kg</div>
                <div className="text-slate-500">{formatRp(preview.reference / BUTIR_PER_KG)}/butir</div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
                <div className="font-semibold text-slate-800">Grade B</div>
                <div className="mt-0.5 font-bold text-amber-800">{formatRp(preview.B)}/kg</div>
                <div className="text-slate-500">{formatRp(preview.B / BUTIR_PER_KG)}/butir</div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
                <div className="font-semibold text-slate-800">Grade C</div>
                <div className="mt-0.5 font-bold text-amber-800">{formatRp(preview.C)}/kg</div>
                <div className="text-slate-500">{formatRp(preview.C / BUTIR_PER_KG)}/butir</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || syncing}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || syncing}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
