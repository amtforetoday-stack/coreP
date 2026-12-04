import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { bangkokToday } from "./attendance-score";
import { employeeIds, monthsOf, upsertKpi } from "./am";

/**
 * SC + Marketing numbers from Weenio (weenio.foretoday.asia), via read-only views
 * corep.weenio_sp_monthly / corep.weenio_marketing_monthly (same SQL as Weenio's own pages).
 *
 *   SC (team sales) — Weenio "SP Performance" per person per month:
 *     total_quotation     = Budget in QO       (deals kicked off in the month)
 *     non_media_quotation = Non-media value    (same deals)
 *     kickoff_new_project = Kickoff            (leads that reached Kick Off in the month and still are)
 *   Marketing (team marketing) — Weenio "Marketing Channels" team totals, given to each member:
 *     marketing_leads     = leads created in the month          target = Sheet Monthly Goal (else KPI - Lead)
 *     marketing_get_brief = of those, how many reached Get Brief target = Sheet Monthly Goal (else KPI - Get Brief)
 *
 * Who counts: a person counts from the month AFTER their HR start month; leavers only for months
 * with activity. Jan–Mar 2026 (entered by hand) are never overwritten.
 */

type SpRow = {
  email: string; month_key: string; active: boolean;
  kickoff: number; budget_in_qo: string | null; non_media_value: string | null;
  lead_this_period: number; get_brief: number;
};
type MkRow = { month_key: string; leads: number; get_brief: number; lead_goal: string | null; get_brief_goal: string | null };
export type HrRow = { email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null; org_level: string | null };

export const MARKETING_DEPARTMENTS = ["marketing executive"];

export function counts(hr: HrRow | undefined, mk: string, hasActivity: boolean): boolean {
  if (hr && isIntern(hr)) return false; // interns are not part of Core Performance
  if (!hr?.hire_date) return hasActivity;
  if (mk < hr.hire_date.slice(0, 7)) return false;
  // join month: KPI counts from the next month, but work done in the join month is kept and
  // rolled into that next month by Core Performance (owner 2026-12-04)
  if (mk === hr.hire_date.slice(0, 7)) return hasActivity;
  const left = hr.employment_status && !["probation", "permanent"].includes(hr.employment_status);
  return left ? hasActivity : true;
}

export type WeenioSyncResult = { sc: { rows: number; people: number; added: string[] }; marketing: { rows: number; people: number; added: string[] }; months: string[] };

export async function syncWeenioKpis(opts: { year?: number } = {}): Promise<WeenioSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth);
  const empty = { rows: 0, people: 0, added: [] as string[] };
  if (!months.length) return { sc: empty, marketing: empty, months };

  const hs = hrSql();
  const [sp, mkt, hrAll] = await Promise.all([
    hs<SpRow[]>`SELECT email, month_key, active, kickoff, budget_in_qo::text, non_media_value::text, lead_this_period, get_brief
                FROM corep.weenio_sp_monthly WHERE month_key IN ${hs(months)}`,
    hs<MkRow[]>`SELECT month_key, leads, get_brief, lead_goal::text, get_brief_goal::text
                FROM corep.weenio_marketing_monthly WHERE month_key IN ${hs(months)}`,
    hs<HrRow[]>`SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`,
  ]);
  const hr = new Map(hrAll.map((h) => [h.email, h]));
  const sql = getSql();

  // ── SC ──
  const scRows = sp.filter((r) => {
    const activity = r.kickoff > 0 || Number(r.budget_in_qo ?? 0) > 0 || Number(r.non_media_value ?? 0) > 0 || r.lead_this_period > 0 || r.get_brief > 0;
    return counts(hr.get(r.email), r.month_key, activity);
  });
  const sc = await employeeIds(sql, scRows.map((r) => r.email), "sales");
  let scN = 0;
  for (const r of scRows) {
    const id = sc.ids.get(r.email);
    if (!id) continue;
    await upsertKpi(sql, "kpi_actuals", id, "total_quotation", r.month_key, Math.round(Number(r.budget_in_qo ?? 0)));
    await upsertKpi(sql, "kpi_actuals", id, "non_media_quotation", r.month_key, Math.round(Number(r.non_media_value ?? 0)));
    await upsertKpi(sql, "kpi_actuals", id, "kickoff_new_project", r.month_key, r.kickoff);
    scN++;
  }

  // ── Marketing (team totals → each member) ──
  const members = hrAll.filter((h) => MARKETING_DEPARTMENTS.includes((h.department ?? "").trim().toLowerCase()));
  const mk = await employeeIds(sql, members.map((m) => m.email), "marketing");
  let mkN = 0;
  for (const m of members) {
    const id = mk.ids.get(m.email);
    if (!id) continue;
    for (const r of mkt) {
      if (!counts(m, r.month_key, false)) continue;
      await upsertKpi(sql, "kpi_actuals", id, "marketing_leads", r.month_key, r.leads);
      await upsertKpi(sql, "kpi_actuals", id, "marketing_get_brief", r.month_key, r.get_brief);
      // Goals: the Core Performance Sheet (Monthly Goal) wins; Weenio's KPI goal only fills months without one
      if (r.lead_goal) await upsertKpi(sql, "kpi_targets", id, "marketing_leads", r.month_key, Number(r.lead_goal), { fillOnly: true });
      if (r.get_brief_goal) await upsertKpi(sql, "kpi_targets", id, "marketing_get_brief", r.month_key, Number(r.get_brief_goal), { fillOnly: true });
      mkN++;
    }
  }

  return {
    sc: { rows: scN, people: new Set(scRows.map((r) => r.email)).size, added: sc.added },
    marketing: { rows: mkN, people: members.length, added: mk.added },
    months,
  };
}
