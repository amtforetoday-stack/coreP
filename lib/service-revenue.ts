import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { accessToken } from "./meet";
import { employeeIds, upsertKpi } from "./am";
import type { AmEngineResult } from "./am-engine";
import { splitBilling, type BillingRow, type BilledMonth } from "./service-billing";

/**
 * Service-team revenue (chosen by the owner 2026-12-03):
 *   PEAK service-fee lines of the team's service type, spread over their service months exactly as the
 *   AM Core Perf dashboard does (lib/am-engine), limited to projects that have a row of the team's channel
 *   in PARC 2026 (PARC Lead 2026 + PARC Ecom 2026, tab "0.2026").
 * A team figure, given to every member of the team's HR department (interns excluded, counted from the
 * month after their HR start, leavers skipped). Other topics of these teams (QCS, KPI Hit, Campaigns) stay
 * hand-entered. Jan–Mar 2026 (entered by hand from the old sheet) are not overwritten — `months` comes
 * from syncDashboardKpis.
 */
export const SERVICE_TEAMS = [
  // billing: months from the QO, money from the invoices (lib/service-billing, owner 2026-12-04), Jan–Mar included
  { key: "seo", team: "seo", topic: "revenue_seo_250k", serviceTypes: ["SEO"], channel: /^\s*seo\b/i, departments: ["seo specialist"], billing: true },
  { key: "influencer", team: "influencer", topic: "revenue_influencer_200k", serviceTypes: ["Influ"], channel: /^\s*(influ|wannabe)\b/i, departments: ["influencer marketing"], billing: false },
] as const;
export type ServiceTeamKey = (typeof SERVICE_TEAMS)[number]["key"];

export const PARC_SHEETS = [
  { id: "1W18kGi296cP9fj_qPr7iyhPHmOwZoKvLcXAX8-fqUzA", label: "PARC Lead 2026" },
  { id: "1ZDu4eL-FLZK4VltOTRLSprQHnfIGpIioMfq2WDR26BU", label: "PARC Ecom 2026" },
];
const PARC_TAB = "0.2026";
const COL_PROJECT = 0; // A  Project Name (Final)
const COL_CHANNEL = 13; // N  Channel

/** PARC rows reduced to what this needs: project key, full-name key, channel. */
export type ParcRow = { key: string; name?: string; channel: string };

/**
 * "[THNPS] Airdog" → "THNPS|ai". The code alone is not unique in PARC ([THSHP] is both SAHA P.V.C and
 * Somebucha), so the first two letters of the name go with it; names otherwise differ in spelling
 * between PARC and PEAK ("ZHULIAN" / "ZHULIAN (THAILAND)"), so no more than that.
 */
export function projectKey(name: string | null | undefined): string | null {
  const m = /\[([A-Z]{2}[A-Z0-9]{3})\]\s*(.*)$/.exec(name ?? "");
  if (!m) return null;
  return `${m[1]}|${m[2].replace(/\s+/g, "").toLowerCase().slice(0, 2)}`;
}

/** "[THGHI] Maximus" → "name:maximus" — fallback when PEAK and PARC carry different codes for one client. */
export function nameKey(name: string | null | undefined): string | null {
  const m = /\[[A-Z]{2}[A-Z0-9]{3}\]\s*(.+)$/.exec(name ?? "");
  const n = m?.[1].replace(/\s+/g, "").toLowerCase();
  return n && n.length >= 4 ? `name:${n}` : null;
}

function inParc(projects: Set<string>, ...names: (string | null | undefined)[]) {
  return names.some((n) => projects.has(projectKey(n) ?? "") || projects.has(nameKey(n) ?? ""));
}

/** PARC 2026 rows, read with the connected admin's Google access (Sheets read-only). */
export async function readParc(): Promise<ParcRow[]> {
  const token = await accessToken();
  const out: ParcRow[] = [];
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
      const key = projectKey(r[COL_PROJECT]);
      if (key && r[COL_CHANNEL]) out.push({ key, name: nameKey(r[COL_PROJECT]) ?? undefined, channel: r[COL_CHANNEL] });
    }
  }
  return out;
}

export type TeamRevenueResult =
  | { ok: true; rows: number; people: number; added: string[]; projects: number; months: { mk: string; revenue: number; outside: number }[] }
  | { ok: false; error: string };

/** Team revenue per month from the engine's lines minus credit notes, split into PARC projects (counted) and the rest (not). */
export function teamRevenue(engine: AmEngineResult, months: string[], serviceTypes: readonly string[], projects: Set<string>) {
  return months.map((mk) => {
    let revenue = 0, outside = 0;
    for (const l of engine.serviceLines) {
      if (!serviceTypes.includes(l.st) || l.mk !== mk) continue;
      if (inParc(projects, l.projKey, l.projName)) revenue += l.amount;
      else outside += l.amount;
    }
    for (const c of engine.serviceCredits) {
      if (!serviceTypes.includes(c.st) || c.mk !== mk) continue;
      if (inParc(projects, c.projKey)) revenue -= c.amount;
      else outside -= c.amount;
    }
    return { mk, revenue: Math.round(revenue), outside: Math.round(outside) };
  });
}

/** Team revenue per month from QO-timed invoice lines (lib/service-billing), split into PARC projects and the rest. */
export function billedRevenue(lines: BilledMonth[], months: string[], projects: Set<string>) {
  return months.map((mk) => {
    let revenue = 0, outside = 0;
    for (const l of lines) {
      if (l.mk !== mk) continue;
      if (inParc(projects, l.project)) revenue += l.amount;
      else outside += l.amount;
    }
    return { mk, revenue: Math.round(revenue), outside: Math.round(outside) };
  });
}

/** Raw QO / invoice / credit-note lines of the service teams (corep.service_billing). */
export async function loadBilling(): Promise<BillingRow[]> {
  return hrSql()<BillingRow[]>`SELECT kind, service_type, project, doc_no, quotation_ref, issued_month, service_code, line_no, amount::text AS amount, start_date, end_date FROM corep.service_billing`;
}

async function syncTeam(engine: AmEngineResult, months: string[], parc: ParcRow[], t: (typeof SERVICE_TEAMS)[number], billing?: BillingRow[]): Promise<TeamRevenueResult> {
  const projects = new Set(parc.filter((r) => t.channel.test(r.channel)).flatMap((r) => (r.name ? [r.key, r.name] : [r.key])));
  if (!projects.size) return { ok: false, error: `PARC 2026 ไม่มีแถว ${t.key} เลย — ไม่ sync` };
  // a credit note's project = its referenced invoice's project; one with no project code can't be a PARC
  // project (same as its invoice's own lines), so it lands in `outside`
  const figures = t.billing
    ? billedRevenue(splitBilling(billing ?? (await loadBilling()), t.serviceTypes), months, projects)
    : teamRevenue(engine, months, t.serviceTypes, projects);

  const hr = await hrSql()<{ email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null; org_level: string | null }[]>`
    SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`;
  const members = hr.filter((m) =>
    (t.departments as readonly string[]).includes((m.department ?? "").trim().toLowerCase()) && !isIntern(m) &&
    (!m.employment_status || ["probation", "permanent"].includes(m.employment_status)));
  const sql = getSql();
  const { ids, added } = await employeeIds(sql, members.map((m) => m.email), t.team);

  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    for (const f of figures) {
      if (m.hire_date && f.mk <= m.hire_date.slice(0, 7)) continue;
      await upsertKpi(sql, "kpi_actuals", id, t.topic, f.mk, f.revenue, { overwrite: t.billing });
      rows++;
    }
  }
  return { ok: true, rows, people: members.length, added, projects: new Set(parc.filter((r) => t.channel.test(r.channel)).map((r) => r.key)).size, months: figures };
}

/** All service teams from one engine run and one PARC read. */
export async function syncServiceRevenue(engine: AmEngineResult, months: string[], parc?: ParcRow[]): Promise<Record<ServiceTeamKey, TeamRevenueResult>> {
  const fail = (error: string) => Object.fromEntries(SERVICE_TEAMS.map((t) => [t.key, { ok: false, error }])) as Record<ServiceTeamKey, TeamRevenueResult>;
  if (!months.length) return fail("ยังไม่มีเดือนที่ปิดแล้ว");
  let rows: ParcRow[];
  try {
    rows = parc ?? (await readParc());
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
  const out = {} as Record<ServiceTeamKey, TeamRevenueResult>;
  for (const t of SERVICE_TEAMS) {
    out[t.key] = await syncTeam(engine, months, rows, t).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
  }
  return out;
}
