export const AYAM_STATUS_KEYS = ["aktif", "mati", "afkir", "dijual"];

export const AYAM_STATUS_META = {
  aktif: {
    label: "Aktif",
    badge: "bg-emerald-100 text-emerald-800",
    dot: "bg-emerald-500"
  },
  mati: {
    label: "Mati",
    badge: "bg-rose-100 text-rose-800",
    dot: "bg-rose-500"
  },
  afkir: {
    label: "Afkir",
    badge: "bg-amber-100 text-amber-800",
    dot: "bg-amber-600"
  },
  dijual: {
    label: "Dijual",
    badge: "bg-blue-100 text-blue-800",
    dot: "bg-blue-500"
  }
};

export function ageWeeksFromDate(docDate) {
  if (!docDate) return null;
  const start = new Date(`${docDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((today.getTime() - start.getTime()) / 86400000);
  if (diffDays <= 0) return 0;
  return Math.floor(diffDays / 7);
}

export function formatAgeWeeks(docDate) {
  const weeks = ageWeeksFromDate(docDate);
  if (weeks === null) return "-";
  return `${weeks.toLocaleString("id-ID")} mgg`;
}

export function getKandangCapacity(kandang) {
  const max = Number(kandang?.max_population ?? 0);
  const used = Number(kandang?.total_population ?? 0);
  const remaining = Math.max(max - used, 0);
  return {
    max,
    used,
    remaining,
    hasLimit: max > 0,
    isFull: max > 0 && used >= max,
    isOver: max > 0 && used > max
  };
}

export function ayamErrorMessage(err) {
  const code = err?.code;
  const message = err?.message || "";

  if (code === "23505") {
    return "Kode ayam sudah dipakai di farm ini. Gunakan kode lain.";
  }
  if (code === "42501") {
    return "Anda tidak memiliki izin untuk mengubah data ayam.";
  }
  if (code === "42P01") {
    return "Tabel ayam belum tersedia. Jalankan file supabase/migrations/0002_ayam.sql di Supabase SQL Editor.";
  }
  if (code === "42703" && /max_population|total_population/.test(message)) {
    return "Kolom kapasitas kandang belum tersedia. Jalankan file supabase/migrations/0003_kandang_capacity.sql di Supabase SQL Editor.";
  }
  if (code === "23503") {
    return "Kandang yang dipilih tidak ditemukan atau sudah dihapus.";
  }
  if (code === "23514") {
    if (/kapasitas|max_population|total_population/i.test(message)) return message;
    return "Data ayam tidak memenuhi aturan validasi database.";
  }
  return message || "Terjadi kesalahan pada data ayam.";
}
