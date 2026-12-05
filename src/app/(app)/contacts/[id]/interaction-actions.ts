"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { localInputToISO } from "@/lib/dates";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { INTERACTION_TYPES } from "@/lib/types";

const schema = z.object({
  type: z.enum(INTERACTION_TYPES),
  occurred_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
  summary: z.string({ error: "Write a short summary." }).min(1, "Write a short summary.").max(5000),
  follow_up_date: z.iso.date().nullable(),
});

export type LogInteractionState = (ActionState & { ok?: number }) | undefined;

export async function logInteraction(
  contactId: string,
  _prev: LogInteractionState,
  formData: FormData,
): Promise<LogInteractionState> {
  const me = await getCurrentProfile();
  const parsed = schema.safeParse({
    type: text(formData, "type"),
    occurred_at: text(formData, "occurred_at"),
    summary: text(formData, "summary"),
    follow_up_date: text(formData, "follow_up_date"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.from("interactions").insert({
    contact_id: contactId,
    type: parsed.data.type,
    occurred_at: localInputToISO(parsed.data.occurred_at),
    summary: parsed.data.summary,
    follow_up_date: parsed.data.follow_up_date,
    created_by: me.id,
  });
  if (error) return { error: `Couldn't save: ${error.message}` };

  // Touch the contact so "recently updated" sorting reflects new activity.
  await supabase.from("contacts").update({ updated_at: new Date().toISOString() }).eq("id", contactId);

  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
  return { ok: Date.now() }; // a changing value tells the form to clear itself
}

export async function setFollowUpDone(interactionId: string, contactId: string, done: boolean) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("interactions").update({ follow_up_done: done }).eq("id", interactionId);
  if (error) throw new Error(error.message);
  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
}

export async function deleteInteraction(interactionId: string, contactId: string) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("interactions").delete().eq("id", interactionId);
  if (error) throw new Error(error.message);
  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
}
