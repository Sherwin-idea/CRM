"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepFormValues } from "@/lib/keep-form-values";
import type { Profile } from "@/lib/types";
import {
  changeMyPasscode,
  resetPartnerPasscode,
  updateMyProfile,
  type SettingsState,
} from "./actions";

const COLORS = ["#2563eb", "#db2777", "#16a34a", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#475569"];

/** Shows a toast and clears the form when an action succeeds. */
function useResult(state: SettingsState, resetOnOk = true) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.ok);
      if (resetOnOk) ref.current?.reset();
    }
  }, [state, resetOnOk]);
  return ref;
}

export function ProfileForm({ me }: { me: Profile }) {
  const [state, action, pending] = useActionState(updateMyProfile, undefined);
  const ref = useResult(state, false);
  return (
    <form ref={ref} action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-4">
      <Field label="Your name" htmlFor="display_name">
        <Input id="display_name" name="display_name" defaultValue={me.display_name} maxLength={40} required />
      </Field>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Your colour</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="color" value={c} defaultChecked={c === me.color} className="peer sr-only" />
              <span
                className="block size-8 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                style={{ backgroundColor: c }}
                aria-label={c}
              />
            </label>
          ))}
        </div>
      </fieldset>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

function PasscodeInput(props: React.ComponentProps<typeof Input>) {
  return (
    <Input
      type="password"
      inputMode="numeric"
      pattern="\d{6}"
      minLength={6}
      maxLength={6}
      placeholder="••••••"
      required
      {...props}
    />
  );
}

export function ChangePasscodeForm() {
  const [state, action, pending] = useActionState(changeMyPasscode, undefined);
  const ref = useResult(state);
  return (
    <form ref={ref} action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-4">
      <Field label="Current passcode" htmlFor="current">
        <PasscodeInput id="current" name="current" autoComplete="current-password" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="New passcode" htmlFor="next">
          <PasscodeInput id="next" name="next" autoComplete="new-password" />
        </Field>
        <Field label="Repeat new" htmlFor="confirm">
          <PasscodeInput id="confirm" name="confirm" autoComplete="new-password" />
        </Field>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Changing…" : "Change my passcode"}
      </Button>
    </form>
  );
}

export function ResetPartnerForm({ partner }: { partner: Profile }) {
  const [state, action, pending] = useActionState(resetPartnerPasscode, undefined);
  const ref = useResult(state);
  return (
    <form
      ref={ref}
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Set a new passcode for ${partner.display_name}?`)) {
          e.preventDefault();
          return;
        }
        keepFormValues(action)(e);
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="partner_id" value={partner.id} />
      <Field
        label={`New passcode for ${partner.display_name}`}
        htmlFor="partner_next"
        hint="Also unlocks their login if it's locked after too many wrong tries."
      >
        <PasscodeInput id="partner_next" name="next" autoComplete="off" />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" variant="outline" disabled={pending} className="w-fit">
        {pending ? "Resetting…" : `Reset ${partner.display_name}'s passcode`}
      </Button>
    </form>
  );
}
