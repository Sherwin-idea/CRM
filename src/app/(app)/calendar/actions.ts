"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { localInputToISO } from "@/lib/dates";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { pushEvent, removeEvent } from "@/lib/google/calendar";
import { createClient } from "@/lib/supabase/server";
import { EVENT_KINDS, type CalendarEvent } from "@/lib/types";

export type EventState = (ActionState & { ok?: number; warning?: string }) | undefined;

const date = z.iso.date("Pick a date.");
const time = z.string().regex(/^\d{2}:\d{2}$/, "Pick a time.");
const schema = z.object({
  title: z.string({ error: "Give it a title." }).min(1, "Give it a title.").max(200),
  kind: z.enum(EVENT_KINDS),
  all_day: z.boolean(),
  start_date: date,
  end_date: date.nullable(),
  start_time: time.nullable(),
  end_time: time.nullable(),
  location: z.string().max(200).nullable(),
  description: z.string().max(5000).nullable(),
  contact_id: z.uuid().nullable(),
  deal_id: z.uuid().nullable(),
  product_id: z.uuid().nullable(),
});

type EventRow = {
  title: string;
  kind: (typeof EVENT_KINDS)[number];
  all_day: boolean;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  description: string | null;
  contact_id: string | null;
  deal_id: string | null;
  product_id: string | null;
};

/** Turns the form's dates/times (in the business time zone) into the stored start/end moments. */
function toRow(formData: FormData): { row: EventRow } | { fieldErrors: Record<string, string> } {
  const parsed = schema.safeParse({
    title: text(formData, "title"),
    kind: text(formData, "kind") ?? "event",
    all_day: formData.get("all_day") === "on",
    start_date: text(formData, "start_date"),
    end_date: text(formData, "end_date"),
    start_time: text(formData, "start_time"),
    end_time: text(formData, "end_time"),
    location: text(formData, "location"),
    description: text(formData, "description"),
    contact_id: text(formData, "contact_id"),
    deal_id: text(formData, "deal_id"),
    product_id: text(formData, "product_id"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const f = parsed.data;
  const endDate = f.end_date ?? f.start_date;
  let starts_at: string;
  let ends_at: string | null;
  if (f.all_day) {
    // Stored as noon on the first and last day, so time-zone shifts can never move it to another date.
    starts_at = localInputToISO(`${f.start_date}T12:00`);
    ends_at = localInputToISO(`${endDate}T12:00`);
  } else {
    if (!f.start_time) return { fieldErrors: { start_time: "Pick a start time, or tick “All day”." } };
    starts_at = localInputToISO(`${f.start_date}T${f.start_time}`);
    ends_at = f.end_time ? localInputToISO(`${endDate}T${f.end_time}`) : null;
  }
  if (ends_at && ends_at < starts_at) return { fieldErrors: { end_date: "It can't end before it starts." } };
  return {
    row: {
      title: f.title,
      kind: f.kind,
      all_day: f.all_day,
      starts_at,
      ends_at,
      location: f.location,
      description: f.description,
      contact_id: f.contact_id,
      deal_id: f.deal_id,
      product_id: f.product_id,
    },
  };
}

function refresh() {
  revalidatePath("/calendar");
  revalidatePath("/");
}

/** This site's address (for the "from the CRM" link in Google Calendar). */
async function appUrl(): Promise<string | null> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : null;
}

type StoredEvent = CalendarEvent & { created_by: string | null; google_event_id: string | null };

export async function saveEvent(id: string | null, _prev: EventState, formData: FormData): Promise<EventState> {
  const me = await getCurrentProfile();
  const result = toRow(formData);
  if (!("row" in result)) return result;
  const supabase = await createClient();
  const { data: saved, error } = id
    ? await supabase.from("events").update(result.row).eq("id", id).select("*").single()
    : await supabase.from("events").insert({ ...result.row, created_by: me.id }).select("*").single();
  if (error) return { error: `Couldn't save: ${error.message}` };

  // Copy to the creator's Google Calendar (if they've connected it). The CRM event is saved either way.
  let warning: string | undefined;
  try {
    const event = saved as StoredEvent;
    const googleId = await pushEvent(event, await appUrl());
    if (googleId && googleId !== event.google_event_id) {
      await supabase.from("events").update({ google_event_id: googleId }).eq("id", event.id);
    }
  } catch (e) {
    warning = `Saved, but Google Calendar wasn't updated. ${(e as Error).message}`;
  }
  refresh();
  return { ok: Date.now(), warning };
}

export async function deleteEvent(id: string): Promise<{ error?: string; warning?: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data: gone, error } = await supabase
    .from("events")
    .delete()
    .eq("id", id)
    .select("created_by, google_event_id")
    .single();
  if (error) return { error: `Couldn't delete: ${error.message}` };
  refresh();
  try {
    await removeEvent(gone.created_by, gone.google_event_id);
  } catch (e) {
    return { warning: `Deleted, but the Google Calendar copy is still there. ${(e as Error).message}` };
  }
}
