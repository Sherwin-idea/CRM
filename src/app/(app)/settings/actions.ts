"use server";

import { revalidatePath } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type ActionState, text } from "@/lib/form";
import { PASSCODE_PATTERN, clearAttempts, loginEmailFor } from "@/lib/passcode";
import { requireEnv, supabasePublicKey, supabaseUrl } from "@/lib/supabase/env";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export type SettingsState = (ActionState & { ok?: string }) | undefined;

// ─── My name & colour ─────────────────────────────────────────

const profileSchema = z.object({
  display_name: z.string().min(1, "Enter a name.").max(40, "Keep it under 40 characters."),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour."),
});

export async function updateMyProfile(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await getCurrentProfile();
  const parsed = profileSchema.safeParse({
    display_name: text(formData, "display_name"),
    color: text(formData, "color"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", me.id);
  if (error) return { error: `Couldn't save: ${error.message}` };
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

// ─── Passcodes ────────────────────────────────────────────────

export async function changeMyPasscode(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await getCurrentProfile();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!PASSCODE_PATTERN.test(next)) return { error: "New passcode must be exactly 6 digits." };
  if (next !== confirm) return { error: "The two new passcodes don't match." };

  // Check the current passcode with a throwaway client, so the real session isn't touched.
  const email = await loginEmailFor(me.id);
  if (!email) return { error: "Couldn't find your login." };
  const checker = createPlainClient(requireEnv(supabaseUrl(), "Supabase URL"), requireEnv(supabasePublicKey(), "Supabase key"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await checker.auth.signInWithPassword({ email, password: current });
  if (wrong) return { error: "Your current passcode is wrong." };
  await checker.auth.signOut();

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(me.id, { password: next });
  if (error) return { error: `Couldn't change it: ${error.message}` };
  return { ok: "Passcode changed. Use the new one next time you sign in." };
}

/** For when your partner forgets theirs. Also unlocks their login if it's locked. */
export async function resetPartnerPasscode(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await getCurrentProfile();
  const partnerId = String(formData.get("partner_id") ?? "");
  const next = String(formData.get("next") ?? "");

  if (!z.uuid().safeParse(partnerId).success || partnerId === me.id) return { error: "Pick your partner." };
  if (!PASSCODE_PATTERN.test(next)) return { error: "The new passcode must be exactly 6 digits." };

  const admin = createAdminClient();
  const { data: partner } = await admin.from("profiles").select("id").eq("id", partnerId).maybeSingle();
  if (!partner) return { error: "Partner not found." };

  const { error } = await admin.auth.admin.updateUserById(partnerId, { password: next });
  if (error) return { error: `Couldn't reset it: ${error.message}` };
  await clearAttempts(partnerId);
  return { ok: "Done. Tell your partner their new passcode, and suggest they change it in Settings." };
}
