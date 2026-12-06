import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { REQUESTED_SCOPES, SCOPES, googleClient } from "./config";
import { decrypt, encrypt } from "./crypto";

// Everything about a person's link to their Google account.
// The google_connections table is server-only, so this file uses the full-access database client,
// always filtered to ONE person's row.

export type GoogleConnection = {
  profileId: string;
  email: string;
  scopes: string[];
  lastError: string | null;
  connectedAt: string;
};

/** Thrown when someone isn't connected, or Google no longer accepts their key. Shown to the person as-is. */
export class GoogleNotConnected extends Error {}

export async function getConnection(profileId: string): Promise<GoogleConnection | null> {
  if (!googleClient()) return null;
  const { data } = await createAdminClient()
    .from("google_connections")
    .select("profile_id, google_email, scopes, last_error, connected_at")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!data) return null;
  return {
    profileId: data.profile_id,
    email: data.google_email,
    scopes: String(data.scopes).split(" ").filter(Boolean),
    lastError: data.last_error,
    connectedAt: data.connected_at,
  };
}

export function can(conn: GoogleConnection | null, what: keyof typeof SCOPES): boolean {
  return !!conn && !conn.lastError && conn.scopes.includes(SCOPES[what]);
}

/** The Google sign-in page address. */
export function authUrl(state: string, redirectUri: string): string {
  const c = googleClient();
  if (!c) throw new Error("Google isn't set up yet.");
  const params = new URLSearchParams({
    client_id: c.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: REQUESTED_SCOPES.join(" "),
    access_type: "offline", // gives us a long-lived key, so it keeps working after you close the tab
    prompt: "consent", // always ask, so Google always hands over that long-lived key
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** After the person approves: swap Google's one-time code for keys, and save them encrypted. */
export async function completeConnection(profileId: string, code: string, redirectUri: string) {
  const c = googleClient();
  if (!c) throw new Error("Google isn't set up yet.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: c.id,
      client_secret: c.secret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tok = await res.json();
  if (!res.ok) throw new Error(`Google refused the sign-in (${tok.error ?? res.status}).`);
  if (!tok.refresh_token) throw new Error("Google didn't send a long-lived key. Please try connecting again.");

  // The id_token came straight from Google over a secure connection, so reading it is safe.
  const claims = JSON.parse(Buffer.from(String(tok.id_token).split(".")[1] ?? "", "base64url").toString("utf8") || "{}");
  const email: string = claims.email ?? "unknown";

  const { error } = await createAdminClient()
    .from("google_connections")
    .upsert({
      profile_id: profileId,
      google_email: email,
      refresh_token_enc: encrypt(tok.refresh_token, c.key),
      scopes: String(tok.scope ?? ""),
      last_error: null,
      connected_at: new Date().toISOString(),
    });
  if (error) throw new Error(`Couldn't save the connection: ${error.message}`);
  accessTokens.set(profileId, { token: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000 });
  return { email, scopes: String(tok.scope ?? "").split(" ") };
}

/** Cancels the key at Google and forgets it here. */
export async function disconnect(profileId: string) {
  const c = googleClient();
  const admin = createAdminClient();
  const { data } = await admin.from("google_connections").select("refresh_token_enc").eq("profile_id", profileId).maybeSingle();
  if (data && c) {
    try {
      const token = decrypt(data.refresh_token_enc, c.key);
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }),
      });
    } catch {
      // Already cancelled or unreadable: deleting our copy below is what matters.
    }
  }
  accessTokens.delete(profileId);
  const { error } = await admin.from("google_connections").delete().eq("profile_id", profileId);
  if (error) throw new Error(error.message);
}

// Short-lived (1 hour) access keys, kept in memory so we don't ask Google for one on every request.
const accessTokens = new Map<string, { token: string; expires: number }>();

async function accessToken(profileId: string, forceNew = false): Promise<string> {
  const cached = accessTokens.get(profileId);
  if (!forceNew && cached && cached.expires > Date.now()) return cached.token;

  const c = googleClient();
  if (!c) throw new GoogleNotConnected("Google isn't set up yet.");
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_connections")
    .select("refresh_token_enc, last_error")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!data) throw new GoogleNotConnected("Connect your Google account in Settings first.");
  if (data.last_error) throw new GoogleNotConnected("Google stopped accepting the connection. Reconnect in Settings.");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.id,
      client_secret: c.secret,
      refresh_token: decrypt(data.refresh_token_enc, c.key),
      grant_type: "refresh_token",
    }),
  });
  const tok = await res.json();
  if (!res.ok) {
    if (tok.error === "invalid_grant") {
      // The person removed access in their Google account, changed password, etc.
      await admin
        .from("google_connections")
        .update({ last_error: "Google no longer accepts this connection." })
        .eq("profile_id", profileId);
      accessTokens.delete(profileId);
      throw new GoogleNotConnected("Google stopped accepting the connection. Reconnect in Settings.");
    }
    throw new Error(`Google sign-in check failed (${tok.error ?? res.status}).`);
  }
  accessTokens.set(profileId, { token: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000 });
  return tok.access_token;
}

/**
 * Calls a Google API as this person. Retries once with a fresh key if Google says the old one expired.
 * Returns the parsed JSON (or null for empty replies); throws a readable error otherwise.
 */
export async function googleFetch<T = unknown>(profileId: string, url: string, init: RequestInit = {}): Promise<T> {
  let res: Response | null = null;
  for (const forceNew of [false, true]) {
    const token = await accessToken(profileId, forceNew);
    res = await fetch(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status !== 401) break;
  }
  if (!res) throw new Error("No reply from Google.");
  if (res.status === 204) return null as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.error?.message ?? res.statusText;
    throw new GoogleApiError(res.status, `Google said: ${msg}`);
  }
  return body as T;
}

export class GoogleApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
