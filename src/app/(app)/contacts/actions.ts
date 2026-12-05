"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, UNIQUE_VIOLATION, fieldErrorsFrom, parseTags, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { CONTACT_STATUSES, CONTACT_TYPES } from "@/lib/types";

const contactSchema = z.object({
  first_name: z.string({ error: "First name is required." }).min(1, "First name is required.").max(80),
  last_name: z.string().max(80).nullable(),
  role: z.string().max(80).nullable(),
  email: z.email("That doesn't look like an email address.").nullable(),
  phone: z.string().max(40).nullable(),
  type: z.enum(CONTACT_TYPES),
  status: z.enum(CONTACT_STATUSES),
  source: z.string().max(60).nullable(),
  owner_id: z.uuid().nullable(),
  notes: z.string().max(10000).nullable(),
});

function readContact(formData: FormData) {
  const email = text(formData, "email");
  return contactSchema.safeParse({
    first_name: text(formData, "first_name"),
    last_name: text(formData, "last_name"),
    role: text(formData, "role"),
    email: email ? email.toLowerCase() : null,
    phone: text(formData, "phone"),
    type: text(formData, "type") ?? "customer",
    status: text(formData, "status") ?? "lead",
    source: text(formData, "source"),
    owner_id: text(formData, "owner_id"),
    notes: text(formData, "notes"),
  });
}

/** Finds a company by name (ignoring capitals), or creates it. Blank name → no company. */
async function companyIdFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  name: string | null,
  createdBy: string,
): Promise<string | null> {
  if (!name) return null;
  const { data: existing } = await supabase
    .from("companies")
    .select("id")
    .ilike("name", name.replace(/[%_\\]/g, "\\$&"))
    .maybeSingle();
  if (existing) return existing.id;

  const { data: created, error } = await supabase
    .from("companies")
    .insert({ name, created_by: createdBy })
    .select("id")
    .single();
  if (error) throw new Error(`Couldn't save the company: ${error.message}`);
  return created.id;
}

function friendlyError(error: { code?: string; message: string }): ActionState {
  if (error.code === UNIQUE_VIOLATION) {
    return { fieldErrors: { email: "Another contact already has this email." } };
  }
  return { error: `Couldn't save: ${error.message}` };
}

export async function createContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = readContact(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  let companyId: string | null;
  try {
    companyId = await companyIdFor(supabase, text(formData, "company"), me.id);
  } catch (e) {
    return { error: (e as Error).message };
  }

  const { data, error } = await supabase
    .from("contacts")
    .insert({
      ...parsed.data,
      company_id: companyId,
      tags: parseTags(text(formData, "tags")),
      created_by: me.id,
    })
    .select("id")
    .single();
  if (error) return friendlyError(error);

  revalidatePath("/contacts");
  redirect(`/contacts/${data.id}`);
}

export async function updateContact(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = readContact(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  let companyId: string | null;
  try {
    companyId = await companyIdFor(supabase, text(formData, "company"), me.id);
  } catch (e) {
    return { error: (e as Error).message };
  }

  const { error } = await supabase
    .from("contacts")
    .update({ ...parsed.data, company_id: companyId, tags: parseTags(text(formData, "tags")) })
    .eq("id", id);
  if (error) return friendlyError(error);

  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
  redirect(`/contacts/${id}`);
}

export async function deleteContact(id: string) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id);
  if (error) throw new Error(`Couldn't delete: ${error.message}`);
  revalidatePath("/contacts");
  redirect("/contacts");
}
