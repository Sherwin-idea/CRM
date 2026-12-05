"use client";

import { useActionState, useState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AppSettings, LedgerCategory, LedgerEntry, LedgerKind } from "@/lib/types";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  entry?: Partial<LedgerEntry>;
  categories: LedgerCategory[];
  projects: { id: string; label: string }[];
  settings: AppSettings;
  returnTo: string;
  isEdit: boolean;
};

export function EntryForm({ action, entry, categories, projects, settings, returnTo, isEdit }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  const [kind, setKind] = useState<LedgerKind>(entry?.kind ?? "expense");
  const [amount, setAmount] = useState(centsToInput(entry?.amount_cents));
  const [gstOn, setGstOn] = useState((entry?.gst_cents ?? 0) > 0);
  const [gst, setGst] = useState(centsToInput(entry?.gst_cents || null));
  const [gstTouched, setGstTouched] = useState(isEdit);

  // GST follows the amount (amount × rate) until someone types their own figure.
  const autoGst = Math.round(((parseMoney(amount) || 0) * settings.gst_rate) / 100);
  const gstValue = !gstOn ? "" : gstTouched ? gst : centsToInput(autoGst);
  const options = categories.filter((c) => c.kind === kind && c.system_key !== "sales" && c.system_key !== "cogs" && c.system_key !== "fees" && c.system_key !== "inventory");

  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-xl flex-col gap-5">
      <input type="hidden" name="return_to" value={returnTo} />
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-2 text-sm font-medium">Type</legend>
        {(["expense", "income"] as const).map((k) => (
          <label key={k} className={cn("flex cursor-pointer items-center justify-center rounded-lg border p-2.5 text-sm font-medium has-[:checked]:border-primary has-[:checked]:bg-muted")}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
            {k === "expense" ? "Money out (expense)" : "Money in (income)"}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" htmlFor="entry_date" error={err.entry_date}>
          <Input id="entry_date" name="entry_date" type="date" defaultValue={entry?.entry_date} required />
        </Field>
        <Field label="Category" htmlFor="category_id" error={err.category_id} hint="Manage categories in Settings.">
          <NativeSelect key={kind} id="category_id" name="category_id" defaultValue={entry?.kind === kind ? entry?.category_id : ""} required>
            {/* Not "disabled": a disabled placeholder makes the browser silently pre-pick the first real category. */}
            <option value="">Pick one…</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={settings.gst_enabled ? "Amount before GST (CAD)" : "Amount (CAD)"} htmlFor="amount" error={err.amount_cents}>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        {settings.gst_enabled ? (
          <Field label={`GST/HST (${settings.gst_rate}%)`} htmlFor="gst" error={err.gst_cents} hint={kind === "expense" ? "GST you paid (you can usually claim it back)." : "GST you collected."}>
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} className="size-4" aria-label="GST applies" />
              <Input
                id="gst"
                name="gst"
                inputMode="decimal"
                placeholder="0.00"
                disabled={!gstOn}
                value={gstValue}
                onChange={(e) => {
                  setGstTouched(true);
                  setGst(e.target.value);
                }}
              />
            </div>
          </Field>
        ) : (
          <input type="hidden" name="gst" value={entry?.gst_cents ? centsToInput(entry.gst_cents) : ""} />
        )}
      </div>
      <Field label="Description" htmlFor="description" error={err.description}>
        <Input id="description" name="description" defaultValue={entry?.description ?? ""} placeholder="e.g. Instagram ads for holiday collection" />
      </Field>
      <Field label="Project (optional)" htmlFor="project_id">
        <NativeSelect id="project_id" name="project_id" defaultValue={entry?.project_id ?? ""}>
          <option value="">—</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </NativeSelect>
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : isEdit ? "Save changes" : "Add entry"}</Button>
        <ButtonLink variant="outline" href={returnTo}>Cancel</ButtonLink>
      </div>
    </form>
  );
}
