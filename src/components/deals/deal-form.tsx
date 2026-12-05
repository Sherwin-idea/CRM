"use client";

import { useActionState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput } from "@/lib/money";
import { DEAL_STAGES, DEAL_STAGE_LABELS, type Deal, type Profile } from "@/lib/types";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  deal?: Partial<Deal>;
  people: Profile[];
  contacts: { id: string; label: string }[];
  cancelHref: string;
  isEdit: boolean;
};

export function DealForm({ action, deal, people, contacts, cancelHref, isEdit }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-2xl flex-col gap-5">
      <Field label="Deal name *" htmlFor="name" error={err.name} hint="e.g. “Maple Café: 200 staff tees” or “Spring collab with @artist”">
        <Input id="name" name="name" defaultValue={deal?.name ?? ""} required autoFocus={!isEdit} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact" htmlFor="contact_id" error={err.contact_id}>
          <NativeSelect id="contact_id" name="contact_id" defaultValue={deal?.contact_id ?? ""}>
            <option value="">—</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Value (CAD)" htmlFor="value" error={err.value_cents} hint="Your best estimate of what it's worth.">
          <Input id="value" name="value" inputMode="decimal" placeholder="0.00" defaultValue={deal?.value_cents ? centsToInput(deal.value_cents) : ""} />
        </Field>
        <Field label="Stage" htmlFor="stage" error={err.stage}>
          <NativeSelect id="stage" name="stage" defaultValue={deal?.stage ?? "new"}>
            {DEAL_STAGES.map((s) => (
              <option key={s} value={s}>{DEAL_STAGE_LABELS[s]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Owner" htmlFor="owner_id" error={err.owner_id}>
          <NativeSelect id="owner_id" name="owner_id" defaultValue={deal?.owner_id ?? ""}>
            <option value="">Nobody</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Expected close date" htmlFor="expected_close" error={err.expected_close}>
          <Input id="expected_close" name="expected_close" type="date" defaultValue={deal?.expected_close ?? ""} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="notes" error={err.notes}>
        <Textarea id="notes" name="notes" rows={4} defaultValue={deal?.notes ?? ""} />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : isEdit ? "Save changes" : "Add deal"}</Button>
        <ButtonLink variant="outline" href={cancelHref}>Cancel</ButtonLink>
      </div>
    </form>
  );
}
