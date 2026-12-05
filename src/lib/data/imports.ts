import "server-only";
import { listChannels, listProducts } from "@/lib/data/catalog";
import type { ColumnMapping } from "@/lib/order-import";
import { createClient } from "@/lib/supabase/server";

export type ImportHistoryRow = {
  id: string;
  file_name: string;
  order_count: number;
  skipped_count: number;
  contacts_created: number;
  products_created: number;
  created_at: string;
  channel: { name: string } | null;
  creator: { display_name: string } | null;
};

/** Everything the import page needs to check a file in the browser before anything is saved. */
export async function importPageData() {
  const supabase = await createClient();
  const [channels, products, { data: refs }, { data: contacts }, { data: mappings }, { data: history }] = await Promise.all([
    listChannels(),
    listProducts({ active: "all" }),
    supabase.from("orders").select("channel_id, external_ref").not("external_ref", "is", null).limit(20000),
    supabase.from("contacts").select("email, first_name, last_name").limit(20000),
    supabase.from("sales_channels").select("id, import_mapping"),
    supabase
      .from("order_imports")
      .select("id, file_name, order_count, skipped_count, contacts_created, products_created, created_at, channel:sales_channels(name), creator:profiles!order_imports_created_by_fkey(display_name)")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const existingRefs: Record<string, string[]> = {};
  for (const r of refs ?? []) {
    const k = r.channel_id ?? "none";
    (existingRefs[k] ??= []).push(String(r.external_ref).toLowerCase());
  }
  const savedMappings: Record<string, ColumnMapping> = {};
  for (const m of mappings ?? []) if (m.import_mapping) savedMappings[m.id] = m.import_mapping as ColumnMapping;

  return {
    channels: channels.map((c) => ({ id: c.id, name: c.name, fee_percent: c.fee_percent, fee_fixed_cents: c.fee_fixed_cents, active: c.active })),
    products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, price_cents: p.price_cents, fulfillment: p.fulfillment })),
    existingRefs,
    contactEmails: (contacts ?? []).filter((c) => c.email).map((c) => String(c.email)),
    // "first|last" for every contact (the import matches by exact name when there's no email, if only one has it)
    contactNames: (contacts ?? []).map((c) => `${c.first_name}|${c.last_name ?? ""}`.toLowerCase()),
    savedMappings,
    history: (history ?? []) as unknown as ImportHistoryRow[],
  };
}
