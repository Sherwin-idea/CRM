"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, UNIQUE_VIOLATION, fieldErrorsFrom, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

const money = (label: string) =>
  z.number({ error: `${label}: enter an amount like 12.50` }).int().min(0, `${label} can't be negative.`);
const optionalMoney = (label: string) => money(label).nullable();
const optionalInt = (label: string) =>
  z.number({ error: `${label}: enter a whole number.` }).int(`${label}: enter a whole number.`).min(0, `${label} can't be negative.`).nullable();

const productSchema = z.object({
  name: z.string({ error: "Name is required." }).min(1, "Name is required.").max(120),
  sku: z.string().max(60).nullable(),
  category: z.string().max(60).nullable(),
  photo_path: z.string().max(300).nullable(),
  price_cents: money("Price"),
  fulfillment: z.enum(["pod", "inhouse"], { error: "Choose how it's fulfilled." }),
  active: z.boolean(),
  pod_base_cost_cents: optionalMoney("POD base cost"),
  pod_shipping_cost_cents: optionalMoney("POD shipping cost"),
  pod_provider: z.string().max(60).nullable(),
  unit_cost_cents: optionalMoney("Unit cost"),
  reorder_level: optionalInt("Reorder level"),
  supplier_id: z.uuid().nullable(),
  notes: z.string().max(10000).nullable(),
});

/** Blank → null; "abc" → NaN (so validation reports it). */
function int(formData: FormData, key: string): number | null {
  const v = text(formData, key);
  if (v === null) return null;
  return /^-?\d+$/.test(v) ? Number(v) : NaN;
}

function readProduct(formData: FormData) {
  const fulfillment = text(formData, "fulfillment");
  const pod = fulfillment === "pod";
  return productSchema.safeParse({
    name: text(formData, "name"),
    sku: text(formData, "sku"),
    category: text(formData, "category"),
    photo_path: text(formData, "photo_path"),
    price_cents: parseMoney(formData.get("price")) ?? 0,
    fulfillment,
    active: formData.get("active") === "on",
    // Only keep the cost fields that apply to this kind of product.
    pod_base_cost_cents: pod ? parseMoney(formData.get("pod_base_cost")) : null,
    pod_shipping_cost_cents: pod ? parseMoney(formData.get("pod_shipping_cost")) : null,
    pod_provider: pod ? text(formData, "pod_provider") : null,
    unit_cost_cents: pod ? null : parseMoney(formData.get("unit_cost")),
    reorder_level: pod ? null : int(formData, "reorder_level"),
    supplier_id: pod ? null : text(formData, "supplier_id"),
    notes: text(formData, "notes"),
  });
}

function friendly(error: { code?: string; message: string }): ActionState {
  if (error.code === UNIQUE_VIOLATION) return { fieldErrors: { sku: "Another product already uses this SKU." } };
  return { error: `Couldn't save: ${error.message}` };
}

export async function createProduct(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await getCurrentProfile();
  const parsed = readProduct(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const startingStock = parsed.data.fulfillment === "inhouse" ? int(formData, "starting_stock") : null;
  if (startingStock !== null && (Number.isNaN(startingStock) || startingStock < 0)) {
    return { fieldErrors: { starting_stock: "Enter a whole number, 0 or more." } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert({ ...parsed.data, created_by: me.id })
    .select("id")
    .single();
  if (error) return friendly(error);

  if (startingStock) {
    const { error: stockError } = await supabase.rpc("adjust_stock", {
      p_product_id: data.id,
      p_qty_change: startingStock,
      p_reason: "count_correction",
      p_note: "Starting stock",
    });
    if (stockError) return { error: `Product saved, but starting stock failed: ${stockError.message}` };
  }

  revalidatePath("/products");
  revalidatePath("/inventory");
  redirect(`/products/${data.id}`);
}

export async function updateProduct(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentProfile();
  const parsed = readProduct(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("products")
    .select("fulfillment, stock_qty, photo_path")
    .eq("id", id)
    .single();
  if (current && current.fulfillment !== parsed.data.fulfillment && current.stock_qty !== 0) {
    return {
      fieldErrors: {
        fulfillment: `This product still has ${current.stock_qty} in stock. Adjust stock to 0 before switching it to print-on-demand.`,
      },
    };
  }

  const { error } = await supabase.from("products").update(parsed.data).eq("id", id);
  if (error) return friendly(error);
  // Photo replaced or removed: delete the old file so storage doesn't fill up.
  if (current?.photo_path && current.photo_path !== parsed.data.photo_path) {
    await supabase.storage.from("product-photos").remove([current.photo_path]);
  }
  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  revalidatePath("/inventory");
  redirect(`/products/${id}`);
}

export async function deleteProduct(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { count } = await supabase.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", id);
  if ((count ?? 0) > 0) {
    return { error: "This product appears on orders, so it can't be deleted. Edit it and untick “Active” instead." };
  }
  const { data: product } = await supabase.from("products").select("photo_path").eq("id", id).single();
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return { error: `Couldn't delete: ${error.message}` };
  if (product?.photo_path) await supabase.storage.from("product-photos").remove([product.photo_path]);
  revalidatePath("/products");
  revalidatePath("/inventory");
  redirect("/products");
}
