import "server-only";
import { addDaysISO, TIME_ZONE, toISODate } from "@/lib/dates";
import { EVENT_KIND_LABELS, type CalendarEvent } from "@/lib/types";
import { can, getConnection, googleFetch, GoogleApiError } from "./connection";

// Two-way calendar link:
//  • CRM → Google: events added/edited/deleted in the CRM are copied to the creator's Google Calendar
//    (their main calendar), so they get phone reminders. The copy is tagged with the CRM event's id.
//  • Google → CRM: the viewer's own Google events are shown on the CRM calendar, view-only.
//    Copies the CRM made are skipped there, so nothing shows twice.

const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
};

function toGoogle(e: CalendarEvent, appUrl: string | null) {
  const note = [e.description, `${EVENT_KIND_LABELS[e.kind]} from the CRM${appUrl ? `: ${appUrl}/calendar` : ""}`]
    .filter(Boolean)
    .join("\n\n");
  let start: object;
  let end: object;
  if (e.all_day) {
    // Stored as noon on the first/last day; Google wants the day after the last one as the end.
    const first = toISODate(new Date(e.starts_at));
    const last = e.ends_at ? toISODate(new Date(e.ends_at)) : first;
    start = { date: first };
    end = { date: addDaysISO(last, 1) };
  } else {
    const endsAt = e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 3_600_000).toISOString(); // 1 hour if no end
    start = { dateTime: e.starts_at, timeZone: TIME_ZONE };
    end = { dateTime: endsAt, timeZone: TIME_ZONE };
  }
  return {
    summary: e.title,
    description: note,
    location: e.location ?? undefined,
    start,
    end,
    extendedProperties: { private: { crmEventId: e.id } },
  };
}

/**
 * Creates or updates the Google copy of a CRM event in its creator's calendar.
 * Returns the Google event id to store, or null when the creator hasn't connected Google.
 */
export async function pushEvent(
  e: CalendarEvent & { created_by: string | null; google_event_id: string | null },
  appUrl: string | null,
): Promise<string | null> {
  if (!e.created_by) return null;
  const conn = await getConnection(e.created_by);
  if (!can(conn, "calendar")) return null;
  const body = JSON.stringify(toGoogle(e, appUrl));
  const headers = { "Content-Type": "application/json" };

  if (e.google_event_id) {
    try {
      const updated = await googleFetch<GoogleEvent>(e.created_by, `${API}/${encodeURIComponent(e.google_event_id)}`, {
        method: "PUT",
        headers,
        body,
      });
      // Deleted in Google but still in its bin: PUT revives it with status "confirmed".
      return updated.id;
    } catch (err) {
      // Gone from Google (or a different Google account now): make a fresh copy below.
      if (!(err instanceof GoogleApiError && (err.status === 404 || err.status === 410))) throw err;
    }
  }
  const created = await googleFetch<GoogleEvent>(e.created_by, API, { method: "POST", headers, body });
  return created.id;
}

/** Removes the Google copy. Quietly does nothing if it's already gone. */
export async function removeEvent(createdBy: string | null, googleEventId: string | null) {
  if (!createdBy || !googleEventId) return;
  const conn = await getConnection(createdBy);
  if (!can(conn, "calendar")) return;
  try {
    await googleFetch(createdBy, `${API}/${encodeURIComponent(googleEventId)}`, { method: "DELETE" });
  } catch (err) {
    if (!(err instanceof GoogleApiError && (err.status === 404 || err.status === 410))) throw err;
  }
}

export type GoogleItem = { id: string; title: string; start: string; end?: string; allDay: boolean; url?: string; location?: string };

/** The person's own Google events between two dates (YYYY-MM-DD, end exclusive), minus the CRM's copies. */
export async function googleEventsBetween(profileId: string, startDate: string, endDate: string): Promise<GoogleItem[]> {
  const conn = await getConnection(profileId);
  if (!can(conn, "calendar")) return [];
  const startTs = new Date(`${startDate}T00:00:00Z`);
  startTs.setUTCDate(startTs.getUTCDate() - 1);
  const endTs = new Date(`${endDate}T00:00:00Z`);
  endTs.setUTCDate(endTs.getUTCDate() + 1);

  const items: GoogleItem[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 4; page++) {
    const params = new URLSearchParams({
      timeMin: startTs.toISOString(),
      timeMax: endTs.toISOString(),
      singleEvents: "true", // repeating events come back as separate days
      orderBy: "startTime",
      maxResults: "250",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await googleFetch<{ items?: GoogleEvent[]; nextPageToken?: string }>(profileId, `${API}?${params}`);
    for (const g of res.items ?? []) {
      if (g.status === "cancelled" || g.extendedProperties?.private?.crmEventId) continue;
      const allDay = !!g.start?.date;
      const start = g.start?.date ?? g.start?.dateTime;
      if (!start) continue;
      items.push({
        id: g.id,
        title: g.summary || "(busy)",
        start,
        end: g.end?.date ?? g.end?.dateTime,
        allDay,
        url: g.htmlLink,
        location: g.location,
      });
    }
    pageToken = res.nextPageToken;
    if (!pageToken) break;
  }
  return items;
}
