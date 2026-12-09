import { getSql } from "./pg";
import { hrConfigured, hrSql, listHrEmployees } from "./hr";
import { deriveJobProfile } from "./job-profile";

/**
 * Copy hire dates from the HR system into Core P employees (matched by email),
 * so the probation rule (hire_date + 119 days <= cutoff) has real dates to work with,
 * and mark people terminated in HR as inactive in Core P.
 * Returns how many rows changed. Never throws — a failed sync leaves old dates in place.
 */
export async function syncHireDatesFromHr(): Promise<number> {
  if (!hrConfigured()) return 0;
  try {
    const hr = (await listHrEmployees()).filter((e) => e.email && e.hire_date);
    if (!hr.length) return 0;
    const emails = hr.map((e) => e.email!.toLowerCase());
    const dates = hr.map((e) => e.hire_date!.slice(0, 10));
    const rows = await getSql()`
      UPDATE employees e SET hire_date = h.hire_date::date
      FROM unnest(${emails}::text[], ${dates}::text[]) AS h(email, hire_date)
      WHERE lower(e.email) = h.email AND e.hire_date IS DISTINCT FROM h.hire_date::date
      RETURNING e.id`;
    // Leavers: anyone terminated in HR is no longer active in Core P (drops out of review rounds).
    const gone = await hrSql()<{ email: string }[]>`
      SELECT lower(email) AS email FROM corep.employees WHERE employment_status = 'terminated' AND email IS NOT NULL`;
    const left = gone.length
      ? await getSql()`UPDATE employees SET active = 0 WHERE active = 1 AND lower(email) = ANY(${gone.map((g) => g.email)}::text[]) RETURNING id`
      : [];
    const profiles = await syncJobProfilesFromHr();
    const people = await syncReviewPeopleFromHr();
    return rows.length + left.length + profiles + people;
  } catch (e) {
    console.error("[hire-date-sync] failed:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/**
 * Job title, team (job_family) and level (job_level) from HR, for the Performance 360 role questions.
 * Rows an admin set by hand (job_profile_locked) keep their family / level; the title still follows HR.
 */
export async function syncJobProfilesFromHr(): Promise<number> {
  if (!hrConfigured()) return 0;
  try {
    const hr = await hrSql()<{ email: string; department: string | null; job_title: string | null; org_level: string | null }[]>`
      SELECT lower(email) AS email, department, job_title, org_level FROM corep.employees WHERE email IS NOT NULL`;
    if (!hr.length) return 0;
    const emails: string[] = [];
    const titles: (string | null)[] = [];
    const fams: (string | null)[] = [];
    const lvls: (string | null)[] = [];
    for (const e of hr) {
      const p = deriveJobProfile(e);
      emails.push(e.email);
      titles.push(e.job_title?.replace(/\s*\*\s*$/, "").trim() || null);
      fams.push(p.family);
      lvls.push(p.level);
    }
    const changed = await getSql()`
      UPDATE employees e SET
        job_title  = coalesce(h.title, e.job_title),
        job_family = CASE WHEN e.job_profile_locked THEN e.job_family ELSE coalesce(h.fam, e.job_family) END,
        job_level  = CASE WHEN e.job_profile_locked THEN e.job_level  ELSE coalesce(h.lvl, e.job_level)  END
      FROM unnest(${emails}::text[], ${titles}::text[], ${fams}::text[], ${lvls}::text[]) AS h(email, title, fam, lvl)
      WHERE lower(e.email) = h.email
        AND (e.job_title IS DISTINCT FROM coalesce(h.title, e.job_title)
          OR (NOT e.job_profile_locked AND (e.job_family IS DISTINCT FROM coalesce(h.fam, e.job_family)
                                         OR e.job_level IS DISTINCT FROM coalesce(h.lvl, e.job_level))))
      RETURNING e.id`;
    return changed.length;
  } catch (e) {
    console.error("[job-profile-sync] failed:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/**
 * Performance 360 people from HR (owner 2026-12-09):
 *   - C-Level (job title "Chief …") get a Core P row if missing, so they can log in and review their reports;
 *     is_c_level = reviews others, never reviewed
 *   - is_hr = People department (not interns) — with C-Level they run calibration
 *   - is_intern = HR org_level intern — left out of the 360 entirely
 *   - review_manager_id = the HR line manager ("หัวหน้า" in the 360); the KPI team lead (supervisor_id) is untouched
 */
export async function syncReviewPeopleFromHr(): Promise<number> {
  if (!hrConfigured()) return 0;
  const hr = await hrSql()<{ email: string; full_name: string | null; nickname: string | null; job_title: string | null; department: string | null; hire_date: string | null; mgr: string | null; status: string | null; org_level: string | null }[]>`
    SELECT lower(e.email) AS email, e.full_name, e.nickname, e.job_title, e.department, e.hire_date::text,
           lower(m.email) AS mgr, e.employment_status::text AS status, e.org_level
    FROM corep.employees e LEFT JOIN corep.employees m ON m.id = e.manager_id
    WHERE e.email IS NOT NULL`;
  const live = hr.filter((h) => h.status !== "terminated");
  const sql = getSql();
  // Link rows to ForeTeam by id (first by e-mail), then follow e-mail changes made in HR
  // (e.g. a personal Gmail replaced by the company address).
  const ids = await hrSql()<{ id: string; email: string }[]>`SELECT id::text, lower(email) AS email FROM corep.employees WHERE email IS NOT NULL`;
  await sql`
    UPDATE employees e SET hr_id = h.id::uuid
    FROM unnest(${ids.map((i) => i.id)}::text[], ${ids.map((i) => i.email)}::text[]) AS h(id, email)
    WHERE e.hr_id IS NULL AND lower(e.email) = h.email
      AND NOT EXISTS (SELECT 1 FROM employees x WHERE x.hr_id = h.id::uuid)`;
  const moved = await sql`
    UPDATE employees e SET email = h.email
    FROM unnest(${ids.map((i) => i.id)}::text[], ${ids.map((i) => i.email)}::text[]) AS h(id, email)
    WHERE e.hr_id = h.id::uuid AND lower(e.email) <> h.email
      AND NOT EXISTS (SELECT 1 FROM employees x WHERE lower(x.email) = h.email)
    RETURNING e.id`;
  const isChief = (h: { job_title: string | null }) => /^chief\b/i.test(h.job_title ?? "");
  const isIntern = (h: { org_level: string | null }) => h.org_level === "intern";
  const isHr = (h: { department: string | null; org_level: string | null }) => /^people$/i.test(h.department ?? "") && !isIntern(h);
  let n = moved.length;
  for (const c of live.filter(isChief)) {
    const name = [c.full_name, c.nickname ? `(${c.nickname})` : null].filter(Boolean).join(" ") || c.email;
    const r = await sql`
      INSERT INTO employees (name, email, team_id, job_title, role, active, hire_date, is_c_level)
      SELECT ${name}, ${c.email}, 'management', ${c.job_title}, 'executive', 1, ${c.hire_date}::date, true
      WHERE NOT EXISTS (SELECT 1 FROM employees WHERE lower(email) = ${c.email})
      RETURNING id`;
    n += r.length;
  }
  const emails = live.map((h) => h.email);
  const r = await sql`
    UPDATE employees e SET
      is_c_level = h.chief, is_hr = h.hr, is_intern = h.intern,
      review_manager_id = (SELECT m.id FROM employees m WHERE lower(m.email) = h.mgr AND m.active = 1 LIMIT 1)
    FROM unnest(${emails}::text[], ${live.map((h) => h.mgr ?? "")}::text[], ${live.map(isChief)}::bool[], ${live.map(isHr)}::bool[], ${live.map(isIntern)}::bool[]) AS h(email, mgr, chief, hr, intern)
    WHERE lower(e.email) = h.email
      AND (e.is_c_level IS DISTINCT FROM h.chief OR e.is_hr IS DISTINCT FROM h.hr OR e.is_intern IS DISTINCT FROM h.intern
           OR e.review_manager_id IS DISTINCT FROM (SELECT m.id FROM employees m WHERE lower(m.email) = h.mgr AND m.active = 1 LIMIT 1))
    RETURNING e.id`;
  return n + r.length + (await syncProbationPassFromHr()) + (await syncLeavingFromHr());
}

/** Last working day of anyone resigning (ForeTeam resignation / exit date; skipped until HR exposes it). */
async function syncLeavingFromHr(): Promise<number> {
  const [col] = await hrSql()`
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'corep' AND table_name = 'employees' AND column_name = 'leaving_on'`;
  if (!col) return 0;
  const hr = await hrSql()<{ email: string; leaving: string | null }[]>`
    SELECT lower(email) AS email, leaving_on::text AS leaving FROM corep.employees WHERE email IS NOT NULL`;
  const r = await getSql()`
    UPDATE employees e SET leaving_on = nullif(h.leaving, '')::date
    FROM unnest(${hr.map((h) => h.email)}::text[], ${hr.map((h) => h.leaving ?? "")}::text[]) AS h(email, leaving)
    WHERE lower(e.email) = h.email AND e.leaving_on IS DISTINCT FROM nullif(h.leaving, '')::date
    RETURNING e.id`;
  return r.length;
}

/** Probation pass date recorded in ForeTeam (corep.employees.probation_passed_on; skipped until HR exposes it). */
async function syncProbationPassFromHr(): Promise<number> {
  const [col] = await hrSql()`
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'corep' AND table_name = 'employees' AND column_name = 'probation_passed_on'`;
  if (!col) return 0;
  const hr = await hrSql()<{ email: string; passed: string | null }[]>`
    SELECT lower(email) AS email, probation_passed_on::text AS passed FROM corep.employees WHERE email IS NOT NULL`;
  const r = await getSql()`
    UPDATE employees e SET probation_passed_on = nullif(h.passed, '')::date
    FROM unnest(${hr.map((h) => h.email)}::text[], ${hr.map((h) => h.passed ?? "")}::text[]) AS h(email, passed)
    WHERE lower(e.email) = h.email AND e.probation_passed_on IS DISTINCT FROM nullif(h.passed, '')::date
    RETURNING e.id`;
  return r.length;
}
