import { getSql } from "./pg";
import { hrSql, isIntern } from "./hr";
import { bangkokToday } from "./attendance-score";
import { employeeIds, monthsOf, upsertKpi } from "./am";
import { actuals, cyclesFor, isLate } from "./talent-kpi.vendor";

/**
 * People (HR) team KPIs from ForeTalent, computed by ForeTalent's own code (lib/talent-kpi.vendor.ts,
 * verbatim copy of its lib/kpi.ts actuals) on corep.talent_kpi_* rows — team totals, given to each
 * member of HR department "People":
 *   lead_acquisition_resume = Resume ที่ได้รับ (applications submitted in the month)
 *   recruiting_rate         = (Observe + Recruited) ÷ Request × 100
 *   retention_rate          = passed probation ÷ probations ended in the month × 100 (no row when none ended)
 * Counted from the month after the person's HR start month. ForeTalent owns every month, Jan–Mar 2026 included
 * (owner 2026-12-04: "ใช้ ForeTalent" — the sheet's March resumes were 172 vs 278 in ForeTalent).
 */

const PEOPLE_DEPARTMENTS = ["people"];

type AppRow = { id: string; candidate_id: string | null; submitted_at: string | null; lifecycle: string | null;
  fulfilled_mpr_id: string | null; hired_at: string | null; probation_result: string | null; probation_at: string | null };
type MprRow = { id: string; status: string | null; hc_approved_at: string | null; expected_start_date: string | null; reopens: { at: string }[] | null; level?: string | null };

/**
 * Hiring deadline (owner 2026-12-09): counted from HC approval, by level —
 * Junior within 20 days (15–20), Senior within 30 days. Positions approved before April 2026 (the backlog)
 * may close until 30 Apr 2026. ForeTalent's own rule (the requested start date) is replaced by this.
 */
const SENIOR_LEVELS = /senior|supervisor|lead|manager|head|director|chief/i;
const BACKLOG_BEFORE = "2026-04-01";
const BACKLOG_DUE = "2026-04-30";
function slaDue(approvedIso: string, level: string | null | undefined): string {
  const d = new Date(Date.parse(approvedIso) + 7 * 3600_000); // Bangkok day
  d.setUTCDate(d.getUTCDate() + (SENIOR_LEVELS.test(level ?? "") ? 30 : 20));
  const due = d.toISOString().slice(0, 10);
  const day = new Date(Date.parse(approvedIso) + 7 * 3600_000).toISOString().slice(0, 10);
  return day < BACKLOG_BEFORE && due < BACKLOG_DUE ? BACKLOG_DUE : due;
}

/** Placements made outside ForeTalent (Publicis / Starcom freelancers, owner 2026-12-09): each counts as a
 *  request filled on time in its start month. Stored in Core P (talent_extra_hires). */
type ExtraHire = { id: string; started_on: string };

const lastDay = (mk: string) => {
  const [y, m] = mk.split("-").map(Number);
  return `${mk}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

export type TalentMonth = { mk: string; resumes: number; recruiting: number | null; retention: number | null; request: number; ended: number };

export const breakdowns = new Map<string, { request: number; observe: number; recruited: number; late: number }>();
export async function talentMonths(months: string[]): Promise<TalentMonth[]> {
  const h = hrSql();
  const [apps, mprs, extra] = await Promise.all([
    h<AppRow[]>`SELECT * FROM corep.talent_kpi_applications`,
    h<MprRow[]>`SELECT * FROM corep.talent_kpi_mprs`,
    getSql()<ExtraHire[]>`SELECT id, started_on::text FROM talent_extra_hires`.catch(() => [] as ExtraHire[]),
  ]);
  for (const x of extra) {
    const at = `${x.started_on}T09:00:00+07:00`;
    mprs.push({ id: `EXT-${x.id}`, status: "hc_approved", hc_approved_at: at, expected_start_date: x.started_on, reopens: [] });
    apps.push({ id: `EXT-${x.id}`, candidate_id: null, submitted_at: null, lifecycle: "hired", fulfilled_mpr_id: `EXT-${x.id}`, hired_at: at, probation_result: null, probation_at: null });
  }
  const state = {
    applications: apps.map((a) => ({
      id: a.id, candidateId: a.candidate_id, submittedAt: a.submitted_at ?? undefined, lifecycle: a.lifecycle,
      fulfilledMprId: a.fulfilled_mpr_id ?? undefined, hiredAt: a.hired_at ?? undefined,
      probation: a.probation_result ? { result: a.probation_result, at: a.probation_at } : undefined,
    })),
    mprs: mprs.map((m) => ({
      id: m.id, status: m.status, hcApprovedAt: m.hc_approved_at ?? undefined,
      // ForeTalent's cycle-0 deadline is expectedStartDate; Core P uses the approval + level deadline instead.
      expectedStartDate: m.id.startsWith("EXT-") || !m.hc_approved_at ? m.expected_start_date : slaDue(m.hc_approved_at, m.level),
      reopens: (m.reopens ?? []).length ? m.reopens! : undefined,
    })),
    jobs: [],
  };
  return months.map((mk) => {
    const from = `${mk}-01`, to = lastDay(mk);
    const a = actuals(state, from, to);
    // Owner 2026-12-09: Recruiting Rate = (every Recruited + every Observe hired in the month) ÷ Request —
    // all hires count, late or not ("recruite นับหมด"); ForeTalent drops late hires, Core P does not.
    const cycles = state.mprs.filter((m) => m.status === "hc_approved" && m.hcApprovedAt).flatMap((m) => cyclesFor(state, m, to, from));
    const toFind = cycles.filter((c: { startDay: string; hiredDay?: string }) => c.startDay <= to && (!c.hiredDay || c.hiredDay >= from));
    const hiredIn = toFind.filter((c: { hiredDay?: string }) => c.hiredDay && c.hiredDay >= from && c.hiredDay <= to);
    const credited = hiredIn;
    breakdowns.set(mk, { request: toFind.length, observe: hiredIn.filter((c: { hire?: { probation?: unknown } }) => !c.hire?.probation).length, recruited: hiredIn.filter((c: { hire?: { probation?: unknown } }) => !!c.hire?.probation).length, late: hiredIn.filter((c: { hiredDay?: string; dueDay: string }) => isLate(c)).length });
    return {
      mk,
      resumes: a.resumes.count,
      recruiting: toFind.length ? Math.round((credited.length / toFind.length) * 100) : null,
      retention: a.retention_rate.percent,
      request: a.recruitment_rate.base,
      ended: a.retention_rate.base,
    };
  });
}

export type TalentSyncResult = { rows: number; people: string[]; added: string[]; months: TalentMonth[] };

export async function syncTalentKpis(opts: { year?: number } = {}): Promise<TalentSyncResult> {
  const today = bangkokToday();
  const [ty, tm] = today.split("-").map(Number);
  const y = opts.year ?? ty;
  const lastMonth = y < ty ? 12 : tm - 1;
  const months = lastMonth < 1 ? [] : monthsOf(y, lastMonth);
  if (!months.length) return { rows: 0, people: [], added: [], months: [] };

  const figures = await talentMonths(months);
  const members = (await hrSql()<{ email: string; hire_date: string | null; employment_status: string | null; department: string | null; job_title: string | null; org_level: string | null }[]>`
    SELECT lower(email) AS email, hire_date::text AS hire_date, employment_status, department, job_title, org_level FROM corep.employees`)
    .filter((m) => PEOPLE_DEPARTMENTS.includes((m.department ?? "").trim().toLowerCase()) && !isIntern(m));
  const sql = getSql();
  const { ids, added } = await employeeIds(sql, members.map((m) => m.email), "hr");

  let rows = 0;
  for (const m of members) {
    const id = ids.get(m.email);
    if (!id) continue;
    const left = m.employment_status && !["probation", "permanent"].includes(m.employment_status);
    if (left) continue;
    for (const f of figures) {
      if (m.hire_date && f.mk <= m.hire_date.slice(0, 7)) continue; // join month not counted
      await upsertKpi(sql, "kpi_actuals", id, "lead_acquisition_resume", f.mk, f.resumes, { overwrite: true });
      if (f.recruiting !== null) await upsertKpi(sql, "kpi_actuals", id, "recruiting_rate", f.mk, f.recruiting, { overwrite: true });
      if (f.retention !== null) await upsertKpi(sql, "kpi_actuals", id, "retention_rate", f.mk, f.retention, { overwrite: true });
      rows++;
    }
  }
  return { rows, people: members.map((m) => m.email), added, months: figures };
}
