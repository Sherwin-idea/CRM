// Date helpers. "Today" means today in our business time zone, not the server's (servers run on UTC).
// Set NEXT_PUBLIC_APP_TIME_ZONE (e.g. "America/Toronto") in .env.local and Vercel to change it.

export const TIME_ZONE = process.env.NEXT_PUBLIC_APP_TIME_ZONE || "America/Edmonton";

/** Today's date as YYYY-MM-DD in the business time zone. */
export function todayISO(): string {
  return toISODate(new Date());
}

export function toISODate(d: Date): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Timestamp (ms) of exactly N days ago — e.g. "hide things closed more than 14 days ago". */
export function daysAgoMs(days: number): number {
  return Date.now() - days * 86_400_000;
}

export type DueStatus = "overdue" | "today" | "week" | "later";

/** Classifies a due date (YYYY-MM-DD) for highlighting across the app. */
export function dueStatus(dateISO: string): DueStatus {
  const today = todayISO();
  if (dateISO < today) return "overdue";
  if (dateISO === today) return "today";
  if (dateISO <= addDaysISO(today, 7)) return "week";
  return "later";
}

export const DUE_LABELS: Record<DueStatus, string> = {
  overdue: "Overdue",
  today: "Due today",
  week: "This week",
  later: "Upcoming",
};

/** e.g. "Dec 4, 2026" (date-only values like follow-up dates). */
export function formatDate(dateISO: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateISO}T12:00:00Z`));
}

/** e.g. "Dec 4, 2026, 3:05 p.m." for timestamps, shown in the business time zone. */
export function formatDateTime(timestamp: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(timestamp));
}

/** Value for an <input type="datetime-local"> showing "now" in the business time zone. */
export function nowLocalInput(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** How far the business time zone is ahead of UTC at a given moment, in ms (e.g. −6 h → −21600000). */
function zoneOffsetMs(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const wallClockAsUTC = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return wallClockAsUTC - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Converts a datetime-local value ("2026-12-12T14:00", in the business time zone) to a UTC ISO timestamp.
 * The offset is measured twice — the second time at the actual result — so times on the days the clocks
 * change (daylight saving) come out right.
 */
export function localInputToISO(value: string): string {
  const wallClock = new Date(`${value}:00Z`).getTime();
  let utc = wallClock - zoneOffsetMs(new Date(wallClock));
  utc = wallClock - zoneOffsetMs(new Date(utc));
  return new Date(utc).toISOString();
}
