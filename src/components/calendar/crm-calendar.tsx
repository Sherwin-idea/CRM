"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { DateSelectArg, EventClickArg, EventSourceFuncArg } from "@fullcalendar/core";
import { CalendarPlusIcon, ListTodoIcon } from "lucide-react";
import { toast } from "sonner";
import { EventDialog, type EventDraft } from "@/components/calendar/event-dialog";
import { ButtonLink } from "@/components/button-link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/dates";
import type { CalendarItem } from "@/lib/data/calendar";

type Option = { id: string; label: string };

const PHONE_QUERY = "(max-width: 767px)";
function subscribePhone(onChange: () => void) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Local "YYYY-MM-DD" of a Date FullCalendar hands us (FullCalendar works in the browser's time zone). */
function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function hm(d: Date) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function CrmCalendar({ links, legend }: { links: { contacts: Option[]; deals: Option[]; products: Option[] }; legend: { label: string; color: string }[] }) {
  const router = useRouter();
  const calRef = useRef<FullCalendar>(null);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  // Date clicked → "add what?" dialog. The date is kept while the dialog animates closed.
  const [pickedDate, setPickedDate] = useState<string>("");
  const [pickOpen, setPickOpen] = useState(false);
  // Screen size is only known in the browser (null while rendering on the server).
  const isPhone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => null,
  );

  const load = useCallback(async (info: EventSourceFuncArg, ok: (items: CalendarItem[]) => void, fail: (e: Error) => void) => {
    try {
      const res = await fetch(`/api/calendar?start=${ymd(info.start)}&end=${ymd(info.end)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Calendar didn't load (${res.status})`);
      if (res.headers.get("X-Google-Calendar") === "unavailable") {
        toast.warning("Couldn't load your Google Calendar events right now.", { id: "google-calendar" });
      }
      ok(await res.json());
    } catch (e) {
      toast.error((e as Error).message);
      fail(e as Error);
    }
  }, []);

  const refresh = useCallback(() => {
    setDraft(null);
    calRef.current?.getApi().refetchEvents();
    router.refresh();
  }, [router]);

  function onEventClick(arg: EventClickArg) {
    arg.jsEvent.preventDefault();
    const props = arg.event.extendedProps as CalendarItem["extendedProps"];
    if (props.source === "event" && props.event) setDraft({ event: props.event });
    else if (props.source === "google" && arg.event.url) window.open(arg.event.url, "_blank", "noopener"); // edit it in Google
    else if (arg.event.url) router.push(arg.event.url);
  }

  if (isPhone === null) return <div className="h-96 animate-pulse rounded-xl bg-muted" aria-label="Loading calendar" />;

  return (
    <div className="crm-calendar">
      <FullCalendar
        ref={calRef}
        plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
        initialView={isPhone ? "listUpcoming" : "dayGridMonth"}
        // "List" = the next 30 days starting today (more useful than a fixed Sunday–Saturday week).
        views={{ listUpcoming: { type: "list", duration: { days: 30 }, buttonText: "List" } }}
        headerToolbar={
          isPhone
            ? { left: "prev,next", center: "title", right: "today" }
            : { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay,listUpcoming" }
        }
        footerToolbar={isPhone ? { center: "dayGridMonth,timeGridDay,listUpcoming" } : undefined}
        buttonText={{ today: "Today", month: "Month", week: "Week", day: "Day" }}
        firstDay={0}
        height="auto"
        nowIndicator
        dayMaxEvents={3}
        selectable
        selectMirror
        events={load}
        eventClick={onEventClick}
        dateClick={(arg: DateClickArg) => {
          if (arg.allDay) {
            setPickedDate(ymd(arg.date));
            setPickOpen(true);
          }
          else setDraft({ date: ymd(arg.date), allDay: false, startTime: hm(arg.date) });
        }}
        select={(arg: DateSelectArg) => {
          // Dragging across times in week/day view → an event for that time range.
          if (!arg.allDay) {
            setDraft({ date: ymd(arg.start), allDay: false, startTime: hm(arg.start), endTime: hm(arg.end) });
            calRef.current?.getApi().unselect();
          }
        }}
        eventDidMount={(info) => {
          const detail = (info.event.extendedProps as CalendarItem["extendedProps"]).detail;
          if (detail) info.el.title = `${info.event.title}\n${detail}`;
        }}
      />

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {legend.map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: l.color }} /> {l.label}
          </li>
        ))}
      </ul>

      {/* Clicked a day: add an event or a task? */}
      <Dialog open={pickOpen} onOpenChange={setPickOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pickedDate ? formatDate(pickedDate) : ""}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Button
              onClick={() => {
                setDraft({ date: pickedDate, allDay: true });
                setPickOpen(false);
              }}
            >
              <CalendarPlusIcon /> Add an event
            </Button>
            <ButtonLink variant="outline" href={`/tasks/new?due=${pickedDate}&return=/calendar`}>
              <ListTodoIcon /> Add a task due this day
            </ButtonLink>
          </div>
        </DialogContent>
      </Dialog>

      <EventDialog draft={draft} onClose={() => setDraft(null)} onSaved={refresh} links={links} />
    </div>
  );
}
