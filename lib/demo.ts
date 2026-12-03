import { getSession, type SessionPayload } from "./auth";
import { getSql } from "./pg";

/**
 * Demo mode: these logins see another employee's personal pages
 * (My Performance, Core Performance, Performance 360, Team Attendance "of mine").
 * Role and team tables stay the real user's.
 */
const DEMO_VIEW_AS: Record<string, string> = {
  "chakrit@foretoday.asia": "thanakorn.n@foretoday.asia",
};

export type Viewer = SessionPayload & { demoOf: string | null };

export async function getViewer(): Promise<Viewer | null> {
  const session = await getSession();
  if (!session) return null;
  const target = DEMO_VIEW_AS[session.email.toLowerCase()];
  if (!target) return { ...session, demoOf: null };
  const rows = await getSql()<{ id: number; name: string }[]>`
    SELECT id, name FROM employees WHERE lower(email) = ${target} LIMIT 1
  `;
  return {
    ...session,
    email: target,
    employeeId: rows[0] ? Number(rows[0].id) : null,
    name: rows[0]?.name ?? target,
    demoOf: session.email,
  };
}
