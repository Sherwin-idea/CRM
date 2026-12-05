import "server-only";
import { addDaysISO, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Interaction } from "@/lib/types";

export async function listInteractions(contactId: string): Promise<Interaction[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select("id, contact_id, type, occurred_at, summary, follow_up_date, follow_up_done, created_by, created_at")
    .eq("contact_id", contactId)
    .order("occurred_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type FollowUp = Interaction & {
  contact: { id: string; first_name: string; last_name: string | null };
};

/** Open follow-ups that are overdue or due within the next 7 days, soonest first. */
export async function listUpcomingFollowUps(): Promise<FollowUp[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select(
      "id, contact_id, type, occurred_at, summary, follow_up_date, follow_up_done, created_by, created_at, contact:contacts(id, first_name, last_name)",
    )
    .eq("follow_up_done", false)
    .not("follow_up_date", "is", null)
    .lte("follow_up_date", addDaysISO(todayISO(), 7))
    .order("follow_up_date");
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as FollowUp[];
}

export type RecentInteraction = Interaction & {
  contact: { id: string; first_name: string; last_name: string | null };
};

export async function listRecentInteractions(limit = 8): Promise<RecentInteraction[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select(
      "id, contact_id, type, occurred_at, summary, follow_up_date, follow_up_done, created_by, created_at, contact:contacts(id, first_name, last_name)",
    )
    .order("occurred_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as RecentInteraction[];
}
