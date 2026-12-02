import { NextResponse } from "next/server";

export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent("Google OAuth ยังไม่ได้ตั้งค่า")}`,
        process.env.APP_URL ?? "http://localhost:3210"
      )
    );
  }

  const redirectUri = `${process.env.APP_URL ?? "http://localhost:3210"}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    hd: "foretoday.asia",
    access_type: "offline",
    prompt: "select_account",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  );
}
