"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { MANUAL_STOCK_REASONS } from "@/lib/types";

export type StockState = (ActionState & { ok?: number }) | undefined;

function refresh(productId: string) {
  revalidatePath(`/products/${productId}`);
  revalidatePath("/products");
  revalidatePath("/inventory");
}

const adjustSchema = z.object({
  direction: z.enum(["add", "remove"]),
  quantity: z.number({ error: "Enter how many." }).int("Whole numbers only.").min(1, "Enter at least 1."),
  reason: z.enum(MANUAL_STOCK_REASONS as [string, ...string[]], { error: "Pick a reason." }),
  note: z.string().max(500).nullable(),
});

export async function adjustStock(productId: string, _prev: StockState, formData: FormData): Promise<StockState> {
  await getCurrentProfile();
  const qty = text(formData, "quantity");
  const parsed = adjustSchema.safeParse({
    direction: text(formData, "direction"),
    quantity: qty && /^\d+$/.test(qty) ? Number(qty) : NaN,
    reason: text(formData, "reason"),
    note: text(formData, "note"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const change = parsed.data.direction === "add" ? parsed.data.quantity : -parsed.data.quantity;
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_product_id: productId,
    p_qty_change: change,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note,
  });
  if (error) return { error: error.message };
  refresh(productId);
  return { ok: Date.now() };
}

const restockSchema = z.object({
  quantity: z.number({ error: "Enter how many." }).int("Whole numbers only.").min(1, "Enter at least 1."),
  unit_cost_cents: z.number({ error: "Enter the cost per unit, like 4.50" }).int().min(0),
  restock_date: z.iso.date("Pick a date."),
  supplier_id: z.uuid().nullable(),
  note: z.string().max(500).nullable(),
});

export async function recordRestock(productId: string, _prev: StockState, formData: FormData): Promise<StockState> {
  await getCurrentProfile();
  const qty = text(formData, "quantity");
  const parsed = restockSchema.safeParse({
    quantity: qty && /^\d+$/.test(qty) ? Number(qty) : NaN,
    unit_cost_cents: parseMoney(formData.get("unit_cost")),
    restock_date: text(formData, "restock_date"),
    supplier_id: text(formData, "supplier_id"),
    note: text(formData, "note"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_restock", {
    p_product_id: productId,
    p_quantity: parsed.data.quantity,
    p_unit_cost_cents: parsed.data.unit_cost_cents,
    p_restock_date: parsed.data.restock_date,
    p_supplier_id: parsed.data.supplier_id,
    p_note: parsed.data.note,
  });
  if (error) return { error: error.message };
  refresh(productId);
  return { ok: Date.now() };
}
