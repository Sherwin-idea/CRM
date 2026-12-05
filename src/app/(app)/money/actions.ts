"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, fieldErrorsFrom, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  entry_date: z.iso.date("Pick a date."),
  kind: z.enum(["income", "expense"], { error: "Income or expense?" }),
  category_id: z.uuid({ error: "Pick a category." }),
  amount_cents: z.number({ error: "Amount: enter something like 49.99" }).int().min(1, "Amount must be more than zero."),
  gst_cents: z.number({ error: "GST: enter an amount like 2.50" }).int().min(0),
  description: z.string().max(500).nullable(),
  project_id: z.uuid().nullable(),
});

function read(formData: FormData) {
  return schema.safeParse({
    entry_date: text(formData, "entry_date"),
    kind: text(formData, "kind"),
    category_id: text(formData, "category_id"),
    amount_cents: parseMoney(formData.get("amount")),
    gst_cents: parseMoney(formData.get("gst")) ?? 0,
    description: text(formData, "description"),
    project_id: text(formData, "project_id"),
  });
}

function refresh(projectIds: (string | null | undefined)[] = []) {
  revalidatePath("/money", "layout");
  revalidatePath("/");
  for (const p of projectIds) if (p) revalidatePath(`/projects/${p}`);
}

/** Back to where the person came from (e.g. a project page), if it's a page in the app. */
function back(formData: FormData) {
  const r = text(formData, "return_to");
  return r && r.startsWith("/") && !r.startsWith("//") ? r : "/money/entries";
}

async function checkCategoryKind(supabase: Awaited<ReturnType<typeof createClient>>, categoryId: string, kind: string) {
  const { data } = await supabase.from("ledger_categories").select("kind").eq("id", categoryId).single();
  return data?.kind === kind;
}

export async function createEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const supabase = await createClient();
  if (!(await checkCategoryKind(supabase, parsed.data.category_id, parsed.data.kind))) {
    return { fieldErrors: { category_id: "That category doesn't match income/expense." } };
  }
  const { error } = await supabase.from("ledger_entries").insert({ ...parsed.data, source: "manual", created_by: me.id });
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh([parsed.data.project_id]);
  redirect(back(formData));
}

export async function updateEntry(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data: before } = await supabase.from("ledger_entries").select("source, project_id").eq("id", id).single();
  if (!before) return { error: "Entry not found." };

  // Automatic entries: only the project link can change.
  if (before.source !== "manual") {
    const projectId = text(formData, "project_id");
    if (projectId && !z.uuid().safeParse(projectId).success) return { error: "Pick a project." };
    const { error } = await supabase.from("ledger_entries").update({ project_id: projectId }).eq("id", id);
    if (error) return { error: error.message };
    refresh([before.project_id, projectId]);
    redirect(back(formData));
  }

  const parsed = read(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await checkCategoryKind(supabase, parsed.data.category_id, parsed.data.kind))) {
    return { fieldErrors: { category_id: "That category doesn't match income/expense." } };
  }
  const { error } = await supabase.from("ledger_entries").update(parsed.data).eq("id", id);
  if (error) return { error: `Couldn't save: ${error.message}` };
  refresh([before.project_id, parsed.data.project_id]);
  redirect(back(formData));
}

export async function deleteEntry(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("ledger_entries").delete().eq("id", id).select("project_id").single();
  if (error) return { error: error.message.includes("automatically") ? error.message : `Couldn't delete: ${error.message}` };
  refresh([data.project_id]);
  redirect("/money/entries");
}

// ─── Budgets ─────────────────────────────────────────────────

/** Saves the planned amounts for a month (blank = no budget for that category). */
export async function saveBudget(
  month: string,
  _prev: { error?: string; ok?: number } | undefined,
  formData: FormData,
): Promise<{ error?: string; ok?: number }> {
  await getCurrentProfile();
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Bad month." };
  const supabase = await createClient();
  const upserts: { month: string; category_id: string; planned_cents: number }[] = [];
  const clears: string[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("planned:")) continue;
    const categoryId = key.slice(8);
    if (!z.uuid().safeParse(categoryId).success) continue;
    const cents = parseMoney(value);
    if (cents === null) clears.push(categoryId);
    else if (Number.isNaN(cents)) return { error: `Check the amounts: “${value}” isn't a number.` };
    else upserts.push({ month: `${month}-01`, category_id: categoryId, planned_cents: cents });
  }
  if (upserts.length) {
    const { error } = await supabase.from("budgets").upsert(upserts, { onConflict: "month,category_id" });
    if (error) return { error: error.message };
  }
  if (clears.length) {
    const { error } = await supabase.from("budgets").delete().eq("month", `${month}-01`).in("category_id", clears);
    if (error) return { error: error.message };
  }
  revalidatePath("/money", "layout");
  return { ok: Date.now() };
}

/** Copies last month's planned amounts into this month (only for categories with no plan yet). */
export async function copyPreviousBudget(month: string, previous: string): Promise<{ error: string } | { copied: number }> {
  await getCurrentProfile();
  const supabase = await createClient();
  const [{ data: prev }, { data: cur }] = await Promise.all([
    supabase.from("budgets").select("category_id, planned_cents").eq("month", `${previous}-01`),
    supabase.from("budgets").select("category_id").eq("month", `${month}-01`),
  ]);
  const have = new Set((cur ?? []).map((b) => b.category_id));
  const rows = (prev ?? []).filter((b) => !have.has(b.category_id)).map((b) => ({ ...b, month: `${month}-01` }));
  if (rows.length) {
    const { error } = await supabase.from("budgets").insert(rows);
    if (error) return { error: error.message };
  }
  revalidatePath("/money", "layout");
  return { copied: rows.length };
}
