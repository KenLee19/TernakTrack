export function formatRp(num) {
  const value = Number(num) || 0;
  const sign = value < 0 ? "-" : "";
  return sign + "Rp" + Math.abs(Math.round(value)).toLocaleString("id-ID");
}

export function formatShortRp(num) {
  const value = Number(num) || 0;
  if (Math.abs(value) >= 1000000) return (value / 1000000).toFixed(1).replace(".0", "") + " jt";
  if (Math.abs(value) >= 1000) return Math.round(value / 1000) + " rb";
  return String(value);
}

export function formatDayMonth(iso) {
  if (!iso) return "-";
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

export function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export const FARM_TIME_ZONE = "Asia/Jakarta";

export function todayIso(timeZone = FARM_TIME_ZONE) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export function shiftIsoDate(iso, days) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
