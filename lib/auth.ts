import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSql } from "./pg";
import type { SessionPayload } from "./types";

export type { SessionPayload };

const KEY = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "jetray-internal-secret-2026-foretoday"
);
const COOKIE = "jr_session";

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(KEY);

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/**
 * Owner 2026-12-09: only C-Level and HR (and admins) may see other people's data.
 * "executive" / "supervisor" are kept only for someone who is C-Level or HR in the HR
 * data; everyone else — team leads included — works as a plain employee and sees only
 * their own numbers. Checked on every request, so a role change in HR applies at once.
 */
const canSeeOthers = cache(async (employeeId: number | null, email: string): Promise<boolean> => {
  const rows = await getSql()<{ ok: boolean }[]>`
    SELECT (coalesce(is_c_level, false) OR coalesce(is_hr, false)) AS ok FROM employees
    WHERE active = 1 AND (id = ${employeeId ?? -1} OR lower(email) = lower(${email}))
    ORDER BY (id = ${employeeId ?? -1}) DESC LIMIT 1`;
  return !!rows[0]?.ok;
});

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  let s: SessionPayload;
  try {
    const { payload } = await jwtVerify(token, KEY);
    s = payload as unknown as SessionPayload;
  } catch {
    return null;
  }
  if ((s.role === "executive" || s.role === "supervisor") && !(await canSeeOthers(s.employeeId ?? null, s.email))) {
    return { ...s, role: "employee" };
  }
  return s;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE);
}

/**
 * Pages that list other people (teams, employees, targets, weekly input): only admins and
 * C-Level / HR (whose role survives getSession) may open them; everyone else goes to their own page.
 */
export async function requireSeeOthers(): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "admin" && s.role !== "executive") redirect("/my-performance");
  return s;
}
