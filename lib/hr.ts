import postgres from "postgres";

/**
 * Read-only access to the HR system (hr.foretoday.asia).
 *
 * Connects as the `corep_reader` role, which can only SELECT from the views in
 * the `corep` schema of the HR database (employees, office_days, warnings,
 * review_scores) — no salary or personal contact data.
 */

declare global {
  var __ft_hr_sql__: ReturnType<typeof postgres> | undefined;
}

export function hrConfigured(): boolean {
  return Boolean(process.env.HR_DATABASE_URL);
}

function hrSql() {
  if (!globalThis.__ft_hr_sql__) {
    const url = process.env.HR_DATABASE_URL;
    if (!url) throw new Error("HR_DATABASE_URL not set");
    globalThis.__ft_hr_sql__ = postgres(url, {
      ssl: "require",
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return globalThis.__ft_hr_sql__;
}

export type HrEmployee = {
  id: string;
  email: string;
  full_name: string;
  nickname: string | null;
  department: string | null;
  job_title: string | null;
  manager_id: string | null;
  hire_date: string | null;
  employment_status: string | null;
  required_office_days: number;
};

export type HrWarning = {
  id: string;
  employee_id: string;
  template_code: "verbal_warning" | "written_warning";
  status: string;
  created_at: string;
};

export type HrReviewScore = {
  cycle_id: string;
  cycle_name: string;
  start_date: string;
  end_date: string;
  cycle_status: string;
  employee_id: string;
  overall_score: number | null;
  per_review_type: Record<string, number | null>;
};

const ACTIVE = ["probation", "permanent"];

function isActive(e: HrEmployee) {
  return !e.employment_status || ACTIVE.includes(e.employment_status);
}

/** Interns are not part of Core Performance (job title contains "Intern"). */
export function isIntern(e: Pick<HrEmployee, "job_title">): boolean {
  return /\bintern\b/i.test(e.job_title ?? "");
}

export async function getHrEmployeeByEmail(email: string): Promise<HrEmployee | null> {
  const rows = await hrSql()<HrEmployee[]>`
    SELECT id, email, full_name, nickname, department, job_title, manager_id,
           hire_date::text AS hire_date, employment_status, required_office_days
    FROM corep.employees WHERE email = ${email.toLowerCase()} LIMIT 1
  `;
  const e = rows[0] ?? null;
  return e && !isIntern(e) ? e : null;
}

export async function listHrEmployees(): Promise<HrEmployee[]> {
  const rows = await hrSql()<HrEmployee[]>`
    SELECT id, email, full_name, nickname, department, job_title, manager_id,
           hire_date::text AS hire_date, employment_status, required_office_days
    FROM corep.employees ORDER BY department NULLS LAST, full_name
  `;
  return rows.filter((e) => isActive(e) && !isIntern(e));
}

/** Office-day counts per employee between two dates (inclusive). */
export async function officeDayCounts(from: string, to: string): Promise<Map<string, number>> {
  const rows = await hrSql()<{ employee_id: string; n: number }[]>`
    SELECT employee_id, count(*)::int AS n FROM corep.office_days
    WHERE date BETWEEN ${from}::date AND ${to}::date
    GROUP BY employee_id
  `;
  return new Map(rows.map((r) => [r.employee_id, r.n]));
}

/** First date with any office check-in data (null if none). */
export async function officeTrackingStart(): Promise<string | null> {
  const [r] = await hrSql()<{ d: string | null }[]>`SELECT min(date)::text AS d FROM corep.office_days`;
  return r?.d ?? null;
}

export async function warningsBetween(from: string, to: string): Promise<HrWarning[]> {
  return hrSql()<HrWarning[]>`
    SELECT id, employee_id, template_code, status, created_at::text AS created_at
    FROM corep.warnings
    WHERE employee_id IS NOT NULL
      AND created_at >= ${from}::date AND created_at < (${to}::date + 1)
    ORDER BY created_at
  `;
}

export async function reviewScores(employeeId?: string): Promise<HrReviewScore[]> {
  const sql = hrSql();
  const rows = employeeId
    ? await sql<HrReviewScore[]>`
        SELECT cycle_id, cycle_name, start_date::text AS start_date, end_date::text AS end_date,
               cycle_status, employee_id, overall_score::float AS overall_score, per_review_type
        FROM corep.review_scores WHERE employee_id = ${employeeId}
        ORDER BY end_date DESC`
    : await sql<HrReviewScore[]>`
        SELECT cycle_id, cycle_name, start_date::text AS start_date, end_date::text AS end_date,
               cycle_status, employee_id, overall_score::float AS overall_score, per_review_type
        FROM corep.review_scores ORDER BY end_date DESC`;
  return rows;
}

export function displayName(e: Pick<HrEmployee, "full_name" | "nickname" | "email">): string {
  const base = e.full_name || e.email;
  return e.nickname ? `${base} (${e.nickname})` : base;
}

export type AmRevenueRow = { am_email: string; month_key: string; service_fee: number | null; media_billed: number | null };

/** AM service-fee revenue per month, from PEAK data (view corep.am_revenue). */
export async function amRevenue(fromMonth: string, toMonth: string): Promise<AmRevenueRow[]> {
  return hrSql()<AmRevenueRow[]>`
    SELECT am_email, month_key, service_fee::float AS service_fee, media_billed::float AS media_billed
    FROM corep.am_revenue
    WHERE am_email IS NOT NULL AND month_key BETWEEN ${fromMonth} AND ${toMonth}
  `;
}
