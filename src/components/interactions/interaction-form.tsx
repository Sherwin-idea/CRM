"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { LogInteractionState } from "@/app/(app)/contacts/[id]/interaction-actions";
import { keepFormValues } from "@/lib/keep-form-values";
import { INTERACTION_TYPES, INTERACTION_TYPE_LABELS } from "@/lib/types";

type Props = {
  action: (prev: LogInteractionState, formData: FormData) => Promise<LogInteractionState>;
  nowLocal: string; // "now" in the business time zone, from the server
};

export function InteractionForm({ action, nowLocal }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      toast.success("Interaction logged");
    }
  }, [state?.ok]);

  return (
    <form ref={formRef} action={formAction} onSubmit={keepFormValues(formAction)} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="type" error={err.type}>
          <NativeSelect id="type" name="type" defaultValue="note">
            {INTERACTION_TYPES.map((t) => (
              <option key={t} value={t}>{INTERACTION_TYPE_LABELS[t]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="When" htmlFor="occurred_at" error={err.occurred_at}>
          <Input id="occurred_at" name="occurred_at" type="datetime-local" defaultValue={nowLocal} required />
        </Field>
      </div>
      <Field label="Summary" htmlFor="summary" error={err.summary}>
        <Textarea id="summary" name="summary" rows={3} placeholder="What happened? What did you agree?" required />
      </Field>
      <Field label="Follow up on (optional)" htmlFor="follow_up_date" error={err.follow_up_date}>
        <Input id="follow_up_date" name="follow_up_date" type="date" />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Log interaction"}
      </Button>
    </form>
  );
}
