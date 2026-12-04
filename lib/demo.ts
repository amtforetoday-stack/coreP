import { cookies } from "next/headers";
import { getSession, type SessionPayload } from "./auth";
import { getSql } from "./pg";

/**
 * "View as" (demo) mode: an admin/executive picks a team (one regular member stands in for it) and the site
 * shows that person's pages AND their role — nav, My/Core Performance, 360, attendance, KPI entry —
 * exactly as they would see it. Stored in a cookie; only honoured while the real login is admin/executive.
 * Admin-only tools (/kpi-quarter, syncs, Meet connect) keep using the real login (getSession).
 */
export const VIEW_AS_COOKIE = "cp_view_as";

export type Viewer = SessionPayload & { demoOf: string | null; realRole: SessionPayload["role"] };

const canDemo = (s: SessionPayload) => s.role === "admin" || s.role === "executive";

/** employees.role (staff / supervisor / executive) → login role. */
export function roleOfEmployee(role: string | null | undefined): SessionPayload["role"] {
  if (role === "supervisor") return "supervisor";
  if (role === "executive") return "executive";
  return "employee";
}

export async function getViewer(): Promise<Viewer | null> {
  const session = await getSession();
  if (!session) return null;
  const real: Viewer = { ...session, demoOf: null, realRole: session.role };
  if (!canDemo(session)) return real;
  const id = Number((await cookies()).get(VIEW_AS_COOKIE)?.value);
  if (!Number.isInteger(id) || id <= 0) return real;
  const rows = await getSql()<{ id: number; name: string; email: string; role: string }[]>`
    SELECT id::int, name, email, role FROM employees WHERE id = ${id} AND active = 1 LIMIT 1`;
  const e = rows[0];
  if (!e) return real;
  return {
    ...session,
    email: e.email.toLowerCase(),
    employeeId: e.id,
    name: e.name,
    role: roleOfEmployee(e.role),
    demoOf: session.email,
    realRole: session.role,
  };
}
