const EXCEL_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function sanitizeFilenamePart(value) {
  return String(value ?? "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildExportFilename(parts) {
  const name = (Array.isArray(parts) ? parts : [parts])
    .map(sanitizeFilenamePart)
    .filter(Boolean)
    .join("-");

  return `${name || "export"}.xlsx`;
}

function uniqueSheetName(name, used) {
  const base = (String(name || "Sheet").replace(/[\\/?*[\]:]/g, " ").trim() || "Sheet").slice(
    0,
    31
  );
  let candidate = base;
  let counter = 2;

  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }

  used.add(candidate.toLowerCase());
  return candidate;
}

function columnCount(rows, fallback = 1) {
  return rows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), fallback);
}

function applyAutoFilter(ws, XLSX, rows) {
  if (rows.length < 2) return;
  const cols = columnCount(rows);
  if (cols < 2) return;

  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: rows.length - 1, c: cols - 1 }
    })
  };
}

export async function exportWorkbook({ fileName, sheets }) {
  if (!Array.isArray(sheets) || sheets.length === 0) {
    throw new Error("Workbook tidak memiliki sheet untuk diekspor.");
  }

  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const usedNames = new Set();

  sheets.forEach((sheet) => {
    const rows =
      Array.isArray(sheet.rows) && sheet.rows.length > 0 ? sheet.rows : [["Tidak ada data"]];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const cols = columnCount(rows, sheet.widths?.length || 1);

    if (Array.isArray(sheet.widths) && sheet.widths.length > 0) {
      ws["!cols"] = Array.from({ length: Math.max(cols, sheet.widths.length) }, (_, index) => ({
        wch: sheet.widths[index] ?? 16
      }));
    }

    if (sheet.autoFilter) applyAutoFilter(ws, XLSX, rows);

    const sheetName = uniqueSheetName(sheet.name, usedNames);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  const data = XLSX.write(wb, { bookType: "xlsx", type: "array", compression: true });
  const blob = new Blob([data], { type: EXCEL_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const baseName = String(fileName || "export.xlsx");
  const downloadName = baseName.toLowerCase().endsWith(".xlsx") ? baseName : `${baseName}.xlsx`;

  try {
    link.href = url;
    link.download = downloadName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return downloadName;
}
