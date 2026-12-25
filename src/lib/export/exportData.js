import { supabase } from "../api/supabase";
import { computeFcr, computeHdp } from "../domain/metrics";
import { estimateFeedDaysLeft, kgToSak, summarizeFeed } from "../domain/feed";
import {
  AYAM_STATUS_KEYS,
  AYAM_STATUS_META,
  ageWeeksFromDate,
  getKandangCapacity
} from "../domain/ayam";
import { todayIso } from "../utils/format";
import { computeFarmGradePrices, computeLogEggs } from "../domain/eggs";
import { buildExportFilename } from "./excel";

const FETCH_PAGE_SIZE = 1000;

async function fetchAllPages(createQuery, pageSize = FETCH_PAGE_SIZE) {
  const all = [];
  let start = 0;

  while (true) {
    const { data, error } = await createQuery().range(start, start + pageSize - 1);
    if (error) throw error;

    const rows = data || [];
    all.push(...rows);
    if (rows.length < pageSize) break;
    start += pageSize;
  }

  return all;
}

export function fetchRecapLogs({ farmId, from, to, kandangId }) {
  return fetchAllPages(() => {
    let query = supabase
      .from("daily_logs")
      .select("id, log_date, kandang_id, feed_used_kg")
      .eq("farm_id", farmId)
      .order("log_date", { ascending: false })
      .order("id", { ascending: true });

    if (from) query = query.gte("log_date", from);
    if (to) query = query.lte("log_date", to);
    if (kandangId !== "ALL") query = query.eq("kandang_id", kandangId);

    return query;
  });
}

export function fetchProductionLogs({ farmId, from, to, kandangId }) {
  return fetchAllPages(() => {
    let query = supabase
      .from("daily_logs")
      .select("*")
      .eq("farm_id", farmId)
      .order("log_date", { ascending: false })
      .order("id", { ascending: true });

    if (from) query = query.gte("log_date", from);
    if (to) query = query.lte("log_date", to);
    if (kandangId !== "ALL") query = query.eq("kandang_id", kandangId);

    return query;
  });
}

export function fetchTransactionsForExport({ farmId, from, to, kandangId, type }) {
  return fetchAllPages(() => {
    let query = supabase
      .from("financial_transactions")
      .select("*")
      .eq("farm_id", farmId)
      .order("trx_date", { ascending: false })
      .order("id", { ascending: true });

    if (from) query = query.gte("trx_date", from);
    if (to) query = query.lte("trx_date", to);
    if (kandangId !== "ALL") query = query.eq("kandang_id", kandangId);
    if (type !== "ALL") query = query.eq("type", type);

    return query;
  });
}

export function fetchAyamForExport({ farmId, kandangId, status, search }) {
  const keyword = String(search || "").trim();

  return fetchAllPages(() => {
    let query = supabase
      .from("ayam")
      .select("*, kandang:kandangs(id, name, is_active, max_population, total_population)")
      .eq("farm_id", farmId)
      .order("kode", { ascending: true })
      .order("id", { ascending: true });

    if (kandangId !== "ALL") query = query.eq("kandang_id", kandangId);
    if (status !== "ALL") query = query.eq("status", status);
    if (keyword) query = query.ilike("kode", `%${keyword}%`);

    return query;
  });
}

export function fetchKandangsForExport({ farmId }) {
  return fetchAllPages(() =>
    supabase
      .from("kandangs")
      .select("*")
      .eq("farm_id", farmId)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .order("id", { ascending: true })
  );
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
}

function textOrDash(value) {
  if (value === null || value === undefined || value === "") return "-";
  return value;
}

function sortByDateDesc(rows, dateKey) {
  return [...(rows || [])].sort((a, b) =>
    String(b?.[dateKey] || "").localeCompare(String(a?.[dateKey] || ""))
  );
}

function periodLabel(from, to) {
  if (from && to) return `${from} s.d. ${to}`;
  if (from) return `Sejak ${from}`;
  if (to) return `Sampai ${to}`;
  return "Semua tanggal";
}

function kandangName(kandangId, kandangMap, fallback = "-") {
  if (!kandangId) return fallback;
  return kandangMap?.[kandangId]?.name || fallback;
}

function kandangFilterLabel(filterKandang, kandangMap) {
  if (filterKandang === "ALL") return "Semua Kandang";
  return kandangName(filterKandang, kandangMap, "-");
}

function summaryRows({ title, info, metrics }) {
  return [
    [title],
    [],
    ...info.map(([label, value]) => [label, value]),
    [],
    ["Metrik", "Nilai"],
    ...metrics
  ];
}

const SUMMARY_WIDTHS = [40, 34];

export function buildFeedRecapExport({ farm, from, to, filterKandang, kandangMap, logs }) {
  const list = sortByDateDesc(logs, "log_date");
  const summary = summarizeFeed(list);
  const feedPrice = Number(farm?.default_feed_price_per_kg || 0);
  const totalCost = summary.totalKg * feedPrice;

  const byKandang = new Map();
  list.forEach((log) => {
    const current = byKandang.get(log.kandang_id) || {
      id: log.kandang_id,
      name: kandangName(log.kandang_id, kandangMap, "Kandang tidak aktif"),
      totalKg: 0,
      reportCount: 0
    };
    current.totalKg += Number(log.feed_used_kg || 0);
    current.reportCount += 1;
    byKandang.set(log.kandang_id, current);
  });

  const breakdown = [...byKandang.values()].sort((a, b) => b.totalKg - a.totalKg);

  return {
    fileName: buildExportFilename([
      "ternaktrack",
      "rekap-pakan",
      farm?.name || "farm",
      from || "awal",
      to || "akhir"
    ]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Rekap Pakan",
          info: [
            ["Farm", farm?.name || "-"],
            ["Tanggal Export (WIB)", todayIso()],
            ["Periode", periodLabel(from, to)],
            ["Filter Kandang", kandangFilterLabel(filterKandang, kandangMap)]
          ],
          metrics: [
            ["Total Pakan (kg)", round(summary.totalKg, 2)],
            ["Total Pakan (sak)", round(summary.totalSak, 2)],
            ["Jumlah Laporan", summary.reportCount],
            ["Hari Tercatat", summary.activeDays],
            ["Rata-rata per Hari (kg)", round(summary.averagePerDayKg, 2)],
            ["Harga Pakan (Rp/kg)", feedPrice],
            ["Estimasi Biaya Pakan (Rp)", Math.round(totalCost)]
          ]
        })
      },
      {
        name: "Pakan per Kandang",
        autoFilter: true,
        widths: [30, 18, 18, 16, 16],
        rows: [
          ["Kandang", "Total Pakan (kg)", "Total Pakan (sak)", "Jumlah Laporan", "Kontribusi (%)"],
          ...breakdown.map((item) => [
            item.name,
            round(item.totalKg, 2),
            round(kgToSak(item.totalKg), 2),
            item.reportCount,
            summary.totalKg > 0 ? round((item.totalKg / summary.totalKg) * 100, 2) : 0
          ])
        ]
      },
      {
        name: "Rincian Pakan",
        autoFilter: true,
        widths: [14, 30, 16, 16],
        rows: [
          ["Tanggal", "Kandang", "Pakan (kg)", "Pakan (sak)"],
          ...list.map((log) => {
            const kg = Number(log.feed_used_kg || 0);
            return [
              log.log_date,
              kandangName(log.kandang_id, kandangMap, "Kandang tidak aktif"),
              round(kg, 2),
              round(kgToSak(kg), 2)
            ];
          })
        ]
      }
    ]
  };
}

export function buildProductionExport({ farm, from, to, filterKandang, kandangMap, logs }) {
  const list = sortByDateDesc(logs, "log_date");
  const farmPrices = computeFarmGradePrices(farm);
  let butir = 0;
  let gradeA = 0;
  let gradeB = 0;
  let gradeC = 0;
  let nilaiTelur = 0;
  let kg = 0;
  let pakan = 0;
  let ops = 0;
  let mati = 0;
  let afkir = 0;
  let hdpSum = 0;
  let hdpCount = 0;
  let fcrSum = 0;
  let fcrCount = 0;

  const detail = list.map((log) => {
    const k = kandangMap?.[log.kandang_id];
    const pop = Number(k?.current_population || 0);
    const egg = computeLogEggs(log, farmPrices);
    const good = egg.goodPcs;
    const eggKg = Number(log.eggs_weight_kg || 0);
    const feedKg = Number(log.feed_used_kg || 0);
    const mortality = Number(log.mortality_count || 0);
    const culled = Number(log.culled_count || 0);
    const extraCost = Number(log.extra_cost_rp || 0);
    const hdp = pop > 0 ? computeHdp(good, pop) : null;
    const fcr = eggKg > 0 ? computeFcr(feedKg, eggKg) : null;

    butir += egg.totalPcs;
    gradeA += egg.counts.A;
    gradeB += egg.counts.B;
    gradeC += egg.counts.C;
    nilaiTelur += egg.totalValue;
    kg += eggKg;
    pakan += feedKg;
    ops += extraCost;
    mati += mortality;
    afkir += culled;
    if (hdp !== null) {
      hdpSum += hdp;
      hdpCount += 1;
    }
    if (fcr !== null) {
      fcrSum += fcr;
      fcrCount += 1;
    }

    return [
      log.log_date,
      k?.name || "-",
      egg.counts.A,
      egg.counts.B,
      egg.counts.C,
      round(eggKg, 2),
      Math.round(egg.prices.A),
      Math.round(egg.prices.B),
      Math.round(egg.prices.C),
      Math.round(egg.totalValue),
      round(feedKg, 2),
      round(kgToSak(feedKg), 2),
      hdp === null ? "-" : round(hdp, 2),
      fcr === null ? "-" : round(fcr, 2),
      mortality,
      culled,
      mortality + culled,
      extraCost,
      textOrDash(log.notes)
    ];
  });

  return {
    fileName: buildExportFilename([
      "ternaktrack",
      "produksi",
      farm?.name || "farm",
      from || "awal",
      to || "akhir"
    ]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Produksi",
          info: [
            ["Farm", farm?.name || "-"],
            ["Tanggal Export (WIB)", todayIso()],
            ["Periode", periodLabel(from, to)],
            ["Filter Kandang", kandangFilterLabel(filterKandang, kandangMap)]
          ],
          metrics: [
            ["Jumlah Laporan", list.length],
            ["Total Telur (kg)", round(kg, 2)],
            ["Total Telur (butir)", butir],
            ["Grade A (butir)", gradeA],
            ["Grade B (butir)", gradeB],
            ["Grade C (butir)", gradeC],
            ["Harga Grade A (Rp/kg)", Math.round(farmPrices.A)],
            ["Harga Grade B (Rp/kg)", Math.round(farmPrices.B)],
            ["Harga Grade C (Rp/kg)", Math.round(farmPrices.C)],
            ["Estimasi Nilai Telur (Rp)", Math.round(nilaiTelur)],
            ["Total Pakan (kg)", round(pakan, 2)],
            ["Total Pakan (sak)", round(kgToSak(pakan), 2)],
            ["Rata-rata HDP (%)", hdpCount > 0 ? round(hdpSum / hdpCount, 2) : 0],
            ["Rata-rata FCR", fcrCount > 0 ? round(fcrSum / fcrCount, 2) : 0],
            ["Total Mati (ekor)", mati],
            ["Total Afkir (ekor)", afkir],
            ["Total Mati/Afkir (ekor)", mati + afkir],
            ["Biaya Operasional (Rp)", Math.round(ops)]
          ]
        })
      },
      {
        name: "Rincian Produksi",
        autoFilter: true,
        widths: [14, 26, 14, 14, 14, 16, 16, 16, 16, 18, 14, 14, 11, 11, 12, 12, 16, 18, 32],
        rows: [
          [
            "Tanggal",
            "Kandang",
            "Grade A (butir)",
            "Grade B (butir)",
            "Grade C (butir)",
            "Berat Telur (kg)",
            "Harga A (Rp/kg)",
            "Harga B (Rp/kg)",
            "Harga C (Rp/kg)",
            "Nilai Telur (Rp)",
            "Pakan (kg)",
            "Pakan (sak)",
            "HDP (%)",
            "FCR",
            "Mati (ekor)",
            "Afkir (ekor)",
            "Mati/Afkir (ekor)",
            "Biaya Ops (Rp)",
            "Catatan"
          ],
          ...detail
        ]
      }
    ]
  };
}

export function buildTransactionsExport({
  farm,
  from,
  to,
  filterType,
  filterKandang,
  kandangMap,
  transactions
}) {
  const list = sortByDateDesc(transactions, "trx_date");
  let masuk = 0;
  let keluar = 0;
  let masukCount = 0;
  let keluarCount = 0;

  const detail = list.map((trx) => {
    const amount = Number(trx.amount_rp || 0);
    const isIncome = trx.type === "PEMASUKAN";

    if (isIncome) {
      masuk += amount;
      masukCount += 1;
    } else if (trx.type === "PENGELUARAN") {
      keluar += amount;
      keluarCount += 1;
    }

    return [
      trx.trx_date,
      isIncome ? "Pemasukan" : "Pengeluaran",
      textOrDash(trx.category),
      trx.kandang_id ? kandangName(trx.kandang_id, kandangMap, "-") : "Umum",
      Math.round(Math.abs(amount)),
      textOrDash(trx.description)
    ];
  });

  const typeLabel =
    filterType === "ALL"
      ? "Semua Jenis"
      : filterType === "PEMASUKAN"
        ? "Pemasukan"
        : "Pengeluaran";

  return {
    fileName: buildExportFilename([
      "ternaktrack",
      "keuangan",
      farm?.name || "farm",
      from || "awal",
      to || "akhir"
    ]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Keuangan",
          info: [
            ["Farm", farm?.name || "-"],
            ["Tanggal Export (WIB)", todayIso()],
            ["Periode", periodLabel(from, to)],
            ["Filter Jenis", typeLabel],
            ["Filter Kandang", kandangFilterLabel(filterKandang, kandangMap)]
          ],
          metrics: [
            ["Jumlah Transaksi", list.length],
            ["Transaksi Pemasukan", masukCount],
            ["Transaksi Pengeluaran", keluarCount],
            ["Total Pemasukan (Rp)", Math.round(masuk)],
            ["Total Pengeluaran (Rp)", Math.round(keluar)],
            ["Selisih Kas (Rp)", Math.round(masuk - keluar)]
          ]
        })
      },
      {
        name: "Rincian Transaksi",
        autoFilter: true,
        widths: [14, 14, 22, 28, 16, 36],
        rows: [
          ["Tanggal", "Jenis", "Kategori", "Kandang", "Nominal (Rp)", "Keterangan"],
          ...detail
        ]
      }
    ]
  };
}

export function buildMyLogsExport({
  farm,
  workerName,
  from,
  to,
  filterKandang,
  kandangMap,
  logs
}) {
  const list = sortByDateDesc(logs, "log_date");
  const farmPrices = computeFarmGradePrices(farm);
  let butir = 0;
  let gradeA = 0;
  let gradeB = 0;
  let gradeC = 0;
  let nilaiTelur = 0;
  let kg = 0;
  let pakan = 0;
  let mati = 0;
  let afkir = 0;
  let hdpSum = 0;
  let hdpCount = 0;

  const detail = list.map((log) => {
    const k = kandangMap?.[log.kandang_id];
    const pop = Number(k?.current_population || 0);
    const egg = computeLogEggs(log, farmPrices);
    const good = egg.goodPcs;
    const eggKg = Number(log.eggs_weight_kg || 0);
    const feedKg = Number(log.feed_used_kg || 0);
    const mortality = Number(log.mortality_count || 0);
    const culled = Number(log.culled_count || 0);
    const hdp = pop > 0 ? computeHdp(good, pop) : null;
    const fcr = eggKg > 0 ? computeFcr(feedKg, eggKg) : null;

    butir += egg.totalPcs;
    gradeA += egg.counts.A;
    gradeB += egg.counts.B;
    gradeC += egg.counts.C;
    nilaiTelur += egg.totalValue;
    kg += eggKg;
    pakan += feedKg;
    mati += mortality;
    afkir += culled;
    if (hdp !== null) {
      hdpSum += hdp;
      hdpCount += 1;
    }

    return [
      log.log_date,
      k?.name || "-",
      egg.counts.A,
      egg.counts.B,
      egg.counts.C,
      round(eggKg, 2),
      Math.round(egg.totalValue),
      round(feedKg, 2),
      round(kgToSak(feedKg), 2),
      hdp === null ? "-" : round(hdp, 2),
      fcr === null ? "-" : round(fcr, 2),
      mortality,
      culled,
      mortality + culled,
      textOrDash(log.notes)
    ];
  });

  return {
    fileName: buildExportFilename([
      "ternaktrack",
      "riwayat-saya",
      farm?.name || "farm",
      from || "awal",
      to || "akhir"
    ]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Riwayat Laporan Saya",
          info: [
            ["Farm", farm?.name || "-"],
            ["Pekerja", textOrDash(workerName)],
            ["Tanggal Export (WIB)", todayIso()],
            ["Periode", periodLabel(from, to)],
            ["Filter Kandang", kandangFilterLabel(filterKandang, kandangMap)]
          ],
          metrics: [
            ["Jumlah Laporan", list.length],
            ["Total Telur (kg)", round(kg, 2)],
            ["Total Telur (butir)", butir],
            ["Grade A (butir)", gradeA],
            ["Grade B (butir)", gradeB],
            ["Grade C (butir)", gradeC],
            ["Estimasi Nilai Telur (Rp)", Math.round(nilaiTelur)],
            ["Total Pakan (kg)", round(pakan, 2)],
            ["Total Pakan (sak)", round(kgToSak(pakan), 2)],
            ["Rata-rata HDP (%)", hdpCount > 0 ? round(hdpSum / hdpCount, 2) : 0],
            ["Total Mati (ekor)", mati],
            ["Total Afkir (ekor)", afkir],
            ["Total Mati/Afkir (ekor)", mati + afkir]
          ]
        })
      },
      {
        name: "Rincian Laporan",
        autoFilter: true,
        widths: [14, 26, 14, 14, 14, 16, 18, 14, 14, 11, 11, 12, 12, 16, 32],
        rows: [
          [
            "Tanggal",
            "Kandang",
            "Grade A (butir)",
            "Grade B (butir)",
            "Grade C (butir)",
            "Berat Telur (kg)",
            "Nilai Telur (Rp)",
            "Pakan (kg)",
            "Pakan (sak)",
            "HDP (%)",
            "FCR",
            "Mati (ekor)",
            "Afkir (ekor)",
            "Mati/Afkir (ekor)",
            "Catatan"
          ],
          ...detail
        ]
      }
    ]
  };
}

export function buildAyamExport({ farm, kandangLabel, statusFilter, search, rows }) {
  const list = [...(rows || [])];
  const counts = Object.fromEntries(AYAM_STATUS_KEYS.map((status) => [status, 0]));
  list.forEach((item) => {
    if (Object.prototype.hasOwnProperty.call(counts, item.status)) {
      counts[item.status] += 1;
    }
  });

  const statusLabel =
    statusFilter === "ALL"
      ? "Semua Status"
      : AYAM_STATUS_META[statusFilter]?.label || statusFilter;

  return {
    fileName: buildExportFilename(["ternaktrack", "ayam", farm?.name || "farm", todayIso()]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Data Ayam",
          info: [
            ["Farm", farm?.name || "-"],
            ["Tanggal Export (WIB)", todayIso()],
            ["Filter Kandang", kandangLabel || "Semua Kandang"],
            ["Filter Status", statusLabel],
            ["Pencarian Kode", search ? String(search) : "Semua"]
          ],
          metrics: [
            ["Total Ayam", list.length],
            ["Ayam Aktif", counts.aktif],
            ["Ayam Mati", counts.mati],
            ["Ayam Afkir", counts.afkir],
            ["Ayam Dijual", counts.dijual]
          ]
        })
      },
      {
        name: "Rincian Ayam",
        autoFilter: true,
        widths: [18, 28, 14, 18, 16, 14, 18, 32],
        rows: [
          [
            "Kode",
            "Kandang",
            "Jenis",
            "Tanggal Masuk (DOC)",
            "Umur (minggu)",
            "Status",
            "Tanggal Keluar",
            "Catatan"
          ],
          ...list.map((item) => {
            const weeks = ageWeeksFromDate(item.doc_date);
            return [
              item.kode,
              item.kandang?.name || "-",
              textOrDash(item.jenis),
              textOrDash(item.doc_date),
              weeks === null ? "-" : weeks,
              AYAM_STATUS_META[item.status]?.label || textOrDash(item.status),
              textOrDash(item.tanggal_keluar),
              textOrDash(item.catatan)
            ];
          })
        ]
      }
    ]
  };
}

export function buildKandangExport({ farm, kandangs }) {
  const list = [...(kandangs || [])].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );
  let population = 0;
  let stock = 0;
  let critical = 0;
  let totalRecorded = 0;
  let totalCapacity = 0;

  const detail = list.map((kandang) => {
    const capacity = getKandangCapacity(kandang);
    const daysLeft = estimateFeedDaysLeft(kandang);
    const kandangPopulation = Number(kandang.current_population || 0);
    const kandangStock = Number(kandang.feed_stock_kg || 0);
    const isCritical = daysLeft !== null && daysLeft < 3.5;
    const stockStatus =
      kandangPopulation <= 0 ? "Populasi Kosong" : isCritical ? "Kritis" : "Aman";

    population += kandangPopulation;
    stock += kandangStock;
    totalRecorded += capacity.used;
    totalCapacity += capacity.max;
    if (isCritical) critical += 1;

    return [
      kandang.name,
      kandang.age_weeks ?? "-",
      kandangPopulation,
      capacity.used,
      capacity.hasLimit ? capacity.max : "-",
      capacity.hasLimit ? capacity.remaining : "-",
      round(kandangStock, 2),
      round(kgToSak(kandangStock), 2),
      daysLeft === null ? "-" : round(daysLeft, 2),
      stockStatus
    ];
  });

  return {
    fileName: buildExportFilename([
      "ternaktrack",
      "kandang",
      farm?.name || "farm",
      todayIso()
    ]),
    sheets: [
      {
        name: "Ringkasan",
        widths: SUMMARY_WIDTHS,
        rows: summaryRows({
          title: "Ringkasan Data Kandang",
          info: [
            ["Farm", farm?.name || "-"],
            ["Tanggal Export (WIB)", todayIso()]
          ],
          metrics: [
            ["Jumlah Kandang Aktif", list.length],
            ["Total Populasi Aktif (ekor)", population],
            ["Total Ayam Tercatat (ekor)", totalRecorded],
            ["Total Kapasitas Maksimal (ekor)", totalCapacity],
            ["Total Stok Pakan (kg)", round(stock, 2)],
            ["Total Stok Pakan (sak)", round(kgToSak(stock), 2)],
            ["Kandang Stok Kritis", critical]
          ]
        })
      },
      {
        name: "Daftar Kandang",
        autoFilter: true,
        widths: [28, 14, 18, 18, 20, 18, 18, 18, 24, 16],
        rows: [
          [
            "Kandang",
            "Umur (minggu)",
            "Populasi Aktif (ekor)",
            "Total Tercatat (ekor)",
            "Kapasitas Maksimal (ekor)",
            "Sisa Kapasitas (ekor)",
            "Stok Pakan (kg)",
            "Stok Pakan (sak)",
            "Estimasi Ketahanan Pakan (hari)",
            "Status Stok Pakan"
          ],
          ...detail
        ]
      }
    ]
  };
}
