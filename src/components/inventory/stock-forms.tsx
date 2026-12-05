"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { StockState } from "@/app/(app)/inventory/actions";
import { keepFormValues } from "@/lib/keep-form-values";
import { MANUAL_STOCK_REASONS, STOCK_REASON_LABELS } from "@/lib/types";

type Action = (prev: StockState, formData: FormData) => Promise<StockState>;

function useDone(state: StockState, message: string) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast.success(message);
    }
  }, [state?.ok, message]);
  return ref;
}

/** Manual stock change: count correction, damaged, sample/giveaway, other. */
export function AdjustStockForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useDone(state, "Stock updated");
  return (
    <form ref={ref} action={formAction} onSubmit={keepFormValues(formAction)} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Change" htmlFor="direction">
          <NativeSelect id="direction" name="direction" defaultValue="remove">
            <option value="remove">Remove from stock</option>
            <option value="add">Add to stock</option>
          </NativeSelect>
        </Field>
        <Field label="How many" htmlFor="adj_quantity">
          <Input id="adj_quantity" name="quantity" inputMode="numeric" required />
        </Field>
      </div>
      <Field label="Reason" htmlFor="reason">
        <NativeSelect id="reason" name="reason" defaultValue="count_correction">
          {MANUAL_STOCK_REASONS.map((r) => (
            <option key={r} value={r}>{STOCK_REASON_LABELS[r]}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Note (optional)" htmlFor="adj_note">
        <Input id="adj_note" name="note" />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" variant="outline" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Adjust stock"}
      </Button>
    </form>
  );
}

/** Restock: adds stock, updates average cost, records the purchase in the ledger. */
export function RestockForm({
  action,
  suppliers,
  defaultSupplierId,
  defaultUnitCost,
  today,
}: {
  action: Action;
  suppliers: { id: string; name: string }[];
  defaultSupplierId: string | null;
  defaultUnitCost: string;
  today: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useDone(state, "Restock recorded");
  return (
    <form ref={ref} action={formAction} onSubmit={keepFormValues(formAction)} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="How many" htmlFor="rs_quantity">
          <Input id="rs_quantity" name="quantity" inputMode="numeric" required />
        </Field>
        <Field label="Cost per unit" htmlFor="rs_unit_cost">
          <Input id="rs_unit_cost" name="unit_cost" inputMode="decimal" placeholder="0.00" defaultValue={defaultUnitCost} required />
        </Field>
        <Field label="Date" htmlFor="rs_date">
          <Input id="rs_date" name="restock_date" type="date" defaultValue={today} required />
        </Field>
        <Field label="Supplier" htmlFor="rs_supplier">
          <NativeSelect id="rs_supplier" name="supplier_id" defaultValue={defaultSupplierId ?? ""}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Note (optional)" htmlFor="rs_note">
        <Input id="rs_note" name="note" placeholder="e.g. invoice number" />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Record restock"}
      </Button>
    </form>
  );
}
