"use client";

import { useActionState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";
import type { Company } from "@/lib/types";

export function CompanyForm({
  action,
  company,
  cancelHref,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  company?: Company;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-xl flex-col gap-4">
      <Field label="Name *" htmlFor="name" error={err.name}>
        <Input id="name" name="name" defaultValue={company?.name} required autoFocus={!company} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Website" htmlFor="website" error={err.website}>
          <Input id="website" name="website" inputMode="url" defaultValue={company?.website ?? ""} />
        </Field>
        <Field label="Phone" htmlFor="phone" error={err.phone}>
          <Input id="phone" name="phone" type="tel" defaultValue={company?.phone ?? ""} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="notes" error={err.notes}>
        <Textarea id="notes" name="notes" rows={4} defaultValue={company?.notes ?? ""} />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : company ? "Save changes" : "Add company"}
        </Button>
        <ButtonLink variant="outline" href={cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
