"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, UNIQUE_VIOLATION, fieldErrorsFrom, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  name: z.string({ error: "Company name is required." }).min(1, "Company name is required.").max(120),
  website: z.string().max(200).nullable(),
  phone: z.string().max(40).nullable(),
  notes: z.string().max(10000).nullable(),
});

function read(formData: FormData) {
  return schema.safeParse({
    name: text(formData, "name"),
    website: text(formData, "website"),
    phone: text(formData, "phone"),
    notes: text(formData, "notes"),
  });
}

function friendly(error: { code?: string; message: string }): ActionState {
  if (error.code === UNIQUE_VIOLATION) return { fieldErrors: { name: "A company with this name already exists." } };
  return { error: `Couldn't save: ${error.message}` };
}

export async function createCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({ ...parsed.data, created_by: me.id })
    .select("id")
    .single();
  if (error) return friendly(error);
  revalidatePath("/companies");
  redirect(`/companies/${data.id}`);
}

export async function updateCompany(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.from("companies").update(parsed.data).eq("id", id);
  if (error) return friendly(error);
  revalidatePath("/companies");
  revalidatePath(`/companies/${id}`);
  redirect(`/companies/${id}`);
}

export async function deleteCompany(id: string) {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("companies").delete().eq("id", id);
  if (error) throw new Error(`Couldn't delete: ${error.message}`);
  revalidatePath("/companies");
  revalidatePath("/contacts");
  redirect("/companies");
}
