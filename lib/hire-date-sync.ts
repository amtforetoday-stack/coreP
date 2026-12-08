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
    return rows.length + left.length + profiles;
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
