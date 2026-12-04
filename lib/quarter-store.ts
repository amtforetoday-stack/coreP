import { getSql } from "./pg";

/**
 * Quarter close (user 2026-12-04: "ให้จบทีละ Q" · auto-close on the 10th).
 *   kpi_quarter_close   — one row per closed quarter (when, by whom: "auto" or an admin)
 *   kpi_quarter_results — per person × KPI: the quarter cell (actual, goal, %, months) frozen at closing
 * After closing, Core Performance shows the frozen numbers; later syncs or entries don't move them
 * until an admin recalculates the quarter (logged).
 */

let ensured = false;
export async function ensureQuarterTables() {
  if (ensured) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_quarter_close (
      year INTEGER NOT NULL,
      quarter INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
      closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      closed_by TEXT NOT NULL,
      people INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (year, quarter)
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_quarter_results (
      year INTEGER NOT NULL,
      quarter INTEGER NOT NULL,
      employee_id BIGINT NOT NULL,
      topic TEXT NOT NULL,
      data JSONB NOT NULL,
      PRIMARY KEY (year, quarter, employee_id, topic)
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_quarter_close_log (
      id BIGSERIAL PRIMARY KEY,
      year INTEGER NOT NULL,
      quarter INTEGER NOT NULL,
      action TEXT NOT NULL,
      by_email TEXT NOT NULL,
      note TEXT,
      at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  ensured = true;
}

export async function closedQuarterSet(year: number): Promise<Set<number>> {
  await ensureQuarterTables();
  const rows = await getSql()<{ quarter: number }[]>`SELECT quarter FROM kpi_quarter_close WHERE year = ${year}`;
  return new Set(rows.map((r) => r.quarter));
}

export async function frozenQuarters(employeeId: number, year: number): Promise<{ quarter: number; topic: string; data: unknown }[]> {
  await ensureQuarterTables();
  return getSql()<{ quarter: number; topic: string; data: unknown }[]>`
    SELECT quarter, topic, data FROM kpi_quarter_results WHERE year = ${year} AND employee_id = ${employeeId}`;
}

export type CloseInfo = { closed_at: string; closed_by: string; people: number } | null;
export async function closeInfo(year: number, quarter: number): Promise<CloseInfo> {
  await ensureQuarterTables();
  const [r] = await getSql()<{ closed_at: string; closed_by: string; people: number }[]>`
    SELECT to_char(closed_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS closed_at, closed_by, people
    FROM kpi_quarter_close WHERE year = ${year} AND quarter = ${quarter}`;
  return r ?? null;
}

/** A quarter can still be changed: not closed yet and before its close date (the 10th of the next month). */
export async function quarterOpen(year: number, quarter: number, now = new Date()): Promise<boolean> {
  const { quarterCloseAt } = await import("./quarter-score");
  return !(await closeInfo(year, quarter)) && now < quarterCloseAt(year, quarter);
}
