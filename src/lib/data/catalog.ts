import "server-only";
import { cache } from "react";
import { estimateFee } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import type { Product, SalesChannel } from "@/lib/types";

export const listChannels = cache(async (): Promise<SalesChannel[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_channels").select("*").order("sort_order").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ ...c, fee_percent: Number(c.fee_percent) }));
});

export async function getDefaultChannel(): Promise<SalesChannel | null> {
  const channels = await listChannels();
  return channels.find((c) => c.is_default) ?? channels[0] ?? null;
}

/** Cost of making one unit: POD base + POD shipping, or the in-house unit cost. */
export function productUnitCost(p: Product): number {
  return p.fulfillment === "pod"
    ? (p.pod_base_cost_cents ?? 0) + (p.pod_shipping_cost_cents ?? 0)
    : (p.unit_cost_cents ?? 0);
}

export type MarginBreakdown = {
  price: number;
  productCost: number;
  shippingCost: number;
  fees: number;
  margin: number;
};

/** True margin per unit: price − product cost − POD shipping − estimated platform/payment fees. */
export function productMargin(p: Product, channel: SalesChannel | null): MarginBreakdown {
  const productCost = p.fulfillment === "pod" ? (p.pod_base_cost_cents ?? 0) : (p.unit_cost_cents ?? 0);
  const shippingCost = p.fulfillment === "pod" ? (p.pod_shipping_cost_cents ?? 0) : 0;
  const fees = estimateFee(p.price_cents, channel);
  return {
    price: p.price_cents,
    productCost,
    shippingCost,
    fees,
    margin: p.price_cents - productCost - shippingCost - fees,
  };
}

export type ProductQuery = { q?: string; fulfillment?: string; active?: string; category?: string };

export async function listProducts(query: ProductQuery = {}): Promise<Product[]> {
  const supabase = await createClient();
  let req = supabase.from("products").select("*").order("name").limit(1000);
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) req = req.or(`name.ilike.%${q}%,sku.ilike.%${q}%,category.ilike.%${q}%`);
  if (query.fulfillment === "pod" || query.fulfillment === "inhouse") req = req.eq("fulfillment", query.fulfillment);
  if (query.active !== "all") req = req.eq("active", query.active !== "inactive");
  if (query.category) req = req.eq("category", query.category);
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getProduct(id: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function listCategories(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("category").not("category", "is", null);
  return [...new Set((data ?? []).map((r) => r.category as string))].sort();
}

export function isLowStock(p: Product): boolean {
  return p.fulfillment === "inhouse" && p.reorder_level !== null && p.stock_qty <= p.reorder_level;
}
