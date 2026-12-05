// A report table described once, then shown on screen AND exported to CSV from the same definition.

export type ColumnType = "text" | "money" | "int" | "pct" | "date";
export type Column = { key: string; label: string; type: ColumnType };
export type Cell = string | number | null;
export type Row = Record<string, Cell>;

export type ReportTable = {
  id: string; // also the CSV file name
  title: string;
  description?: string;
  columns: Column[];
  rows: Row[];
  totals?: Row; // optional bottom line
  links?: Record<string, (row: Row) => string | null>; // optional per-column links (screen only)
};

/** Money is stored in cents; percentages as numbers like 42.5. */
export function formatCell(value: Cell, type: ColumnType): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (type) {
    case "money":
      return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number(value) / 100);
    case "int":
      return new Intl.NumberFormat("en-CA").format(Number(value));
    case "pct":
      return `${Number(value).toFixed(1)}%`;
    default:
      return String(value);
  }
}

/** CSV-friendly value: plain numbers (dollars with 2 decimals), no currency symbols or thousands separators. */
function csvValue(value: Cell, type: ColumnType): string {
  if (value === null || value === undefined) return "";
  if (type === "money") return (Number(value) / 100).toFixed(2);
  if (type === "pct") return Number(value).toFixed(1);
  return String(value);
}

function escapeCsv(s: string): string {
  // Neutralise spreadsheet formulas in text, and quote anything with commas/quotes/newlines.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(table: ReportTable, meta: string[] = []): string {
  const lines: string[] = [];
  for (const m of meta) lines.push(escapeCsv(m));
  if (meta.length) lines.push("");
  lines.push(table.columns.map((c) => escapeCsv(c.type === "money" ? `${c.label} (CAD)` : c.type === "pct" ? `${c.label} (%)` : c.label)).join(","));
  for (const r of table.rows) lines.push(table.columns.map((c) => escapeCsv(csvValue(r[c.key], c.type))).join(","));
  if (table.totals) lines.push(table.columns.map((c) => escapeCsv(csvValue(table.totals![c.key] ?? null, c.type))).join(","));
  // A byte-order mark so Excel opens accented names correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export const pct = (part: number, whole: number): number | null => (whole ? (part / whole) * 100 : null);
