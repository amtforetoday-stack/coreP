import { getSql } from "./pg";
import { listEmployees, type Employee } from "./db";
import { isAutoTopic, TOPIC_MAP, type KpiTopic } from "./kpi";
import { topicsFor } from "./kpi-quarter";
import { bangkokToday } from "./attendance-score";
import type { SessionPayload } from "./types";

/**
 * Hand-entered KPI numbers, each with evidence (owner 2026-12-04: "ต้องมีหน้าบันทึกและแนบหลักฐาน
 * ... เพื่อไม่ให้ข้อมูลเคลื่อน"). Every save is a new row (old → new value, who, when, evidence);
 * kpi_actuals keeps only the latest value. Topics that a sync fills (TOPIC_RULES.auto) cannot be typed in.
 * Evidence files live in this table (Core P DB), ≤ 4 MB each, and are served only to signed-in viewers
 * allowed to see that person's KPI (/api/kpi-evidence/[id]).
 */

/** Owner 2026-12-09 (360 launch mail): everyone fills Jan–Nov 2026 by 18 Dec, so entry opens from January. */
export const ENTRY_FROM = "2026-01";
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const ALLOWED_FILE = /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/csv|application\/vnd\.openxmlformats-officedocument\.(spreadsheetml\.sheet|wordprocessingml\.document|presentationml\.presentation)|application\/vnd\.ms-excel)$/;

let ensured = false;
export async function ensureEntryTable() {
  if (ensured) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS kpi_entries (
      id BIGSERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL,
      topic TEXT NOT NULL,
      month_key TEXT NOT NULL,
      old_value DOUBLE PRECISION,
      new_value DOUBLE PRECISION,
      note TEXT,
      evidence_link TEXT,
      file_name TEXT,
      file_type TEXT,
      file_size INTEGER,
      file_data BYTEA,
      entered_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`CREATE INDEX IF NOT EXISTS kpi_entries_emp ON kpi_entries (employee_id, topic, month_key)`;
  ensured = true;
}

/** Months a number can be entered for: Apr 2026 … this month. */
export function entryMonths(): string[] {
  const [y, m] = bangkokToday().split("-").map(Number);
  const out: string[] = [];
  for (let yy = 2026; yy <= y; yy++) {
    for (let mm = 1; mm <= 12; mm++) {
      const mk = `${yy}-${String(mm).padStart(2, "0")}`;
      if (mk >= ENTRY_FROM && (yy < y || mm <= m)) out.push(mk);
    }
  }
  return out.reverse();
}

/** Topics this person enters by hand. */
export function manualTopics(e: Pick<Employee, "topics" | "team_id">): KpiTopic[] {
  return topicsFor(e).filter((t) => TOPIC_MAP[t] && !isAutoTopic(t, e.team_id));
}

/** Who may enter / see whose numbers: admin & executive everyone, supervisor own reports + self, others self. */
export async function entryScope(session: SessionPayload): Promise<Employee[]> {
  const all = await listEmployees({ activeOnly: true });
  if (session.role === "admin" || session.role === "executive") return all;
  const me = session.employeeId;
  if (session.role === "supervisor") return all.filter((e) => e.id === me || e.supervisor_id === me);
  return all.filter((e) => e.id === me);
}

export type EntryRow = {
  id: number;
  employee_id: number;
  employee_name: string;
  topic: string;
  month_key: string;
  old_value: number | null;
  new_value: number | null;
  note: string | null;
  evidence_link: string | null;
  file_name: string | null;
  file_size: number | null;
  entered_by: string;
  created_at: string;
};

export async function listEntries(employeeIds: number[], limit = 200): Promise<EntryRow[]> {
  if (!employeeIds.length) return [];
  await ensureEntryTable();
  const sql = getSql();
  return sql<EntryRow[]>`
    SELECT k.id::int, k.employee_id, coalesce(e.name, '#' || k.employee_id) AS employee_name, k.topic, k.month_key,
           k.old_value, k.new_value, k.note, k.evidence_link, k.file_name, k.file_size, k.entered_by,
           to_char(k.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS created_at
    FROM kpi_entries k LEFT JOIN employees e ON e.id = k.employee_id
    WHERE k.employee_id IN ${sql(employeeIds)}
    ORDER BY k.created_at DESC
    LIMIT ${limit}`;
}

export async function currentActuals(employeeIds: number[]): Promise<Record<string, number>> {
  if (!employeeIds.length) return {};
  const sql = getSql();
  const rows = await sql<{ employee_id: number; topic: string; month_key: string; value: number | null }[]>`
    SELECT employee_id::int, topic, month_key, value FROM kpi_actuals
    WHERE employee_id IN ${sql(employeeIds)} AND month_key >= ${ENTRY_FROM}`;
  const out: Record<string, number> = {};
  for (const r of rows) if (r.value !== null) out[`${r.employee_id}:${r.topic}:${r.month_key}`] = r.value;
  return out;
}
