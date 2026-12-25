import React, { useEffect, useState } from "react";
import { ArrowRightLeft, CircleSlash, Loader2, Trash2, X } from "lucide-react";
import { supabase } from "../../lib/api/supabase";
import {
  AYAM_STATUS_KEYS,
  AYAM_STATUS_META,
  ayamErrorMessage,
  getKandangCapacity
} from "../../lib/domain/ayam";
import { todayIso } from "../../lib/utils/format";

const MAX_REDUCE = 1000;
const CHUNK_SIZE = 100;

const ACTION_OPTIONS = [
  { value: "delete", label: "Hapus", icon: Trash2 },
  { value: "status", label: "Tandai Status", icon: CircleSlash },
  { value: "move", label: "Pindahkan", icon: ArrowRightLeft }
];

const ORDER_OPTIONS = [
  { value: "kode_asc", label: "Kode terkecil (paling lama)" },
  { value: "kode_desc", label: "Kode terbesar (paling baru)" },
  { value: "doc_asc", label: "Tanggal DOC terlama" },
  { value: "doc_desc", label: "Tanggal DOC terbaru" }
];

function applyOrder(query, orderBy) {
  if (orderBy === "kode_desc") {
    return query.order("kode", { ascending: false });
  }
  if (orderBy === "doc_asc") {
    return query
      .order("doc_date", { ascending: true, nullsFirst: false })
      .order("kode", { ascending: true });
  }
  if (orderBy === "doc_desc") {
    return query
      .order("doc_date", { ascending: false, nullsFirst: false })
      .order("kode", { ascending: false });
  }
  return query.order("kode", { ascending: true });
}

export default function KurangiAyamModal({
  farm,
  kandang,
  kandangs,
  onClose,
  onDone,
  showToast
}) {
  const otherKandangs = kandangs.filter((k) => k.id !== kandang.id);
  const [quantity, setQuantity] = useState("100");
  const [sourceStatus, setSourceStatus] = useState("aktif");
  const [orderBy, setOrderBy] = useState("kode_asc");
  const [action, setAction] = useState("delete");
  const [targetStatus, setTargetStatus] = useState("mati");
  const [targetKandangId, setTargetKandangId] = useState(
    () =>
      otherKandangs.find((k) => !getKandangCapacity(k).isFull)?.id ||
      otherKandangs[0]?.id ||
      ""
  );
  const [previewCount, setPreviewCount] = useState(0);
  const [previewSamples, setPreviewSamples] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (action !== "status" || sourceStatus === "ALL" || targetStatus !== sourceStatus) {
      return;
    }
    const nextStatus = AYAM_STATUS_KEYS.find((key) => key !== sourceStatus);
    if (nextStatus) setTargetStatus(nextStatus);
  }, [action, sourceStatus, targetStatus]);

  useEffect(() => {
    if (!farm?.id || !kandang?.id) return;
    let cancelled = false;

    async function loadPreview() {
      setPreviewLoading(true);
      setPreviewError("");

      try {
        let query = supabase
          .from("ayam")
          .select("id, kode", { count: "exact" })
          .eq("farm_id", farm.id)
          .eq("kandang_id", kandang.id);

        if (sourceStatus !== "ALL") query = query.eq("status", sourceStatus);
        if (action === "status") query = query.neq("status", targetStatus);

        query = applyOrder(query, orderBy).limit(5);
        const { data, error, count } = await query;

        if (cancelled) return;

        if (error) {
          setPreviewCount(0);
          setPreviewSamples([]);
          setPreviewError(ayamErrorMessage(error));
        } else {
          setPreviewCount(count ?? 0);
          setPreviewSamples(data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewCount(0);
          setPreviewSamples([]);
          setPreviewError(ayamErrorMessage(err));
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }

    loadPreview();
    return () => {
      cancelled = true;
    };
  }, [farm?.id, kandang?.id, sourceStatus, orderBy, action, targetStatus]);

  const qty = Number(quantity);
  const qtyValid = Number.isInteger(qty) && qty >= 1 && qty <= MAX_REDUCE;
  const targetKandang = otherKandangs.find((k) => k.id === targetKandangId) || null;
  const targetCapacity = getKandangCapacity(targetKandang);
  const targetCapacityShort =
    action === "move" &&
    qtyValid &&
    targetCapacity.hasLimit &&
    qty > targetCapacity.remaining;
  const insufficient = qtyValid && !previewLoading && previewCount < qty;
  const sameStatus =
    action === "status" && sourceStatus !== "ALL" && targetStatus === sourceStatus;
  const canSubmit =
    !saving &&
    !previewLoading &&
    !previewError &&
    qtyValid &&
    !insufficient &&
    !sameStatus &&
    (action !== "move" || (Boolean(targetKandang) && !targetCapacityShort));

  const capacity = getKandangCapacity(kandang);
  const activePopulation = Number(kandang.current_population || 0);
  const previewLabel =
    action === "status" ? "Ayam yang bisa diproses" : "Ayam tersedia";
  const selectedAction = ACTION_OPTIONS.find((option) => option.value === action);
  const SelectedActionIcon = selectedAction?.icon || Trash2;
  const submitVerb =
    action === "delete" ? "Hapus" : action === "status" ? "Tandai" : "Pindahkan";

  async function handleSubmit(e) {
    e.preventDefault();

    if (!qtyValid) {
      showToast(`Jumlah ayam harus antara 1 dan ${MAX_REDUCE.toLocaleString("id-ID")} ekor.`, "error");
      return;
    }
    if (previewError) {
      showToast(previewError, "error");
      return;
    }
    if (sameStatus) {
      showToast("Status tujuan harus berbeda dari status sumber.", "error");
      return;
    }
    if (action === "move" && !targetKandang) {
      showToast("Pilih kandang tujuan terlebih dahulu.", "error");
      return;
    }
    if (targetCapacityShort) {
      showToast(
        `Kapasitas kandang tujuan tidak cukup. Sisa ${targetCapacity.remaining.toLocaleString("id-ID")} ekor.`,
        "error"
      );
      return;
    }
    if (insufficient) {
      showToast(
        `Hanya tersedia ${previewCount.toLocaleString("id-ID")} ayam sesuai filter.`,
        "error"
      );
      return;
    }

    setSaving(true);
    try {
      let query = supabase
        .from("ayam")
        .select("id")
        .eq("farm_id", farm.id)
        .eq("kandang_id", kandang.id);

      if (sourceStatus !== "ALL") query = query.eq("status", sourceStatus);
      if (action === "status") query = query.neq("status", targetStatus);

      query = applyOrder(query, orderBy).limit(qty);
      const { data, error } = await query;
      if (error) throw error;

      const ids = (data || []).map((row) => row.id);
      if (ids.length < qty) {
        setPreviewCount(ids.length);
        showToast(
          `Hanya tersedia ${ids.length.toLocaleString("id-ID")} ayam sesuai filter.`,
          "error"
        );
        return;
      }

      const payload =
        action === "status"
          ? targetStatus === "aktif"
            ? { status: targetStatus, tanggal_keluar: null, daily_log_id: null }
            : { status: targetStatus, tanggal_keluar: todayIso(), daily_log_id: null }
          : null;

      let processed = 0;

      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        let mutation;

        if (action === "delete") {
          mutation = supabase
            .from("ayam")
            .delete()
            .in("id", chunk)
            .eq("farm_id", farm.id)
            .eq("kandang_id", kandang.id);
        } else if (action === "status") {
          mutation = supabase
            .from("ayam")
            .update(payload)
            .in("id", chunk)
            .eq("farm_id", farm.id)
            .eq("kandang_id", kandang.id);
        } else {
          mutation = supabase
            .from("ayam")
            .update({ kandang_id: targetKandangId })
            .in("id", chunk)
            .eq("farm_id", farm.id)
            .eq("kandang_id", kandang.id);
        }

        const { data: changed, error: mutationError } = await mutation.select("id");
        if (mutationError) {
          if (processed > 0) {
            showToast(
              `${processed.toLocaleString("id-ID")} ayam berhasil diproses, sisanya gagal: ${ayamErrorMessage(mutationError)}`,
              "error"
            );
            await onDone?.();
            return;
          }
          throw mutationError;
        }
        processed += changed?.length || 0;
      }

      const processedLabel = processed.toLocaleString("id-ID");
      if (action === "delete") {
        showToast(`${processedLabel} ayam berhasil dihapus dari ${kandang.name}.`);
      } else if (action === "status") {
        const statusLabel =
          AYAM_STATUS_META[targetStatus]?.label?.toLowerCase() || targetStatus;
        showToast(`${processedLabel} ayam ditandai ${statusLabel} di ${kandang.name}.`);
      } else {
        showToast(
          `${processedLabel} ayam berhasil dipindahkan ke ${targetKandang?.name || "kandang tujuan"}.`
        );
      }

      await onDone?.();
    } catch (err) {
      showToast(ayamErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl my-4">
        <div className="flex items-start justify-between gap-2 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">Kurangi Ayam</h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{kandang.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-60 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-50 px-2 py-2 text-center">
                <div className="text-[10px] text-slate-500">Populasi Aktif</div>
                <div className="text-sm font-bold text-slate-900">
                  {activePopulation.toLocaleString("id-ID")}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 px-2 py-2 text-center">
                <div className="text-[10px] text-slate-500">Total Tercatat</div>
                <div className="text-sm font-bold text-slate-900">
                  {capacity.used.toLocaleString("id-ID")}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 px-2 py-2 text-center">
                <div className="text-[10px] text-slate-500">Kapasitas</div>
                <div className="text-sm font-bold text-slate-900">
                  {capacity.hasLimit
                    ? `${capacity.used.toLocaleString("id-ID")}/${capacity.max.toLocaleString("id-ID")}`
                    : "-"}
                </div>
              </div>
            </div>

            <div>
              <div className="block text-xs font-semibold text-slate-700 mb-1.5">Aksi</div>
              <div className="grid grid-cols-3 gap-2">
                {ACTION_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={action === value}
                    onClick={() => setAction(value)}
                    disabled={saving}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold leading-tight transition disabled:opacity-60 ${
                      action === value
                        ? value === "delete"
                          ? "border-rose-300 bg-rose-50 text-rose-700"
                          : value === "status"
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-slate-400 bg-slate-100 text-slate-900"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="kurangi-jumlah"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Jumlah Ayam (ekor)
                </label>
                <input
                  id="kurangi-jumlah"
                  type="number"
                  min="1"
                  max={MAX_REDUCE}
                  step="1"
                  inputMode="numeric"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Default 100 ekor, maksimal {MAX_REDUCE.toLocaleString("id-ID")} per proses.
                </p>
              </div>
              <div>
                <label
                  htmlFor="kurangi-source-status"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Status Sumber
                </label>
                <select
                  id="kurangi-source-status"
                  value={sourceStatus}
                  onChange={(e) => setSourceStatus(e.target.value)}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                >
                  <option value="ALL">Semua status</option>
                  {AYAM_STATUS_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {AYAM_STATUS_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="kurangi-order"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Urutan Pengambilan
                </label>
                <select
                  id="kurangi-order"
                  value={orderBy}
                  onChange={(e) => setOrderBy(e.target.value)}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                >
                  {ORDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {action === "status" && (
                <div>
                  <label
                    htmlFor="kurangi-target-status"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Status Tujuan
                  </label>
                  <select
                    id="kurangi-target-status"
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    {AYAM_STATUS_KEYS.map((key) => (
                      <option key={key} value={key} disabled={sourceStatus === key}>
                        {AYAM_STATUS_META[key].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {action === "move" && (
                <div>
                  <label
                    htmlFor="kurangi-target-kandang"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Kandang Tujuan
                  </label>
                  <select
                    id="kurangi-target-kandang"
                    value={targetKandangId}
                    onChange={(e) => setTargetKandangId(e.target.value)}
                    disabled={saving || otherKandangs.length === 0}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    {otherKandangs.length === 0 && (
                      <option value="">Belum ada kandang tujuan</option>
                    )}
                    {otherKandangs.map((k) => {
                      const cap = getKandangCapacity(k);
                      const label = cap.hasLimit
                        ? `${cap.used.toLocaleString("id-ID")}/${cap.max.toLocaleString("id-ID")} ekor`
                        : `${Number(k.current_population || 0).toLocaleString("id-ID")} ekor aktif`;
                      return (
                        <option key={k.id} value={k.id}>
                          {k.name} ({label})
                        </option>
                      );
                    })}
                  </select>
                  {otherKandangs.length === 0 ? (
                    <p className="mt-1 text-[11px] text-rose-600">
                      Butuh minimal dua kandang aktif untuk memindahkan ayam.
                    </p>
                  ) : targetKandang ? (
                    <p
                      className={`mt-1 text-[11px] ${
                        targetCapacityShort
                          ? "font-medium text-rose-600"
                          : "text-slate-500"
                      }`}
                    >
                      {targetCapacity.hasLimit
                        ? `Kapasitas tujuan terisi ${targetCapacity.used.toLocaleString("id-ID")}/${targetCapacity.max.toLocaleString("id-ID")} • sisa ${targetCapacity.remaining.toLocaleString("id-ID")} ekor.`
                        : "Kapasitas kandang tujuan belum diatur."}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">{previewLabel}</span>
                <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                  {previewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {previewLoading
                    ? "..."
                    : `${previewCount.toLocaleString("id-ID")} ekor`}
                </span>
              </div>
              {previewSamples.length > 0 && (
                <p className="mt-1.5 truncate font-mono text-[11px] text-slate-500">
                  Contoh: {previewSamples.map((row) => row.kode).join(", ")}
                  {previewCount > previewSamples.length
                    ? `, +${(previewCount - previewSamples.length).toLocaleString("id-ID")} lainnya`
                    : ""}
                </p>
              )}
              {!previewLoading && !previewError && previewSamples.length === 0 && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Tidak ada ayam yang cocok dengan filter ini.
                </p>
              )}
              {previewError && (
                <p className="mt-1.5 text-[11px] text-rose-600">{previewError}</p>
              )}
              {insufficient && !previewLoading && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                  Jumlah melebihi ayam yang tersedia. Kurangi jumlah atau ubah filter.
                </p>
              )}
            </div>

            {action === "delete" && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] text-rose-800">
                Ayam yang dipilih akan dihapus permanen. Laporan harian tetap tersimpan; hanya
                tautan ayam ke laporan yang dilepas.
              </div>
            )}

            {action === "status" && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900">
                {targetStatus === "aktif"
                  ? "Ayam akan diaktifkan kembali, tanggal keluar dihapus, dan tautan laporan dilepas."
                  : "Status ayam tetap tersimpan dan masih dihitung kapasitas. Tanggal keluar diisi hari ini dan tautan laporan dilepas."}
              </div>
            )}

            {action === "move" && (
              <p className="text-[11px] text-slate-500">
                Populasi aktif, umur, total tercatat, dan kapasitas kedua kandang dihitung ulang
                otomatis oleh database.
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 py-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed text-sm font-bold px-5 py-2.5 rounded-xl transition ${
                action === "delete"
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : action === "status"
                    ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                    : "bg-primary-600 hover:bg-primary-700 text-white"
              }`}
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <SelectedActionIcon className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? "Memproses..."
                  : `${submitVerb}${qtyValid ? ` ${qty.toLocaleString("id-ID")}` : ""} Ayam`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
