import { getSql } from "./pg";
import { listEmployees, type Employee } from "./db";
import { defaultTopicsForTeam, TOPIC_MAP, type KpiTopic } from "./kpi";
import { quarterMonthKeys, type Quarter } from "./kpi-quarter-rules";

export type TargetChange = {
  id: number;
  employee_id: number;
  employee_name: string;
  topic: string;
  month_key: string;
  old_value: number | null;
  new_value: number | null;
  changed_by: string;
  reason: string | null;
  after_lock: boolean;
  changed_at: string;
};

let ensured = false;
/** Audit log of KPI target edits made on the quarterly page (Core P DB; no personal data beyond who changed what). */
export async function ensureTargetChangeLog() {
  if (ensured) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_target_changes (
      id BIGSERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL,
      topic TEXT NOT NULL,
      month_key TEXT NOT NULL,
      old_value REAL,
      new_value REAL,
      changed_by TEXT NOT NULL,
      reason TEXT,
      after_lock BOOLEAN NOT NULL DEFAULT FALSE,
      changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`CREATE INDEX IF NOT EXISTS kpi_target_changes_mk ON kpi_target_changes (month_key)`;
  ensured = true;
}

export function topicsFor(e: Pick<Employee, "topics" | "team_id">): KpiTopic[] {
  const own = (e.topics ?? []).filter((t) => TOPIC_MAP[t as KpiTopic]) as KpiTopic[];
  return own.length ? own : defaultTopicsForTeam(e.team_id);
}

export async function loadQuarter(year: number, q: Quarter) {
  await ensureTargetChangeLog();
  const sql = getSql();
  const months = quarterMonthKeys(year, q);
  const [employees, targets, changes] = await Promise.all([
    listEmployees({ activeOnly: true }),
    sql<{ employee_id: number; topic: string; month_key: string; value: number }[]>`
      SELECT employee_id, topic, month_key, value FROM kpi_targets WHERE month_key IN ${sql(months)}`,
    sql<TargetChange[]>`
      SELECT c.id, c.employee_id, coalesce(e.name, '#' || c.employee_id) AS employee_name, c.topic, c.month_key,
             c.old_value, c.new_value, c.changed_by, c.reason, c.after_lock,
             to_char(c.changed_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS changed_at
      FROM kpi_target_changes c LEFT JOIN employees e ON e.id = c.employee_id
      WHERE c.month_key IN ${sql(months)}
      ORDER BY c.changed_at DESC LIMIT 200`,
  ]);
  const values: Record<string, number> = {};
  for (const t of targets) values[`${Number(t.employee_id)}:${t.topic}:${t.month_key}`] = Number(t.value);
  return {
    months,
    employees: employees.map((e) => ({ id: e.id, name: e.name, team_id: e.team_id, topics: topicsFor(e) })),
    values,
    changes: changes.map((c) => ({ ...c, id: Number(c.id), employee_id: Number(c.employee_id) })),
  };
}
