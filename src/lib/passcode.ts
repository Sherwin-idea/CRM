import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export const PASSCODE_PATTERN = /^\d{6}$/;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

/**
 * Is this person's login locked because of too many wrong passcodes?
 * Locked when there were 5+ failed attempts in the last 15 minutes with no successful login after them.
 * Returns the number of minutes left, or 0 if not locked.
 */
export async function lockoutMinutesLeft(profileId: string): Promise<number> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - LOCKOUT_MINUTES * 60_000).toISOString();
  const { data } = await admin
    .from("login_attempts")
    .select("succeeded, attempted_at")
    .eq("profile_id", profileId)
    .gte("attempted_at", since)
    .order("attempted_at", { ascending: false })
    .limit(MAX_FAILED_ATTEMPTS);

  const recent = data ?? [];
  const failuresInARow = recent.findIndex((a) => a.succeeded);
  const failures = failuresInARow === -1 ? recent.length : failuresInARow;
  if (failures < MAX_FAILED_ATTEMPTS) return 0;

  // Locked until 15 minutes after the most recent failure.
  const lastFailure = new Date(recent[0].attempted_at).getTime();
  const unlockAt = lastFailure + LOCKOUT_MINUTES * 60_000;
  return Math.max(1, Math.ceil((unlockAt - Date.now()) / 60_000));
}

export async function recordAttempt(profileId: string, succeeded: boolean) {
  const admin = createAdminClient();
  await admin.from("login_attempts").insert({ profile_id: profileId, succeeded });
}

export async function clearAttempts(profileId: string) {
  const admin = createAdminClient();
  await admin.from("login_attempts").delete().eq("profile_id", profileId);
}

/** Supabase logins need an email. We use a hidden placeholder that is never shown or emailed. */
export function placeholderEmail(): string {
  return `user-${crypto.randomUUID()}@crm.invalid`;
}

/** Looks up the hidden login email for a person (server only). */
export async function loginEmailFor(profileId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(profileId);
  if (error || !data.user?.email) return null;
  return data.user.email;
}
