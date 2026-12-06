import Link from "next/link";
import { ArrowDownLeftIcon, ArrowUpRightIcon, ExternalLinkIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LogEmailButton, SendEmailButton } from "@/components/contacts/email-bits";
import { getCurrentProfile } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { googleConfigured } from "@/lib/google/config";
import { can, getConnection, GoogleNotConnected } from "@/lib/google/connection";
import { gmailLink, recentEmailsWith, type GmailMessage } from "@/lib/google/gmail";
import { createClient } from "@/lib/supabase/server";

/**
 * "Emails" card on a contact's page: the latest emails between YOU and this contact, from your own Gmail.
 * Rendered separately (inside <Suspense>) so a slow reply from Google never holds up the rest of the page.
 */
export async function ContactEmails({ contactId, email, name }: { contactId: string; email: string | null; name: string }) {
  const me = await getCurrentProfile();
  const conn = googleConfigured() ? await getConnection(me.id) : null;
  const canRead = can(conn, "gmailRead");
  const canSend = can(conn, "gmailSend");

  let body: React.ReactNode;
  if (!googleConfigured()) {
    body = <Note>Gmail isn&apos;t set up yet. See Settings → Your Google account.</Note>;
  } else if (!conn || conn.lastError) {
    body = (
      <Note>
        <Link href="/settings#google" className="underline underline-offset-4">Connect your Google account</Link> to see
        your emails with {name} here and send from the CRM.
      </Note>
    );
  } else if (!email) {
    body = <Note>Add an email address to this contact to see your emails with them.</Note>;
  } else if (!canRead) {
    body = <Note>Reading Gmail isn&apos;t allowed. Reconnect in Settings and tick that box to see emails here.</Note>;
  } else {
    let messages: GmailMessage[] = [];
    let problem: string | null = null;
    try {
      messages = await recentEmailsWith(me.id, email, 10);
    } catch (e) {
      problem = e instanceof GoogleNotConnected ? e.message : `Couldn't load emails from Gmail. ${(e as Error).message}`;
    }
    let logged = new Set<string>();
    if (messages.length) {
      const supabase = await createClient();
      const { data } = await supabase
        .from("interactions")
        .select("gmail_message_id")
        .eq("contact_id", contactId)
        .in("gmail_message_id", messages.map((m) => m.id));
      logged = new Set((data ?? []).map((r) => r.gmail_message_id as string));
    }
    body = problem ? (
      <p className="text-sm text-destructive">{problem}</p>
    ) : messages.length === 0 ? (
      <Note>No emails with {email} in your Gmail yet.</Note>
    ) : (
      <ul className="flex flex-col divide-y">
        {messages.map((m) => (
          <li key={m.id} className="flex items-start gap-3 py-2.5 text-sm">
            <span
              className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${m.sent ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300" : "bg-muted text-muted-foreground"}`}
              title={m.sent ? "You sent this" : "You received this"}
            >
              {m.sent ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownLeftIcon className="size-3.5" />}
            </span>
            <div className="min-w-0 flex-1">
              <a
                href={gmailLink(m.threadId, conn.email)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 font-medium hover:underline"
              >
                <span className="truncate">{m.subject}</span>
                <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
              </a>
              <p className="line-clamp-2 text-muted-foreground">{m.snippet}</p>
              <p className="text-xs text-muted-foreground">
                {m.sent ? "Sent" : "Received"} {formatDateTime(m.date)}
              </p>
            </div>
            <LogEmailButton contactId={contactId} messageId={m.id} logged={logged.has(m.id)} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Emails</CardTitle>
        {email && canSend && <SendEmailButton contactId={contactId} to={email} name={name} />}
      </CardHeader>
      <CardContent>
        {body}
        {conn && !conn.lastError && (
          <p className="mt-3 text-xs text-muted-foreground">From your Gmail ({conn.email}). Only you see these.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ContactEmailsLoading() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Emails</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3" aria-label="Loading emails">
        {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />)}
      </CardContent>
    </Card>
  );
}
