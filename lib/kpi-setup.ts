import { getSql } from "./pg";
import { getEmployee } from "./db";
import type { SessionPayload } from "./types";
import type { SetupStatus } from "./kpi-setup-rules";

export type SetupRow = {
  id: number;
  year: number;
  quarter: number;
  team_id: string;
  topic: string | null;
  name: string;
  measure: string;
  formula: string;
  measure_when: string | null;
  source: string | null;
  target: number | null;
  scoring: unknown;
  status: SetupStatus;
  created_by: string;
  updated_by: string;
  updated_at: string;
  submitted_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  return_note: string | null;
};

export type SetupLog = { id: number; setup_id: number; name: string; team_id: string; action: string; by_email: string; note: string | null; at: string };

let ensured = false;
/** KPI setup tables (Core P DB): one row per team KPI per quarter + an append-only log. */
export async function ensureSetupTables() {
  if (ensured) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_setup (
      id BIGSERIAL PRIMARY KEY,
      year INTEGER NOT NULL,
      quarter INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
      team_id TEXT NOT NULL,
      topic TEXT,
      name TEXT NOT NULL,
      measure TEXT NOT NULL,
      formula TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','approved')),
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      submitted_by TEXT,
      submitted_at TIMESTAMPTZ,
      approved_by TEXT,
      approved_at TIMESTAMPTZ,
      return_note TEXT
    )`;
  // per-quarter goal + how the KPI turns into % (quarter-score.ts)
  await sql`ALTER TABLE kpi_setup ADD COLUMN IF NOT EXISTS target NUMERIC`;
  await sql`ALTER TABLE kpi_setup ADD COLUMN IF NOT EXISTS scoring JSONB`;
  // template (owner 2026-12-04): วัดจากอะไร (measure) · วัดอย่างไร (formula) · วัดเมื่อไหร่ · ข้อมูลมาจากไหน
  await sql`ALTER TABLE kpi_setup ADD COLUMN IF NOT EXISTS measure_when TEXT`;
  await sql`ALTER TABLE kpi_setup ADD COLUMN IF NOT EXISTS source TEXT`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS kpi_setup_topic_uq ON kpi_setup (year, quarter, team_id, topic) WHERE topic IS NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS kpi_setup_yq ON kpi_setup (year, quarter)`;
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_setup_log (
      id BIGSERIAL PRIMARY KEY,
      setup_id BIGINT NOT NULL,
      action TEXT NOT NULL,
      by_email TEXT NOT NULL,
      note TEXT,
      before JSONB,
      after JSONB,
      at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  ensured = true;
}

/** Admin / C-Level see every team; everyone else sees only their own team's approved KPI. */
export async function setupScope(v: SessionPayload): Promise<{ all: boolean; teamId: string | null }> {
  if (v.role === "admin" || v.role === "executive") return { all: true, teamId: null };
  const e = v.employeeId ? await getEmployee(v.employeeId) : null;
  return { all: false, teamId: e?.team_id ?? null };
}

const BKK = (col: string) => `to_char(${col} AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI')`;

export async function listSetup(year: number, quarter: number, scope: { all: boolean; teamId: string | null }): Promise<SetupRow[]> {
  await ensureSetupTables();
  const sql = getSql();
  if (!scope.all && !scope.teamId) return [];
  const rows = await sql<SetupRow[]>`
    SELECT id::int, year, quarter, team_id, topic, name, measure, formula, measure_when, source, target::float AS target, scoring, status, created_by, updated_by,
           ${sql.unsafe(BKK("updated_at"))} AS updated_at, submitted_by, approved_by,
           ${sql.unsafe(BKK("approved_at"))} AS approved_at, return_note
    FROM kpi_setup
    WHERE year = ${year} AND quarter = ${quarter}
      ${scope.all ? sql`` : sql`AND team_id = ${scope.teamId} AND status = 'approved'`}
    ORDER BY team_id, id`;
  return rows;
}

export async function listSetupLog(year: number, quarter: number): Promise<SetupLog[]> {
  await ensureSetupTables();
  const sql = getSql();
  return sql<SetupLog[]>`
    SELECT l.id::int, l.setup_id::int, coalesce(s.name, l.after->>'name', l.before->>'name', '') AS name,
           coalesce(s.team_id, l.after->>'team_id', l.before->>'team_id', '') AS team_id,
           l.action, l.by_email, l.note, ${sql.unsafe(BKK("l.at"))} AS at
    FROM kpi_setup_log l LEFT JOIN kpi_setup s ON s.id = l.setup_id
    WHERE coalesce(s.year, (l.before->>'year')::int, (l.after->>'year')::int) = ${year}
      AND coalesce(s.quarter, (l.before->>'quarter')::int, (l.after->>'quarter')::int) = ${quarter}
    ORDER BY l.at DESC LIMIT 100`;
}

/** Every quarter of `year` at once (the year view). */
export async function listSetupYear(year: number, scope: { all: boolean; teamId: string | null }): Promise<SetupRow[]> {
  await ensureSetupTables();
  const sql = getSql();
  if (!scope.all && !scope.teamId) return [];
  return sql<SetupRow[]>`
    SELECT id::int, year, quarter, team_id, topic, name, measure, formula, measure_when, source, target::float AS target, scoring, status, created_by, updated_by,
           ${sql.unsafe(BKK("updated_at"))} AS updated_at, submitted_by, approved_by,
           ${sql.unsafe(BKK("approved_at"))} AS approved_at, return_note
    FROM kpi_setup
    WHERE year = ${year}
      ${scope.all ? sql`` : sql`AND team_id = ${scope.teamId} AND status = 'approved'`}
    ORDER BY team_id, quarter, id`;
}

export async function listSetupLogYear(year: number): Promise<(SetupLog & { quarter: number | null })[]> {
  await ensureSetupTables();
  const sql = getSql();
  return sql<(SetupLog & { quarter: number | null })[]>`
    SELECT l.id::int, l.setup_id::int, coalesce(s.name, l.after->>'name', l.before->>'name', '') AS name,
           coalesce(s.team_id, l.after->>'team_id', l.before->>'team_id', '') AS team_id,
           coalesce(s.quarter, (l.before->>'quarter')::int, (l.after->>'quarter')::int) AS quarter,
           l.action, l.by_email, l.note, ${sql.unsafe(BKK("l.at"))} AS at
    FROM kpi_setup_log l LEFT JOIN kpi_setup s ON s.id = l.setup_id
    WHERE coalesce(s.year, (l.before->>'year')::int, (l.after->>'year')::int) = ${year}
    ORDER BY l.at DESC LIMIT 100`;
}

/** Max KPI per team per quarter (owner 2026-12-04: "ตั้งได้ 3 ข้อ"). */
export const KPI_PER_QUARTER = 3;

/**
 * The 4 template answers of a row. Older rows kept "when" inside the measurement text and had no source:
 * split the when-part out and take the source from the scoring topic.
 */
export function templateOf(r: Pick<SetupRow, "measure" | "formula" | "measure_when" | "source">, presetSource?: string) {
  let what = r.measure;
  let when = r.measure_when ?? "";
  if (!r.measure_when) {
    const i = r.measure.search(/ · วัด(รายเดือน|เป็นไตรมาส)/);
    if (i >= 0) { when = r.measure.slice(i + 3); what = r.measure.slice(0, i); }
  }
  return { what, how: r.formula, when, source: r.source ?? presetSource ?? "" };
}
