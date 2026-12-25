import React from "react";
import { useFarmData } from "../context/FarmDataContext";
import DailyLogForm from "../components/forms/DailyLogForm";

export default function InputPage() {
  const { farm, kandangs, session, refresh, showToast } = useFarmData();

  if (kandangs.length === 0) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Belum Ada Data Kandang</h2>
        <p className="text-sm text-slate-500">
          Minta Super Admin menambahkan minimal satu kandang terlebih dahulu.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Input Harian Kandang</h1>
        <p className="text-sm text-slate-500">
          Catat hasil panen telur Grade A/B/C, pakan keluar, dan kondisi populasi kandang.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
        <DailyLogForm
          farm={farm}
          kandangs={kandangs}
          userId={session.user.id}
          mode="create"
          onSaved={refresh}
          showToast={showToast}
        />
      </div>
    </div>
  );
}
