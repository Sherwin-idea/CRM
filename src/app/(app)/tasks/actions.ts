"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { TASK_PRIORITIES, TASK_STATUSES, type TaskStatus } from "@/lib/types";

const schema = z.object({
  title: z.string({ error: "Give the task a title." }).min(1, "Give the task a title.").max(200),
  description: z.string().max(10000).nullable(),
  assignee_id: z.uuid().nullable(),
  priority: z.enum(TASK_PRIORITIES),
  status: z.enum(TASK_STATUSES),
  due_date: z.iso.date("Pick a valid date.").nullable(),
  contact_id: z.uuid().nullable(),
  deal_id: z.uuid().nullable(),
  product_id: z.uuid().nullable(),
  project_id: z.uuid().nullable(),
});

function read(formData: FormData) {
  return schema.safeParse({
    title: text(formData, "title"),
    description: text(formData, "description"),
    assignee_id: text(formData, "assignee_id"),
    priority: text(formData, "priority") ?? "medium",
    status: text(formData, "status") ?? "todo",
    due_date: text(formData, "due_date"),
    contact_id: text(formData, "contact_id"),
    deal_id: text(formData, "deal_id"),
    product_id: text(formData, "product_id"),
    project_id: text(formData, "project_id"),
  });
}

/** Every page that can show a task. */
function refresh(t?: { contact_id?: string | null; deal_id?: string | null; product_id?: string | null; project_id?: string | null }) {
  revalidatePath("/tasks");
  revalidatePath("/");
  revalidatePath("/calendar");
  if (t?.contact_id) revalidatePath(`/contacts/${t.contact_id}`);
  if (t?.deal_id) revalidatePath(`/deals/${t.deal_id}`);
  if (t?.product_id) revalidatePath(`/products/${t.product_id}`);
  if (t?.project_id) revalidatePath(`/projects/${t.project_id}`);
}

/** Where to go after saving: back where the person came from, if that's a page in the app. */
function safeReturn(formData: FormData, fallback: string) {
  const r = text(formData, "return_to");
  return r && r.startsWith("/") && !r.startsWith("//") ? r : fallback;
}

/** New tasks go to the bottom of their Kanban column. */
async function nextPosition(supabase: Awaited<ReturnType<typeof createClient>>, status: TaskStatus) {
  const { data } = await supabase
    .from("tasks")
    .select("position")
    .eq("status", status)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.position ?? 0) + 1;
}

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    ...parsed.data,
    position: await nextPosition(supabase, parsed.data.status),
    created_by: me.id,
  });
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(parsed.data);
  redirect(safeReturn(formData, "/tasks"));
}

export async function updateTask(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  const { data: before } = await supabase.from("tasks").select("status, contact_id, deal_id, product_id, project_id").eq("id", id).single();
  const changes: Record<string, unknown> = { ...parsed.data };
  if (before && before.status !== parsed.data.status) changes.position = await nextPosition(supabase, parsed.data.status);
  const { error } = await supabase.from("tasks").update(changes).eq("id", id);
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh(parsed.data);
  refresh(before ?? undefined); // links may have changed: refresh the old pages too
  redirect(safeReturn(formData, "/tasks"));
}

/** Tick / untick from any list. */
export async function toggleTaskDone(id: string, done: boolean): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const status: TaskStatus = done ? "done" : "todo";
  const { data, error } = await supabase
    .from("tasks")
    .update({ status, position: await nextPosition(supabase, status) })
    .eq("id", id)
    .select("contact_id, deal_id, product_id, project_id")
    .single();
  if (error) return { error: error.message };
  refresh(data);
}

/** Kanban drag & drop: new column and position. */
export async function moveTask(id: string, status: string, position: number): Promise<{ error: string } | void> {
  await getCurrentProfile();
  if (!TASK_STATUSES.includes(status as TaskStatus) || !Number.isFinite(position)) return { error: "Invalid move." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status, position })
    .eq("id", id)
    .select("contact_id, deal_id, product_id, project_id")
    .single();
  if (error) return { error: error.message };
  refresh(data);
}

export async function deleteTask(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("contact_id, deal_id, product_id, project_id").single();
  if (error) return { error: `Couldn't delete: ${error.message}` };
  refresh(data);
  redirect("/tasks");
}
