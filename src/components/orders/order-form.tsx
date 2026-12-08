"use client";

import { useActionState, useMemo, useState } from "react";
import { PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput, estimateFee, formatMoney, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, type OrderStatus, type SalesChannel } from "@/lib/types";

export type ProductOption = {
  id: string;
  name: string;
  price_cents: number;
  fulfillment: "pod" | "inhouse";
  unit_cost_cents: number; // current cost, for the profit estimate on new lines
  stock_qty: number;
  active: boolean;
};

type Line = {
  key: string;
  id?: string; // existing line
  product_id: string;
  description: string;
  quantity: string;
  unit_price: string;
  frozen_cost_cents?: number; // cost already locked in on an existing line
};

export type OrderFormInitial = {
  contact_id: string;
  channel_id: string;
  order_date: string;
  status: OrderStatus;
  discount: string;
  shipping: string;
  tax: string;
  fees: string;
  tracking_number: string;
  notes: string;
  items: Omit<Line, "key">[];
};

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial: OrderFormInitial;
  isEdit: boolean;
  products: ProductOption[];
  channels: SalesChannel[];
  contacts: { id: string; name: string; email: string | null }[];
  cancelHref: string;
};

const newKey = () => Math.random().toString(36).slice(2);
const blankLine = (): Line => ({ key: newKey(), product_id: "", description: "", quantity: "1", unit_price: "" });

export function OrderForm({ action, initial, isEdit, products, channels, contacts, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const { items: initialItems, ...initialFields } = initial;
  const [f, setF] = useState(initialFields);
  const [lines, setLines] = useState<Line[]>(
    initialItems.length ? initialItems.map((i) => ({ ...i, key: newKey() })) : [blankLine()],
  );
  // Fees follow the channel estimate until someone types their own amount.
  const [feesTouched, setFeesTouched] = useState(isEdit);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  const channel = channels.find((c) => c.id === f.channel_id) ?? null;
  const subtotal = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (parseMoney(l.unit_price) || 0), 0);
  const discount = parseMoney(f.discount) || 0;
  const shipping = parseMoney(f.shipping) || 0;
  const tax = parseMoney(f.tax) || 0;
  const total = subtotal - discount + shipping + tax;
  const estimatedFees = estimateFee(total, channel);
  const fees = feesTouched ? parseMoney(f.fees) || 0 : estimatedFees;
  const cogs = lines.reduce((s, l) => {
    const unit = l.frozen_cost_cents ?? productById.get(l.product_id)?.unit_cost_cents ?? 0;
    return s + (Number(l.quantity) || 0) * unit;
  }, 0);
  const profit = total - tax - cogs - fees;

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }
  function pickProduct(key: string, productId: string) {
    const p = productById.get(productId);
    updateLine(key, {
      product_id: productId,
      description: p?.name ?? "",
      unit_price: p ? centsToInput(p.price_cents) : "",
      frozen_cost_cents: undefined, // product changed → cost is taken fresh when saved
    });
  }

  const payload = JSON.stringify({
    contact_id: f.contact_id,
    channel_id: f.channel_id,
    order_date: f.order_date,
    status: f.status,
    discount: f.discount,
    shipping: f.shipping,
    tax: f.tax,
    fees: feesTouched ? f.fees : centsToInput(estimatedFees),
    tracking_number: f.tracking_number,
    notes: f.notes,
    items: lines.map(({ id, product_id, description, quantity, unit_price }) => ({ id, product_id, description, quantity, unit_price })),
  });

  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-3xl flex-col gap-6">
      <input type="hidden" name="payload" value={payload} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer" htmlFor="contact_id" hint="Not listed? Add them in Contacts first.">
          <NativeSelect id="contact_id" value={f.contact_id} onChange={set("contact_id")}>
            <option value="">No customer / walk-in</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.email ? ` (${c.email})` : ""}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Order date" htmlFor="order_date">
          <Input id="order_date" type="date" value={f.order_date} onChange={set("order_date")} required />
        </Field>
        <Field label="Channel" htmlFor="channel_id">
          <NativeSelect id="channel_id" value={f.channel_id} onChange={set("channel_id")}>
            <option value="">—</option>
            {channels.filter((c) => c.active || c.id === f.channel_id).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Status" htmlFor="status">
          <NativeSelect id="status" value={f.status} onChange={set("status")}>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">Items</legend>
        {lines.map((l, i) => {
          const p = productById.get(l.product_id);
          const lineTotal = (Number(l.quantity) || 0) * (parseMoney(l.unit_price) || 0);
          return (
            <div key={l.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-3 sm:grid-cols-[2fr_5rem_7rem_auto] sm:items-end sm:border-0 sm:p-0">
              <Field label={i === 0 ? "Product" : ""} htmlFor={`p-${l.key}`} className="col-span-2 sm:col-span-1">
                <NativeSelect id={`p-${l.key}`} aria-label="Product" value={l.product_id} onChange={(e) => pickProduct(l.key, e.target.value)}>
                  <option value="">Custom item (type a description)</option>
                  {products.filter((p) => p.active || p.id === l.product_id).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.fulfillment === "inhouse" ? ` (${p.stock_qty} in stock)` : " (POD)"}
                    </option>
                  ))}
                </NativeSelect>
                {!l.product_id && (
                  <Input
                    aria-label="Description"
                    placeholder="Description"
                    value={l.description}
                    onChange={(e) => updateLine(l.key, { description: e.target.value })}
                    className="mt-2"
                  />
                )}
                {p?.fulfillment === "inhouse" && Number(l.quantity) > p.stock_qty && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">Only {p.stock_qty} in stock.</p>
                )}
              </Field>
              <Field label={i === 0 ? "Qty" : ""} htmlFor={`q-${l.key}`}>
                <Input id={`q-${l.key}`} aria-label="Quantity" inputMode="numeric" value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: e.target.value })} />
              </Field>
              <Field label={i === 0 ? "Price each" : ""} htmlFor={`u-${l.key}`}>
                <Input id={`u-${l.key}`} aria-label="Price each" inputMode="decimal" placeholder="0.00" value={l.unit_price} onChange={(e) => updateLine(l.key, { unit_price: e.target.value })} />
              </Field>
              <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:h-9 sm:justify-end">
                <span className="text-sm text-muted-foreground sm:hidden">{formatMoney(lineTotal)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove item"
                  disabled={lines.length === 1}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setLines((ls) => [...ls, blankLine()])}>
          <PlusIcon /> Add item
        </Button>
      </fieldset>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Discount" htmlFor="discount">
          <Input id="discount" inputMode="decimal" placeholder="0.00" value={f.discount} onChange={set("discount")} />
        </Field>
        <Field label="Shipping charged" htmlFor="shipping" hint="What the customer paid for shipping.">
          <Input id="shipping" inputMode="decimal" placeholder="0.00" value={f.shipping} onChange={set("shipping")} />
        </Field>
        <Field label="Tax collected" htmlFor="tax">
          <Input id="tax" inputMode="decimal" placeholder="0.00" value={f.tax} onChange={set("tax")} />
        </Field>
        <Field
          label="Platform & payment fees"
          htmlFor="fees"
          hint={feesTouched ? "Typed by you." : channel ? `Estimated for ${channel.name}.` : "Pick a channel to estimate."}
        >
          <div className="flex gap-1">
            <Input
              id="fees"
              inputMode="decimal"
              placeholder="0.00"
              value={feesTouched ? f.fees : centsToInput(estimatedFees)}
              onChange={(e) => {
                setFeesTouched(true);
                setF((prev) => ({ ...prev, fees: e.target.value }));
              }}
            />
            {feesTouched && (
              <Button type="button" variant="ghost" size="icon" aria-label="Use estimate" title="Use the channel estimate" onClick={() => setFeesTouched(false)}>
                <RefreshCwIcon />
              </Button>
            )}
          </div>
        </Field>
      </div>

      <div className="rounded-lg border bg-muted/40 p-4 text-sm">
        <dl className="grid grid-cols-[1fr_auto] gap-y-1">
          <dt>Items</dt><dd className="text-right">{formatMoney(subtotal)}</dd>
          {discount > 0 && (<><dt className="text-muted-foreground">− Discount</dt><dd className="text-right text-muted-foreground">{formatMoney(discount)}</dd></>)}
          {shipping > 0 && (<><dt className="text-muted-foreground">+ Shipping charged</dt><dd className="text-right text-muted-foreground">{formatMoney(shipping)}</dd></>)}
          {tax > 0 && (<><dt className="text-muted-foreground">+ Tax</dt><dd className="text-right text-muted-foreground">{formatMoney(tax)}</dd></>)}
          <dt className="border-t pt-1 font-medium">Customer paid</dt><dd className="border-t pt-1 text-right font-semibold">{formatMoney(total)}</dd>
          <dt className="mt-2 text-muted-foreground">Cost of goods (est.)</dt><dd className="mt-2 text-right text-muted-foreground">{formatMoney(cogs)}</dd>
          <dt className="text-muted-foreground">Fees</dt><dd className="text-right text-muted-foreground">{formatMoney(fees)}</dd>
          <dt className="font-medium">Profit (est.)</dt>
          <dd className={cn("text-right font-semibold", profit < 0 && "text-destructive")}>{formatMoney(profit)}</dd>
        </dl>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tracking number" htmlFor="tracking_number">
          <Input id="tracking_number" value={f.tracking_number} onChange={set("tracking_number")} />
        </Field>
        <Field label="Notes" htmlFor="notes">
          <Textarea id="notes" rows={2} value={f.notes} onChange={set("notes")} />
        </Field>
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : isEdit ? "Save changes" : "Create order"}
        </Button>
        <ButtonLink variant="outline" href={cancelHref}>Cancel</ButtonLink>
      </div>
    </form>
  );
}
