// Date ranges for reports. Dates are YYYY-MM-DD; `to` is EXCLUSIVE (the day after the last day).
import { addDaysISO, todayISO } from "@/lib/dates";
import { addMonths, monthOf } from "@/lib/months";

export const RANGE_PRESETS = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "this-quarter", label: "This quarter" },
  { id: "ytd", label: "Year to date" },
  { id: "last-12", label: "Last 12 months" },
  { id: "last-year", label: "Last year" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom dates" },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]["id"];

export type ReportRange = { preset: RangePreset; from: string; to: string; label: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function resolveRange(preset?: string, fromParam?: string, toParam?: string): ReportRange {
  const today = todayISO();
  const month = monthOf(today);
  const year = Number(today.slice(0, 4));
  const tomorrow = addDaysISO(today, 1);
  const p = (RANGE_PRESETS.some((r) => r.id === preset) ? preset : "ytd") as RangePreset;
  const label = (id: RangePreset) => RANGE_PRESETS.find((r) => r.id === id)!.label;

  switch (p) {
    case "this-month":
      return { preset: p, from: `${month}-01`, to: `${addMonths(month, 1)}-01`, label: label(p) };
    case "last-month":
      return { preset: p, from: `${addMonths(month, -1)}-01`, to: `${month}-01`, label: label(p) };
    case "this-quarter": {
      const q = Math.floor((Number(month.slice(5)) - 1) / 3) * 3 + 1;
      const start = `${year}-${String(q).padStart(2, "0")}`;
      return { preset: p, from: `${start}-01`, to: `${addMonths(start, 3)}-01`, label: label(p) };
    }
    case "last-12":
      return { preset: p, from: `${addMonths(month, -11)}-01`, to: `${addMonths(month, 1)}-01`, label: label(p) };
    case "last-year":
      return { preset: p, from: `${year - 1}-01-01`, to: `${year}-01-01`, label: label(p) };
    case "all":
      return { preset: p, from: "2000-01-01", to: tomorrow, label: label(p) };
    case "custom": {
      const from = fromParam && ISO.test(fromParam) ? fromParam : `${month}-01`;
      const lastDay = toParam && ISO.test(toParam) ? toParam : today;
      const to = addDaysISO(lastDay < from ? from : lastDay, 1);
      return { preset: p, from, to, label: label(p) };
    }
    case "ytd":
    default:
      return { preset: "ytd", from: `${year}-01-01`, to: tomorrow, label: label("ytd") };
  }
}

/** Every month ("YYYY-MM") that overlaps the range, oldest first. */
export function monthsIn(range: { from: string; to: string }): string[] {
  const out: string[] = [];
  const last = monthOf(addDaysISO(range.to, -1));
  for (let m = monthOf(range.from); m <= last && out.length < 240; m = addMonths(m, 1)) out.push(m);
  return out;
}
