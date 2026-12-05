import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/**
 * The signed-in person. Sends them to /login if their session is missing or expired.
 * Cached for the duration of one request, so calling it from several places is cheap.
 */
export const getCurrentProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, color, sort_order")
    .eq("id", userId)
    .single();
  // Signed in, but not one of the CRM's people: clear that session instead of looping via /login.
  if (!profile) redirect("/signout");
  return profile;
});

/** Both partners, in display order. Used for owner/assignee pickers. */
export const getProfiles = cache(async (): Promise<Profile[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, color, sort_order")
    .order("sort_order");
  return data ?? [];
});
