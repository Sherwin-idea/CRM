"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Database client for code running IN THE BROWSER, acting as the signed-in person.
 * Used only for uploading product photos straight to storage (big files shouldn't pass through our server).
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
  );
}
