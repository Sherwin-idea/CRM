// Reads the Supabase connection settings.
// Vercel's Supabase integration fills these in automatically. Depending on its version it uses
// either the newer names (publishable/secret key) or the older ones (anon/service role key),
// so we accept both and the app works either way.

export function supabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || undefined;
}

/** Browser-safe key. Database security rules decide what it can do. */
export function supabasePublicKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    undefined
  );
}

/** SECRET full-access key. Server code only; never send to the browser. */
export function supabaseSecretKey(): string | undefined {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
}

/** Same as above but stops with a clear message when a setting is missing. */
export function requireEnv(value: string | undefined, what: string): string {
  if (!value) {
    throw new Error(`Missing ${what}. See README → Environment variables.`);
  }
  return value;
}
