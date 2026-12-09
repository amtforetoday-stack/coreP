import { NextRequest, NextResponse } from "next/server";
import { createSession, getSession } from "@/lib/auth";
import { saveMeetToken, syncMeet } from "@/lib/meet";
import { saveMailToken } from "@/lib/mailer";

export const maxDuration = 300;
import { getSql } from "@/lib/pg";
import type { SessionPayload } from "@/lib/auth";

function loginError(base: string, msg: string) {
  return NextResponse.redirect(
    `${base}/login?error=${encodeURIComponent(msg)}`
  );
}

/** Admin granted Meet audit-log access (started from /api/meet/connect). */
async function connectMeet(req: NextRequest, appUrl: string, state: string, code: string | null, errorParam: string | null) {
  const back = (flag: string) => {
    const res = NextResponse.redirect(new URL(`/team-attendance?meet=${flag}`, appUrl));
    res.cookies.delete("meet_oauth_state");
    return res;
  };
  const session = await getSession();
  const nonce = req.cookies.get("meet_oauth_state")?.value;
  if (!session || session.role !== "admin" || !nonce || state !== `meet:${nonce}`) return back("forbidden");
  if (errorParam || !code) return back("cancelled");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok || !tokens.refresh_token) return back("token_failed");
  if (!String(tokens.scope ?? "").includes("admin.reports.audit.readonly")) return back("scope_missing");

  await saveMeetToken(tokens.refresh_token, session.email);
  try {
    await syncMeet();
    return back("connected");
  } catch {
    return back("sync_failed");
  }
}

/** Admin connected the mailbox Performance 360 notices go out from (started from /api/mail/connect). */
async function connectMail(req: NextRequest, appUrl: string, state: string, code: string | null, errorParam: string | null) {
  const back = (flag: string) => {
    const res = NextResponse.redirect(new URL(`/performance-360/admin?mail=${flag}`, appUrl));
    res.cookies.delete("mail_oauth_state");
    return res;
  };
  const session = await getSession();
  const nonce = req.cookies.get("mail_oauth_state")?.value;
  if (!session || session.role !== "admin" || !nonce || state !== `mail:${nonce}`) return back("forbidden");
  if (errorParam || !code) return back("cancelled");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok || !tokens.refresh_token) return back("token_failed");
  if (!String(tokens.scope ?? "").includes("gmail.send")) return back("scope_missing");
  const who = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  const email = String((await who.json()).email ?? "").toLowerCase();
  if (!email.endsWith("@foretoday.asia")) return back("forbidden");
  await saveMailToken(tokens.refresh_token, email);
  return back("connected");
}

export async function GET(req: NextRequest) {
  const appUrl = process.env.APP_URL ?? "http://localhost:3210";
  const code = req.nextUrl.searchParams.get("code");
  const errorParam = req.nextUrl.searchParams.get("error");

  const state = req.nextUrl.searchParams.get("state") ?? "";
  if (state.startsWith("meet:")) return connectMeet(req, appUrl, state, code, errorParam);
  if (state.startsWith("mail:")) return connectMail(req, appUrl, state, code, errorParam);

  if (errorParam || !code) {
    return loginError(appUrl, "ยกเลิกการเข้าสู่ระบบด้วย Google");
  }

  // Exchange code for tokens
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    return loginError(appUrl, "Google token แลกเปลี่ยนไม่สำเร็จ");
  }

  const tokens = await tokenRes.json();

  // Get Google user info
  const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });

  if (!userRes.ok) {
    return loginError(appUrl, "ดึงข้อมูล Google ไม่สำเร็จ");
  }

  const googleUser = await userRes.json();
  const email: string = (googleUser.email ?? "").toLowerCase().trim();

  if (!email.endsWith("@foretoday.asia")) {
    return loginError(appUrl, "ใช้ได้เฉพาะอีเมล @foretoday.asia เท่านั้น");
  }

  const sql = getSql();

  // Find existing user
  const userRows = await sql<{
    id: number;
    email: string;
    role: string;
    employee_id: number | null;
    emp_name: string | null;
  }[]>`
    SELECT u.id, u.email, u.role, u.employee_id, e.name AS emp_name
    FROM users u
    LEFT JOIN employees e ON u.employee_id = e.id
    WHERE u.email = ${email}
  `;

  let user = userRows[0]
    ? { ...userRows[0], id: Number(userRows[0].id), employee_id: userRows[0].employee_id ? Number(userRows[0].employee_id) : null }
    : null;

  // Auto-create user from employee if not exists
  if (!user) {
    const empRows = await sql<{ id: number; name: string; email: string; role: string }[]>`
      SELECT id, name, email, role FROM employees WHERE email = ${email} AND active = 1
    `;
    const emp = empRows[0];

    if (!emp) {
      return loginError(appUrl, "ไม่พบบัญชีนี้ในระบบ กรุณาติดต่อผู้ดูแล");
    }

    const userRole = emp.role === "executive" || emp.role === "supervisor"
      ? emp.role as SessionPayload["role"]
      : "employee";

    const newUserRows = await sql<{ id: number }[]>`
      INSERT INTO users (email, password_hash, employee_id, role)
      VALUES (${email}, '', ${Number(emp.id)}, ${userRole})
      RETURNING id
    `;

    user = {
      id: Number(newUserRows[0].id),
      email,
      role: userRole,
      employee_id: Number(emp.id),
      emp_name: emp.name,
    };
  }

  const displayName = user.emp_name ?? googleUser.name ?? email;

  await createSession({
    userId: user.id,
    email: user.email,
    role: user.role as SessionPayload["role"],
    employeeId: user.employee_id,
    name: displayName,
  });

  return NextResponse.redirect(new URL("/", appUrl));
}
