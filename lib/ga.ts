import { getSql } from "./pg";
import { hrSql } from "./hr";
import { bangkokToday } from "./attendance-score";
import { employeeIds, monthsOf, upsertKpi } from "./am";
import { accessToken, getSetting, setSetting } from "./meet";
import { MARKETING_DEPARTMENTS, counts, type HrRow } from "./weenio";

/**
 * Marketing · Organic Traffic = GA4 sessions of the foretoday.asia website whose
 * Session default channel group = "Organic Search", per calendar month (team total, given to each
 * Marketing member like Leads / Get Brief).
 *
 * Uses the admin's Google connection (same token as Meet / PARC, scope analytics.readonly).
 * Property: env GA4_PROPERTY_ID, else app_settings ga4_property_id, else found once via the
 * Analytics Admin API (the web stream whose URL is foretoday.asia) and remembered.
 */

export const ORGANIC_TOPIC = "marketing_organic_traffic";
const SITE_HOST = "foretoday.asia";
const PROPERTY_KEY = "ga4_property_id";

async function gaJson(token: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const m = j?.error?.message ?? res.status;
    if (res.status === 403) throw new Error(`GA4: ไม่มีสิทธิ์อ่าน (${m}) — Admin กดเชื่อม Google ใหม่ที่หน้า Team Attendance และบัญชีนั้นต้องเป็น Viewer ของ GA4 ${SITE_HOST}`);
    throw new Error(`GA4: ${m}`);
  }
  return j;
}

const hostOf = (uri: string) => { try { return new URL(uri).hostname.replace(/^www\./, ""); } catch { return ""; } };

async function propertyId(token: string): Promise<string> {
  const fixed = process.env.GA4_PROPERTY_ID || (await getSetting(PROPERTY_KEY));
  if (fixed) return fixed.replace(/^properties\//, "");
  const sums = await gaJson(token, "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200");
  const props: string[] = (sums.accountSummaries ?? []).flatMap((a: { propertySummaries?: { property: string }[] }) => (a.propertySummaries ?? []).map((p) => p.property));
  for (const p of props) {
    const ds = await gaJson(token, `https://analyticsadmin.googleapis.com/v1beta/${p}/dataStreams`).catch(() => null);
    const hit = (ds?.dataStreams ?? []).some((d: { webStreamData?: { defaultUri?: string } }) => hostOf(d.webStreamData?.defaultUri ?? "") === SITE_HOST);
    if (hit) {
      const id = p.replace(/^properties\//, "");
      await setSetting(PROPERTY_KEY, id);
      return id;
    }
  }
  throw new Error(`GA4: ไม่พบ property ของ ${SITE_HOST} ในบัญชีที่เชื่อมไว้ (${props.length} property) — ตั้ง GA4_PROPERTY_ID หรือให้บัญชีนั้นเป็น Viewer`);
}

/** Organic Search sessions per month key (YYYY-MM) for the given months. */
export async function organicSessionsByMonth(months: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!months.length) return out;
  const token = await accessToken();
  const id = await propertyId(token);
  const [ly, lm] = months[months.length - 1].split("-").map(Number);
  const end = new Date(Date.UTC(ly, lm, 0)).toISOString().slice(0, 10);
  const r = await gaJson(token, `https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`, {
    dateRanges: [{ startDate: `${months[0]}-01`, endDate: end }],
    dimensions: [{ name: "yearMonth" }],
    metrics: [{ name: "sessions" }],
    dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } },
    limit: 100,
  });
  for (const row of r.rows ?? []) {
    const ym: string = row.dimensionValues[0].value; // YYYYMM
    out.set(`${ym.slice(0, 4)}-${ym.slice(4, 6)}`, Number(row.metricValues[0].value));
  }
  for (const mk of months) if (!out.has(mk)) out.set(mk, 0);
  return out;
}

export type OrganicSyncResult = { rows: number; people: number; property: string | null; months: { mk: string; sessions: number }[] };

export async function syncOrganicTraffic(opts: { year?: number } = {}): Promise<OrganicSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth);
  const byMonth = await organicSessionsByMonth(months);

  const hs = hrSql();
  const hrAll = await hs<HrRow[]>`SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`;
  const members = hrAll.filter((h) => MARKETING_DEPARTMENTS.includes((h.department ?? "").trim().toLowerCase()));
  const sql = getSql();
  const { ids } = await employeeIds(sql, members.map((m) => m.email), "marketing");
  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    for (const [mk, n] of byMonth) {
      if (!counts(m, mk, false)) continue;
      await upsertKpi(sql, "kpi_actuals", id, ORGANIC_TOPIC, mk, n);
      rows++;
    }
  }
  return {
    rows, people: members.length,
    property: process.env.GA4_PROPERTY_ID || (await getSetting(PROPERTY_KEY)),
    months: [...byMonth].map(([mk, sessions]) => ({ mk, sessions })),
  };
}
