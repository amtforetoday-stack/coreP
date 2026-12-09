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
export const AM_RETENTION_TOPIC = "portfolio_retention";
/**
 * AM rules change at Q4 2026 (doc "AM Core Team Performance — วิธีคำนวณ", 3 Dec 2026):
 * Senior = team level (Service Fee = own + members' actual vs own reduced goal + members' goals;
 * Retention = whole team's portfolio). Q3 Retention comes from the Sheet; the engine only fills gaps.
 */
export const AM_Q4_FROM = "2026-10";
export const AM_RETENTION_FROM = "2026-01";
export const AM_CHURN_GOAL = 10;
/** Media Spending = Media lines (pass-through, before VAT) on the AM's PEAK invoices; goal = Q1 Sheet 700k/month. */
export const AM_MEDIA_TOPIC = "media_spending";
export const AM_MEDIA_GOAL = 700_000;
export const AM_RETENTION_GOAL = 90;
export const PPM_TOPIC = "churn_rate";

/**
 * Jan–Mar 2026 come from the Core Performance 2026 Sheet (imported 2026-12-04). Syncs only fill
 * months before AM_SYNC_FROM that the Sheet left empty — they never overwrite those (user 2026-12-04:
 * "อัปเดททุกช่องว่างให้มีข้อมูล"). From AM_SYNC_FROM on, the source systems own the numbers.
 */
export const AM_SYNC_FROM = "2026-04";

export function monthsOf(year: number, lastMonth: number): string[] {
  return Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

type Sql = ReturnType<typeof getSql>;

export async function upsertKpi(sql: Sql, table: "kpi_actuals" | "kpi_targets", id: number, topic: string, mk: string, value: number, opts: { fillOnly?: boolean; overwrite?: boolean } = {}) {
  const fillOnly = opts.fillOnly || (mk < AM_SYNC_FROM && !opts.overwrite);
  if (fillOnly) {
    if (table === "kpi_actuals") await sql`INSERT INTO kpi_actuals (employee_id, topic, month_key, value) VALUES (${id}, ${topic}, ${mk}, ${value}) ON CONFLICT (employee_id, topic, month_key) DO NOTHING`;
    else await sql`INSERT INTO kpi_targets (employee_id, topic, month_key, value) VALUES (${id}, ${topic}, ${mk}, ${value}) ON CONFLICT (employee_id, topic, month_key) DO NOTHING`;
    return;
  }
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

  // From Q4 a Senior's row is the whole team: members' actual and goals added up (incl. the Senior's own)
  const teamOf = new Map<string, string[]>(); // `${lead}|${mk}` → members
  for (const t of engine.amTeams) if (t.lead && t.mk >= AM_Q4_FROM) teamOf.set(`${t.lead}|${t.mk}`, t.members);
  const byEmail = new Map(roster.map((r) => [r.email, r] as const));
  const goalOf = (email: string, mk: string) => {
    const team = teamOf.get(`${email}|${mk}`);
    if (!team) return byEmail.get(email)?.goal(mk) ?? 0;
    return team.reduce((s, m) => s + Math.max(0, byEmail.get(m)?.goal(mk) ?? 0), 0);
  };
  const actualOf = (email: string, mk: string) => {
    const team = teamOf.get(`${email}|${mk}`);
    return (team ?? [email]).reduce((s, m) => s + (actual.get(m)?.get(mk) ?? 0), 0);
  };

  let rows = 0;
  const skipped: string[] = [];
  for (const am of roster) {
    const id = ids.get(am.email);
    const all = months.map((mk) => [mk, am.goal(mk) > 0 ? goalOf(am.email, mk) : 0] as const);
    if (id) {
      // months the dashboard does not count for this person → no Core P row either
      const off = all.filter(([mk, g]) => g <= 0 && mk >= AM_SYNC_FROM).map(([mk]) => mk); // never drop Sheet months
      if (off.length) {
        await sql`DELETE FROM kpi_actuals WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
        await sql`DELETE FROM kpi_targets WHERE employee_id = ${id} AND topic = ${AM_TOPIC} AND month_key IN ${sql(off)}`;
      }
    }
    const goals = all.filter(([, g]) => g > 0);
    if (!goals.length) continue;
    if (!id) { skipped.push(am.email); continue; }
    for (const [mk, goal] of goals) {
      await upsertKpi(sql, "kpi_actuals", id, AM_TOPIC, mk, Math.round(actualOf(am.email, mk)));
      // Core P goal = the KPI Sheet's MONTHLY goal (owner 2026-12-09: "Monthly Goal" header) — Q1 Media Fee
      // 960k, Q2 Media 850k + Social 320k = 1.17M — not the dashboard's 390k (which read it as a quarter).
      await upsertKpi(sql, "kpi_targets", id, AM_TOPIC, mk, mk < AM_FEES_FROM ? amServiceGoal(mk) : goal);
      rows++;
    }
  }
  // Team goal on /targets = everyone's own goal added once (a Senior's row from Q4 is the whole team,
  // so person rows can't simply be summed).
  for (const mk of months) {
    const total = roster.reduce((s, r) => s + Math.max(0, r.goal(mk)), 0);
    if (total > 0) await sql`
      INSERT INTO team_kpi_targets (team_id, topic, month_key, value) VALUES ('account', ${AM_TOPIC}, ${mk}, ${total})
      ON CONFLICT (team_id, topic, month_key) DO UPDATE SET value = EXCLUDED.value,
        updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;
  }
  return { rows, months, ams: roster.length, skipped, added };
}

/**
 * AM Portfolio Retention (Active ÷ Active+Inactive of the portfolio) for closed months from Q3 2026.
 * Q3: the Sheet's numbers stand, the engine only fills people the Sheet left out.
 * Q4+: engine, and a Senior gets the whole team's retention.
 */
async function syncAmRetention(engine: AmEngineResult, months: string[]): Promise<{ rows: number }> {
  const sql = getSql();
  const want = new Set(months.filter((mk) => mk >= AM_RETENTION_FROM));
  const teamRate = new Map<string, { active: number; inactive: number }>();
  for (const t of engine.amTeams) if (t.lead && !t.provisional && t.mk >= AM_Q4_FROM) teamRate.set(`${t.lead}|${t.mk}`, t);
  const recs = engine.amRetention.filter((r) => !r.provisional && want.has(r.mk))
    .map((r) => ({ ...r, ...(teamRate.get(`${r.email}|${r.mk}`) ?? {}) }))
    .filter((r) => r.active + r.inactive > 0);
  const { ids } = await employeeIds(sql, recs.map((r) => r.email), "account");
  // a month the dashboard does not count for this AM (left / not started) → no Retention row either
  const goal = new Map(engine.roster.map((r) => [r.email, r.goal] as const));
  let rows = 0;
  for (const r of recs) {
    const id = ids.get(r.email);
    if (!id) continue;
    if (r.mk >= AM_Q4_FROM && !((goal.get(r.email)?.(r.mk) ?? 0) > 0)) {
      await sql`DELETE FROM kpi_actuals WHERE employee_id = ${id} AND topic = ${AM_RETENTION_TOPIC} AND month_key = ${r.mk}`;
      await sql`DELETE FROM kpi_targets WHERE employee_id = ${id} AND topic = ${AM_RETENTION_TOPIC} AND month_key = ${r.mk}`;
      continue;
    }
    const fillOnly = r.mk < AM_Q4_FROM;
    const rate = Math.round((r.active / (r.active + r.inactive)) * 10000) / 100;
    await upsertKpi(sql, "kpi_actuals", id, AM_RETENTION_TOPIC, r.mk, rate, { fillOnly });
    await upsertKpi(sql, "kpi_targets", id, AM_RETENTION_TOPIC, r.mk, AM_RETENTION_GOAL, { fillOnly });
    // Churn = the other side of the same portfolio (Sheet churn stands before Q4)
    await upsertKpi(sql, "kpi_actuals", id, PPM_TOPIC, r.mk, Math.round((100 - rate) * 100) / 100, { fillOnly });
    await upsertKpi(sql, "kpi_targets", id, PPM_TOPIC, r.mk, AM_CHURN_GOAL, { fillOnly: true });
    rows++;
  }
  return { rows };
}

/** AM Media Spending per counted month — PEAK for every month, Jan–Mar included (owner 2026-12-04: "ใช้ข้อมูลจาก PEAK แทน Sheet"; the Sheet had copy-paste values). */
export async function syncAmMedia(engine: AmEngineResult, months: string[]): Promise<{ rows: number }> {
  const sql = getSql();
  const counted = engine.roster.filter((r) => months.some((mk) => r.goal(mk) > 0));
  const { ids } = await employeeIds(sql, counted.map((r) => r.email), "account");
  let rows = 0;
  for (const am of counted) {
    const id = ids.get(am.email);
    if (!id) continue;
    for (const mk of months) {
      if (!(am.goal(mk) > 0)) continue;
      await upsertKpi(sql, "kpi_actuals", id, AM_MEDIA_TOPIC, mk, Math.round(engine.media.get(am.email)?.get(mk) ?? 0), { overwrite: true });
      await upsertKpi(sql, "kpi_targets", id, AM_MEDIA_TOPIC, mk, AM_MEDIA_GOAL, { fillOnly: true });
      rows++;
    }
  }
  return { rows };
}

/** Q3–Q4 AM KPIs split the service fee: Social Fee = Content, Media Fee = every other service type.
 *  Goals are per MONTH (owner 2026-12-09: Media 850k, Social 320k → 350k from Q4); the quarter goal is their sum. */
export const AM_FEES_FROM = "2026-07";
/** Q1–Q2 Service Fee goal per month from the KPI Sheet (AMQ1Q2 tab, "Monthly Goal"). */
export const amServiceGoal = (mk: string) => (mk < "2026-04" ? 960_000 : 1_170_000);
export const AM_SOCIAL_TYPES = new Set(["Content"]);
const AM_FEE_GOALS = { am_media_fee: 850_000, am_social_fee: 320_000 } as const;
/** Q4 slide (Core Team Performance Update): Social Fee goal raised to 350k / month. */
const AM_FEE_GOALS_Q4 = { am_media_fee: 850_000, am_social_fee: 350_000 } as const;
const feeGoal = (topic: keyof typeof AM_FEE_GOALS, mk: string) => (mk >= AM_Q4_FROM ? AM_FEE_GOALS_Q4 : AM_FEE_GOALS)[topic];
const quarterEnd = (mk: string) => { const [y, m] = mk.split("-").map(Number); return `${y}-${String(Math.ceil(m / 3) * 3).padStart(2, "0")}`; };
const nextMonth = (mk: string) => { const [y, m] = mk.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };

/** AM Media Fee + Social Fee per counted month from Q3 (Sheet stands for Q3; Senior = whole team from Q4). */
export async function syncAmFees(engine: AmEngineResult, months: string[]): Promise<{ rows: number }> {
  const sql = getSql();
  const want = months.filter((mk) => mk >= AM_FEES_FROM);
  const counted = engine.roster.filter((r) => want.some((mk) => r.goal(mk) > 0));
  const { ids } = await employeeIds(sql, counted.map((r) => r.email), "account");
  const teamOf = new Map<string, string[]>();
  for (const t of engine.amTeams) if (t.lead && t.mk >= AM_Q4_FROM) teamOf.set(`${t.lead}|${t.mk}`, t.members);
  const fee = (email: string, mk: string, social: boolean) =>
    (teamOf.get(`${email}|${mk}`) ?? [email]).reduce((s, m) => {
      for (const [st, amt] of engine.serviceByPerson.get(m)?.get(mk) ?? new Map<string, number>()) if (AM_SOCIAL_TYPES.has(st) === social) s += amt;
      return s;
    }, 0);
  let rows = 0;
  for (const am of counted) {
    const id = ids.get(am.email);
    if (!id) continue;
    for (const mk of want) {
      if (!(am.goal(mk) > 0)) continue;
      const fillOnly = mk < AM_Q4_FROM;
      const team = teamOf.get(`${am.email}|${mk}`);
      for (const topic of ["am_media_fee", "am_social_fee"] as const) {
        await upsertKpi(sql, "kpi_actuals", id, topic, mk, Math.round(fee(am.email, mk, topic === "am_social_fee")), { fillOnly });
        if (!team) { await upsertKpi(sql, "kpi_targets", id, topic, mk, feeGoal(topic, mk), { fillOnly: true }); continue; }
        // Senior from Q4: the whole team's fee vs every member's own goal added up. A member's goal is
        // their own row (Sheet); the Senior's own row now holds the team total, so their share = the standard goal.
        let goal = 0;
        for (const m of team) {
          const mid = m === am.email ? undefined : ids.get(m);
          const [own] = mid ? await sql<{ value: number }[]>`SELECT value FROM kpi_targets WHERE employee_id = ${mid} AND topic = ${topic} AND month_key = ${mk}` : [];
          goal += Number(own?.value ?? feeGoal(topic, mk));
        }
        await upsertKpi(sql, "kpi_targets", id, topic, mk, goal);
      }
      rows++;
    }
  }
  // A Senior's goal for the rest of the open quarter = the same team's goals added up (the latest team).
  // Without this the not-yet-closed months keep the standard per-person goal, and the quarter goal
  // (taken from the last month) drops to 850k / 350k as soon as that month closes.
  const last = want[want.length - 1];
  if (last && last >= AM_Q4_FROM) {
    for (let mk = nextMonth(last); mk <= quarterEnd(last); mk = nextMonth(mk)) {
      for (const am of counted) {
        const id = ids.get(am.email);
        const team = teamOf.get(`${am.email}|${last}`);
        if (!id || !team) continue;
        for (const topic of ["am_media_fee", "am_social_fee"] as const) {
          let goal = 0;
          for (const m of team) {
            const mid = m === am.email ? undefined : ids.get(m);
            const [own] = mid ? await sql<{ value: number }[]>`SELECT value FROM kpi_targets WHERE employee_id = ${mid} AND topic = ${topic} AND month_key = ${mk}` : [];
            goal += Number(own?.value ?? feeGoal(topic, mk));
          }
          await upsertKpi(sql, "kpi_targets", id, topic, mk, goal);
        }
      }
    }
  }
  return { rows };
}

/**
 * Analytics Q3–Q4: client retention of the two PPM teams (dashboard PPM page, closed months):
 * ทีม Praew = eCom (ECPPM tab) · ทีม Earth = LG (LGPPM tab). Team figure, written to every Analytics member.
 */
const PPM_TEAM_TOPIC: Record<string, "client_retention_ecom" | "client_retention_lg"> = { "ทีม Praew": "client_retention_ecom", "ทีม Earth": "client_retention_lg" };
export async function syncAnalyticsRetention(engine: AmEngineResult, months: string[]): Promise<{ rows: number }> {
  const sql = getSql();
  const sums = new Map<string, { a: number; i: number }>();
  for (const p of engine.ppm) {
    const topic = PPM_TEAM_TOPIC[p.team];
    if (!topic || p.mk < AM_FEES_FROM || !months.includes(p.mk)) continue;
    const k = `${topic}|${p.mk}`;
    const v = sums.get(k) ?? { a: 0, i: 0 };
    v.a += p.active; v.i += p.inactive;
    sums.set(k, v);
  }
  const members = await sql<{ id: number }[]>`SELECT id::int FROM employees WHERE team_id = 'analytics' AND active = 1`;
  let rows = 0;
  for (const [k, v] of sums) {
    if (v.a + v.i <= 0) continue;
    const [topic, mk] = k.split("|");
    const rate = Math.round((v.a / (v.a + v.i)) * 10000) / 100;
    for (const m of members) {
      await upsertKpi(sql, "kpi_actuals", m.id, topic, mk, rate, { fillOnly: mk < AM_Q4_FROM });
      await upsertKpi(sql, "kpi_targets", m.id, topic, mk, AM_RETENTION_GOAL, { fillOnly: true });
      rows++;
    }
  }
  return { rows };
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
  am: AmSyncResult; retention: { rows: number }; media: { rows: number }; fees: { rows: number }; analytics: { rows: number }; ppm: PpmSyncResult; services: Record<ServiceTeamKey, TeamRevenueResult>;
}> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth);

  const engine = await runAmEngine(opts.provider ?? dashboardTab);
  const am = await syncAm(engine, months);
  // PPM months must also be closed on the dashboard (billing summarised), not just past
  const ppmMonths = months.filter((mk) => !!engine.lastClosedMonth && mk <= engine.lastClosedMonth);
  const ppm = await syncPpm(engine, ppmMonths);
  const retention = await syncAmRetention(engine, ppmMonths);
  const media = await syncAmMedia(engine, months);
  const fees = await syncAmFees(engine, months);
  const analytics = await syncAnalyticsRetention(engine, ppmMonths);
  // SEO / Influencer revenue use the same engine run; a PARC read failure must not undo AM/PPM
  const services = await syncServiceRevenue(engine, months, opts.parc);
  return { am, retention, media, fees, analytics, ppm, services };
}
