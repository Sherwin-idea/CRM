"use client";

import { useEffect, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CheckIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { disconnectGoogle } from "./google-actions";

type Props = {
  configured: boolean;
  connection: { email: string; lastError: string | null; gmailRead: boolean; gmailSend: boolean; calendar: boolean } | null;
  /** ?google=… from the address bar after coming back from Google. */
  result?: string;
  message?: string;
};

export function GoogleAccount({ configured, connection, result, message }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  // Show what happened at Google once, then tidy the address bar.
  useEffect(() => {
    if (!result) return;
    const id = "google-result"; // one message, even if this runs twice
    if (result === "connected") toast.success("Google account connected", { id });
    else if (result === "cancelled") toast("Google connection cancelled", { id });
    else if (result === "not-configured") toast.error("Google isn't set up yet (see below).", { id });
    else toast.error(message || "Couldn't connect to Google.", { id });
    router.replace(pathname, { scroll: false });
  }, [result, message, router, pathname]);

  if (!configured) {
    return (
      <p className="text-sm text-muted-foreground">
        Not set up yet. Three settings (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_TOKEN_KEY) need to be added to
        Vercel first. The README explains how.
      </p>
    );
  }

  if (!connection) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Connect to see your emails with each contact, send email from the CRM, and keep the CRM calendar and your
          Google Calendar in step. Only you see your mail; your partner connects their own account.
        </p>
        <p className="text-sm text-muted-foreground">
          Google will warn that it hasn&apos;t verified this app. That&apos;s expected for your own private app: click{" "}
          <strong>Advanced</strong>, then <strong>Go to CRM</strong>, and leave every box ticked.
        </p>
        {/* A plain link (not client-side navigation): it leaves the app for Google's sign-in page. */}
        <a
          href="/api/google/connect"
          className="inline-flex h-9 w-fit items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Connect Google account
        </a>
      </div>
    );
  }

  const perms: [string, boolean][] = [
    ["Read Gmail (emails with contacts)", connection.gmailRead],
    ["Send email from Gmail", connection.gmailSend],
    ["Google Calendar events", connection.calendar],
  ];
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        Connected as <strong>{connection.email}</strong>
      </p>
      {connection.lastError ? (
        <p className="flex items-start gap-2 text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
          Google stopped accepting this connection (access removed, or password changed). Reconnect to fix it.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {perms.map(([label, ok]) => (
            <li key={label} className={`flex items-center gap-2 ${ok ? "" : "text-muted-foreground"}`}>
              {ok ? <CheckIcon className="size-4 text-green-600 dark:text-green-400" /> : <XIcon className="size-4" />} {label}
              {!ok && " (not allowed: reconnect and tick its box to turn it on)"}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {(connection.lastError || perms.some(([, ok]) => !ok)) && (
          <a
            href="/api/google/connect"
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Reconnect
          </a>
        )}
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            if (!confirm("Disconnect your Google account? Emails will stop showing and calendar copying will stop. Nothing already in Gmail or Google Calendar is deleted.")) return;
            start(async () => {
              const r = await disconnectGoogle();
              if (r?.error) toast.error(r.error);
              else toast("Google account disconnected");
            });
          }}
        >
          {pending ? "Disconnecting…" : "Disconnect"}
        </Button>
      </div>
    </div>
  );
}
