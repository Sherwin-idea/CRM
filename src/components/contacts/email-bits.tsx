"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { CheckIcon, MailPlusIcon, SendIcon } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { logGmailEmail, sendContactEmail } from "@/app/(app)/contacts/email-actions";
import { keepFormValues } from "@/lib/keep-form-values";

/** "Log" → adds this email to the contact's interaction timeline. */
export function LogEmailButton({ contactId, messageId, logged }: { contactId: string; messageId: string; logged: boolean }) {
  const [pending, start] = useTransition();
  if (logged) {
    return (
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
        <CheckIcon className="size-3.5" /> Logged
      </span>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className="shrink-0"
      disabled={pending}
      title="Add this email to the interactions timeline"
      onClick={() =>
        start(async () => {
          const r = await logGmailEmail(contactId, messageId);
          if (r.error) toast.error(r.error);
          else toast.success("Email logged");
        })
      }
    >
      {pending ? "Logging…" : "Log"}
    </Button>
  );
}

/** "Send email" → write and send from your Gmail; it's logged on the timeline automatically. */
export function SendEmailButton({ contactId, to, name }: { contactId: string; to: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // Stable, so the form's "sent" effect runs once per send.
  const onSent = useCallback(() => {
    setOpen(false);
    setFormKey((k) => k + 1); // fresh, empty form next time
  }, []);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <MailPlusIcon /> Send email
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Email {name}</DialogTitle>
            <DialogDescription>Sent from your Gmail to {to}, and logged on the timeline.</DialogDescription>
          </DialogHeader>
          <SendForm key={formKey} contactId={contactId} onSent={onSent} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SendForm({ contactId, onSent }: { contactId: string; onSent: () => void }) {
  const [state, action, pending] = useActionState(sendContactEmail.bind(null, contactId), undefined);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (!state?.ok) return;
    if (state.warning) toast.warning(state.warning);
    else toast.success("Email sent and logged");
    onSent();
  }, [state?.ok, state?.warning, onSent]);

  return (
    <form action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-4">
      <Field label="Subject" htmlFor="em_subject" error={err.subject}>
        <Input id="em_subject" name="subject" required maxLength={300} autoFocus />
      </Field>
      <Field label="Message" htmlFor="em_body" error={err.body}>
        <Textarea id="em_body" name="body" rows={8} required />
      </Field>
      <Field label="Follow up on (optional)" htmlFor="em_follow_up" error={err.follow_up_date}>
        <Input id="em_follow_up" name="follow_up_date" type="date" />
      </Field>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        <SendIcon /> {pending ? "Sending…" : "Send"}
      </Button>
    </form>
  );
}
