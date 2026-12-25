import {
  buildAyamExport,
  buildFeedRecapExport,
  buildKandangExport,
  buildMyLogsExport,
  buildProductionExport,
  buildTransactionsExport,
  fetchAyamForExport,
  fetchKandangsForExport,
  fetchProductionLogs,
  fetchTransactionsForExport
} from "./exportData";
import { buildExportFilename, exportWorkbook } from "./excel";

function validateRange(from, to) {
  if (!from || !to) {
    throw new Error("Tanggal awal dan tanggal akhir wajib diisi.");
  }
  if (from > to) {
    throw new Error("Tanggal akhir harus sama atau setelah tanggal awal.");
  }
}

function renameSheets(book, names) {
  return book.sheets.map((sheet) => ({
    ...sheet,
    name: names[sheet.name] || sheet.name
  }));
}

export function buildAllExportSheets({
  role,
  farm,
  member,
  from,
  to,
  logs = [],
  transactions = [],
  ayam = [],
  kandangs = [],
  userId
}) {
  validateRange(from, to);

  const kandangMap = Object.fromEntries((kandangs || []).map((kandang) => [kandang.id, kandang]));
  const fileName = buildExportFilename([
    "ternaktrack",
    "semua",
    farm?.name || "farm",
    from,
    to
  ]);

  if (role === "super_admin") {
    const production = buildProductionExport({
      farm,
      from,
      to,
      filterKandang: "ALL",
      kandangMap,
      logs
    });
    const finance = buildTransactionsExport({
      farm,
      from,
      to,
      filterType: "ALL",
      filterKandang: "ALL",
      kandangMap,
      transactions
    });
    const feed = buildFeedRecapExport({
      farm,
      from,
      to,
      filterKandang: "ALL",
      kandangMap,
      logs
    });
    const ayamBook = buildAyamExport({
      farm,
      kandangLabel: "Semua Kandang",
      statusFilter: "ALL",
      search: "",
      rows: ayam
    });
    const kandangBook = buildKandangExport({ farm, kandangs });

    return {
      fileName,
      sheets: [
        ...renameSheets(production, { Ringkasan: "Ringkasan Produksi" }),
        ...renameSheets(finance, { Ringkasan: "Ringkasan Keuangan" }),
        ...renameSheets(feed, { Ringkasan: "Ringkasan Pakan" }),
        ...renameSheets(ayamBook, { Ringkasan: "Ringkasan Ayam" }),
        ...renameSheets(kandangBook, { Ringkasan: "Ringkasan Kandang" })
      ]
    };
  }

  if (role === "pekerja") {
    if (!userId) {
      throw new Error("Sesi pekerja tidak ditemukan.");
    }

    const myLogs = (logs || []).filter((log) => log.created_by === userId);
    const feed = buildFeedRecapExport({
      farm,
      from,
      to,
      filterKandang: "ALL",
      kandangMap,
      logs
    });
    const myLogsBook = buildMyLogsExport({
      farm,
      workerName: member?.full_name || member?.email || "-",
      from,
      to,
      filterKandang: "ALL",
      kandangMap,
      logs: myLogs
    });

    return {
      fileName,
      sheets: [
        ...renameSheets(feed, { Ringkasan: "Ringkasan Pakan" }),
        ...renameSheets(myLogsBook, {
          Ringkasan: "Ringkasan Riwayat Saya",
          "Rincian Laporan": "Rincian Laporan Saya"
        })
      ]
    };
  }

  throw new Error("Role pengguna tidak dikenali.");
}

export async function exportAllWorkbook({ role, farm, member, from, to, userId }) {
  if (!farm?.id) {
    throw new Error("Data farm belum siap.");
  }

  validateRange(from, to);

  const kandangs = await fetchKandangsForExport({ farmId: farm.id });

  if (role === "super_admin") {
    const [logs, transactions, ayam] = await Promise.all([
      fetchProductionLogs({ farmId: farm.id, from, to, kandangId: "ALL" }),
      fetchTransactionsForExport({
        farmId: farm.id,
        from,
        to,
        kandangId: "ALL",
        type: "ALL"
      }),
      fetchAyamForExport({ farmId: farm.id, kandangId: "ALL", status: "ALL", search: "" })
    ]);

    const workbook = buildAllExportSheets({
      role,
      farm,
      member,
      from,
      to,
      logs,
      transactions,
      ayam,
      kandangs
    });
    await exportWorkbook(workbook);
    return workbook.fileName;
  }

  if (role === "pekerja") {
    const logs = await fetchProductionLogs({
      farmId: farm.id,
      from,
      to,
      kandangId: "ALL"
    });
    const workbook = buildAllExportSheets({
      role,
      farm,
      member,
      from,
      to,
      logs,
      kandangs,
      userId
    });
    await exportWorkbook(workbook);
    return workbook.fileName;
  }

  throw new Error("Role pengguna tidak dikenali.");
}
