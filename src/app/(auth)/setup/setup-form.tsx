"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { APP_NAME } from "@/lib/config";
import { keepFormValues } from "@/lib/keep-form-values";
import { setupAccounts, type FormState } from "../actions";

export function SetupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setupAccounts, undefined);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Welcome to {APP_NAME}</CardTitle>
        <CardDescription>
          One-time setup. Enter both of your names and choose a 6-digit passcode each. You can
          change names and passcodes later in Settings.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-6">
          {[1, 2].map((n) => (
            <fieldset key={n} className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium">Person {n}</legend>
              <div className="grid gap-1.5">
                <Label htmlFor={`name${n}`}>Name</Label>
                <Input id={`name${n}`} name={`name${n}`} autoComplete="off" required maxLength={40} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor={`passcode${n}`}>Passcode</Label>
                  <PasscodeInput id={`passcode${n}`} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`confirm${n}`}>Repeat it</Label>
                  <PasscodeInput id={`confirm${n}`} />
                </div>
              </div>
              {n === 1 && <Separator className="mt-3" />}
            </fieldset>
          ))}

          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

          <Button type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create both accounts"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasscodeInput({ id }: { id: string }) {
  return (
    <Input
      id={id}
      name={id}
      type="password"
      inputMode="numeric"
      pattern="\d{6}"
      minLength={6}
      maxLength={6}
      autoComplete="new-password"
      placeholder="••••••"
      required
    />
  );
}
