"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { DEAL_STAGES, type DealStage } from "@/lib/types";

const schema = z.object({
  name: z.string({ error: "Give the deal a name." }).min(1, "Give the deal a name.").max(120),
  contact_id: z.uuid().nullable(),
  value_cents: z.number({ error: "Value: enter an amount like 1500" }).int().min(0),
  stage: z.enum(DEAL_STAGES),
  owner_id: z.uuid().nullable(),
  expected_close: z.iso.date("Pick a valid date.").nullable(),
  notes: z.string().max(10000).nullable(),
});

function read(formData: FormData) {
  return schema.safeParse({
    name: text(formData, "name"),
    contact_id: text(formData, "contact_id"),
    value_cents: parseMoney(formData.get("value")) ?? 0,
    stage: text(formData, "stage") ?? "new",
    owner_id: text(formData, "owner_id"),
    expected_close: text(formData, "expected_close"),
    notes: text(formData, "notes"),
  });
}

function refresh(id?: string, contactId?: string | null) {
  revalidatePath("/deals");
  revalidatePath("/calendar");
  revalidatePath("/");
  if (id) revalidatePath(`/deals/${id}`);
  if (contactId) revalidatePath(`/contacts/${contactId}`);
}

async function nextPosition(supabase: Awaited<ReturnType<typeof createClient>>, stage: DealStage) {
  const { data } = await supabase
    .from("deals")
    .select("position")
    .eq("stage", stage)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.position ?? 0) + 1;
}

export async function createDeal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .insert({ ...parsed.data, position: await nextPosition(supabase, parsed.data.stage), created_by: me.id })
    .select("id")
    .single();
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(data.id, parsed.data.contact_id);
  redirect(`/deals/${data.id}`);
}

export async function updateDeal(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { data: before } = await supabase.from("deals").select("stage, contact_id").eq("id", id).single();
  const changes: Record<string, unknown> = { ...parsed.data };
  if (before && before.stage !== parsed.data.stage) changes.position = await nextPosition(supabase, parsed.data.stage);
  const { error } = await supabase.from("deals").update(changes).eq("id", id);
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(id, parsed.data.contact_id);
  if (before?.contact_id) revalidatePath(`/contacts/${before.contact_id}`);
  redirect(`/deals/${id}`);
}

/** Pipeline drag & drop, or the stage buttons on a deal's page (position omitted → bottom of the column). */
export async function moveDeal(id: string, stage: string, position?: number): Promise<{ error: string } | void> {
  await getCurrentProfile();
  if (!DEAL_STAGES.includes(stage as DealStage)) return { error: "Unknown stage." };
  const supabase = await createClient();
  const pos = position !== undefined && Number.isFinite(position) ? position : await nextPosition(supabase, stage as DealStage);
  const { data, error } = await supabase.from("deals").update({ stage, position: pos }).eq("id", id).select("contact_id").single();
  if (error) return { error: error.message };
  refresh(id, data.contact_id);
}

export async function deleteDeal(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("deals").delete().eq("id", id).select("contact_id").single();
  if (error) return { error: `Couldn't delete: ${error.message}` };
  refresh(undefined, data.contact_id);
  redirect("/deals");
}
