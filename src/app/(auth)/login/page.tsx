import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await connection(); // always check the database live, never a build-time snapshot
  // Names (only names and colours) are shown before sign-in so each person can tap theirs.
  const admin = createAdminClient();
  const { data: people } = await admin
    .from("profiles")
    .select("id, display_name, color")
    .order("sort_order");

  if (!people || people.length === 0) redirect("/setup");

  const { setup } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <LoginForm people={people} justSetUp={setup === "done"} />
    </main>
  );
}
