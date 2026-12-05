import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { SetupForm } from "./setup-form";

export const metadata = { title: "Set up" };

// One-time screen: creates both people. Closes itself once anyone exists.
export default async function SetupPage() {
  await connection(); // always check the database live, never a build-time snapshot
  const admin = createAdminClient();
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) redirect("/login");

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <SetupForm />
    </main>
  );
}
