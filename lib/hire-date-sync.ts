import { getSql } from "./pg";
import { hrConfigured, hrSql, listHrEmployees } from "./hr";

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
    return rows.length + left.length;
  } catch (e) {
    console.error("[hire-date-sync] failed:", e instanceof Error ? e.message : e);
    return 0;
  }
}
