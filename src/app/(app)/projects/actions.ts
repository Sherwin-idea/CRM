"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { PROJECT_STATUSES } from "@/lib/types";

const schema = z
  .object({
    name: z.string({ error: "Give the project a name." }).min(1, "Give the project a name.").max(120),
    description: z.string().max(10000).nullable(),
    status: z.enum(PROJECT_STATUSES),
    owner_id: z.uuid().nullable(),
    start_date: z.iso.date("Pick a valid date.").nullable(),
    due_date: z.iso.date("Pick a valid date.").nullable(),
    budget_cents: z.number({ error: "Budget: enter an amount like 500" }).int().min(0).nullable(),
  })
  .refine((p) => !p.start_date || !p.due_date || p.due_date >= p.start_date, {
    message: "The due date can't be before the start date.",
    path: ["due_date"],
  });

function read(formData: FormData) {
  return schema.safeParse({
    name: text(formData, "name"),
    description: text(formData, "description"),
    status: text(formData, "status") ?? "planning",
    owner_id: text(formData, "owner_id"),
    start_date: text(formData, "start_date"),
    due_date: text(formData, "due_date"),
    budget_cents: parseMoney(formData.get("budget")),
  });
}

function refresh(id?: string) {
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/money", "layout");
  if (id) revalidatePath(`/projects/${id}`);
}

export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").insert({ ...parsed.data, created_by: me.id }).select("id").single();
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(data.id);
  redirect(`/projects/${data.id}`);
}

export async function updateProject(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update(parsed.data).eq("id", id);
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(id);
  redirect(`/projects/${id}`);
}

export async function deleteProject(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) return { error: `Couldn't delete: ${error.message}` };
  refresh();
  redirect("/projects");
}

// ─── Progress updates ────────────────────────────────────────

export type UpdateState = { error?: string; ok?: number } | undefined;

export async function addProjectUpdate(projectId: string, _prev: UpdateState, formData: FormData): Promise<UpdateState> {
  const me = await getCurrentProfile();
  const body = text(formData, "body");
  if (!body) return { error: "Write a short update." };
  if (body.length > 5000) return { error: "That's a bit long. Keep updates under 5000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("project_updates").insert({ project_id: projectId, body, created_by: me.id });
  if (error) return { error: error.message };
  revalidatePath(`/projects/${projectId}`);
  return { ok: Date.now() };
}

export async function deleteProjectUpdate(updateId: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_updates").delete().eq("id", updateId).select("project_id").single();
  if (error) return { error: error.message };
  revalidatePath(`/projects/${data.project_id}`);
}
