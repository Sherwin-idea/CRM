"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { UNIQUE_VIOLATION, text } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export type SimpleState = { error?: string; ok?: number } | undefined;

function refreshMoney() {
  revalidatePath("/settings");
  revalidatePath("/money", "layout");
  revalidatePath("/projects", "layout");
}

// ─── GST / HST ────────────────────────────────────────────────

export async function saveGst(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  await getCurrentProfile();
  const rate = text(formData, "gst_rate") ?? "5";
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(rate) || Number(rate) >= 30) return { error: "Rate: enter a percentage like 5 or 13." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .update({ gst_enabled: formData.get("gst_enabled") === "on", gst_rate: Number(rate) })
    .eq("id", 1);
  if (error) return { error: error.message };
  refreshMoney();
  return { ok: Date.now() };
}

// ─── Categories ──────────────────────────────────────────────

const categorySchema = z.object({
  name: z.string({ error: "Enter a name." }).min(1, "Enter a name.").max(60),
  kind: z.enum(["income", "expense"]),
});

export async function addCategory(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  await getCurrentProfile();
  const parsed = categorySchema.safeParse({ name: text(formData, "name"), kind: text(formData, "kind") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("ledger_categories").insert({ ...parsed.data, sort_order: 50 });
  if (error) return { error: error.code === UNIQUE_VIOLATION ? "That category already exists." : error.message };
  refreshMoney();
  return { ok: Date.now() };
}

export async function renameCategory(id: string, name: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const clean = name.trim();
  if (!clean || clean.length > 60) return { error: "Enter a name (up to 60 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.from("ledger_categories").update({ name: clean }).eq("id", id);
  if (error) return { error: error.code === UNIQUE_VIOLATION ? "That category already exists." : error.message };
  refreshMoney();
}

/** Only categories nothing uses can be deleted; the built-in automatic ones never can. */
export async function deleteCategory(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { data: cat } = await supabase.from("ledger_categories").select("system_key").eq("id", id).single();
  if (cat?.system_key) return { error: "This category is used automatically by orders or restocks, so it can't be deleted." };
  const { count } = await supabase.from("ledger_entries").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) {
    return { error: `${count} ${count === 1 ? "entry uses" : "entries use"} this category. Change or delete ${count === 1 ? "it" : "them"} first.` };
  }
  const { error } = await supabase.from("ledger_categories").delete().eq("id", id);
  if (error) return { error: error.message };
  refreshMoney();
}
