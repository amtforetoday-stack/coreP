import { getSql } from "./pg";

const now = () => `to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

/* =========================== Weekly reports =========================== */

export type ReportRow = {
  id: number;
  team_id: string;
  week_start: string;
  data_json: string;
  author: string | null;
  created_at: string;
};

export type ReportData = Record<string, string | number | null>;

export async function upsertReport(
  teamId: string,
  weekStart: string,
  data: ReportData,
  author?: string
) {
  const sql = getSql();
  await sql`
    INSERT INTO reports (team_id, week_start, data_json, author)
    VALUES (${teamId}, ${weekStart}, ${JSON.stringify(data)}, ${author ?? null})
    ON CONFLICT (team_id, week_start) DO UPDATE SET
      data_json = EXCLUDED.data_json,
      author = EXCLUDED.author,
      created_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  `;
}

export async function getReport(teamId: string, weekStart: string): Promise<ReportData | null> {
  const sql = getSql();
  const rows = await sql<{ data_json: string }[]>`
    SELECT data_json FROM reports WHERE team_id = ${teamId} AND week_start = ${weekStart}
  `;
  return rows[0] ? JSON.parse(rows[0].data_json) : null;
}

export async function getLatestReport(
  teamId: string
): Promise<{ weekStart: string; data: ReportData; author: string | null } | null> {
  const sql = getSql();
  const rows = await sql<{ week_start: string; data_json: string; author: string | null }[]>`
    SELECT week_start, data_json, author FROM reports
    WHERE team_id = ${teamId} ORDER BY week_start DESC LIMIT 1
  `;
  const r = rows[0];
  return r ? { weekStart: r.week_start, data: JSON.parse(r.data_json), author: r.author } : null;
}

export async function getTeamHistory(
  teamId: string,
  limit = 12
): Promise<Array<{ weekStart: string; data: ReportData }>> {
  const sql = getSql();
  const rows = await sql<{ week_start: string; data_json: string }[]>`
    SELECT week_start, data_json FROM reports
    WHERE team_id = ${teamId} ORDER BY week_start DESC LIMIT ${limit}
  `;
  return rows
    .map((r) => ({ weekStart: r.week_start, data: JSON.parse(r.data_json) as ReportData }))
    .reverse();
}

export async function getAllLatestReports(): Promise<
  Record<string, { weekStart: string; data: ReportData }>
> {
  const sql = getSql();
  const rows = await sql<{ team_id: string; week_start: string; data_json: string }[]>`
    SELECT r.team_id, r.week_start, r.data_json FROM reports r
    INNER JOIN (
      SELECT team_id, MAX(week_start) AS max_week FROM reports GROUP BY team_id
    ) m ON r.team_id = m.team_id AND r.week_start = m.max_week
  `;
  const out: Record<string, { weekStart: string; data: ReportData }> = {};
  for (const r of rows) out[r.team_id] = { weekStart: r.week_start, data: JSON.parse(r.data_json) };
  return out;
}

/* ============================== Employees ============================== */

export type EmployeeRole = "staff" | "supervisor" | "executive";

export type Employee = {
  id: number;
  name: string;
  email: string;
  team_id: string;
  supervisor_id: number | null;
  role: EmployeeRole;
  topics: string[];
  active: boolean;
  created_at: string;
};

type EmployeeRaw = {
  id: number;
  name: string;
  email: string;
  team_id: string;
  supervisor_id: number | null;
  role: string;
  topics_json: string;
  active: number;
  created_at: string;
};

function mapEmployee(r: EmployeeRaw): Employee {
  return {
    id: Number(r.id),
    name: r.name,
    email: r.email,
    team_id: r.team_id,
    supervisor_id: r.supervisor_id ? Number(r.supervisor_id) : null,
    role: r.role as EmployeeRole,
    topics: JSON.parse(r.topics_json || "[]"),
    active: Number(r.active) === 1,
    created_at: r.created_at,
  };
}

export async function listEmployees(opts?: { activeOnly?: boolean }): Promise<Employee[]> {
  const sql = getSql();
  const rows = opts?.activeOnly
    ? await sql<EmployeeRaw[]>`SELECT * FROM employees WHERE active = 1 ORDER BY name ASC`
    : await sql<EmployeeRaw[]>`SELECT * FROM employees ORDER BY name ASC`;
  return rows.map(mapEmployee);
}

export async function getEmployee(id: number): Promise<Employee | null> {
  const sql = getSql();
  const rows = await sql<EmployeeRaw[]>`SELECT * FROM employees WHERE id = ${id}`;
  return rows[0] ? mapEmployee(rows[0]) : null;
}

export async function createEmployee(input: {
  name: string;
  email: string;
  team_id: string;
  supervisor_id?: number | null;
  role?: EmployeeRole;
  topics?: string[];
}): Promise<number> {
  const sql = getSql();
  const rows = await sql<{ id: number }[]>`
    INSERT INTO employees (name, email, team_id, supervisor_id, role, topics_json)
    VALUES (
      ${input.name.trim()},
      ${input.email.trim().toLowerCase()},
      ${input.team_id},
      ${input.supervisor_id ?? null},
      ${input.role ?? "staff"},
      ${JSON.stringify(input.topics ?? [])}
    )
    RETURNING id
  `;
  return Number(rows[0].id);
}

export async function updateEmployee(
  id: number,
  patch: Partial<{
    name: string;
    email: string;
    team_id: string;
    supervisor_id: number | null;
    role: EmployeeRole;
    topics: string[];
    active: boolean;
  }>
) {
  const existing = await getEmployee(id);
  if (!existing) return;
  const merged = {
    name: patch.name ?? existing.name,
    email: (patch.email ?? existing.email).trim().toLowerCase(),
    team_id: patch.team_id ?? existing.team_id,
    supervisor_id: patch.supervisor_id === undefined ? existing.supervisor_id : patch.supervisor_id,
    role: patch.role ?? existing.role,
    topics: patch.topics ?? existing.topics,
    active: patch.active === undefined ? existing.active : patch.active,
  };
  const sql = getSql();
  await sql`
    UPDATE employees SET
      name = ${merged.name.trim()},
      email = ${merged.email},
      team_id = ${merged.team_id},
      supervisor_id = ${merged.supervisor_id},
      role = ${merged.role},
      topics_json = ${JSON.stringify(merged.topics)},
      active = ${merged.active ? 1 : 0}
    WHERE id = ${id}
  `;
}

export async function deleteEmployee(id: number) {
  const sql = getSql();
  await sql`DELETE FROM employees WHERE id = ${id}`;
}

/* ========================== KPI actuals / targets ========================== */

export type KpiValueMap = Record<string, number>;

function kpiKey(employee_id: number, topic: string, month_key: string): string {
  return `${employee_id}:${topic}:${month_key}`;
}

export async function upsertActual(
  employee_id: number,
  topic: string,
  month_key: string,
  value: number | null
) {
  const sql = getSql();
  if (value === null) {
    await sql`DELETE FROM kpi_actuals WHERE employee_id = ${employee_id} AND topic = ${topic} AND month_key = ${month_key}`;
    return;
  }
  await sql`
    INSERT INTO kpi_actuals (employee_id, topic, month_key, value)
    VALUES (${employee_id}, ${topic}, ${month_key}, ${value})
    ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET
      value = EXCLUDED.value,
      updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  `;
}

export async function upsertTarget(
  employee_id: number,
  topic: string,
  month_key: string,
  value: number | null
) {
  const sql = getSql();
  if (value === null) {
    await sql`DELETE FROM kpi_targets WHERE employee_id = ${employee_id} AND topic = ${topic} AND month_key = ${month_key}`;
    return;
  }
  await sql`
    INSERT INTO kpi_targets (employee_id, topic, month_key, value)
    VALUES (${employee_id}, ${topic}, ${month_key}, ${value})
    ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET
      value = EXCLUDED.value,
      updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  `;
}

export async function loadActuals(): Promise<KpiValueMap> {
  const sql = getSql();
  const rows = await sql<{ employee_id: number; topic: string; month_key: string; value: number }[]>`
    SELECT employee_id, topic, month_key, value FROM kpi_actuals
  `;
  const out: KpiValueMap = {};
  for (const r of rows) out[kpiKey(Number(r.employee_id), r.topic, r.month_key)] = r.value;
  return out;
}

export async function loadTargets(): Promise<KpiValueMap> {
  const sql = getSql();
  const rows = await sql<{ employee_id: number; topic: string; month_key: string; value: number }[]>`
    SELECT employee_id, topic, month_key, value FROM kpi_targets
  `;
  const out: KpiValueMap = {};
  for (const r of rows) out[kpiKey(Number(r.employee_id), r.topic, r.month_key)] = r.value;
  return out;
}

/* ============================ Team targets ============================ */

export async function upsertTeamTarget(
  team_id: string,
  topic: string,
  month_key: string,
  value: number | null
) {
  const sql = getSql();
  if (value === null) {
    await sql`DELETE FROM team_kpi_targets WHERE team_id = ${team_id} AND topic = ${topic} AND month_key = ${month_key}`;
    return;
  }
  await sql`
    INSERT INTO team_kpi_targets (team_id, topic, month_key, value)
    VALUES (${team_id}, ${topic}, ${month_key}, ${value})
    ON CONFLICT (team_id, topic, month_key) DO UPDATE SET
      value = EXCLUDED.value,
      updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  `;
}

/**
 * Team goal per topic × month. A goal typed on /targets wins; otherwise it comes from the people's
 * own goals (kpi_targets — Sheet / source systems): team-total topics ("ยอดทีม", each member
 * carries the same team goal) → that goal; summed topics → sum of members; % / avg topics → average.
 */
export async function loadTeamTargets(): Promise<Record<string, number>> {
  const sql = getSql();
  const [rows, people] = await Promise.all([
    sql<{ team_id: string; topic: string; month_key: string; value: number }[]>`
      SELECT team_id, topic, month_key, value FROM team_kpi_targets`,
    sql<{ team_id: string; topic: string; month_key: string; value: number }[]>`
      SELECT e.team_id, t.topic, t.month_key, t.value FROM kpi_targets t JOIN employees e ON e.id = t.employee_id
      WHERE t.value IS NOT NULL`,
  ]);
  const { TOPIC_RULES } = await import("./kpi");
  const groups = new Map<string, number[]>();
  for (const r of people) {
    const k = `${r.team_id}:${r.topic}:${r.month_key}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(Number(r.value));
  }
  const out: Record<string, number> = {};
  for (const [k, vs] of groups) {
    const rule = TOPIC_RULES[k.split(":")[1] as keyof typeof TOPIC_RULES];
    if (!rule) continue;
    const teamTotal = rule.formula.includes("ยอดทีม");
    out[k] = teamTotal ? Math.max(...vs)
      : rule.agg === "sum" ? vs.reduce((a, b) => a + b, 0)
      : Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 100) / 100;
  }
  for (const r of rows) out[`${r.team_id}:${r.topic}:${r.month_key}`] = r.value;
  return out;
}

/* ================================= Users ================================= */

export type UserRole = "admin" | "executive" | "supervisor" | "employee";

export type User = {
  id: number;
  email: string;
  password_hash: string;
  employee_id: number | null;
  role: UserRole;
  created_at: string;
};

export async function getUserByEmail(email: string): Promise<User | null> {
  const sql = getSql();
  const rows = await sql<User[]>`SELECT * FROM users WHERE email = ${email}`;
  if (!rows[0]) return null;
  return { ...rows[0], id: Number(rows[0].id), employee_id: rows[0].employee_id ? Number(rows[0].employee_id) : null };
}

export async function createUser(input: {
  email: string;
  password_hash: string;
  employee_id?: number | null;
  role?: UserRole;
}): Promise<number> {
  const sql = getSql();
  const rows = await sql<{ id: number }[]>`
    INSERT INTO users (email, password_hash, employee_id, role)
    VALUES (
      ${input.email.toLowerCase().trim()},
      ${input.password_hash},
      ${input.employee_id ?? null},
      ${input.role ?? "employee"}
    )
    RETURNING id
  `;
  return Number(rows[0].id);
}

/* ============================== Review Periods ============================== */

export type ReviewPeriod = {
  id: number;
  period_key: string;
  name: string;
  start_date: string;
  end_date: string;
  status: "active" | "closed" | "draft";
};

export async function listReviewPeriods(): Promise<ReviewPeriod[]> {
  const sql = getSql();
  const rows = await sql<ReviewPeriod[]>`SELECT * FROM review_periods ORDER BY start_date DESC`;
  return rows.map((r) => ({ ...r, id: Number(r.id) }));
}

export async function getActiveReviewPeriod(): Promise<ReviewPeriod | null> {
  const sql = getSql();
  const rows = await sql<ReviewPeriod[]>`
    SELECT * FROM review_periods WHERE status = 'active' ORDER BY start_date DESC LIMIT 1
  `;
  return rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
}

export async function upsertReviewPeriod(input: Omit<ReviewPeriod, "id">): Promise<void> {
  const sql = getSql();
  await sql`
    INSERT INTO review_periods (period_key, name, start_date, end_date, status)
    VALUES (${input.period_key}, ${input.name}, ${input.start_date}, ${input.end_date}, ${input.status})
    ON CONFLICT (period_key) DO UPDATE SET
      name = EXCLUDED.name,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      status = EXCLUDED.status
  `;
}

/* ============================== 360 Reviews ============================== */

export type Review360 = {
  id: number;
  period_key: string;
  reviewer_id: number;
  reviewee_id: number;
  relationship: "self" | "peer" | "supervisor" | "subordinate";
  scores_json: string;
  overall_score: number | null;
  comments: string | null;
  submitted_at: string | null;
};

export async function getReviewsForEmployee(
  reviewee_id: number,
  period_key: string
): Promise<Review360[]> {
  const sql = getSql();
  const rows = await sql<Review360[]>`
    SELECT * FROM reviews_360 WHERE reviewee_id = ${reviewee_id} AND period_key = ${period_key}
  `;
  return rows.map((r) => ({ ...r, id: Number(r.id), reviewer_id: Number(r.reviewer_id), reviewee_id: Number(r.reviewee_id) }));
}

export async function getReviewsByReviewer(
  reviewer_id: number,
  period_key: string
): Promise<Review360[]> {
  const sql = getSql();
  const rows = await sql<Review360[]>`
    SELECT * FROM reviews_360 WHERE reviewer_id = ${reviewer_id} AND period_key = ${period_key}
  `;
  return rows.map((r) => ({ ...r, id: Number(r.id), reviewer_id: Number(r.reviewer_id), reviewee_id: Number(r.reviewee_id) }));
}

export async function upsertReview360(input: {
  period_key: string;
  reviewer_id: number;
  reviewee_id: number;
  relationship: Review360["relationship"];
  scores: Record<string, number>;
  overall_score: number;
  comments?: string;
}): Promise<void> {
  const sql = getSql();
  await sql`
    INSERT INTO reviews_360 (period_key, reviewer_id, reviewee_id, relationship, scores_json, overall_score, comments, submitted_at)
    VALUES (
      ${input.period_key},
      ${input.reviewer_id},
      ${input.reviewee_id},
      ${input.relationship},
      ${JSON.stringify(input.scores)},
      ${input.overall_score},
      ${input.comments ?? null},
      to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
    )
    ON CONFLICT (period_key, reviewer_id, reviewee_id) DO UPDATE SET
      scores_json = EXCLUDED.scores_json,
      overall_score = EXCLUDED.overall_score,
      comments = EXCLUDED.comments,
      submitted_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  `;
}

/* ============================ Attendance ============================ */

export type AttendanceRecord = {
  id: number;
  employee_id: number;
  record_date: string;
  type: "late" | "absent" | "wfh_violation" | "warning";
  deduction: number;
  notes: string | null;
  created_at: string;
};

const DEDUCTIONS: Record<AttendanceRecord["type"], number> = {
  late: 5,
  absent: 10,
  wfh_violation: 5,
  warning: 20,
};

export async function listAttendance(employee_id: number): Promise<AttendanceRecord[]> {
  const sql = getSql();
  const rows = await sql<AttendanceRecord[]>`
    SELECT * FROM attendance_records WHERE employee_id = ${employee_id} ORDER BY record_date DESC
  `;
  return rows.map((r) => ({ ...r, id: Number(r.id), employee_id: Number(r.employee_id) }));
}

export async function addAttendanceRecord(input: {
  employee_id: number;
  record_date: string;
  type: AttendanceRecord["type"];
  notes?: string;
}): Promise<void> {
  const sql = getSql();
  await sql`
    INSERT INTO attendance_records (employee_id, record_date, type, deduction, notes)
    VALUES (${input.employee_id}, ${input.record_date}, ${input.type}, ${DEDUCTIONS[input.type]}, ${input.notes ?? null})
  `;
}

export async function calcAttendanceScore(employee_id: number): Promise<number> {
  const sql = getSql();
  const rows = await sql<{ deduction: number }[]>`
    SELECT deduction FROM attendance_records WHERE employee_id = ${employee_id}
  `;
  const total = rows.reduce((s, r) => s + Number(r.deduction), 0);
  return Math.max(0, 100 - total);
}

/* ============================= Date helpers ============================= */

export function isoMonday(input: Date | string = new Date()): string {
  const d = typeof input === "string" ? new Date(input) : new Date(input);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}
