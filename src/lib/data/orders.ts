import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Order, OrderItem } from "@/lib/types";

export type OrderListRow = Order & {
  contact: { id: string; first_name: string; last_name: string | null } | null;
  channel: { id: string; name: string } | null;
  items: { quantity: number; unit_cost_cents: number }[];
};

export type OrderQuery = { q?: string; status?: string; channel?: string };

const LIST_SELECT =
  "*, contact:contacts(id, first_name, last_name), channel:sales_channels(id, name), items:order_items(quantity, unit_cost_cents)";

export async function listOrders(query: OrderQuery = {}): Promise<OrderListRow[]> {
  const supabase = await createClient();
  let req = supabase.from("orders").select(LIST_SELECT).order("order_date", { ascending: false })
    .order("order_number", { ascending: false }).limit(500);

  if (query.status === "open") req = req.in("status", ["paid", "in_production"]);
  else if (query.status) req = req.eq("status", query.status);
  if (query.channel) req = req.eq("channel_id", query.channel);

  const q = query.q?.replace(/[,()%*\\"#]/g, " ").trim();
  if (q) {
    if (/^\d+$/.test(q)) {
      // Our order number, or a store's numeric order number (e.g. Etsy 3011234567).
      req = q.length <= 9 ? req.or(`order_number.eq.${q},external_ref.eq.${q}`) : req.eq("external_ref", q);
    } else {
      const { data: people } = await supabase
        .from("contacts")
        .select("id")
        .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%`);
      const ids = (people ?? []).map((p) => p.id);
      const ors = [`tracking_number.ilike.%${q}%`, `notes.ilike.%${q}%`, `external_ref.ilike.%${q}%`];
      if (ids.length) ors.push(`contact_id.in.(${ids.join(",")})`);
      req = req.or(ors.join(","));
    }
  }
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as OrderListRow[];
}

export type OrderDetail = Order & {
  contact: { id: string; first_name: string; last_name: string | null; email: string | null } | null;
  channel: { id: string; name: string } | null;
  items: OrderItem[];
};

export async function getOrder(id: string): Promise<OrderDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, contact:contacts(id, first_name, last_name, email), channel:sales_channels(id, name), items:order_items(*)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const order = data as unknown as OrderDetail;
  order.items.sort((a, b) => a.sort_order - b.sort_order);
  return order;
}

export type LedgerLine = {
  id: string;
  kind: "income" | "expense";
  amount_cents: number;
  gst_cents: number;
  description: string | null;
  category: { name: string; affects_profit: boolean } | null;
};

export async function ledgerForOrder(orderId: string): Promise<LedgerLine[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ledger_entries")
    .select("id, kind, amount_cents, gst_cents, description, category:ledger_categories(name, affects_profit)")
    .eq("order_id", orderId)
    .order("kind"); // income first, then expenses
  return (data ?? []) as unknown as LedgerLine[];
}

/** Profit on an order: what we kept after tax, cost of goods and fees. */
export function orderProfit(o: Pick<Order, "total_cents" | "tax_cents" | "fees_cents">, items: { quantity: number; unit_cost_cents: number }[]) {
  const cogs = items.reduce((s, i) => s + i.quantity * i.unit_cost_cents, 0);
  const revenue = o.total_cents - o.tax_cents;
  return { revenue, cogs, profit: revenue - cogs - o.fees_cents };
}

export type CustomerStats = {
  order_count: number;
  lifetime_spend_cents: number;
  last_order_date: string | null;
  average_order_cents: number;
};

export async function customerHistory(contactId: string) {
  const supabase = await createClient();
  const [{ data: stats }, { data: orders }] = await Promise.all([
    supabase.from("customer_stats").select("*").eq("contact_id", contactId).maybeSingle(),
    supabase
      .from("orders")
      .select("id, order_number, order_date, status, total_cents")
      .eq("contact_id", contactId)
      .order("order_date", { ascending: false })
      .limit(50),
  ]);
  return {
    stats: (stats as CustomerStats | null) ?? null,
    orders: (orders ?? []) as Pick<Order, "id" | "order_number" | "order_date" | "status" | "total_cents">[],
  };
}
