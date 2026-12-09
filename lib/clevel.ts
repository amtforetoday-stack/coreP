import { getSql } from "./pg";
import { dashboardTab } from "./dashboard-tabs";
import { getCorePerformance } from "./performance";

/**
 * C-Level bonus + salary raise (management announcement 29 Jun 2026), all three must pass:
 *  1. company revenue ≥ 90M (P&L; here PEAK invoices before VAT, against the 150M goal);
 *  2. gross margin ≥ 46% (P&L; entered by admin — no automatic source);
 *  3. Core Performance of the teams each C-Level runs ≥ 60%, weighted by the months they ran each team.
 * Payout follows each one's team result; the bonus months are averaged over the four.
 */

const num = (s: string | undefined) => Number(String(s ?? "0").replace(/,/g, "")) || 0;

/** PEAK ac-invoice → company sales per month (header rows only; drafts and cancelled left out). */
export async function syncCompanySales(opts: { year?: number } = {}): Promise<{ months: number; total: number }> {
  const rows = await dashboardTab("ac-invoice");
  if (!rows || rows.length < 100) throw new Error("company sales: ac-invoice looks empty — not syncing");
  const h = rows[0];
  const col = (name: string) => h.indexOf(name);
  const [cNo, cDate, cStatus, cLine] = [col("เลขที่เอกสาร"), col("วันที่ออก"), col("สถานะ"), col("รายการที่")];
  const cNoVat = col("ไม่มี VAT"), cVat0 = col("VAT 0%"), cVat7 = col("VAT 7%");
  if ([cNo, cDate, cStatus, cLine, cNoVat, cVat0, cVat7].some((i) => i < 0)) throw new Error("company sales: ac-invoice columns changed");
  const year = String(opts.year ?? new Date().getFullYear());
  const seen = new Set<string>();
  const by = new Map<string, { amount: number; n: number }>();
  for (const r of rows.slice(1)) {
    if (r[cLine] || !r[cNo] || seen.has(r[cNo])) continue;
    seen.add(r[cNo]);
    const mk = (r[cDate] ?? "").slice(0, 7);
    if (!mk.startsWith(year) || /ร่าง|ยกเลิก/.test(r[cStatus] ?? "")) continue;
    const v = by.get(mk) ?? { amount: 0, n: 0 };
    v.amount += num(r[cNoVat]) + num(r[cVat0]) + num(r[cVat7]);
    v.n++;
    by.set(mk, v);
  }
  const sql = getSql();
  for (const [mk, v] of by) {
    await sql`
      INSERT INTO company_sales_monthly (month_key, amount, invoices, synced_at) VALUES (${mk}, ${Math.round(v.amount * 100) / 100}, ${v.n}, now())
      ON CONFLICT (month_key) DO UPDATE SET amount = EXCLUDED.amount, invoices = EXCLUDED.invoices, synced_at = now()`;
  }
  return { months: by.size, total: Math.round([...by.values()].reduce((s, v) => s + v.amount, 0)) };
}

export type ClevelTeamPart = { teamId: string; scope: string | null; months: string[]; quarters: { q: number; months: number; score: number | null }[]; score: number | null; note: string | null };
export type ClevelRow = {
  id: number; name: string; title: string | null;
  teams: ClevelTeamPart[];
  teamScore: number | null;          // 0..100, weighted by months run
  status: "bonus" | "pending" | "no";
  fails: string[];
};
export type ClevelResult = {
  year: number;
  settings: { salesTarget: number; revenueMin: number; teamMin: number; gmMin: number; gmActual: number | null; gmAsOf: string | null; gmBy: string | null; gmAt: string | null } | null;
  sales: { mk: string; amount: number }[];
  salesTotal: number;
  syncedAt: string | null;
  rows: ClevelRow[];
  unowned: string[];                 // teams with people but no C-Level for some month
};

const monthsOfYear = (y: number) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);

export async function getClevelPerformance(year: number): Promise<ClevelResult> {
  const sql = getSql();
  const [s] = await sql<{ sales_target: number; assess_from: number; team_min_pct: number; gross_margin_min: number; gross_margin_actual: number | null; gross_margin_as_of: string | null; gross_margin_updated_by: string | null; gross_margin_updated_at: Date | null }[]>`
    SELECT sales_target::float, assess_from::float, team_min_pct::float, gross_margin_min::float, gross_margin_actual::float,
           gross_margin_as_of, gross_margin_updated_by, gross_margin_updated_at
    FROM clevel_settings WHERE year = ${year}`;
  const settings = s ? {
    salesTarget: s.sales_target, revenueMin: s.assess_from, teamMin: s.team_min_pct, gmMin: s.gross_margin_min,
    gmActual: s.gross_margin_actual, gmAsOf: s.gross_margin_as_of, gmBy: s.gross_margin_updated_by, gmAt: s.gross_margin_updated_at?.toISOString() ?? null,
  } : null;
  const sales = await sql<{ mk: string; amount: number; synced_at: Date }[]>`
    SELECT month_key AS mk, amount::float, synced_at FROM company_sales_monthly WHERE month_key LIKE ${`${year}-%`} ORDER BY month_key`;
  const salesTotal = sales.reduce((t, r) => t + r.amount, 0);
  const syncedAt = sales.length ? new Date(Math.max(...sales.map((r) => +r.synced_at))).toISOString() : null;

  // Up to the current month for this year; the whole year for past years.
  const now = new Date();
  const lastMk = year < now.getFullYear() ? `${year}-12` : `${year}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const months = monthsOfYear(year).filter((m) => m <= lastMk);

  const own = await sql<{ employee_id: number; name: string; job_title: string | null; team_id: string; from_month: string; to_month: string | null; scope: string | null; member_ids: number[] | null; empty_as_zero: boolean; note: string | null }[]>`
    SELECT o.employee_id::int, e.name, e.job_title, o.team_id, o.from_month, o.to_month, o.scope, o.member_ids, o.empty_as_zero, o.note
    FROM clevel_team_months o JOIN employees e ON e.id = o.employee_id
    ORDER BY e.name, o.team_id, o.from_month`;

  // Team score per quarter = average of members' quarter Core (people currently in the team).
  const teams = [...new Set(own.map((o) => o.team_id))];
  // People who left still count for the quarters they worked through (owner 2026-12-09: eCom Feb–Jun was not
  // only Praew — Tum was there too). A leaver's quarter counts when they reported KPIs in its last month;
  // their numbers are read live (closing only froze people still active).
  const members = await sql<{ id: number; team_id: string; active: number }[]>`
    SELECT id::int, team_id, active::int FROM employees WHERE COALESCE(is_c_level, false) = false AND team_id IS NOT NULL`;
  const reported = await sql<{ employee_id: number; month_key: string }[]>`
    SELECT DISTINCT employee_id::int, month_key FROM kpi_actuals
    WHERE month_key LIKE ${`${year}-%`} AND value IS NOT NULL
      AND employee_id IN (SELECT id FROM employees WHERE active = 0)`;
  const workedQ = (id: number, q: number) => reported.some((r) => r.employee_id === id && r.month_key === `${year}-${String(q * 3).padStart(2, "0")}`);
  const teamQ = new Map<string, number | null>();
  const perPerson = new Map<number, Map<number, number>>();
  for (const m of members.filter((x) => teams.includes(x.team_id) || own.some((o) => o.member_ids?.includes(x.id)))) {
    if (!m.active && !reported.some((r) => r.employee_id === m.id)) continue;
    const core = await getCorePerformance(m.id, year, { live: !m.active });
    const qs = new Map<number, number>();
    for (const q of [1, 2, 3, 4]) {
      if (!m.active && !workedQ(m.id, q)) continue;
      const vals = core.rows.map((r) => r.quarters.find((z) => z.q === q)?.pct).filter((v): v is number => v != null);
      if (vals.length) qs.set(q, (vals.reduce((a, b) => a + b, 0) / vals.length) * 100);
    }
    perPerson.set(m.id, qs);
  }
  for (const t of teams) for (const q of [1, 2, 3, 4]) {
    const vals = members.filter((m) => m.team_id === t).map((m) => perPerson.get(m.id)?.get(q)).filter((v): v is number => v != null);
    teamQ.set(`${t}|${q}`, vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
  }

  const byPerson = new Map<number, (typeof own)[number][]>();
  for (const o of own) byPerson.set(o.employee_id, [...(byPerson.get(o.employee_id) ?? []), o]);
  const rows: ClevelRow[] = [];
  for (const [id, list] of byPerson) {
    const parts: ClevelTeamPart[] = [];
    // One part per team + scope; a scoped part (e.g. PPM Lead Gen) scores only its listed people.
    for (const key of [...new Set(list.map((o) => `${o.team_id}|${o.scope ?? ""}`))]) {
      const [t, scope] = key.split("|");
      const rowsOf = list.filter((o) => o.team_id === t && (o.scope ?? "") === scope);
      const ms = months.filter((m) => rowsOf.some((o) => m >= o.from_month && (!o.to_month || m <= o.to_month)));
      if (!ms.length) continue;
      const ids = rowsOf.find((o) => o.member_ids?.length)?.member_ids ?? null;
      const scoreQ = (q: number) => {
        if (!ids) return teamQ.get(`${t}|${q}`) ?? null;
        const vals = ids.map((i) => perPerson.get(i)?.get(q)).filter((v): v is number => v != null);
        return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      };
      const zero = rowsOf.some((o) => o.empty_as_zero);
      const quarters = [1, 2, 3, 4].map((q) => ({ q, months: ms.filter((m) => Math.ceil(Number(m.slice(5)) / 3) === q).length, score: scoreQ(q) ?? (zero && `${year}-${String((q - 1) * 3 + 1).padStart(2, "0")}` <= lastMk ? 0 : null) })).filter((x) => x.months > 0);
      const scored = quarters.filter((x) => x.score != null);
      const w = scored.reduce((a, x) => a + x.months, 0);
      parts.push({ teamId: t, scope: scope || null, months: ms, quarters, score: w ? scored.reduce((a, x) => a + x.months * (x.score as number), 0) / w : null, note: rowsOf.find((o) => o.note)?.note ?? null });
    }
    let w = 0, sum = 0;
    for (const p of parts) for (const x of p.quarters) if (x.score != null) { w += x.months; sum += x.months * x.score; }
    const teamScore = w ? sum / w : null;
    const fails: string[] = [];
    let pending = false;
    if (settings) {
      if (salesTotal < settings.revenueMin) fails.push("รายได้ยังไม่ถึง 90 ล้าน");
      if (settings.gmActual == null) pending = true;
      else if (settings.gmActual < settings.gmMin) fails.push(`กำไรขั้นต้นต่ำกว่า ${settings.gmMin}%`);
      if (teamScore == null || teamScore < settings.teamMin) fails.push(`Core ทีมต่ำกว่า ${settings.teamMin}%`);
    }
    const status: ClevelRow["status"] = fails.length ? "no" : pending ? "pending" : "bonus";
    rows.push({ id, name: list[0].name, title: list[0].job_title, teams: parts, teamScore, status, fails });
  }

  const ownedAt = (t: string, m: string) => own.some((o) => o.team_id === t && m >= o.from_month && (!o.to_month || m <= o.to_month));
  const activeTeams = [...new Set(members.filter((m) => m.active).map((m) => m.team_id))];
  const unowned = activeTeams.filter((t) => months.some((m) => !ownedAt(t, m))).sort();

  return { year, settings, sales: sales.map(({ mk, amount }) => ({ mk, amount })), salesTotal, syncedAt, rows, unowned };
}
