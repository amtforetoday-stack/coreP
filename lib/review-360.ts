import { redirect } from "next/navigation";
import { getSql } from "./pg";
import { getSession } from "./auth";
import { getViewer, type Viewer } from "./demo";
import { getTeam } from "./teams";
import type { ReviewCyclePhase, ReviewCycleStatus, ReviewType } from "./review-constants";

/**
 * Performance 360 — server-side data access + permission helpers.
 * Core P has no RLS: every page / action checks access through the helpers below.
 */

export type CycleRow = {
  id: string;
  name: string;
  status: ReviewCycleStatus;
  phase: ReviewCyclePhase | null;
  probation_cutoff_date: string | null;
  start_date: string;
  end_date: string;
  notes: string | null;
  is_test: boolean;
  activated_at: string | null;
  closed_at: string | null;
};

export type PersonLite = {
  id: number;
  name: string;
  email: string;
  job_title: string | null;
  team_id: string | null;
  team_name: string | null;
  supervisor_id: number | null;
  role: string;
};

const CYCLE_COLS = (sql: ReturnType<typeof getSql>) => sql`
  id::text, name, status::text, phase::text, probation_cutoff_date::text, start_date::text, end_date::text,
  notes, is_test, activated_at::text, closed_at::text`;

export function teamNameOf(teamId: string | null | undefined): string | null {
  if (!teamId) return null;
  return getTeam(teamId)?.name ?? teamId;
}

// ---------------------------------------------------------------------------
// Identity / access
// ---------------------------------------------------------------------------

/** Signed-in viewer (honours admin "view as") with an employee id; redirects to /login otherwise. */
export async function requireViewer(): Promise<Viewer & { employeeId: number }> {
  const v = await getViewer();
  if (!v) redirect("/login");
  let employeeId = v.employeeId;
  if (!employeeId) {
    const [e] = await getSql()<{ id: number }[]>`
      SELECT id::int FROM employees WHERE lower(email) = lower(${v.email}) LIMIT 1`;
    employeeId = e?.id ?? null;
  }
  if (!employeeId) redirect("/");
  return { ...v, employeeId };
}

/** Leadership = admin + executive (HR: admin + C-Level). Only they see results and may override scores. */
export function isLeadership(v: Pick<Viewer, "role">): boolean {
  return v.role === "admin" || v.role === "executive";
}

/** Admin tools use the real login (not "view as"). */
export async function isRealAdmin(): Promise<boolean> {
  const s = await getSession();
  return s?.role === "admin";
}

/**
 * Who may see what in the 360 (owner 2026-12-09), always from the real login, never "view as":
 *   calibrator = admin, HR (People) or C-Level — whole company + calibration
 *   everyone else — only their own result and their reports' (HR line, all levels below); nobody edits scores
 */
export async function realAccess(): Promise<{ employeeId: number | null; calibrator: boolean; cLevel: boolean }> {
  const s = await getSession();
  if (!s) return { employeeId: null, calibrator: false, cLevel: false };
  const [e] = await getSql()<{ id: number; is_c_level: boolean; is_hr: boolean }[]>`
    SELECT id::int, is_c_level, is_hr FROM employees WHERE lower(email) = lower(${s.email}) AND active = 1 LIMIT 1`;
  return { employeeId: e?.id ?? s.employeeId ?? null, calibrator: s.role === "admin" || !!e?.is_c_level || !!e?.is_hr, cLevel: !!e?.is_c_level };
}

/** Everyone below a person in the HR line (direct and indirect reports). */
export async function reportTree(managerId: number): Promise<Set<number>> {
  const rows = await getSql()<{ id: number }[]>`
    WITH RECURSIVE t AS (
      SELECT id FROM employees WHERE review_manager_id = ${managerId} AND id <> ${managerId}
      UNION
      SELECT e.id FROM employees e JOIN t ON e.review_manager_id = t.id WHERE e.id <> t.id
    ) SELECT id::int FROM t`;
  return new Set(rows.map((r) => r.id));
}

export const DEMO_READ_ONLY = "โหมดดูแทน (view as) ดูได้อย่างเดียว — บันทึกแทนคนอื่นไม่ได้";

// ---------------------------------------------------------------------------
// Cycles
// ---------------------------------------------------------------------------

/** The active cycle (at most one real one at a time; legacy test cycles are ignored). */
export async function getActiveCycle(): Promise<CycleRow | null> {
  const sql = getSql();
  const [c] = await sql<CycleRow[]>`
    SELECT ${CYCLE_COLS(sql)} FROM review_cycles
    WHERE status = 'active' AND NOT is_test
    ORDER BY activated_at DESC NULLS LAST, start_date DESC LIMIT 1`;
  return c ?? null;
}

export async function getCycle(id: string): Promise<CycleRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sql = getSql();
  const [c] = await sql<CycleRow[]>`SELECT ${CYCLE_COLS(sql)} FROM review_cycles WHERE id = ${id}`;
  return c ?? null;
}

export async function listCycles(): Promise<CycleRow[]> {
  const sql = getSql();
  return sql<CycleRow[]>`SELECT ${CYCLE_COLS(sql)} FROM review_cycles ORDER BY start_date DESC, created_at DESC`;
}

export async function isEligible(employeeId: number, cycleId: string): Promise<boolean> {
  const [r] = await getSql()<{ ok: boolean }[]>`
    SELECT public.is_employee_eligible_for_cycle(${employeeId}, ${cycleId}::uuid) AS ok`;
  return !!r?.ok;
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

type RawPerson = Omit<PersonLite, "team_name">;
const withTeam = (rows: RawPerson[]): PersonLite[] => rows.map((r) => ({ ...r, team_name: teamNameOf(r.team_id) }));

/** Everyone eligible for the cycle (active + passed probation by the cutoff). */
export async function eligiblePeople(cycleId: string): Promise<PersonLite[]> {
  const rows = await getSql()<RawPerson[]>`
    SELECT id::int, name, email, job_title, team_id, review_manager_id::int AS supervisor_id, role FROM employees
    WHERE active = 1 AND public.is_employee_eligible_for_cycle(id, ${cycleId}::uuid)
    ORDER BY name`;
  return withTeam(rows);
}

export async function peopleByIds(ids: number[]): Promise<Map<number, PersonLite>> {
  const unique = [...new Set(ids)].filter((n) => Number.isInteger(n));
  if (!unique.length) return new Map();
  const rows = await getSql()<RawPerson[]>`
    SELECT id::int, name, email, job_title, team_id, review_manager_id::int AS supervisor_id, role FROM employees
    WHERE id = ANY(${unique}::bigint[])`;
  return new Map(withTeam(rows).map((p) => [p.id, p]));
}

export async function managesPeople(employeeId: number): Promise<boolean> {
  const [r] = await getSql()<{ n: number }[]>`
    SELECT count(*)::int AS n FROM employees WHERE review_manager_id = ${employeeId} AND active = 1 AND id <> ${employeeId}`;
  return (r?.n ?? 0) > 0;
}

export function roleLine(p: Pick<PersonLite, "job_title" | "team_name"> | undefined | null): string {
  return [p?.job_title, p?.team_name].filter(Boolean).join(" · ") || "—";
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export type AssignmentRow = {
  id: string;
  cycle_id: string;
  reviewer_id: number;
  subject_id: number;
  review_type: ReviewType;
  submitted_at: string | null;
};

export async function getAssignment(id: string): Promise<AssignmentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [a] = await getSql()<AssignmentRow[]>`
    SELECT id::text, cycle_id::text, reviewer_id::int, subject_id::int, review_type::text, submitted_at::text
    FROM review_assignments WHERE id = ${id}`;
  return a ?? null;
}
