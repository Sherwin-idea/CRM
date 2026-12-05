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
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type Profile,
  type Task,
} from "@/lib/types";

type Option = { id: string; label: string };
type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  task?: Partial<Task>;
  people: Profile[];
  links: { contacts: Option[]; deals: Option[]; products: Option[]; projects: Option[] };
  returnTo: string;
  isEdit: boolean;
};

export function TaskForm({ action, task, people, links, returnTo, isEdit }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};

  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex max-w-2xl flex-col gap-5">
      <input type="hidden" name="return_to" value={returnTo} />
      <Field label="Task *" htmlFor="title" error={err.title}>
        <Input id="title" name="title" defaultValue={task?.title ?? ""} placeholder="e.g. Order sample tees from Printful" required autoFocus={!isEdit} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Assigned to" htmlFor="assignee_id" error={err.assignee_id}>
          <NativeSelect id="assignee_id" name="assignee_id" defaultValue={task?.assignee_id ?? ""}>
            <option value="">Nobody yet</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Due date" htmlFor="due_date" error={err.due_date}>
          <Input id="due_date" name="due_date" type="date" defaultValue={task?.due_date ?? ""} />
        </Field>
        <Field label="Priority" htmlFor="priority" error={err.priority}>
          <NativeSelect id="priority" name="priority" defaultValue={task?.priority ?? "medium"}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>{TASK_PRIORITY_LABELS[p]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Status" htmlFor="status" error={err.status}>
          <NativeSelect id="status" name="status" defaultValue={task?.status ?? "todo"}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Details" htmlFor="description" error={err.description}>
        <Textarea id="description" name="description" rows={3} defaultValue={task?.description ?? ""} />
      </Field>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Linked to (optional)</legend>
        <Field label="Project" htmlFor="project_id">
          <LinkSelect id="project_id" options={links.projects} value={task?.project_id} />
        </Field>
        <Field label="Contact" htmlFor="contact_id">
          <LinkSelect id="contact_id" options={links.contacts} value={task?.contact_id} />
        </Field>
        <Field label="Deal" htmlFor="deal_id">
          <LinkSelect id="deal_id" options={links.deals} value={task?.deal_id} />
        </Field>
        <Field label="Product" htmlFor="product_id">
          <LinkSelect id="product_id" options={links.products} value={task?.product_id} />
        </Field>
      </fieldset>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : isEdit ? "Save changes" : "Add task"}
        </Button>
        <ButtonLink variant="outline" href={returnTo}>Cancel</ButtonLink>
      </div>
    </form>
  );
}

export function LinkSelect({ id, options, value }: { id: string; options: Option[]; value?: string | null }) {
  return (
    <NativeSelect id={id} name={id} defaultValue={value ?? ""}>
      <option value="">—</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </NativeSelect>
  );
}
