"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { IMPORT_FIELDS, IMPORT_MAX_ORDERS } from "@/lib/order-import";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUSES } from "@/lib/types";

const cents = z.number().int().min(0).max(100_000_000);
const fieldKeys = IMPORT_FIELDS.map((f) => f.key) as [string, ...string[]];

// What the import page sends after the preview. Checked again here: never trust the browser.
const schema = z.object({
  file_name: z.string().trim().min(1).max(200),
  channel_id: z.uuid("Pick the sales channel these orders came from."),
  create_contacts: z.boolean(),
  mapping: z.partialRecord(z.enum(fieldKeys), z.string().max(200)),
  new_products: z
    .array(
      z.object({
        key: z.string().min(1).max(300),
        name: z.string().trim().min(1, "A new product needs a name.").max(120),
        sku: z.string().trim().max(100),
        fulfillment: z.enum(["pod", "inhouse"]),
        price_cents: cents,
        cost_cents: cents.nullable(),
      }),
    )
    .max(500),
  orders: z
    .array(
      z.object({
        ref: z.string().trim().min(1).max(100),
        order_date: z.iso.date(),
        status: z.enum(ORDER_STATUSES),
        discount_cents: cents,
        shipping_charged_cents: cents,
        tax_cents: cents,
        fees_cents: cents,
        customer: z
          .object({
            email: z.union([z.literal(""), z.email().max(200)]),
            first_name: z.string().max(80),
            last_name: z.string().max(80),
          })
          .nullable(),
        items: z
          .array(
            z.object({
              product_id: z.uuid().nullable(),
              product_key: z.string().max(300).nullable(),
              description: z.string().trim().min(1).max(200),
              quantity: z.number().int().min(1).max(100_000),
              unit_price_cents: cents,
            }),
          )
          .min(1)
          .max(200),
      }),
    )
    .min(1, "There are no orders to import.")
    .max(IMPORT_MAX_ORDERS, `Import at most ${IMPORT_MAX_ORDERS} orders at a time (split the file).`),
});

export type ImportResult =
  | { error: string }
  | { ok: true; imported: number; skipped: number; contacts_created: number; products_created: number };

function refresh() {
  revalidatePath("/orders", "layout");
  revalidatePath("/contacts", "layout");
  revalidatePath("/products", "layout");
  revalidatePath("/inventory");
  revalidatePath("/money", "layout");
  revalidatePath("/reports");
  revalidatePath("/");
}

export async function importOrders(payloadJson: string): Promise<ImportResult> {
  await getCurrentProfile();
  let payload;
  try {
    payload = schema.parse(JSON.parse(payloadJson));
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : "The file couldn't be read. Try again." };
  }
  for (const o of payload.orders) {
    const subtotal = o.items.reduce((s, i) => s + i.quantity * i.unit_price_cents, 0);
    if (o.discount_cents > subtotal + o.shipping_charged_cents) return { error: `Order ${o.ref}: the discount is bigger than the order.` };
    if (o.items.some((i) => !i.product_id && i.product_key && !payload.new_products.some((p) => p.key === i.product_key))) {
      return { error: `Order ${o.ref}: an item refers to a product that isn't set up.` };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_orders", { p: payload });
  if (error) {
    const msg = error.message.includes("products_sku_unique")
      ? "A new product has the same SKU as an existing one. Pick the existing product instead."
      : error.message;
    return { error: `Nothing was imported: ${msg}` };
  }
  refresh();
  const r = data as { imported: number; skipped: number; contacts_created: number; products_created: number };
  return { ok: true, ...r };
}

export async function undoImport(id: string): Promise<{ error: string } | { ok: string }> {
  await getCurrentProfile();
  if (!z.uuid().safeParse(id).success) return { error: "Import not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("undo_import", { p_import_id: id });
  if (error) return { error: `Couldn't undo: ${error.message}` };
  refresh();
  const r = data as { orders: number; contacts: number; products: number };
  const bits = [`${r.orders} ${r.orders === 1 ? "order" : "orders"}`];
  if (r.contacts) bits.push(`${r.contacts} new ${r.contacts === 1 ? "contact" : "contacts"}`);
  if (r.products) bits.push(`${r.products} new ${r.products === 1 ? "product" : "products"}`);
  return { ok: `Import undone: removed ${bits.join(", ")}.` };
}
