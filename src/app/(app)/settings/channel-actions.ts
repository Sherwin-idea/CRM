"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { UNIQUE_VIOLATION, text } from "@/lib/form";
import { parseMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type ChannelState = { error?: string; ok?: number } | undefined;

const schema = z.object({
  name: z.string({ error: "Enter a name." }).min(1, "Enter a name.").max(60),
  fee_percent: z.number({ error: "Fee %: enter a number like 2.9" }).min(0).max(99.99, "Fee % must be under 100."),
  fee_fixed_cents: z.number({ error: "Fixed fee: enter an amount like 0.30" }).int().min(0),
  active: z.boolean(),
});

function read(formData: FormData) {
  const pct = text(formData, "fee_percent") ?? "0";
  return schema.safeParse({
    name: text(formData, "name"),
    fee_percent: /^\d+(\.\d{1,2})?$/.test(pct) ? Number(pct) : NaN,
    fee_fixed_cents: parseMoney(formData.get("fee_fixed")) ?? 0,
    active: formData.get("active") === "on",
  });
}

function done() {
  revalidatePath("/settings");
  revalidatePath("/products", "layout");
  revalidatePath("/orders", "layout");
}

export async function saveChannel(id: string | null, _prev: ChannelState, formData: FormData): Promise<ChannelState> {
  await getCurrentProfile();
  const parsed = read(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("sales_channels").update(parsed.data).eq("id", id)
    : await supabase.from("sales_channels").insert({ ...parsed.data, sort_order: 100 });
  if (error) return { error: error.code === UNIQUE_VIOLATION ? "A channel with that name already exists." : error.message };
  done();
  return { ok: Date.now() };
}

/** The default channel is used for product margin estimates and pre-selected on new orders. */
export async function makeDefaultChannel(id: string): Promise<{ error: string } | void> {
  await getCurrentProfile();
  const supabase = await createClient();
  const { error: clear } = await supabase.from("sales_channels").update({ is_default: false }).eq("is_default", true);
  if (clear) return { error: clear.message };
  const { error } = await supabase.from("sales_channels").update({ is_default: true, active: true }).eq("id", id);
  if (error) return { error: error.message };
  done();
}
