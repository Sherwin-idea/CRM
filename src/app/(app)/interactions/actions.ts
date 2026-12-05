"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { localInputToISO } from "@/lib/dates";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { INTERACTION_TYPES } from "@/lib/types";

/** Who an interaction belongs to: a contact, a deal, or both. */
export type InteractionTarget = { contactId?: string | null; dealId?: string | null };

const schema = z.object({
  type: z.enum(INTERACTION_TYPES),
  occurred_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
  summary: z.string({ error: "Write a short summary." }).min(1, "Write a short summary.").max(5000),
  follow_up_date: z.iso.date().nullable(),
});

export type LogInteractionState = (ActionState & { ok?: number }) | undefined;

function refresh(contactId: string | null | undefined, dealId: string | null | undefined) {
  if (contactId) revalidatePath(`/contacts/${contactId}`);
  if (dealId) revalidatePath(`/deals/${dealId}`);
  revalidatePath("/");
  revalidatePath("/calendar");
}

export async function logInteraction(
  target: InteractionTarget,
  _prev: LogInteractionState,
  formData: FormData,
): Promise<LogInteractionState> {
  const me = await getCurrentProfile();
  if (!target.contactId && !target.dealId) return { error: "Nothing to log this against." };
  const parsed = schema.safeParse({
    type: text(formData, "type"),
    occurred_at: text(formData, "occurred_at"),
    summary: text(formData, "summary"),
    follow_up_date: text(formData, "follow_up_date"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  // A deal's interaction is also shown on its contact's timeline.
  let contactId = target.contactId ?? null;
  if (!contactId && target.dealId) {
    const { data: deal } = await supabase.from("deals").select("contact_id").eq("id", target.dealId).single();
    contactId = deal?.contact_id ?? null;
  }

  const { error } = await supabase.from("interactions").insert({
    contact_id: contactId,
    deal_id: target.dealId ?? null,
    type: parsed.data.type,
    occurred_at: localInputToISO(parsed.data.occurred_at),
    summary: parsed.data.summary,
    follow_up_date: parsed.data.follow_up_date,
    created_by: me.id,
  });
  if (error) return { error: `Couldn't save: ${error.message}` };

  // Touch the contact/deal so "recently updated" sorting reflects new activity.
  const now = new Date().toISOString();
  if (contactId) await supabase.from("contacts").update({ updated_at: now }).eq("id", contactId);
  if (target.dealId) await supabase.from("deals").update({ updated_at: now }).eq("id", target.dealId);

  refresh(contactId, target.dealId);
  return { ok: Date.now() }; // a changing value tells the form to clear itself
}

export async function setFollowUpDone(interactionId: string, done: boolean) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .update({ follow_up_done: done })
    .eq("id", interactionId)
    .select("contact_id, deal_id")
    .single();
  if (error) throw new Error(error.message);
  refresh(data.contact_id, data.deal_id);
}

export async function deleteInteraction(interactionId: string) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .delete()
    .eq("id", interactionId)
    .select("contact_id, deal_id")
    .single();
  if (error) throw new Error(error.message);
  refresh(data.contact_id, data.deal_id);
}
