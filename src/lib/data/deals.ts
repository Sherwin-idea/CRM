import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DealWithContact } from "@/lib/types";

const SELECT = "*, contact:contacts(id, first_name, last_name, company:companies(name))";

export async function listDeals(query: { owner?: string; q?: string; contactId?: string } = {}): Promise<DealWithContact[]> {
  const supabase = await createClient();
  let req = supabase.from("deals").select(SELECT).order("position").limit(1000);
  if (query.owner === "none") req = req.is("owner_id", null);
  else if (query.owner) req = req.eq("owner_id", query.owner);
  if (query.contactId) req = req.eq("contact_id", query.contactId);
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) req = req.or(`name.ilike.%${q}%,notes.ilike.%${q}%`);
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as DealWithContact[];
}

export async function getDeal(id: string): Promise<DealWithContact | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("deals").select(SELECT).eq("id", id).maybeSingle();
  return (data as unknown as DealWithContact) ?? null;
}
