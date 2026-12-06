import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { googleConfigured, redirectUri } from "@/lib/google/config";
import { authUrl } from "@/lib/google/connection";
import { createClient } from "@/lib/supabase/server";

const STATE_COOKIE = "google_oauth_state"; // also read in ../callback/route.ts

// GET /api/google/connect → sends the signed-in person to Google's "allow access" page.
// A random value goes along and is also kept in a short-lived cookie; the callback only accepts the
// reply if the two match, so nobody can trick someone's browser into linking the wrong account.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.redirect(new URL("/login", request.url));
  if (!googleConfigured()) return NextResponse.redirect(new URL("/settings?google=not-configured", request.url));

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(state, redirectUri(request.nextUrl.origin)));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax", // sent when Google redirects back here
    maxAge: 600,
    path: "/api/google",
  });
  return res;
}
