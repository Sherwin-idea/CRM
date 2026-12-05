"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionState } from "@/lib/form";
import { keepFormValues } from "@/lib/keep-form-values";

/** For automatic entries: the only thing that can be changed is which project it counts toward. */
export function ProjectLinkForm({
  action,
  projects,
  projectId,
  returnTo,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  projects: { id: string; label: string }[];
  projectId: string | null;
  returnTo: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} onSubmit={keepFormValues(formAction)} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="return_to" value={returnTo} />
      <Field label="Counts toward project" htmlFor="project_id">
        <NativeSelect id="project_id" name="project_id" defaultValue={projectId ?? ""} className="min-w-56">
          <option value="">—</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </NativeSelect>
      </Field>
      <Button type="submit" variant="outline" disabled={pending}>Save</Button>
      {state?.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
