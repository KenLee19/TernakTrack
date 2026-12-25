import React, { useMemo } from "react";
import { Info } from "lucide-react";
import { useFarmData } from "../context/FarmDataContext";
import TransactionForm from "../components/forms/TransactionForm";
import { formatDate, formatRp } from "../lib/utils/format";

export default function TransactionEntryPage() {
  const { farm, kandangs, session, transactions, refresh, showToast } = useFarmData();
  const userId = session.user.id;

  const myRecent = useMemo(
    () =>
      transactions
        .filter((t) => t.created_by === userId)
        .sort((a, b) => b.trx_date.localeCompare(a.trx_date))
        .slice(0, 10),
    [transactions, userId]
  );

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Catat Penjualan / Biaya</h1>
        <p className="text-sm text-slate-500">
          Catat transaksi pemasukan dan pengeluaran baru di tingkat kandang.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
        <span>
          Transaksi yang sudah disimpan tidak dapat diubah atau dihapus oleh pekerja. Hubungi Super
          Admin jika ada kesalahan pencatatan.
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
        <TransactionForm
          farm={farm}
          kandangs={kandangs}
          userId={userId}
          mode="create"
          onSaved={refresh}
          showToast={showToast}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Transaksi Saya Terakhir</h2>
          <p className="text-xs text-slate-500">10 transaksi terakhir yang Anda catat.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {myRecent.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 px-4 text-center text-sm text-slate-500">
                    Belum ada transaksi yang Anda catat.
                  </td>
                </tr>
              ) : (
                myRecent.map((t) => {
                  const isIncome = t.type === "PEMASUKAN";
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                        {formatDate(t.trx_date)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isIncome
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {isIncome ? "Pemasukan" : "Pengeluaran"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{t.category || "-"}</td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                          isIncome ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {formatRp(Math.abs(Number(t.amount_rp || 0)))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
