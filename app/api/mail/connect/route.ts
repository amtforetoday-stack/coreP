import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { GMAIL_SEND_SCOPE } from "@/lib/mailer";

/** Admin-only: connect the mailbox Performance 360 notices are sent from (gmail.send only). */
export async function GET() {
  const appUrl = process.env.APP_URL ?? "http://localhost:3210";
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.redirect(new URL("/performance-360/admin?mail=forbidden", appUrl));
  }
  const nonce = crypto.randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${appUrl}/api/auth/google/callback`,
    response_type: "code",
    scope: `openid email ${GMAIL_SEND_SCOPE}`,
    hd: "foretoday.asia",
    access_type: "offline",
    prompt: "consent select_account",
    state: `mail:${nonce}`,
  });
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  res.cookies.set("mail_oauth_state", nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
