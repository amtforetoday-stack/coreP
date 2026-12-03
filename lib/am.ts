import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { dashboardTab } from "./dashboard-tabs";
import { bangkokToday } from "./attendance-score";
import { defaultTopicsForTeam } from "./kpi";
import { runAmEngine, type AmEngineResult, type TabProvider } from "./am-engine";
import { syncServiceRevenue, type ParcRow, type ServiceTeamKey, type TeamRevenueResult } from "./service-revenue";

/**
 * Core P numbers that come from Vichaya's "AM Core Perf" dashboard
 * (foretoday-dashboard.vichaya.workers.dev/am-core-perf), computed by its own code (lib/am-engine)
 * on the same data (PEAK in Supabase + the dashboard's Google Sheet tabs):
 *
 *   AM  (team account) · management_fee = service-fee revenue / month, goal = dashboard computeGoal
 *   PPM (team ad)      · churn_rate     = Inactive ÷ (Active + Inactive) × 100 of the person's projects
 *                                         in a CLOSED month (= 100 − the dashboard's "Active Rate")
 */

export const AM_TOPIC = "management_fee";
export const PPM_TOPIC = "churn_rate";

/** Jan–Mar 2026 were entered by hand from the old sheet (different definition) — never overwritten. */
export const AM_SYNC_FROM = "2026-04";

export function monthsOf(year: number, lastMonth: number): string[] {
  return Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

type Sql = ReturnType<typeof getSql>;

export async function upsertKpi(sql: Sql, table: "kpi_actuals" | "kpi_targets", id: number, topic: string, mk: string, value: number) {
  if (table === "kpi_actuals") {
    await sql`
      INSERT INTO kpi_actuals (employee_id, topic, month_key, value) VALUES (${id}, ${topic}, ${mk}, ${value})
      ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
        updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
  } else {
    await sql`
      INSERT INTO kpi_targets (employee_id, topic, month_key, value) VALUES (${id}, ${topic}, ${mk}, ${value})
      ON CONFLICT (employee_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
        updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
  }
}

/**
 * Core P employee ids for these emails. Anyone missing is added from HR (People) into `team`,
 * so dashboard numbers show up without anyone typing names in; leavers are added inactive.
 * Emails HR does not know, and interns (HR level), are left out.
 */
export async function employeeIds(sql: Sql, emails: string[], team: string): Promise<{ ids: Map<string, number>; added: string[] }> {
  const all = await sql<{ id: number; email: string }[]>`SELECT id, lower(email) AS email FROM employees`;
  const ids = new Map(all.map((e) => [e.email, Number(e.id)]));
  const missing = [...new Set(emails)].filter((e) => !ids.has(e));
  const added: string[] = [];
  if (!missing.length) return { ids, added };
  const hr = await hrSql()<{ email: string; full_name: string; nickname: string | null; employment_status: string | null; job_title: string | null; org_level: string | null; mgr: string | null }[]>`
    SELECT lower(e.email) AS email, e.full_name, e.nickname, e.employment_status, e.job_title, e.org_level, lower(m.email) AS mgr
    FROM corep.employees e LEFT JOIN corep.employees m ON m.id = e.manager_id
    WHERE lower(e.email) IN ${hrSql()(missing)}`;
  for (const h of hr) {
    if (isIntern(h)) continue; // interns are not part of Core Performance
    const active = !h.employment_status || ["probation", "permanent"].includes(h.employment_status) ? 1 : 0;
    const name = h.nickname ? `${h.full_name} (${h.nickname})` : h.full_name;
    const [row] = await sql<{ id: number }[]>`
      INSERT INTO employees (name, email, team_id, supervisor_id, role, topics_json, active)
      VALUES (${name}, ${h.email}, ${team}, ${(h.mgr && ids.get(h.mgr)) ?? null}, 'staff',
              ${JSON.stringify(defaultTopicsForTeam(team))}, ${active})
      ON CONFLICT DO NOTHING RETURNING id`;
    if (row) { ids.set(h.email, Number(row.id)); added.push(h.email); }
  }
  return { ids, added };
}

export type AmSyncResult = { rows: number; months: string[]; ams: number; skipped: string[]; added: string[] };
export type PpmSyncResult = { rows: number; months: string[]; ppms: number; skipped: string[]; added: string[] };

/** AM: actual + goal for closed months for every AM on the dashboard roster. */
async function syncAm(engine: AmEngineResult, months: string[]): Promise<AmSyncResult> {
  const sql = getSql();
  const { actual, roster } = engine;
  const counted = roster.filter((r) => months.some((mk) => r.goal(mk) > 0));
  const { ids, added } = await employeeIds(sql, counted.map((r) => r.email), "account");

  let rows = 0;
  const skipped: string[] = [];
  for (const am of roster) {
    const id = ids.get(am.email);
    const all = months.map((mk) => [mk, am.goal(mk)] as const);
    if (id) {
      // months the dashboard does not count for this person → no Core P row either
      const off = all.filter(([, g]) => g <= 0).map(([mk]) => mk);
      if (off.length) {
        await sql`DELETE FROM kpi_actuals WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
        await sql`DELETE FROM kpi_targets WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
      }
    }
    const goals = all.filter(([, g]) => g > 0);
    if (!goals.length) continue;
    if (!id) { skipped.push(am.email); continue; }
    for (const [mk, goal] of goals) {
      await upsertKpi(sql, "kpi_actuals", id, AM_TOPIC, mk, Math.round(actual.get(am.email)?.get(mk) ?? 0));
      await upsertKpi(sql, "kpi_targets", id, AM_TOPIC, mk, goal);
      rows++;
    }
  }
  return { rows, months, ams: roster.length, skipped, added };
}

/** PPM: churn % for every closed month a PPM held projects in. Targets stay with /kpi-quarter. */
async function syncPpm(engine: AmEngineResult, months: string[]): Promise<PpmSyncResult> {
  const sql = getSql();
  const recs = engine.ppm.filter((p) => months.includes(p.mk) && p.active + p.inactive > 0);
  const { ids, added } = await employeeIds(sql, recs.flatMap((p) => (p.email ? [p.email] : [])), "ad");
  let rows = 0;
  const skipped = new Set<string>();
  for (const p of recs) {
    const id = p.email ? ids.get(p.email) : undefined;
    if (!id) { skipped.add(p.email ?? `${p.nick} (ไม่มีอีเมลใน HR)`); continue; }
    const churn = Math.round((p.inactive / (p.active + p.inactive)) * 10000) / 100;
    await upsertKpi(sql, "kpi_actuals", id, PPM_TOPIC, p.mk, churn);
    rows++;
  }
  return { rows, months: [...new Set(recs.map((p) => p.mk))].sort(), ppms: new Set(recs.map((p) => p.nick)).size, skipped: [...skipped], added };
}

/** Run the dashboard engine once and write AM + PPM numbers for closed months of `year`. */
export async function syncDashboardKpis(opts: { year?: number; provider?: TabProvider; parc?: ParcRow[] } = {}): Promise<{
  am: AmSyncResult; ppm: PpmSyncResult; services: Record<ServiceTeamKey, TeamRevenueResult>;
}> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth).filter((mk) => mk >= AM_SYNC_FROM);

  const engine = await runAmEngine(opts.provider ?? dashboardTab);
  const am = await syncAm(engine, months);
  // PPM months must also be closed on the dashboard (billing summarised), not just past
  const ppmMonths = months.filter((mk) => !!engine.lastClosedMonth && mk <= engine.lastClosedMonth);
  const ppm = await syncPpm(engine, ppmMonths);
  // SEO / Influencer revenue use the same engine run; a PARC read failure must not undo AM/PPM
  const services = await syncServiceRevenue(engine, months, opts.parc);
  return { am, ppm, services };
}
