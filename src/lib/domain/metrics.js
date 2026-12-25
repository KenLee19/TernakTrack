import { formatDayMonth, shiftIsoDate, todayIso } from "../utils/format";
import { computeLogEggs, resolveGradePrices } from "./eggs";

function resolveDashboardPrices(eggPrices, eggPrice) {
  if (eggPrices) return resolveGradePrices(eggPrices);
  if (eggPrice) {
    const price = Number(eggPrice) || 0;
    return resolveGradePrices(
      { A: price, B: price * 0.95, C: price * 0.85 },
      {}
    );
  }
  return resolveGradePrices({});
}

export function computeHdp(goodPcs, population) {
  const pop = Number(population) || 0;
  const pcs = Number(goodPcs) || 0;
  return pop > 0 ? (pcs / pop) * 100 : 0;
}

export function computeFcr(feedKg, eggKg) {
  const eggs = Number(eggKg) || 0;
  const feed = Number(feedKg) || 0;
  return eggs > 0 ? feed / eggs : 0;
}

export function buildDateRange(days) {
  const today = todayIso();
  const dates = [];
  for (let i = days - 1; i >= 0; i--) {
    dates.push(shiftIsoDate(today, -i));
  }
  return dates;
}

export function computeDashboard({ logs, transactions, kandangs, filterKandang, filterDays, feedPrice, eggPrices, eggPrice }) {
  const targetDates = buildDateRange(filterDays);
  const prices = resolveDashboardPrices(eggPrices, eggPrice);

  const filteredLogs = logs.filter(
    (l) => targetDates.includes(l.log_date) && (filterKandang === "ALL" || l.kandang_id === filterKandang)
  );
  const filteredTrx = transactions.filter(
    (t) => targetDates.includes(t.trx_date) && (filterKandang === "ALL" || !t.kandang_id || t.kandang_id === filterKandang)
  );

  const totalPop =
    filterKandang === "ALL"
      ? kandangs.reduce((acc, k) => acc + Number(k.current_population || 0), 0)
      : Number(kandangs.find((k) => k.id === filterKandang)?.current_population || 0);

  const latestDate =
    filteredLogs.length > 0
      ? [...filteredLogs].sort((a, b) => a.log_date.localeCompare(b.log_date)).slice(-1)[0].log_date
      : targetDates[targetDates.length - 1];
  const latestLogs = filteredLogs.filter((l) => l.log_date === latestDate);
  const latestKg = latestLogs.reduce((a, l) => a + Number(l.eggs_weight_kg || 0), 0);
  const latestEgg = latestLogs.reduce(
    (acc, l) => {
      const egg = computeLogEggs(l, prices);
      acc.totalPcs += egg.totalPcs;
      acc.goodPcs += egg.goodPcs;
      acc.totalValue += egg.totalValue;
      acc.A += egg.counts.A;
      acc.B += egg.counts.B;
      acc.C += egg.counts.C;
      return acc;
    },
    { totalPcs: 0, goodPcs: 0, totalValue: 0, A: 0, B: 0, C: 0 }
  );
  const latestButir = latestEgg.totalPcs;
  const latestGoodButir = latestEgg.goodPcs;
  const latestHdp = computeHdp(latestGoodButir, totalPop);
  const latestGradeTotals = { A: latestEgg.A, B: latestEgg.B, C: latestEgg.C };

  const periodTelurKg = filteredLogs.reduce((a, l) => a + Number(l.eggs_weight_kg || 0), 0);
  const periodEggValue = filteredLogs.reduce(
    (a, l) => a + computeLogEggs(l, prices).totalValue,
    0
  );
  const periodPakanKg = filteredLogs.reduce((a, l) => a + Number(l.feed_used_kg || 0), 0);
  const periodBiayaLain = filteredLogs.reduce((a, l) => a + Number(l.extra_cost_rp || 0), 0);
  const periodMortalitas = filteredLogs.reduce(
    (a, l) => a + Number(l.mortality_count || 0) + Number(l.culled_count || 0),
    0
  );

  const trxIn = filteredTrx.filter((t) => t.type === "PEMASUKAN").reduce((a, t) => a + Number(t.amount_rp || 0), 0);
  const trxOut = filteredTrx.filter((t) => t.type === "PENGELUARAN").reduce((a, t) => a + Number(t.amount_rp || 0), 0);

  const estPendapatan = trxIn > 0 ? trxIn : periodEggValue;
  const totalPengeluaran = periodPakanKg * feedPrice + periodBiayaLain + trxOut;
  const margin = estPendapatan - totalPengeluaran;
  const avgFcr = computeFcr(periodPakanKg, periodTelurKg);
  const hpp = periodTelurKg > 0 ? totalPengeluaran / periodTelurKg : 0;

  const alerts = [];
  kandangs.forEach((k) => {
    const kLast = logs
      .filter((l) => l.kandang_id === k.id)
      .sort((a, b) => a.log_date.localeCompare(b.log_date))
      .slice(-1)[0];

    if (kLast && k.current_population > 0) {
      const lastEgg = computeLogEggs(kLast, prices);
      const hdp = computeHdp(lastEgg.goodPcs, k.current_population);
      const fcr = computeFcr(kLast.feed_used_kg, kLast.eggs_weight_kg);
      if (hdp < 76) alerts.push(`${k.name}: HDP turun ke ${hdp.toFixed(1)}% (target minimal 76%).`);
      if (fcr > 2.35) alerts.push(`${k.name}: FCR naik ke ${fcr.toFixed(2)}. Cek potensi pakan boros.`);
    }

    const dailyNeed = k.current_population * 0.11;
    const daysLeft = dailyNeed > 0 ? k.feed_stock_kg / dailyNeed : 99;
    if (daysLeft < 3.5) alerts.push(`Stok pakan ${k.name} tersisa ${k.feed_stock_kg} kg (~${daysLeft.toFixed(1)} hari).`);
  });

  return {
    targetDates,
    filteredLogs,
    filteredTrx,
    alerts,
    kpis: {
      latestKg,
      latestButir,
      latestGoodButir,
      latestGradeTotals,
      latestValue: latestEgg.totalValue,
      latestHdp,
      avgFcr,
      periodPakanKg,
      periodEggValue,
      estPendapatan,
      totalPengeluaran,
      margin,
      hpp,
      totalPop,
      periodMortalitas,
      eggPrices: prices
    }
  };
}

export function buildChartSeries({ targetDates, filteredLogs, filteredTrx, population, eggPrices, eggPrice, feedPrice }) {
  const labels = targetDates.map(formatDayMonth);
  const popRef = population || 1;
  const prices = resolveDashboardPrices(eggPrices, eggPrice);
  const prodKg = [];
  const eggValueArr = [];
  const hdpArr = [];
  const pendArr = [];
  const pengArr = [];

  targetDates.forEach((tgl) => {
    const dLogs = filteredLogs.filter((l) => l.log_date === tgl);
    const dTrx = filteredTrx.filter((t) => t.trx_date === tgl);
    const kg = dLogs.reduce((a, b) => a + Number(b.eggs_weight_kg || 0), 0);
    const eggDay = dLogs.reduce(
      (acc, log) => {
        const egg = computeLogEggs(log, prices);
        acc.goodPcs += egg.goodPcs;
        acc.value += egg.totalValue;
        return acc;
      },
      { goodPcs: 0, value: 0 }
    );
    const pakan = dLogs.reduce((a, b) => a + Number(b.feed_used_kg || 0), 0);
    const biaya = dLogs.reduce((a, b) => a + Number(b.extra_cost_rp || 0), 0);

    const tIn = dTrx.filter((t) => t.type === "PEMASUKAN").reduce((a, t) => a + Number(t.amount_rp || 0), 0);
    const tOut = dTrx.filter((t) => t.type === "PENGELUARAN").reduce((a, t) => a + Number(t.amount_rp || 0), 0);

    prodKg.push(Number(kg.toFixed(1)));
    eggValueArr.push(Math.round(eggDay.value));
    hdpArr.push(Number(computeHdp(eggDay.goodPcs, popRef).toFixed(1)));
    pendArr.push(tIn > 0 ? tIn : eggDay.value);
    pengArr.push(Math.round(pakan * feedPrice + biaya + tOut));
  });

  return { labels, prodKg, eggValueArr, hdpArr, pendArr, pengArr };
}
