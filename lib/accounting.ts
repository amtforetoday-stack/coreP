import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { bangkokToday } from "./attendance-score";
import { employeeIds, monthsOf, upsertKpi } from "./am";

/**
 * Accounting team KPIs from PEAK (corep.accounting_monthly; definitions chosen by the owner 2026-12-03):
 *   overdue_debt_ratio = all overdue receivables at month end (PEAK's remaining amount, as of that date)
 *                        ÷ revenue year-to-date × 100
 *   tax_penalty_cap    = PEAK account 540204 "เบี้ยปรับเงินเพิ่ม", by expense issue month
 * Team figures, given to every member of the HR departments below (interns excluded, counted from the month
 * after their HR start, leavers skipped). "กระทบยอดรายรับ-รายจ่าย" stays hand-entered (no system holds it).
 * Jan–Mar 2026 tax penalty entered by hand from the old sheet is not overwritten; the overdue ratio uses PEAK for
 * every month (owner 2026-12-04: "ใช้ข้อมูลจาก PEAK แทน Sheet" — the sheet had 0% for Jan–Mar).
 */
const ACCOUNTING_DEPARTMENTS = ["accounting and financial", "accounting"];

export type AccountingSyncResult = {
  rows: number; people: number; added: string[];
  months: { mk: string; overdue: number; revenueYtd: number; ratio: number | null; penalty: number }[];
};

export async function syncAccountingKpis(opts: { year?: number } = {}): Promise<AccountingSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth);
  if (!months.length) return { rows: 0, people: 0, added: [], months: [] };

  const h = hrSql();
  const [acc, hr] = await Promise.all([
    h<{ month_key: string; overdue: string; revenue_ytd: string; tax_penalty: string }[]>`
      SELECT month_key, overdue::text, revenue_ytd::text, tax_penalty::text FROM corep.accounting_monthly WHERE month_key IN ${h(months)}`,
    h<{ email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null; org_level: string | null }[]>`
      SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`,
  ]);
  const byMonth = new Map(acc.map((r) => [r.month_key, r]));
  const figures = months.flatMap((mk) => {
    const r = byMonth.get(mk);
    if (!r) return [];
    const overdue = Number(r.overdue), revenueYtd = Number(r.revenue_ytd);
    return [{ mk, overdue, revenueYtd, ratio: revenueYtd > 0 ? Math.round((overdue / revenueYtd) * 10000) / 100 : null, penalty: Number(r.tax_penalty) }];
  });

  const members = hr.filter((m) =>
    ACCOUNTING_DEPARTMENTS.includes((m.department ?? "").trim().toLowerCase()) && !isIntern(m) &&
    (!m.employment_status || ["probation", "permanent"].includes(m.employment_status)));
  const sql = getSql();
  const { ids, added } = await employeeIds(sql, members.map((m) => m.email), "accounting");

  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    for (const f of figures) {
      if (m.hire_date && f.mk <= m.hire_date.slice(0, 7)) continue;
      if (f.ratio !== null) await upsertKpi(sql, "kpi_actuals", id, "overdue_debt_ratio", f.mk, f.ratio, { overwrite: true });
      await upsertKpi(sql, "kpi_actuals", id, "tax_penalty_cap", f.mk, f.penalty);
      rows++;
    }
  }
  return { rows, people: members.length, added, months: figures };
}
