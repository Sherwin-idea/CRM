import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { requireEnv, supabasePublicKey, supabaseSecretKey, supabaseUrl } from "./env";

/**
 * Database client acting AS THE SIGNED-IN PERSON.
 * Use this for all normal reads and writes: the database's security rules apply.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    requireEnv(supabaseUrl(), "Supabase URL"),
    requireEnv(supabasePublicKey(), "Supabase public key"),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a page render, where cookies can't be written.
            // Safe to ignore: the proxy refreshes the session on every request.
          }
        },
      },
    },
  );
}

/**
 * FULL-ACCESS database client (secret key). Bypasses security rules.
 * Only for things a signed-in person can't do themselves: creating logins,
 * checking passcode lockouts, listing names on the login screen.
 */
export function createAdminClient() {
  return createSupabaseClient(
    requireEnv(supabaseUrl(), "Supabase URL"),
    requireEnv(supabaseSecretKey(), "Supabase secret key"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
