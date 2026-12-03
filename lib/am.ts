import { getSql } from "./pg";
import { amSheetTab } from "./hr";
import { bangkokToday } from "./attendance-score";
import { runAmEngine, type TabProvider } from "./am-engine";

/**
 * AM Core Performance = the numbers on Vichaya's "AM Core Perf" dashboard
 * (foretoday-dashboard.vichaya.workers.dev/am-core-perf), computed by its own code
 * (lib/am-engine) on the same PEAK data in Supabase.
 *   actual = service-fee revenue per AM per month
 *   goal   = the dashboard's computeGoal for that month (roster windows, lead deduction, …)
 * Stored in Core P as topic "management_fee" (kpi_actuals / kpi_targets).
 */

export const AM_TOPIC = "management_fee";

/** Jan–Mar 2026 were entered by hand from the old sheet (different definition) — never overwritten. */
export const AM_SYNC_FROM = "2026-04";

function monthsOf(year: number, lastMonth: number): string[] {
  return Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

export type AmSyncResult = { rows: number; months: string[]; ams: number; skipped: string[] };

/**
 * Write actual + goal for closed months (up to last month) for every AM on the dashboard roster
 * who exists in Core P. Months where the dashboard gives no goal (before joining / after leaving)
 * are not written.
 */
export async function syncAmCorePerformance(opts: { year?: number; provider?: TabProvider } = {}): Promise<AmSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  if (lastMonth < 1) return { rows: 0, months: [], ams: 0, skipped: [] };
  const months = monthsOf(y, lastMonth).filter((mk) => mk >= AM_SYNC_FROM);

  const { actual, roster } = await runAmEngine(opts.provider ?? amSheetTab);

  const sql = getSql();
  const emails = roster.map((r) => r.email);
  const emps = emails.length
    ? await sql<{ id: number; email: string }[]>`SELECT id, lower(email) AS email FROM employees WHERE lower(email) IN ${sql(emails)}`
    : [];
  const empId = new Map(emps.map((e) => [e.email, Number(e.id)]));

  let rows = 0;
  const skipped: string[] = [];
  for (const am of roster) {
    const id = empId.get(am.email);
    const all = months.map((mk) => [mk, am.goal(mk)] as const);
    const goals = all.filter(([, g]) => g > 0);
    if (id) {
      // months the dashboard does not count for this person → no Core P row either
      const off = all.filter(([, g]) => g <= 0).map(([mk]) => mk);
      if (off.length) {
        await sql`DELETE FROM kpi_actuals WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
        await sql`DELETE FROM kpi_targets WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
      }
    }
    if (!goals.length) continue;
    if (!id) { skipped.push(am.email); continue; }
    for (const [mk, goal] of goals) {
      const value = Math.round(actual.get(am.email)?.get(mk) ?? 0);
      await sql`
        INSERT INTO kpi_actuals (employee_id, topic, month_key, value) VALUES (${id}, ${AM_TOPIC}, ${mk}, ${value})
        ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
          updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
      await sql`
        INSERT INTO kpi_targets (employee_id, topic, month_key, value) VALUES (${id}, ${AM_TOPIC}, ${mk}, ${goal})
        ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
          updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
      rows++;
    }
  }
  return { rows, months, ams: roster.length, skipped };
}
