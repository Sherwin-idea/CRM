import "server-only";
import { cache } from "react";
import { monthOf } from "@/lib/months";
import { createClient } from "@/lib/supabase/server";
import type { AppSettings, LedgerCategory, LedgerEntryWithLinks, LedgerKind } from "@/lib/types";

export const getSettings = cache(async (): Promise<AppSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("gst_enabled, gst_rate").eq("id", 1).single();
  return { gst_enabled: data?.gst_enabled ?? false, gst_rate: Number(data?.gst_rate ?? 5) };
});

export const listLedgerCategories = cache(async (): Promise<LedgerCategory[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ledger_categories")
    .select("id, name, kind, affects_profit, system_key, sort_order")
    .order("kind")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
});

const ENTRY_SELECT =
  "*, category:ledger_categories(id, name, kind, affects_profit), order:orders(id, order_number), project:projects(id, name)";

export type EntryQuery = {
  from?: string; // YYYY-MM-DD inclusive
  to?: string; // YYYY-MM-DD exclusive
  kind?: string;
  categoryId?: string;
  source?: string;
  projectId?: string;
  q?: string;
};

export async function listEntries(query: EntryQuery = {}, limit = 2000): Promise<LedgerEntryWithLinks[]> {
  const supabase = await createClient();
  let req = supabase.from("ledger_entries").select(ENTRY_SELECT).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  if (query.from) req = req.gte("entry_date", query.from);
  if (query.to) req = req.lt("entry_date", query.to);
  if (query.kind === "income" || query.kind === "expense") req = req.eq("kind", query.kind);
  if (query.categoryId) req = req.eq("category_id", query.categoryId);
  if (query.source === "manual" || query.source === "order" || query.source === "restock") req = req.eq("source", query.source);
  if (query.projectId) req = req.eq("project_id", query.projectId);
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) req = req.ilike("description", `%${q}%`);
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as LedgerEntryWithLinks[];
}

export async function getEntry(id: string): Promise<LedgerEntryWithLinks | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("ledger_entries").select(ENTRY_SELECT).eq("id", id).maybeSingle();
  return (data as unknown as LedgerEntryWithLinks) ?? null;
}

// ─── Summaries ───────────────────────────────────────────────

export type Totals = {
  income: number; // income that counts toward profit
  expenses: number; // expenses that count toward profit
  profit: number;
  otherOut: number; // cash spent that isn't a cost yet (inventory purchases)
  gstCollected: number;
  gstPaid: number;
};

export function totals(entries: LedgerEntryWithLinks[]): Totals {
  const t: Totals = { income: 0, expenses: 0, profit: 0, otherOut: 0, gstCollected: 0, gstPaid: 0 };
  for (const e of entries) {
    const counts = e.category?.affects_profit !== false;
    if (e.kind === "income") {
      if (counts) t.income += e.amount_cents;
      t.gstCollected += e.gst_cents;
    } else {
      if (counts) t.expenses += e.amount_cents;
      else t.otherOut += e.amount_cents;
      t.gstPaid += e.gst_cents;
    }
  }
  t.profit = t.income - t.expenses;
  return t;
}

/** Totals per month ("YYYY-MM"), for every month in `months` (missing months are zero). */
export function totalsByMonth(entries: LedgerEntryWithLinks[], months: string[]): (Totals & { month: string })[] {
  const groups = new Map<string, LedgerEntryWithLinks[]>(months.map((m) => [m, []]));
  for (const e of entries) groups.get(monthOf(e.entry_date))?.push(e);
  return months.map((m) => ({ month: m, ...totals(groups.get(m) ?? []) }));
}

/** Sum per category (only `kind`), biggest first. */
export function byCategory(entries: LedgerEntryWithLinks[], kind: LedgerKind) {
  const sums = new Map<string, { id: string; name: string; amount: number; affectsProfit: boolean }>();
  for (const e of entries) {
    if (e.kind !== kind || !e.category) continue;
    const cur = sums.get(e.category.id) ?? { id: e.category.id, name: e.category.name, amount: 0, affectsProfit: e.category.affects_profit };
    cur.amount += e.amount_cents;
    sums.set(e.category.id, cur);
  }
  return [...sums.values()].sort((a, b) => b.amount - a.amount);
}

// ─── Monthly budgets ─────────────────────────────────────────

export type BudgetRow = {
  category: LedgerCategory;
  planned: number | null;
  actual: number;
};

export async function budgetForMonth(month: string, entries: LedgerEntryWithLinks[]): Promise<BudgetRow[]> {
  const supabase = await createClient();
  const [categories, { data: budgets }] = await Promise.all([
    listLedgerCategories(),
    supabase.from("budgets").select("category_id, planned_cents").eq("month", `${month}-01`),
  ]);
  const planned = new Map((budgets ?? []).map((b) => [b.category_id, b.planned_cents]));
  const actual = new Map<string, number>();
  for (const e of entries) actual.set(e.category_id, (actual.get(e.category_id) ?? 0) + e.amount_cents);
  return categories.map((c) => ({ category: c, planned: planned.get(c.id) ?? null, actual: actual.get(c.id) ?? 0 }));
}
