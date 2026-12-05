// Phase 0 check: can the app reach our Supabase project with the keys in .env.local?
// Runs on the server only. Returns a plain-English status for the home page.
import { supabasePublicKey, supabaseUrl } from "./env";

export type HealthResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export async function checkSupabase(): Promise<HealthResult> {
  const url = supabaseUrl()?.replace(/\/$/, "");
  const key = supabasePublicKey();

  if (!url || !key) {
    return {
      ok: false,
      message: "Database keys are missing. See README → Environment variables.",
    };
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    if (res.ok) return { ok: true, message: "Connected to Supabase." };
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: "Supabase rejected the key. Re-copy it from the dashboard." };
    }
    return { ok: false, message: `Supabase answered with an error (${res.status}).` };
  } catch {
    return {
      ok: false,
      message: "Could not reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL, or the project may be paused.",
    };
  }
}
