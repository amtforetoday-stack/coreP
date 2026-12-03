import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { accessToken } from "./meet";
import { employeeIds, upsertKpi } from "./am";
import type { AmEngineResult } from "./am-engine";

/**
 * SEO team "Revenue (SEO)" = PEAK SEO service-fee lines, spread over their service months exactly as the
 * AM Core Perf dashboard does (lib/am-engine), limited to projects that have an SEO channel row in PARC 2026
 * (PARC Lead 2026 + PARC Ecom 2026, tab "0.2026"). Chosen by the owner 2026-12-03.
 * A team figure, given to every member of HR department "SEO Specialist" (interns excluded, counted from the
 * month after their HR start, leavers skipped). QCS and KPI Hit stay hand-entered.
 * Jan–Mar 2026 (entered by hand from the old sheet) are not overwritten — `months` comes from syncDashboardKpis.
 */
export const SEO_TOPIC = "revenue_seo_250k";
const SEO_DEPARTMENTS = ["seo specialist"];
export const PARC_SHEETS = [
  { id: "1W18kGi296cP9fj_qPr7iyhPHmOwZoKvLcXAX8-fqUzA", label: "PARC Lead 2026" },
  { id: "1ZDu4eL-FLZK4VltOTRLSprQHnfIGpIioMfq2WDR26BU", label: "PARC Ecom 2026" },
];
const PARC_TAB = "0.2026";
const COL_PROJECT = 0; // A  Project Name (Final)
const COL_CHANNEL = 13; // N  Channel

/** "[THNPS] Airdog" → "THNPS" */
export function projectCode(name: string | null | undefined): string | null {
  return /\[([A-Z]{2}[A-Z0-9]{3})\]/.exec(name ?? "")?.[1] ?? null;
}

/** Project codes that have an SEO channel row in PARC 2026, read with the connected admin's Google access. */
export async function parcSeoProjects(): Promise<Set<string>> {
  const token = await accessToken();
  const codes = new Set<string>();
  for (const s of PARC_SHEETS) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${s.id}/values/${encodeURIComponent(`'${PARC_TAB}'!A:N`)}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) {
      const why = res.status === 403 ? "ไม่มีสิทธิ์อ่าน — กดเชื่อม Google ใหม่ในหน้า Team Attendance" : `HTTP ${res.status}`;
      throw new Error(`อ่าน ${s.label} ไม่ได้ (${why})`);
    }
    const rows = ((await res.json()).values ?? []) as string[][];
    if (rows.length < 50) throw new Error(`${s.label} แถบ ${PARC_TAB} ดูว่างผิดปกติ — ไม่ sync`);
    for (const r of rows.slice(1)) {
      if (!/^\s*seo\b/i.test(r[COL_CHANNEL] ?? "")) continue;
      const c = projectCode(r[COL_PROJECT]);
      if (c) codes.add(c);
    }
  }
  if (!codes.size) throw new Error("PARC 2026 ไม่มีแถว SEO เลย — ไม่ sync");
  return codes;
}

export type SeoSyncResult = { rows: number; people: number; added: string[]; projects: number; months: { mk: string; revenue: number; outside: number }[] };

/** Team SEO revenue per month from the engine's lines (credit notes on SEO come off by the invoice's project). */
export function seoRevenue(engine: AmEngineResult, months: string[], parc: Set<string>) {
  return months.map((mk) => {
    let revenue = 0, outside = 0;
    for (const l of engine.serviceLines) {
      if (l.st !== "SEO" || l.mk !== mk) continue;
      if (parc.has(projectCode(l.projKey) ?? projectCode(l.projName) ?? "")) revenue += l.amount;
      else outside += l.amount;
    }
    return { mk, revenue: Math.round(revenue), outside: Math.round(outside) };
  });
}

export async function syncSeoRevenue(engine: AmEngineResult, months: string[], parc?: Set<string>): Promise<SeoSyncResult> {
  if (!months.length) return { rows: 0, people: 0, added: [], projects: 0, months: [] };
  // SEO credit notes carry only the invoice they refer to, not a project — refuse rather than mis-attribute
  const credits = engine.serviceCredits.filter((c) => c.st === "SEO" && months.includes(c.mk));
  if (credits.length) throw new Error(`มีใบลดหนี้ SEO ${credits.length} ใบในเดือนที่ sync — ต้องเพิ่มการหักตามโปรเจกต์ก่อน`);

  const projects = parc ?? (await parcSeoProjects());
  const figures = seoRevenue(engine, months, projects);

  const hr = await hrSql()<{ email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null }[]>`
    SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title FROM corep.employees`;
  const members = hr.filter((m) =>
    SEO_DEPARTMENTS.includes((m.department ?? "").trim().toLowerCase()) && !isIntern(m) &&
    (!m.employment_status || ["probation", "permanent"].includes(m.employment_status)));
  const sql = getSql();
  const { ids, added } = await employeeIds(sql, members.map((m) => m.email), "seo");

  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    for (const f of figures) {
      if (m.hire_date && f.mk <= m.hire_date.slice(0, 7)) continue;
      await upsertKpi(sql, "kpi_actuals", id, SEO_TOPIC, f.mk, f.revenue);
      rows++;
    }
  }
  return { rows, people: members.length, added, projects: projects.size, months: figures };
}
