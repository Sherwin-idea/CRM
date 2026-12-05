import "server-only";
import { addDaysISO, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Interaction } from "@/lib/types";

export type InteractionWithLinks = Interaction & {
  contact: { id: string; first_name: string; last_name: string | null } | null;
  deal: { id: string; name: string } | null;
};

const SELECT =
  "id, contact_id, deal_id, type, occurred_at, summary, follow_up_date, follow_up_done, created_by, created_at, contact:contacts(id, first_name, last_name), deal:deals(id, name)";

/** Timeline for a contact (including their deal interactions) or for a deal. */
export async function listInteractions(target: { contactId?: string; dealId?: string }): Promise<InteractionWithLinks[]> {
  const supabase = await createClient();
  let req = supabase.from("interactions").select(SELECT).order("occurred_at", { ascending: false });
  if (target.contactId) req = req.eq("contact_id", target.contactId);
  if (target.dealId) req = req.eq("deal_id", target.dealId);
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as InteractionWithLinks[];
}

/** Open follow-ups that are overdue or due within the next 7 days, soonest first. */
export async function listUpcomingFollowUps(): Promise<InteractionWithLinks[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select(SELECT)
    .eq("follow_up_done", false)
    .not("follow_up_date", "is", null)
    .lte("follow_up_date", addDaysISO(todayISO(), 7))
    .order("follow_up_date");
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as InteractionWithLinks[];
}

export async function listRecentInteractions(limit = 8): Promise<InteractionWithLinks[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select(SELECT)
    .order("occurred_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as InteractionWithLinks[];
}

/** Link + label for whatever an interaction is about (contact first, else deal). */
export function interactionSubject(i: InteractionWithLinks): { href: string; label: string } | null {
  if (i.contact) {
    return { href: `/contacts/${i.contact.id}`, label: [i.contact.first_name, i.contact.last_name].filter(Boolean).join(" ") };
  }
  if (i.deal) return { href: `/deals/${i.deal.id}`, label: i.deal.name };
  return null;
}
