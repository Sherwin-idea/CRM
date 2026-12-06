import "server-only";
import { addDaysISO, dueStatus, localInputToISO, todayISO, toISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { EVENT_KIND_LABELS, OPEN_DEAL_STAGES, type CalendarEvent, type EventKind } from "@/lib/types";

/** One thing to draw on the calendar (FullCalendar's event shape, plus what it is). */
export type CalendarItem = {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay: boolean;
  color: string;
  textColor?: string;
  url?: string;
  extendedProps: { source: "event" | "task" | "followup" | "deal" | "google"; event?: CalendarEvent; detail?: string };
};

const EVENT_COLORS: Record<EventKind, string> = {
  event: "#475569",
  launch: "#7c3aed",
  meeting: "#2563eb",
  market: "#d97706",
  other: "#64748b",
};
export const LEGEND = [
  { label: "Event / meeting / launch / market", color: EVENT_COLORS.launch },
  { label: "Task due (red if overdue)", color: "#0f766e" },
  { label: "Follow-up", color: "#0891b2" },
  { label: "Deal expected to close", color: "#16a34a" },
];
export const GOOGLE_COLOR = "#9ca3af";
export const GOOGLE_LEGEND = { label: "Your Google Calendar (view only)", color: GOOGLE_COLOR };

/**
 * Everything happening between two dates (YYYY-MM-DD, end exclusive):
 * calendar events, open task deadlines, open follow-ups and open deals' expected close dates.
 */
export async function calendarItems(startDate: string, endDate: string): Promise<CalendarItem[]> {
  const supabase = await createClient();
  const startTs = new Date(`${startDate}T00:00:00Z`);
  startTs.setUTCDate(startTs.getUTCDate() - 1); // a day of slack for time-zone edges
  const endTs = new Date(`${endDate}T00:00:00Z`);
  endTs.setUTCDate(endTs.getUTCDate() + 1);

  const [{ data: events }, { data: tasks }, { data: followUps }, { data: deals }] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .lt("starts_at", endTs.toISOString())
      .or(`ends_at.gte.${startTs.toISOString()},and(ends_at.is.null,starts_at.gte.${startTs.toISOString()})`)
      .limit(1000),
    supabase
      .from("tasks")
      .select("id, title, due_date, status, priority")
      .neq("status", "done")
      .gte("due_date", startDate)
      .lt("due_date", endDate)
      .limit(1000),
    supabase
      .from("interactions")
      .select("id, summary, follow_up_date, contact:contacts(id, first_name, last_name), deal:deals(id, name)")
      .eq("follow_up_done", false)
      .gte("follow_up_date", startDate)
      .lt("follow_up_date", endDate)
      .limit(1000),
    supabase
      .from("deals")
      .select("id, name, expected_close, stage, value_cents")
      .in("stage", OPEN_DEAL_STAGES)
      .gte("expected_close", startDate)
      .lt("expected_close", endDate)
      .limit(1000),
  ]);

  const items: CalendarItem[] = [];

  for (const e of (events ?? []) as CalendarEvent[]) {
    const color = EVENT_COLORS[e.kind];
    if (e.all_day) {
      const first = toISODate(new Date(e.starts_at));
      const last = e.ends_at ? toISODate(new Date(e.ends_at)) : first;
      items.push({
        id: `event:${e.id}`, title: e.title, start: first, end: addDaysISO(last, 1), allDay: true, color,
        extendedProps: { source: "event", event: e, detail: EVENT_KIND_LABELS[e.kind] },
      });
    } else {
      items.push({
        id: `event:${e.id}`, title: e.title, start: e.starts_at, end: e.ends_at ?? undefined, allDay: false, color,
        extendedProps: { source: "event", event: e, detail: EVENT_KIND_LABELS[e.kind] },
      });
    }
  }
  for (const t of tasks ?? []) {
    const overdue = dueStatus(t.due_date!) === "overdue";
    items.push({
      id: `task:${t.id}`, title: `☐ ${t.title}`, start: t.due_date!, allDay: true,
      color: overdue ? "#dc2626" : "#0f766e", url: `/tasks/${t.id}?return=/calendar`,
      extendedProps: { source: "task", detail: overdue ? "Overdue task" : "Task due" },
    });
  }
  type FU = { id: string; summary: string; follow_up_date: string; contact: { id: string; first_name: string; last_name: string | null } | null; deal: { id: string; name: string } | null };
  for (const f of (followUps ?? []) as unknown as FU[]) {
    const who = f.contact ? [f.contact.first_name, f.contact.last_name].filter(Boolean).join(" ") : f.deal?.name ?? "";
    items.push({
      id: `followup:${f.id}`, title: `↩ Follow up: ${who}`, start: f.follow_up_date, allDay: true, color: "#0891b2",
      url: f.contact ? `/contacts/${f.contact.id}` : f.deal ? `/deals/${f.deal.id}` : undefined,
      extendedProps: { source: "followup", detail: f.summary },
    });
  }
  for (const d of deals ?? []) {
    items.push({
      id: `deal:${d.id}`, title: `◎ ${d.name}`, start: d.expected_close!, allDay: true, color: "#16a34a",
      url: `/deals/${d.id}`, extendedProps: { source: "deal", detail: "Deal expected to close" },
    });
  }
  return items;
}

/** Events from now until the end of the day N days from today (for the Home page). */
export async function upcomingEvents(days = 7): Promise<CalendarEvent[]> {
  const supabase = await createClient();
  const now = new Date();
  const until = new Date(localInputToISO(`${addDaysISO(todayISO(), days + 1)}T00:00`));
  const startOfToday = new Date(`${toISODate(now)}T00:00:00Z`);
  startOfToday.setUTCDate(startOfToday.getUTCDate() - 1);
  const { data } = await supabase
    .from("events")
    .select("*")
    .gte("starts_at", startOfToday.toISOString())
    .lt("starts_at", until.toISOString())
    .order("starts_at")
    .limit(20);
  // Keep only events that haven't finished yet.
  return ((data ?? []) as CalendarEvent[]).filter((e) =>
    e.all_day ? toISODate(new Date(e.ends_at ?? e.starts_at)) >= toISODate(now) : new Date(e.ends_at ?? e.starts_at) >= now,
  );
}
