"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/types";

// What the order form sends (amounts as typed, in dollars).
const formSchema = z.object({
  contact_id: z.string(),
  channel_id: z.string(),
  order_date: z.iso.date("Pick the order date."),
  status: z.enum(ORDER_STATUSES),
  discount: z.string(),
  shipping: z.string(),
  tax: z.string(),
  fees: z.string(),
  tracking_number: z.string().max(100),
  notes: z.string().max(5000),
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        product_id: z.string(),
        description: z.string().max(200),
        quantity: z.string(),
        unit_price: z.string(),
      }),
    )
    .max(100),
});

function dollars(value: string, label: string): number {
  const cents = parseMoney(value);
  if (cents === null) return 0;
  if (Number.isNaN(cents)) throw new Error(`${label}: enter an amount like 12.50`);
  return cents;
}

function buildPayload(raw: unknown, id?: string) {
  const f = formSchema.parse(raw);
  const items = f.items
    .filter((i) => i.product_id || i.description.trim())
    .map((i, n) => {
      const qty = Number(i.quantity);
      if (!Number.isInteger(qty) || qty < 1) throw new Error(`Line ${n + 1}: quantity must be a whole number, 1 or more.`);
      if (!i.product_id && !i.description.trim()) throw new Error(`Line ${n + 1}: pick a product or describe the item.`);
      return {
        id: i.id || undefined,
        product_id: i.product_id || null,
        description: i.description.trim(),
        quantity: qty,
        unit_price_cents: dollars(i.unit_price, `Line ${n + 1} price`),
      };
    });
  if (items.length === 0) throw new Error("Add at least one item.");

  const payload = {
    id,
    contact_id: f.contact_id || null,
    channel_id: f.channel_id || null,
    order_date: f.order_date,
    status: f.status,
    discount_cents: dollars(f.discount, "Discount"),
    shipping_charged_cents: dollars(f.shipping, "Shipping charged"),
    tax_cents: dollars(f.tax, "Tax"),
    fees_cents: dollars(f.fees, "Fees"),
    tracking_number: f.tracking_number.trim(),
    notes: f.notes.trim(),
    items,
  };
  const subtotal = items.reduce((s, i) => s + i.quantity * i.unit_price_cents, 0);
  if (payload.discount_cents > subtotal + payload.shipping_charged_cents) {
    throw new Error("The discount is bigger than the order. Check the amounts.");
  }
  return payload;
}

async function save(raw: FormDataEntryValue | null, id?: string): Promise<ActionState | string> {
  await getCurrentProfile();
  let payload;
  try {
    payload = buildPayload(JSON.parse(String(raw ?? "{}")), id);
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues[0].message : (e as Error).message;
    return { error: msg };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_order", { p: payload });
  if (error) return { error: `Couldn't save the order: ${error.message}` };
  return data as string;
}

function refresh(orderId?: string, contactId?: string | null) {
  revalidatePath("/orders");
  revalidatePath("/products", "layout");
  revalidatePath("/inventory");
  revalidatePath("/");
  if (orderId) revalidatePath(`/orders/${orderId}`);
  if (contactId) revalidatePath(`/contacts/${contactId}`);
}

export async function createOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await save(formData.get("payload"));
  if (typeof result !== "string") return result;
  refresh(result);
  revalidatePath("/contacts", "layout");
  redirect(`/orders/${result}`);
}

export async function updateOrder(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await save(formData.get("payload"), id);
  if (typeof result !== "string") return result;
  refresh(id);
  revalidatePath("/contacts", "layout");
  redirect(`/orders/${id}`);
}

export async function changeOrderStatus(id: string, status: OrderStatus): Promise<{ error: string } | void> {
  await getCurrentProfile();
  if (!ORDER_STATUSES.includes(status)) return { error: "Unknown status." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_status", { p_order_id: id, p_status: status });
  if (error) return { error: error.message };
  refresh(id);
  revalidatePath("/contacts", "layout");
}

export async function deleteOrder(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_order", { p_order_id: id });
  if (error) return { error: `Couldn't delete: ${error.message}` };
  refresh();
  revalidatePath("/contacts", "layout");
  redirect("/orders");
}
