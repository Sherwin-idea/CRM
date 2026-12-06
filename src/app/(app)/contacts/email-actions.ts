"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, fieldErrorsFrom, text, UNIQUE_VIOLATION } from "@/lib/form";
import { can, getConnection, GoogleNotConnected } from "@/lib/google/connection";
import { getEmail, sendEmail, type GmailMessage } from "@/lib/google/gmail";
import { createClient } from "@/lib/supabase/server";
import { contactName } from "@/lib/types";

/** What goes on the timeline for an email. */
function summaryFor(m: Pick<GmailMessage, "subject" | "sent">, body: string): string {
  const s = `${m.sent ? "Email sent" : "Email received"}: “${m.subject}”${body ? `\n\n${body}` : ""}`;
  return s.length > 5000 ? `${s.slice(0, 4999)}…` : s;
}

async function touchContact(contactId: string) {
  const supabase = await createClient();
  await supabase.from("contacts").update({ updated_at: new Date().toISOString() }).eq("id", contactId);
  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
}

/** Turns one Gmail message into an interaction on the contact's timeline. */
export async function logGmailEmail(contactId: string, messageId: string): Promise<{ error?: string; ok?: true }> {
  const me = await getCurrentProfile();
  const supabase = await createClient();
  const { data: contact } = await supabase.from("contacts").select("email").eq("id", contactId).single();
  if (!contact?.email) return { error: "This contact has no email address." };
  if (!can(await getConnection(me.id), "gmailRead")) return { error: "Connect Gmail in Settings first." };

  let m: GmailMessage;
  try {
    // Read it again from Gmail rather than trusting what the browser sent.
    m = await getEmail(me.id, messageId);
  } catch (e) {
    return { error: e instanceof GoogleNotConnected ? e.message : `Couldn't read the email: ${(e as Error).message}` };
  }
  const who = `${m.from} ${m.to}`.toLowerCase();
  if (!who.includes(contact.email.toLowerCase())) return { error: "That email isn't to or from this contact." };

  const { error } = await supabase.from("interactions").insert({
    contact_id: contactId,
    type: "email",
    occurred_at: m.date,
    summary: summaryFor(m, m.snippet),
    gmail_message_id: m.id,
    created_by: me.id,
  });
  if (error) return { error: error.code === UNIQUE_VIOLATION ? "Already logged." : `Couldn't save: ${error.message}` };
  await touchContact(contactId);
  return { ok: true };
}

const sendSchema = z.object({
  subject: z.string({ error: "Add a subject." }).min(1, "Add a subject.").max(300),
  body: z.string({ error: "Write a message." }).min(1, "Write a message.").max(20000),
  follow_up_date: z.iso.date().nullable(),
});

export type SendEmailState = (ActionState & { ok?: number; warning?: string }) | undefined;

/** Sends from the person's own Gmail to the contact, then logs it on the timeline. */
export async function sendContactEmail(contactId: string, _prev: SendEmailState, formData: FormData): Promise<SendEmailState> {
  const me = await getCurrentProfile();
  const parsed = sendSchema.safeParse({
    subject: text(formData, "subject"),
    body: text(formData, "body"),
    follow_up_date: text(formData, "follow_up_date"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createClient();
  const { data: contact } = await supabase
    .from("contacts")
    .select("first_name, last_name, email")
    .eq("id", contactId)
    .single();
  if (!contact?.email) return { error: "This contact has no email address." };
  if (!can(await getConnection(me.id), "gmailSend")) return { error: "Allow sending in Settings → Your Google account first." };

  let sent: { id: string };
  try {
    sent = await sendEmail(me.id, {
      toEmail: contact.email,
      toName: contactName(contact),
      subject: parsed.data.subject,
      body: parsed.data.body,
    });
  } catch (e) {
    return { error: e instanceof GoogleNotConnected ? e.message : `Not sent. ${(e as Error).message}` };
  }

  // Sent. Logging is a bonus: if it fails, say so but don't pretend the email wasn't sent.
  const { error } = await supabase.from("interactions").insert({
    contact_id: contactId,
    type: "email",
    occurred_at: new Date().toISOString(),
    summary: summaryFor({ subject: parsed.data.subject, sent: true }, parsed.data.body),
    follow_up_date: parsed.data.follow_up_date,
    gmail_message_id: sent.id,
    created_by: me.id,
  });
  await touchContact(contactId);
  if (error) return { ok: Date.now(), warning: `Email sent, but it couldn't be added to the timeline: ${error.message}` };
  return { ok: Date.now() };
}
