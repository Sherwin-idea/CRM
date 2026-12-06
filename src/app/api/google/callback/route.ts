import { NextResponse, type NextRequest } from "next/server";
import { redirectUri } from "@/lib/google/config";
import { completeConnection } from "@/lib/google/connection";
import { createClient } from "@/lib/supabase/server";

const STATE_COOKIE = "google_oauth_state";

// GET /api/google/callback?code=…&state=… → Google sends people here after they approve (or cancel).
export async function GET(request: NextRequest) {
  const back = (result: string, message?: string) => {
    const url = new URL("/settings", request.url);
    url.searchParams.set("google", result);
    if (message) url.searchParams.set("message", message.slice(0, 200));
    const res = NextResponse.redirect(url);
    res.cookies.set(STATE_COOKIE, "", { path: "/api/google", maxAge: 0 });
    return res;
  };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(new URL("/login", request.url));

  const params = request.nextUrl.searchParams;
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (!expected || params.get("state") !== expected) {
    return back("error", "The sign-in took too long or came from somewhere else. Please try again.");
  }
  if (params.get("error")) return back("cancelled");
  const code = params.get("code");
  if (!code) return back("error", "Google didn't send a sign-in code.");

  try {
    await completeConnection(userId, code, redirectUri(request.nextUrl.origin));
  } catch (e) {
    return back("error", (e as Error).message);
  }
  return back("connected");
}
