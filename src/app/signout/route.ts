import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Clears a sign-in that no longer matches a person in the CRM (e.g. their profile was removed),
// then shows the login page. Without this, such a session would bounce between "/" and "/login".
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url));
}
