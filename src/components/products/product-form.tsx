"use client";

import { useActionState, useState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Field } from "@/components/field";
import { PhotoUpload } from "@/components/products/photo-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput, estimateFee, formatMoney, formatPercent, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { FULFILLMENT_LABELS, POD_PROVIDERS, type Fulfillment, type Product, type SalesChannel } from "@/lib/types";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  product?: Product;
  categories: string[];
  suppliers: { id: string; name: string }[];
  defaultChannel: SalesChannel | null;
  cancelHref: string;
};

export function ProductForm({ action, product, categories, suppliers, defaultChannel, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  const [fulfillment, setFulfillment] = useState<Fulfillment>(product?.fulfillment ?? "pod");
  const [price, setPrice] = useState(centsToInput(product?.price_cents));
  const [podBase, setPodBase] = useState(centsToInput(product?.pod_base_cost_cents));
  const [podShip, setPodShip] = useState(centsToInput(product?.pod_shipping_cost_cents));
  const [unitCost, setUnitCost] = useState(centsToInput(product?.unit_cost_cents));

  // Live margin preview (same formula as the product page).
  const p = parseMoney(price) || 0;
  const cost = fulfillment === "pod" ? (parseMoney(podBase) || 0) + (parseMoney(podShip) || 0) : parseMoney(unitCost) || 0;
  const fee = estimateFee(p, defaultChannel);
  const margin = p - cost - fee;

  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-2xl flex-col gap-6">
      <PhotoUpload initialPath={product?.photo_path ?? null} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *" htmlFor="name" error={err.name} className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={product?.name} required autoFocus={!product} />
        </Field>
        <Field label="SKU" htmlFor="sku" error={err.sku} hint="Your own product code, optional.">
          <Input id="sku" name="sku" defaultValue={product?.sku ?? ""} autoComplete="off" />
        </Field>
        <Field label="Category" htmlFor="category" error={err.category} hint="e.g. T-shirts, Mugs, Stickers">
          <Input id="category" name="category" list="product-categories" defaultValue={product?.category ?? ""} autoComplete="off" />
          <datalist id="product-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Selling price (CAD) *" htmlFor="price" error={err.price_cents}>
          <Input id="price" name="price" inputMode="decimal" placeholder="0.00" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="size-4" />
          Active (currently for sale)
        </label>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">How is it made and shipped?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(FULFILLMENT_LABELS) as Fulfillment[]).map((f) => (
            <label
              key={f}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-muted",
              )}
            >
              <input type="radio" name="fulfillment" value={f} checked={fulfillment === f} onChange={() => setFulfillment(f)} className="sr-only" />
              <span className="font-medium">{FULFILLMENT_LABELS[f]}</span>
              <span className="text-xs text-muted-foreground">
                {f === "pod" ? "Made & shipped by our POD provider. No stock." : "We hold stock and ship it ourselves."}
              </span>
            </label>
          ))}
        </div>
        {err.fulfillment && <p className="text-sm text-destructive">{err.fulfillment}</p>}
      </fieldset>

      {fulfillment === "pod" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="POD base cost" htmlFor="pod_base_cost" error={err.pod_base_cost_cents} hint="What the provider charges per item.">
            <Input id="pod_base_cost" name="pod_base_cost" inputMode="decimal" placeholder="0.00" value={podBase} onChange={(e) => setPodBase(e.target.value)} />
          </Field>
          <Field label="POD shipping cost" htmlFor="pod_shipping_cost" error={err.pod_shipping_cost_cents} hint="What the provider charges to ship one.">
            <Input id="pod_shipping_cost" name="pod_shipping_cost" inputMode="decimal" placeholder="0.00" value={podShip} onChange={(e) => setPodShip(e.target.value)} />
          </Field>
          <Field label="Provider" htmlFor="pod_provider" error={err.pod_provider}>
            <Input id="pod_provider" name="pod_provider" list="pod-providers" defaultValue={product?.pod_provider ?? ""} autoComplete="off" />
            <datalist id="pod-providers">
              {POD_PROVIDERS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Unit cost"
            htmlFor="unit_cost"
            error={err.unit_cost_cents}
            hint={product ? "Updated automatically by restocks (running average). Edit only to correct it." : "What one unit costs you."}
          >
            <Input id="unit_cost" name="unit_cost" inputMode="decimal" placeholder="0.00" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          </Field>
          {product ? (
            <Field label="In stock" htmlFor="stock_display" hint="Change stock with Adjust or Restock on the product page.">
              <Input id="stock_display" value={product.stock_qty} disabled />
            </Field>
          ) : (
            <Field label="Starting stock" htmlFor="starting_stock" error={err.starting_stock} hint="How many you have right now.">
              <Input id="starting_stock" name="starting_stock" inputMode="numeric" placeholder="0" />
            </Field>
          )}
          <Field label="Reorder when stock reaches" htmlFor="reorder_level" error={err.reorder_level} hint="You'll get a low-stock alert at this level.">
            <Input id="reorder_level" name="reorder_level" inputMode="numeric" defaultValue={product?.reorder_level ?? ""} />
          </Field>
          <Field label="Supplier" htmlFor="supplier_id" error={err.supplier_id} hint="Contacts with type “Supplier”.">
            <NativeSelect id="supplier_id" name="supplier_id" defaultValue={product?.supplier_id ?? ""}>
              <option value="">—</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      )}

      <div className="rounded-lg border bg-muted/40 p-3 text-sm">
        <p className="mb-1 font-medium">Estimated margin per sale</p>
        <p className="text-muted-foreground">
          {formatMoney(p)} price − {formatMoney(cost)} cost − {formatMoney(fee)} fees
          {defaultChannel ? ` (${defaultChannel.name})` : ""} ={" "}
          <span className={cn("font-semibold", margin < 0 ? "text-destructive" : "text-foreground")}>
            {formatMoney(margin)} ({formatPercent(margin, p)})
          </span>
        </p>
      </div>

      <Field label="Notes" htmlFor="notes" error={err.notes}>
        <Textarea id="notes" name="notes" rows={3} defaultValue={product?.notes ?? ""} />
      </Field>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : product ? "Save changes" : "Add product"}
        </Button>
        <ButtonLink variant="outline" href={cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
