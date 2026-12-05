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

/** Converts a datetime-local value (business time zone) to a UTC ISO timestamp. */
export function localInputToISO(value: string): string {
  // Find the zone's UTC offset at that moment, then shift.
  const asUTC = new Date(`${value}:00Z`);
  const zoned = new Date(asUTC.toLocaleString("en-US", { timeZone: TIME_ZONE }));
  const utc = new Date(asUTC.toLocaleString("en-US", { timeZone: "UTC" }));
  const offsetMs = zoned.getTime() - utc.getTime();
  return new Date(asUTC.getTime() - offsetMs).toISOString();
}
