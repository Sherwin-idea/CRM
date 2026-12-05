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
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, type Profile, type Project } from "@/lib/types";

export function ProjectForm({
  action,
  project,
  people,
  cancelHref,
  isEdit,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  project?: Partial<Project>;
  people: Profile[];
  cancelHref: string;
  isEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-2xl flex-col gap-5">
      <Field label="Project name *" htmlFor="name" error={err.name} hint="e.g. “Holiday 2026 collection launch” or “Spring Instagram campaign”">
        <Input id="name" name="name" defaultValue={project?.name ?? ""} required autoFocus={!isEdit} />
      </Field>
      <Field label="What's it about?" htmlFor="description" error={err.description}>
        <Textarea id="description" name="description" rows={3} defaultValue={project?.description ?? ""} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status" htmlFor="status" error={err.status}>
          <NativeSelect id="status" name="status" defaultValue={project?.status ?? "planning"}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Owner" htmlFor="owner_id" error={err.owner_id}>
          <NativeSelect id="owner_id" name="owner_id" defaultValue={project?.owner_id ?? ""}>
            <option value="">Nobody</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Start date" htmlFor="start_date" error={err.start_date}>
          <Input id="start_date" name="start_date" type="date" defaultValue={project?.start_date ?? ""} />
        </Field>
        <Field label="Due date" htmlFor="due_date" error={err.due_date}>
          <Input id="due_date" name="due_date" type="date" defaultValue={project?.due_date ?? ""} />
        </Field>
        <Field label="Budget (CAD)" htmlFor="budget" error={err.budget_cents} hint="What you plan to spend. Actual spend comes from expenses linked to the project.">
          <Input id="budget" name="budget" inputMode="decimal" placeholder="0.00" defaultValue={project?.budget_cents ? centsToInput(project.budget_cents) : ""} />
        </Field>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : isEdit ? "Save changes" : "Add project"}</Button>
        <ButtonLink variant="outline" href={cancelHref}>Cancel</ButtonLink>
      </div>
    </form>
  );
}
