"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  PASSCODE_PATTERN,
  lockoutMinutesLeft,
  loginEmailFor,
  placeholderEmail,
  recordAttempt,
} from "@/lib/passcode";

export type FormState = { error?: string } | undefined;

// ─── Sign in ──────────────────────────────────────────────────

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profileId = String(formData.get("profileId") ?? "");
  const passcode = String(formData.get("passcode") ?? "");

  if (!z.uuid().safeParse(profileId).success) return { error: "Pick your name first." };
  if (!PASSCODE_PATTERN.test(passcode)) return { error: "Enter your 6-digit passcode." };

  const locked = await lockoutMinutesLeft(profileId);
  if (locked > 0) {
    return { error: `Too many wrong tries. Try again in ${locked} minute${locked === 1 ? "" : "s"}.` };
  }

  const email = await loginEmailFor(profileId);
  if (!email) return { error: "That person wasn't found. Refresh the page and try again." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: passcode });
  await recordAttempt(profileId, !error);

  if (error) {
    const nowLocked = await lockoutMinutesLeft(profileId);
    if (nowLocked > 0) {
      return {
        error: `Wrong passcode ${MAX_FAILED_ATTEMPTS} times. Locked for ${LOCKOUT_MINUTES} minutes.`,
      };
    }
    return { error: "Wrong passcode. Try again." };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ─── First-time setup: create both people ─────────────────────

const personSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(40, "Keep names under 40 characters."),
  passcode: z.string().regex(PASSCODE_PATTERN, "Passcodes must be exactly 6 digits."),
  confirm: z.string(),
});

const COLORS = ["#2563eb", "#db2777"];

export async function setupAccounts(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = createAdminClient();

  // Setup only works while nobody exists yet. After that, this page is closed.
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return { error: "Setup has already been done. Go to the login page." };

  const people = [1, 2].map((n) =>
    personSchema.safeParse({
      name: formData.get(`name${n}`),
      passcode: formData.get(`passcode${n}`),
      confirm: formData.get(`confirm${n}`),
    }),
  );

  for (const [i, p] of people.entries()) {
    if (!p.success) return { error: `Person ${i + 1}: ${p.error.issues[0].message}` };
    if (p.data.passcode !== p.data.confirm) {
      return { error: `Person ${i + 1}: the two passcodes don't match.` };
    }
  }
  const [a, b] = people.map((p) => p.data!);
  if (a.name.toLowerCase() === b.name.toLowerCase()) return { error: "Use two different names." };
  if (a.passcode === b.passcode) return { error: "Use two different passcodes." };

  const created: string[] = [];
  try {
    for (const [i, person] of [a, b].entries()) {
      const { data, error } = await admin.auth.admin.createUser({
        email: placeholderEmail(),
        password: person.passcode,
        email_confirm: true,
        user_metadata: { display_name: person.name },
      });
      if (error || !data.user) throw new Error(error?.message ?? "Could not create login.");
      created.push(data.user.id);

      const { error: profileError } = await admin.from("profiles").insert({
        id: data.user.id,
        display_name: person.name,
        color: COLORS[i],
        sort_order: i,
      });
      if (profileError) throw new Error(profileError.message);
    }
  } catch (err) {
    // Undo anything half-created so setup can simply be tried again.
    for (const id of created) await admin.auth.admin.deleteUser(id);
    return { error: `Setup failed: ${(err as Error).message}` };
  }

  redirect("/login?setup=done");
}
