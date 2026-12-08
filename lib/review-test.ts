import { getSql } from "./pg";
import { getActiveCycle, type ReviewCycleRow } from "./review-db";
import type { Viewer } from "./demo";

/**
 * Test rounds for Performance 360 (owner 2026-12-08: "ลองประเมินจริงเห็นผลจริง").
 * A test cycle runs next to the real one but only its participants see it; while it is active they see the
 * test cycle instead of the real one. Admin "view as" may act for a participant in a test cycle only.
 *
 * Score (owner 2026-12-08): หัวหน้า 60% · ลูกน้อง + เพื่อนร่วมงาน 30% · ตัวเอง 10%;
 * a missing group's weight is shared by the others in proportion.
 */
export const SCORE_WEIGHTS = [
  { key: "boss", label: "หัวหน้า", weight: 0.6, types: ["downward"] },
  { key: "others", label: "ลูกน้อง + เพื่อนร่วมงาน", weight: 0.3, types: ["upward", "peer"] },
  { key: "self", label: "ตัวเอง", weight: 0.1, types: ["self"] },
] as const;

export type CycleWithTest = ReviewCycleRow & { is_test: boolean };

let ensured = false;
export async function ensureReviewTestSchema() {
  if (ensured) return;
  const sql = getSql();
  await sql`ALTER TABLE review_cycles ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT false`;
  await sql`
    CREATE TABLE IF NOT EXISTS review_cycle_participants (
      cycle_id UUID NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
      employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      PRIMARY KEY (cycle_id, employee_id)
    )`;
  ensured = true;
}

export async function getCycleWithTest(id: string): Promise<CycleWithTest | null> {
  await ensureReviewTestSchema();
  const rows = await getSql()<CycleWithTest[]>`
    SELECT id, name, status, phase, probation_cutoff_date::text, start_date::text, end_date::text, notes, is_test
    FROM review_cycles WHERE id = ${id}`;
  return rows[0] ?? null;
}

/** The cycle this person works in now: an active test cycle they take part in, else the real active cycle. */
export async function cycleFor(employeeId: number): Promise<CycleWithTest | null> {
  await ensureReviewTestSchema();
  const [test] = await getSql()<CycleWithTest[]>`
    SELECT c.id, c.name, c.status, c.phase, c.probation_cutoff_date::text, c.start_date::text, c.end_date::text, c.notes, c.is_test
    FROM review_cycles c JOIN review_cycle_participants p ON p.cycle_id = c.id AND p.employee_id = ${employeeId}
    WHERE c.status = 'active' AND c.is_test
    ORDER BY c.start_date DESC LIMIT 1`;
  if (test) return test;
  const real = await getActiveCycle();
  return real ? { ...real, is_test: false } : null;
}

export async function participantIds(cycleId: string): Promise<number[]> {
  await ensureReviewTestSchema();
  const rows = await getSql()<{ employee_id: number }[]>`SELECT employee_id::int FROM review_cycle_participants WHERE cycle_id = ${cycleId}`;
  return rows.map((r) => r.employee_id);
}

/** Who takes part: test cycle = its participants; real cycle = everyone eligible. */
export async function cycleMemberIds(cycle: CycleWithTest): Promise<number[]> {
  if (cycle.is_test) return participantIds(cycle.id);
  const rows = await getSql()<{ id: number }[]>`
    SELECT id::int FROM employees WHERE active = 1 AND public.is_employee_eligible_for_cycle(id, ${cycle.id}::uuid)`;
  return rows.map((r) => r.id);
}

/** May this login act as `employeeId` in `cycle`? Yourself always; via "view as" only in a test cycle. */
export function canActFor(viewer: Viewer, employeeId: number, cycle: { is_test: boolean }): boolean {
  if (viewer.employeeId !== employeeId) return false;
  return !viewer.demoOf || cycle.is_test;
}

/**
 * Create every review for the "in review" phase: self, boss → member, member → boss (upward), and peers
 * (manager's curated picks when there are any, else the member's own picks). Only between cycle members.
 */
export async function generateAssignments(cycle: CycleWithTest): Promise<number> {
  const sql = getSql();
  const members = await cycleMemberIds(cycle);
  if (!members.length) return 0;
  const set = new Set(members);
  const emps = await sql<{ id: number; supervisor_id: number | null }[]>`
    SELECT id::int, supervisor_id::int FROM employees WHERE id = ANY(${members})`;
  const picks = await sql<{ subject_id: number; peer_id: number; source: string }[]>`
    SELECT subject_id::int, peer_id::int, source::text FROM peer_selections WHERE cycle_id = ${cycle.id}`;
  const rows: { reviewer: number; subject: number; type: string }[] = [];
  for (const e of emps) {
    rows.push({ reviewer: e.id, subject: e.id, type: "self" });
    if (e.supervisor_id && set.has(e.supervisor_id) && e.supervisor_id !== e.id) {
      rows.push({ reviewer: e.supervisor_id, subject: e.id, type: "downward" });
      rows.push({ reviewer: e.id, subject: e.supervisor_id, type: "upward" });
    }
    const mine = picks.filter((p) => p.subject_id === e.id);
    const curated = mine.filter((p) => p.source === "manager_pick");
    for (const p of curated.length ? curated : mine.filter((x) => x.source === "employee_pick")) {
      if (set.has(p.peer_id) && p.peer_id !== e.id) rows.push({ reviewer: p.peer_id, subject: e.id, type: "peer" });
    }
  }
  let n = 0;
  for (const r of rows) {
    const res = await sql`
      INSERT INTO review_assignments (cycle_id, reviewer_id, subject_id, review_type)
      VALUES (${cycle.id}, ${r.reviewer}, ${r.subject}, ${r.type}::review_type)
      ON CONFLICT (cycle_id, reviewer_id, subject_id, review_type) DO NOTHING`;
    n += res.count;
  }
  return n;
}

/** Score every member from submitted reviews (1–5) with SCORE_WEIGHTS and save to review_summaries. */
export async function computeSummaries(cycleId: string): Promise<number> {
  const sql = getSql();
  const rows = await sql<{ subject_id: number; review_type: string; score: number }[]>`
    SELECT a.subject_id::int, a.review_type::text, avg(x.s)::float AS score
    FROM review_assignments a
    JOIN LATERAL (
      SELECT avg(coalesce(ans.override_rating, ans.effective_rating, ans.rating))::float AS s
      FROM review_answers ans WHERE ans.assignment_id = a.id
        AND coalesce(ans.override_rating, ans.effective_rating, ans.rating) IS NOT NULL
    ) x ON x.s IS NOT NULL
    WHERE a.cycle_id = ${cycleId} AND a.submitted_at IS NOT NULL
    GROUP BY 1, 2`;
  const bySubject = new Map<number, Record<string, number>>();
  for (const r of rows) bySubject.set(r.subject_id, { ...(bySubject.get(r.subject_id) ?? {}), [r.review_type]: r.score });

  // per-assignment scores to average "ลูกน้อง + เพื่อนร่วมงาน" as one group (every reviewer counts once)
  const each = await sql<{ subject_id: number; review_type: string; s: number }[]>`
    SELECT a.subject_id::int, a.review_type::text,
           (SELECT avg(coalesce(ans.override_rating, ans.effective_rating, ans.rating))::float FROM review_answers ans WHERE ans.assignment_id = a.id) AS s
    FROM review_assignments a WHERE a.cycle_id = ${cycleId} AND a.submitted_at IS NOT NULL`;

  let n = 0;
  for (const [subject, perType] of bySubject) {
    const groups: Record<string, number> = {};
    for (const g of SCORE_WEIGHTS) {
      const vals = each.filter((e) => e.subject_id === subject && (g.types as readonly string[]).includes(e.review_type) && e.s !== null).map((e) => e.s);
      if (vals.length) groups[g.key] = vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    const used = SCORE_WEIGHTS.filter((g) => groups[g.key] !== undefined);
    const total = used.reduce((a, g) => a + g.weight, 0);
    const overall = total ? used.reduce((a, g) => a + groups[g.key] * g.weight, 0) / total : null;
    await sql`
      INSERT INTO review_summaries (cycle_id, subject_id, overall_score, per_review_type, per_competency, computed_at)
      VALUES (${cycleId}, ${subject}, ${overall}, ${sql.json(perType)}, ${sql.json(groups)}, now())
      ON CONFLICT (cycle_id, subject_id) DO UPDATE
        SET overall_score = EXCLUDED.overall_score, per_review_type = EXCLUDED.per_review_type,
            per_competency = EXCLUDED.per_competency, computed_at = now()`;
    n++;
  }
  return n;
}
