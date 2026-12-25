import React, { useState } from "react";
import { CheckCircle, Loader2 } from "lucide-react";
import { supabase } from "../../lib/api/supabase";
import { todayIso } from "../../lib/utils/format";
import { isPermissionError } from "../../lib/utils/errors";

export default function TransactionForm({
  farm,
  kandangs,
  userId,
  mode = "create",
  initialTrx = null,
  onSaved,
  onCancel,
  showToast,
  lockDate = false
}) {
  const isEdit = mode === "edit";

  const [trxType, setTrxType] = useState(initialTrx?.type || "PEMASUKAN");
  const [trxDate, setTrxDate] = useState(initialTrx?.trx_date || todayIso());
  const [trxCategory, setTrxCategory] = useState(initialTrx?.category || "Penjualan Telur");
  const [trxKandangId, setTrxKandangId] = useState(initialTrx?.kandang_id || "");
  const [trxAmount, setTrxAmount] = useState(String(initialTrx?.amount_rp ?? ""));
  const [trxDesc, setTrxDesc] = useState(initialTrx?.description || "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        farm_id: farm.id,
        kandang_id: trxKandangId || null,
        trx_date: trxDate,
        type: trxType,
        category: trxCategory.trim(),
        amount_rp: Number(trxAmount) || 0,
        description: trxDesc.trim() || null
      };

      const { error } = isEdit
        ? await supabase.from("financial_transactions").update(payload).eq("id", initialTrx.id)
        : await supabase
            .from("financial_transactions")
            .insert({ ...payload, created_by: userId });

      if (error) throw error;

      showToast(isEdit ? "Transaksi berhasil diperbarui." : "Transaksi berhasil dicatat.");
      await onSaved?.();

      if (isEdit) onCancel?.();
      else {
        setTrxAmount("");
        setTrxDesc("");
      }
    } catch (err) {
      const message = isPermissionError(err)
        ? isEdit
          ? "Transaksi yang sudah disimpan tidak dapat diubah."
          : "Anda tidak memiliki izin untuk mencatat transaksi."
        : err.message || "Gagal menyimpan transaksi.";
      showToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Jenis Transaksi</label>
          <select
            value={trxType}
            onChange={(e) => setTrxType(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            <option value="PEMASUKAN">Pemasukan (Penjualan Telur / Afkir)</option>
            <option value="PENGELUARAN">Pengeluaran (Beli Pakan / Obat / Ops)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tanggal</label>
          <input
            type="date"
            required
            value={trxDate}
            disabled={lockDate}
            onChange={(e) => setTrxDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kategori</label>
          <input
            type="text"
            required
            value={trxCategory}
            onChange={(e) => setTrxCategory(e.target.value)}
            placeholder="Penjualan Telur"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nominal (Rp)</label>
          <input
            type="number"
            min="1000"
            step="1000"
            inputMode="numeric"
            required
            value={trxAmount}
            onChange={(e) => setTrxAmount(e.target.value)}
            placeholder="4500000"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kandang (Opsional)</label>
          <select
            value={trxKandangId}
            onChange={(e) => setTrxKandangId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            <option value="">Semua / Umum</option>
            {kandangs.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Keterangan</label>
        <input
          type="text"
          required
          value={trxDesc}
          onChange={(e) => setTrxDesc(e.target.value)}
          placeholder="Contoh: Jual 160 kg telur ke Agen Pak Budi"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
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
          className="w-full sm:w-auto bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
          <span>
            {saving ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Transaksi"}
          </span>
        </button>
      </div>
    </form>
  );
}
