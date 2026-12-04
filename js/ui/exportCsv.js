/**
 * Exportador reutilizable a formato CSV con BOM UTF-8 (compatible con Excel).
 */

function escapeCsvCell(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Descarga un archivo CSV a partir de columnas y filas.
 * @param {{ filename: string, columns: Array<{label: string, key?: string, getValue?: Function}>, rows: Array<object> }} config
 */
export function exportToCsv({ filename, columns, rows }) {
  const headers = columns.map((col) => escapeCsvCell(col.label)).join(",");
  const lines = rows.map((row) =>
    columns
      .map((col) => {
        const raw = typeof col.getValue === "function" ? col.getValue(row) : row[col.key];
        return escapeCsvCell(raw);
      })
      .join(",")
  );

  // BOM UTF-8 para preservar tildes y ñ al abrir en Microsoft Excel
  const csvContent = `\uFEFF${[headers, ...lines].join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
