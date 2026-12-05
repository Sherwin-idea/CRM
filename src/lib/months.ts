// Month helpers. Months are written "YYYY-MM" in page addresses and stored as the 1st ("YYYY-MM-01").

export function monthOf(dateISO: string): string {
  return dateISO.slice(0, 7);
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** First day of the month, and first day of the NEXT month (end, exclusive). */
export function monthRange(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: `${addMonths(month, 1)}-01` };
}

/** "2026-12" → "December 2026" (or "Dec" / "Dec 2026" when short). */
export function monthLabel(month: string, style: "long" | "short" | "shortYear" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  const opts: Intl.DateTimeFormatOptions =
    style === "long" ? { month: "long", year: "numeric" } : style === "short" ? { month: "short" } : { month: "short", year: "2-digit" };
  return new Intl.DateTimeFormat("en-CA", { ...opts, timeZone: "UTC" }).format(d);
}

/** The last N months ending with `month`, oldest first. */
export function lastMonths(month: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addMonths(month, i - n + 1));
}
