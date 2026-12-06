"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { disconnect } from "@/lib/google/connection";

/** Cancels the app's access at Google and deletes the stored key. */
export async function disconnectGoogle(): Promise<{ error: string } | void> {
  const me = await getCurrentProfile();
  try {
    await disconnect(me.id);
  } catch (e) {
    return { error: `Couldn't disconnect: ${(e as Error).message}` };
  }
  revalidatePath("/settings");
  revalidatePath("/calendar");
}
