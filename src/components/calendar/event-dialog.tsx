"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { LinkSelect } from "@/components/tasks/task-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { deleteEvent, saveEvent } from "@/app/(app)/calendar/actions";
import { TIME_ZONE, toISODate } from "@/lib/dates";
import { keepFormValues } from "@/lib/keep-form-values";
import { EVENT_KINDS, EVENT_KIND_LABELS, type CalendarEvent } from "@/lib/types";

type Option = { id: string; label: string };
export type EventDraft = { event?: CalendarEvent; date?: string; startTime?: string; endTime?: string; allDay?: boolean };

/** "HH:MM" of a timestamp in the business time zone. */
function timeOf(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

export function EventDialog({
  draft,
  onClose,
  onSaved,
  links,
}: {
  draft: EventDraft | null;
  onClose: () => void;
  onSaved: () => void;
  links: { contacts: Option[]; deals: Option[]; products: Option[] };
}) {
  return (
    <Dialog open={!!draft} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{draft?.event ? "Edit event" : "New event"}</DialogTitle>
        </DialogHeader>
        {draft && <EventForm key={draft.event?.id ?? draft.date} draft={draft} onSaved={onSaved} links={links} />}
      </DialogContent>
    </Dialog>
  );
}

function EventForm({ draft, onSaved, links }: { draft: EventDraft; onSaved: () => void; links: { contacts: Option[]; deals: Option[]; products: Option[] } }) {
  const e = draft.event;
  const [state, action, pending] = useActionState(saveEvent.bind(null, e?.id ?? null), undefined);
  const [allDay, setAllDay] = useState(e ? e.all_day : (draft.allDay ?? true));
  const [deleting, startDelete] = useTransition();
  const err = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) {
      if (state.warning) toast.warning(state.warning);
      else toast.success(e ? "Event saved" : "Event added");
      onSaved();
    }
  }, [state?.ok, state?.warning, e, onSaved]);

  const startDate = e ? toISODate(new Date(e.starts_at)) : draft.date;
  const endDate = e?.ends_at ? toISODate(new Date(e.ends_at)) : "";

  return (
    <form action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-4">
      <Field label="Title *" htmlFor="ev_title" error={err.title}>
        <Input id="ev_title" name="title" defaultValue={e?.title ?? ""} placeholder="e.g. Holiday collection launch" required autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="ev_kind">
          <NativeSelect id="ev_kind" name="kind" defaultValue={e?.kind ?? "event"}>
            {EVENT_KINDS.map((k) => (
              <option key={k} value={k}>{EVENT_KIND_LABELS[k]}</option>
            ))}
          </NativeSelect>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="all_day" checked={allDay} onChange={(ev) => setAllDay(ev.target.checked)} className="size-4" />
          All day
        </label>
        <Field label="Starts" htmlFor="ev_start_date" error={err.start_date}>
          <Input id="ev_start_date" name="start_date" type="date" defaultValue={startDate} required />
        </Field>
        <Field label={allDay ? "Ends (optional)" : "End date (optional)"} htmlFor="ev_end_date" error={err.end_date}>
          <Input id="ev_end_date" name="end_date" type="date" defaultValue={endDate !== startDate ? endDate : ""} />
        </Field>
        {!allDay && (
          <>
            <Field label="Start time" htmlFor="ev_start_time" error={err.start_time}>
              <Input id="ev_start_time" name="start_time" type="time" defaultValue={e && !e.all_day ? timeOf(e.starts_at) : (draft.startTime ?? "10:00")} />
            </Field>
            <Field label="End time" htmlFor="ev_end_time" error={err.end_time}>
              <Input id="ev_end_time" name="end_time" type="time" defaultValue={e?.ends_at && !e.all_day ? timeOf(e.ends_at) : (draft.endTime ?? "")} />
            </Field>
          </>
        )}
      </div>
      <Field label="Location" htmlFor="ev_location">
        <Input id="ev_location" name="location" defaultValue={e?.location ?? ""} />
      </Field>
      <Field label="Notes" htmlFor="ev_description">
        <Textarea id="ev_description" name="description" rows={2} defaultValue={e?.description ?? ""} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Contact" htmlFor="contact_id"><LinkSelect id="contact_id" options={links.contacts} value={e?.contact_id} /></Field>
        <Field label="Deal" htmlFor="deal_id"><LinkSelect id="deal_id" options={links.deals} value={e?.deal_id} /></Field>
        <Field label="Product" htmlFor="product_id"><LinkSelect id="product_id" options={links.products} value={e?.product_id} /></Field>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex items-center justify-between gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : e ? "Save" : "Add event"}</Button>
        {e && (
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => {
              if (!confirm(`Delete “${e.title}”? This can't be undone.`)) return;
              startDelete(async () => {
                const r = await deleteEvent(e.id);
                if (r?.error) toast.error(r.error);
                else {
                  if (r?.warning) toast.warning(r.warning);
                  else toast("Event deleted");
                  onSaved();
                }
              });
            }}
          >
            <Trash2Icon /> Delete
          </Button>
        )}
      </div>
    </form>
  );
}
