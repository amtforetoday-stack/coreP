import { getSql } from "./pg";
import { amRevenue } from "./hr";
import { bangkokToday } from "./attendance-score";

/**
 * AM Core Performance — same rules as "AM Core Perf" on the ForeToday dashboard
 * (ForeToday/foretoday-dashboard, js/am-core-perf.js):
 *   actual = service-fee revenue per AM per month (PEAK, excl. Media / Outsource / Promotion)
 *   goal   = 1,170,000/quarter through 2026-09, 1,200,000/quarter from 2026-10,
 *            only inside each person's goal window; from 2026-10 a lead's own goal
 *            drops 10% per goal-carrying team member.
 * Stored in Core P as topic "management_fee" (kpi_actuals / kpi_targets).
 */

export const AM_TOPIC = "management_fee";

/** Jan–Mar 2026 were entered by hand from the old sheet (different definition) — never overwritten. */
export const AM_SYNC_FROM = "2026-04";

type RosterEntry = { email: string; nick: string; team: string; lead?: boolean; from?: string; to?: string };

/** Mirrors AM_ROSTER + FT_DEPARTURES (former AMs with noGoal are left out). */
export const AM_ROSTER: RosterEntry[] = [
  { nick: "Tang", email: "kasidet.p@foretoday.asia", team: "Tang", lead: true },
  { nick: "Raemi", email: "chayaporn.p@foretoday.asia", team: "Tang", to: "2026-08" },
  { nick: "New", email: "tianrat.l@foretoday.asia", team: "Tang", from: "2026-08" },
  { nick: "Boat", email: "natthapong.s@foretoday.asia", team: "Tang", from: "2026-10" },
  { nick: "Pangpond", email: "chayut.c@foretoday.asia", team: "Pangpond", lead: true },
  { nick: "Peet", email: "vasin.s@foretoday.asia", team: "Pangpond" },
  { nick: "Peak", email: "natchanon.s@foretoday.asia", team: "Pangpond" },
  { nick: "Mine", email: "chayaphat.c@foretoday.asia", team: "Mine", lead: true },
  { nick: "Dream", email: "kanyanat.a@foretoday.asia", team: "Mine" },
  { nick: "Zelo", email: "jakkarin.j@foretoday.asia", team: "Mine", to: "2026-09" },
  { nick: "Momay", email: "wisa.w@foretoday.asia", team: "Mine", from: "2026-10" },
];

const inWindow = (e: RosterEntry, mk: string) => (!e.from || mk >= e.from) && (!e.to || mk <= e.to);

/** Monthly goal for one AM, 0 when outside their goal window. */
export function amMonthlyGoal(e: RosterEntry, mk: string): number {
  if (!inWindow(e, mk)) return 0;
  const base = mk >= "2026-10" ? 1_200_000 / 3 : 1_170_000 / 3;
  if (!e.lead || mk < "2026-10") return Math.ceil(base);
  const members = AM_ROSTER.filter((m) => m !== e && m.team === e.team && !m.lead && inWindow(m, mk)).length;
  return Math.ceil(base * Math.max(0, 10 - members) / 10);
}

function monthsOf(year: number, lastMonth: number): string[] {
  return Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

/**
 * Pull closed months (up to last month) from PEAK and write actual + goal for every
 * roster AM that exists in Core P. Returns how many month rows were written.
 */
export async function syncAmCorePerformance(year?: number): Promise<{ rows: number; months: string[] }> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  if (lastMonth < 1) return { rows: 0, months: [] };
  const months = monthsOf(y, lastMonth);

  const sql = getSql();
  const emps = await sql<{ id: number; email: string }[]>`
    SELECT id, lower(email) AS email FROM employees
    WHERE lower(email) IN ${sql(AM_ROSTER.map((e) => e.email))}
  `;
  const empId = new Map(emps.map((e) => [e.email, Number(e.id)]));

  const rev = await amRevenue(months[0], months[months.length - 1]);
  const fee = new Map(rev.map((r) => [`${r.am_email}|${r.month_key}`, r.service_fee ?? 0]));

  let rows = 0;
  for (const e of AM_ROSTER) {
    const id = empId.get(e.email);
    if (!id) continue;
    for (const mk of months) {
      if (!inWindow(e, mk) || mk < AM_SYNC_FROM) continue;
      const actual = Math.round(fee.get(`${e.email}|${mk}`) ?? 0);
      const goal = amMonthlyGoal(e, mk);
      await sql`
        INSERT INTO kpi_actuals (employee_id, topic, month_key, value) VALUES (${id}, ${AM_TOPIC}, ${mk}, ${actual})
        ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
          updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
      await sql`
        INSERT INTO kpi_targets (employee_id, topic, month_key, value) VALUES (${id}, ${AM_TOPIC}, ${mk}, ${goal})
        ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
          updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
      rows++;
    }
  }
  return { rows, months };
}
