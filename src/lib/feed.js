export const KG_PER_SAK = 50;

export function kgToSak(kg) {
  return (Number(kg) || 0) / KG_PER_SAK;
}

export function estimateFeedDaysLeft(kandang) {
  const population = Number(kandang?.current_population || 0);
  if (population <= 0) return null;
  const dailyNeed = population * 0.11;
  return Number(kandang?.feed_stock_kg || 0) / dailyNeed;
}

export function summarizeFeed(logs) {
  const list = Array.isArray(logs) ? logs : [];
  const totalKg = list.reduce((acc, log) => acc + (Number(log.feed_used_kg) || 0), 0);
  const activeDays = new Set(list.map((log) => log.log_date).filter(Boolean)).size;

  return {
    totalKg,
    totalSak: kgToSak(totalKg),
    reportCount: list.length,
    activeDays,
    averagePerDayKg: activeDays > 0 ? totalKg / activeDays : 0
  };
}
