// Builds a plain-text email in the format Gmail's "send" API expects (RFC 5322, base64url).
// Kept free of server-only imports so it can be checked on its own.

/** Removes line breaks so nothing typed in a field can add extra email headers. */
function oneLine(s: string): string {
  return s.replace(/[\r\n]+/g, " ").trim();
}

/** Header text: plain if it's simple ASCII, otherwise encoded so accents/emoji survive. */
export function encodeHeader(s: string): string {
  const clean = oneLine(s);
  return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

/** "Name <email>" with the name safely encoded. */
export function address(email: string, name?: string | null): string {
  const e = oneLine(email);
  if (!name) return e;
  const n = oneLine(name);
  const plain = /^[\x20-\x7e]*$/.test(n) ? `"${n.replace(/["\\]/g, "")}"` : encodeHeader(n);
  return `${plain} <${e}>`;
}

export function buildEmail({ to, subject, body }: { to: string; subject: string; body: string }): string {
  const text = body.replace(/\r?\n/g, "\r\n");
  const b64 = Buffer.from(text, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
  const message = [
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    b64,
  ].join("\r\n");
  return Buffer.from(message, "utf8").toString("base64url");
}
