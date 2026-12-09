import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const KEY = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "jetray-internal-secret-2026-foretoday"
);

// /api/cron checks its own CRON_SECRET
const PUBLIC = ["/login", "/_next", "/api/auth", "/api/cron", "/brand", "/favicon", "/icon", "/apple-icon"];

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC.some((p) => pathname.startsWith(p))) {
    // Redirect authenticated users away from /login
    if (pathname.startsWith("/login")) {
      const token = req.cookies.get("jr_session")?.value;
      if (token) {
        try {
          await jwtVerify(token, KEY);
          return NextResponse.redirect(new URL("/", req.url));
        } catch {
          // Invalid token — let them through to login
        }
      }
    }
    return NextResponse.next();
  }

  const token = req.cookies.get("jr_session")?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    await jwtVerify(token, KEY);
    return NextResponse.next();
  } catch {
    const res = NextResponse.redirect(new URL("/login", req.url));
    res.cookies.delete("jr_session");
    return res;
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
