import React from "react";

const TONES = {
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-blue-100 text-blue-800",
  emerald: "bg-emerald-100 text-emerald-800",
  rose: "bg-rose-100 text-rose-800",
  violet: "bg-primary-50 text-primary-700",
  slate: "bg-slate-100 text-slate-700"
};

export default function SummaryCard({ label, value, sub, icon: Icon, tone = "slate", valueClassName = "text-slate-900" }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">{label}</span>
        {Icon && (
          <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${TONES[tone] || TONES.slate}`}>
            <Icon className="w-4 h-4" />
          </span>
        )}
      </div>
      <div className={`mt-2 text-xl font-bold ${valueClassName}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-600">{sub}</div>}
    </div>
  );
}
