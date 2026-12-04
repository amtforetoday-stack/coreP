import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { bangkokToday } from "./attendance-score";
import { AM_SYNC_FROM, employeeIds, monthsOf, upsertKpi } from "./am";

/**
 * Creative team "Revenue (Content)" from PEAK (corep.content_revenue_monthly): Content-type invoice lines,
 * pre-VAT, by issue month, minus Content credit notes. A team figure, given to every member of the HR
 * departments below (interns excluded, counted from the month after their HR start, leavers skipped).
 * QCS and KPI Hit stay hand-entered (no system holds them yet — owner 2026-12-03).
 * Jan–Mar 2026 (entered by hand from the old sheet) are not overwritten.
 */
const CREATIVE_DEPARTMENTS = ["creative marketer", "graphic designer"];

export type ContentSyncResult = { rows: number; people: number; added: string[]; months: { mk: string; revenue: number }[] };

export async function syncContentRevenue(opts: { year?: number } = {}): Promise<ContentSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth).filter((mk) => mk >= AM_SYNC_FROM);
  if (!months.length) return { rows: 0, people: 0, added: [], months: [] };

  const h = hrSql();
  const [rev, hr] = await Promise.all([
    h<{ month_key: string; revenue: string }[]>`SELECT month_key, revenue::text FROM corep.content_revenue_monthly WHERE month_key IN ${h(months)}`,
    h<{ email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null; org_level: string | null }[]>`
      SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`,
  ]);
  const byMonth = new Map(rev.map((r) => [r.month_key, Math.round(Number(r.revenue))]));
  const figures = months.map((mk) => ({ mk, revenue: byMonth.get(mk) ?? 0 }));

  const members = hr.filter((m) =>
    CREATIVE_DEPARTMENTS.includes((m.department ?? "").trim().toLowerCase()) && !isIntern(m) &&
    (!m.employment_status || ["probation", "permanent"].includes(m.employment_status)));
  const sql = getSql();
  // new people land in the Core P team matching their HR department
  const isMarketer = (m: { department: string | null }) => (m.department ?? "").trim().toLowerCase() === "creative marketer";
  const a = await employeeIds(sql, members.filter(isMarketer).map((m) => m.email), "creative_marketer");
  const b = await employeeIds(sql, members.filter((m) => !isMarketer(m)).map((m) => m.email), "creative");
  const ids = new Map([...a.ids, ...b.ids]);
  const added = [...a.added, ...b.added];

  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    for (const f of figures) {
      if (m.hire_date && f.mk <= m.hire_date.slice(0, 7)) continue;
      await upsertKpi(sql, "kpi_actuals", id, "revenue_content_1_5m", f.mk, f.revenue);
      rows++;
    }
  }
  return { rows, people: members.length, added, months: figures };
}
