import { NextResponse, type NextRequest } from "next/server";
import { calendarItems, GOOGLE_COLOR, type CalendarItem } from "@/lib/data/calendar";
import { googleEventsBetween } from "@/lib/google/calendar";
import { createClient } from "@/lib/supabase/server";

// GET /api/calendar?start=2026-12-01&end=2027-01-05 → everything to draw on the calendar.
// Signed-in only (the proxy also blocks signed-out visitors).
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const start = request.nextUrl.searchParams.get("start")?.slice(0, 10) ?? "";
  const end = request.nextUrl.searchParams.get("end")?.slice(0, 10) ?? "";
  const valid = /^\d{4}-\d{2}-\d{2}$/;
  if (!valid.test(start) || !valid.test(end) || start >= end) {
    return NextResponse.json({ error: "start and end must be dates (YYYY-MM-DD)" }, { status: 400 });
  }
  const [items, google] = await Promise.all([
    calendarItems(start, end),
    // The viewer's own Google events (if connected). If Google is down, the CRM calendar still shows.
    googleEventsBetween(data.claims.sub, start, end).catch((e: Error) => {
      console.error("Google Calendar:", e.message);
      return null;
    }),
  ]);
  for (const g of google ?? []) {
    items.push({
      id: `google:${g.id}`,
      title: g.title,
      start: g.start,
      end: g.end,
      allDay: g.allDay,
      color: GOOGLE_COLOR,
      url: g.url,
      extendedProps: { source: "google", detail: ["Google Calendar (view only)", g.location].filter(Boolean).join(" · ") },
    } satisfies CalendarItem);
  }
  return NextResponse.json(items, {
    headers: { "Cache-Control": "no-store", ...(google === null ? { "X-Google-Calendar": "unavailable" } : {}) },
  });
}
