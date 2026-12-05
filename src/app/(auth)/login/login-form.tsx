"use client";

import { useActionState, useRef, useState } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { PersonAvatar } from "@/components/person-avatar";
import { APP_NAME } from "@/lib/config";
import { signIn, type FormState } from "../actions";

type Person = { id: string; display_name: string; color: string };

export function LoginForm({ people, justSetUp }: { people: Person[]; justSetUp: boolean }) {
  const [selected, setSelected] = useState<Person | null>(null);
  const [passcode, setPasscode] = useState("");
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, data) => {
    const result = await signIn(prev, data);
    setPasscode(""); // only reached on failure (success redirects)
    return result;
  }, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">{APP_NAME}</CardTitle>
        <CardDescription>
          {selected ? `Hi ${selected.display_name}, enter your passcode` : "Who's signing in?"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {justSetUp && !selected && (
          <Alert>
            <AlertDescription>All set! Tap your name to sign in.</AlertDescription>
          </Alert>
        )}

        {!selected ? (
          <div className="grid gap-3">
            {people.map((p) => (
              <Button
                key={p.id}
                variant="outline"
                className="h-14 justify-start gap-3 text-base"
                onClick={() => setSelected(p)}
              >
                <PersonAvatar name={p.display_name} color={p.color} />
                {p.display_name}
              </Button>
            ))}
          </div>
        ) : (
          <form ref={formRef} action={action} className="flex flex-col items-center gap-4">
            <input type="hidden" name="profileId" value={selected.id} />
            <InputOTP
              name="passcode"
              maxLength={6}
              inputMode="numeric"
              pattern="^[0-9]*$"
              autoFocus
              disabled={pending}
              value={passcode}
              onChange={setPasscode}
              onComplete={() => formRef.current?.requestSubmit()}
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} className="size-11 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>

            {state?.error && <p className="text-center text-sm text-destructive">{state.error}</p>}

            <Button type="submit" className="w-full" disabled={pending || passcode.length !== 6}>
              {pending ? "Checking…" : "Sign in"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelected(null);
                setPasscode("");
              }}
            >
              <ArrowLeftIcon /> Not {selected.display_name}?
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
