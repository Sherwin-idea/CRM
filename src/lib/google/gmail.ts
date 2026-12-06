import "server-only";
import { googleFetch } from "./connection";
import { address, buildEmail } from "./mime";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export type GmailMessage = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string; // ISO
  snippet: string;
  sent: boolean; // true = you sent it, false = you received it
};

type RawMessage = {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: { headers?: { name: string; value: string }[] };
};

/** Gmail's snippet has HTML entities like &#39; – turn them back into characters. */
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function toMessage(m: RawMessage): GmailMessage {
  const h = (name: string) => m.payload?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  return {
    id: m.id,
    threadId: m.threadId,
    subject: h("Subject") || "(no subject)",
    from: h("From"),
    to: h("To"),
    date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
    snippet: decodeEntities(m.snippet ?? ""),
    sent: m.labelIds?.includes("SENT") ?? false,
  };
}

/** Only characters an email address can have, so it can't change the search. */
function safeAddress(email: string): string {
  return email.replace(/[^a-zA-Z0-9.!#$%&'*+/=?^_`|~@-]/g, "");
}

/** The latest emails to or from this address in the person's own mailbox (newest first). */
export async function recentEmailsWith(profileId: string, email: string, max = 10): Promise<GmailMessage[]> {
  const e = safeAddress(email);
  if (!e.includes("@")) return [];
  const q = `{from:${e} to:${e} cc:${e} bcc:${e}} -in:chats`;
  const list = await googleFetch<{ messages?: { id: string }[] }>(
    profileId,
    `${API}/messages?${new URLSearchParams({ q, maxResults: String(max) })}`,
  );
  const ids = (list?.messages ?? []).map((m) => m.id);
  const messages = await Promise.all(ids.map((id) => getEmail(profileId, id)));
  return messages.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getEmail(profileId: string, id: string): Promise<GmailMessage> {
  const params = new URLSearchParams({ format: "metadata" });
  for (const h of ["Subject", "From", "To", "Date"]) params.append("metadataHeaders", h);
  const raw = await googleFetch<RawMessage>(profileId, `${API}/messages/${encodeURIComponent(id)}?${params}`);
  return toMessage(raw);
}

/** Sends a plain-text email from the person's Gmail. Returns Gmail's id for it. */
export async function sendEmail(
  profileId: string,
  msg: { toEmail: string; toName?: string | null; subject: string; body: string },
): Promise<{ id: string; threadId: string }> {
  const raw = buildEmail({ to: address(msg.toEmail, msg.toName), subject: msg.subject, body: msg.body });
  return googleFetch(profileId, `${API}/messages/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
}

/** Opens the conversation in Gmail, in the right account if several are signed in. */
export function gmailLink(threadId: string, accountEmail: string): string {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(accountEmail)}#all/${threadId}`;
}
