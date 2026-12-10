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
const lookup = cache(async (employeeId: number | null, email: string): Promise<{ id: number | null; ok: boolean }> => {
  const rows = await getSql()<{ id: number; ok: boolean }[]>`
    SELECT id::int, (coalesce(is_c_level, false) OR coalesce(is_hr, false)) AS ok FROM employees
    WHERE active = 1 AND (id = ${employeeId ?? -1} OR lower(email) = lower(${email}))
    ORDER BY (id = ${employeeId ?? -1}) DESC LIMIT 1`;
  return { id: rows[0]?.id ?? null, ok: !!rows[0]?.ok };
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
  const needsRole = s.role === "executive" || s.role === "supervisor";
  if (!needsRole && s.employeeId) return s;
  const me = await lookup(s.employeeId ? Number(s.employeeId) : null, s.email);
  // Older tokens (signed before the account was linked to its employee) carry no employeeId:
  // fill it from the e-mail so C-Level / team pages recognise the person (owner 2026-12-10).
  const out: SessionPayload = { ...s, employeeId: s.employeeId ? Number(s.employeeId) : me.id };
  if (needsRole && !me.ok) out.role = "employee";
  return out;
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
