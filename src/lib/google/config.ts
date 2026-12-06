import "server-only";

// Google settings (see README → Environment variables):
//   GOOGLE_CLIENT_ID      – identifies this app to Google (from Google Cloud → Credentials)
//   GOOGLE_CLIENT_SECRET  – SECRET password for the app (from the same page)
//   GOOGLE_TOKEN_KEY      – SECRET key used to encrypt the Google keys we store (made by us)

/** What the app asks Google for. Nothing else in your account is reachable. */
export const SCOPES = {
  gmailRead: "https://www.googleapis.com/auth/gmail.readonly",
  gmailSend: "https://www.googleapis.com/auth/gmail.send",
  calendar: "https://www.googleapis.com/auth/calendar.events",
} as const;
export const REQUESTED_SCOPES = ["openid", "email", SCOPES.gmailRead, SCOPES.gmailSend, SCOPES.calendar];

/** A setting without invisible extras (Windows tools can add a "byte order mark" or line break when pasting). */
function clean(value: string | undefined): string | undefined {
  const v = value?.replace(/^﻿/, "").trim();
  return v || undefined;
}

export function googleClient() {
  const id = clean(process.env.GOOGLE_CLIENT_ID);
  const secret = clean(process.env.GOOGLE_CLIENT_SECRET);
  const key = clean(process.env.GOOGLE_TOKEN_KEY);
  if (!id || !secret || !key) return null;
  return { id, secret, key };
}

/** True when all three Google settings are filled in. */
export function googleConfigured(): boolean {
  return googleClient() !== null;
}

/** Where Google sends people back after they approve. Must be listed in Google Cloud exactly. */
export function redirectUri(origin: string): string {
  return `${origin}/api/google/callback`;
}
