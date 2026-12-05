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
import {
  CONTACT_SOURCES,
  CONTACT_STATUSES,
  CONTACT_STATUS_LABELS,
  CONTACT_TYPES,
  CONTACT_TYPE_LABELS,
  type Contact,
  type Profile,
} from "@/lib/types";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  contact?: Contact & { company_name?: string | null };
  people: Profile[];
  companyNames: string[];
  defaultOwnerId: string;
  cancelHref: string;
};

export function ContactForm({ action, contact, people, companyNames, defaultOwnerId, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  const sources = contact?.source && !CONTACT_SOURCES.includes(contact.source as never)
    ? [...CONTACT_SOURCES, contact.source]
    : CONTACT_SOURCES;

  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-2xl flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name *" htmlFor="first_name" error={err.first_name}>
          <Input id="first_name" name="first_name" defaultValue={contact?.first_name} required autoFocus={!contact} />
        </Field>
        <Field label="Last name" htmlFor="last_name" error={err.last_name}>
          <Input id="last_name" name="last_name" defaultValue={contact?.last_name ?? ""} />
        </Field>
        <Field label="Email" htmlFor="email" error={err.email}>
          <Input id="email" name="email" type="email" inputMode="email" defaultValue={contact?.email ?? ""} />
        </Field>
        <Field label="Phone" htmlFor="phone" error={err.phone}>
          <Input id="phone" name="phone" type="tel" defaultValue={contact?.phone ?? ""} />
        </Field>
        <Field label="Company" htmlFor="company" hint="Pick one or type a new name.">
          <Input id="company" name="company" list="company-names" defaultValue={contact?.company_name ?? ""} autoComplete="off" />
          <datalist id="company-names">
            {companyNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <Field label="Role / title" htmlFor="role" error={err.role}>
          <Input id="role" name="role" defaultValue={contact?.role ?? ""} />
        </Field>
        <Field label="Type" htmlFor="type" error={err.type}>
          <NativeSelect id="type" name="type" defaultValue={contact?.type ?? "customer"}>
            {CONTACT_TYPES.map((t) => (
              <option key={t} value={t}>{CONTACT_TYPE_LABELS[t]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Status" htmlFor="status" error={err.status}>
          <NativeSelect id="status" name="status" defaultValue={contact?.status ?? "lead"}>
            {CONTACT_STATUSES.map((s) => (
              <option key={s} value={s}>{CONTACT_STATUS_LABELS[s]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Source" htmlFor="source" error={err.source}>
          <NativeSelect id="source" name="source" defaultValue={contact?.source ?? ""}>
            <option value="">—</option>
            {sources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Owner" htmlFor="owner_id" error={err.owner_id}>
          <NativeSelect id="owner_id" name="owner_id" defaultValue={contact ? (contact.owner_id ?? "") : defaultOwnerId}>
            <option value="">Nobody</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Tags" htmlFor="tags" hint="Separate with commas, e.g. wholesale, vip" className="sm:col-span-2">
          <Input id="tags" name="tags" defaultValue={contact?.tags.join(", ") ?? ""} />
        </Field>
        <Field label="Notes" htmlFor="notes" error={err.notes} className="sm:col-span-2">
          <Textarea id="notes" name="notes" rows={4} defaultValue={contact?.notes ?? ""} />
        </Field>
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : contact ? "Save changes" : "Add contact"}
        </Button>
        <ButtonLink variant="outline" href={cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
