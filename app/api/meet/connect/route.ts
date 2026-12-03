import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { meetOAuthScope } from "@/lib/meet";

/** Admin-only: ask Google for read access to the Meet audit log (offline, for the daily sync). */
export async function GET() {
  const appUrl = process.env.APP_URL ?? "http://localhost:3210";
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.redirect(new URL("/team-attendance?meet=forbidden", appUrl));
  }
  const nonce = crypto.randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${appUrl}/api/auth/google/callback`,
    response_type: "code",
    scope: meetOAuthScope(),
    hd: "foretoday.asia",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    login_hint: session.email,
    state: `meet:${nonce}`,
  });
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  res.cookies.set("meet_oauth_state", nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
