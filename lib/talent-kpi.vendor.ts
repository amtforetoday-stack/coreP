/* eslint-disable */
// @ts-nocheck
/**
 * ForeTalent's own HR KPI code, copied VERBATIM (not re-written) from github.com/amtforetoday-stack/foretalent
 * at commit 13672d1 — refresh with scripts/update-talent-kpi.py. Do not edit by hand.
 * Core P runs it on corep.talent_kpi_* rows so the People team's numbers equal ForeTalent's
 * "Core Performance" card (lib/kpi.ts coreKpis → actuals).
 */
const TZ = "Asia/Bangkok";
const DAY_MS = 86_400_000;
export const PROBATION_DAYS = 119;
export const REPLACEMENT_DAYS = 30;
type DemoState = any; type ManpowerRequest = any; type PerfRow = any; type KpiMetric = string; type RecruitingBreakdown = any;


// ── verbatim: foretalent lib/format.ts ──
export function bangkokDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
}

// ── verbatim: foretalent lib/format.ts ──
export function addDaysToDay(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ── verbatim: foretalent lib/domain.ts ──
export function isObserving(app: Application) {
  return app.lifecycle === "hired" && !!app.fulfilledMprId && !app.probation;
}

// ── verbatim: foretalent lib/performance.ts ──
export function activeDays(state: DemoState, m: ManpowerRequest, fromIso: string, toIso: string) {
  const job = m.linkedJobId ? state.jobs.find((j) => j.id === m.linkedJobId) : undefined;
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  let paused = 0;
  for (const p of job?.pauses ?? []) {
    const s = Math.max(a, Date.parse(p.from));
    const e = Math.min(b, p.to ? Date.parse(p.to) : b);
    if (e > s) paused += e - s;
  }
  return Math.round((b - a - paused) / DAY_MS);
}

// ── verbatim: foretalent lib/performance.ts ──
export function cyclesFor(state: DemoState, m: ManpowerRequest, today: string, from: string): PerfRow[] {
  const hires = state.applications
    .filter((a) => a.lifecycle === "hired" && a.fulfilledMprId === m.id && a.hiredAt)
    .sort((a, b) => a.hiredAt!.localeCompare(b.hiredAt!));
  const starts = [m.hcApprovedAt!, ...(m.reopens ?? []).map((r) => r.at)];
  return starts.map((startIso, cycle) => {
    const hire = hires[cycle];
    const startDay = bangkokDay(startIso);
    const hiredDay = hire ? bangkokDay(hire.hiredAt!) : undefined;
    const dueDay = cycle === 0 ? m.expectedStartDate : addDaysToDay(startDay, REPLACEMENT_DAYS);
    return {
      key: `${m.id}#${cycle}`,
      mpr: m,
      cycle,
      startDay,
      dueDay,
      replaces: cycle > 0 ? m.reopens![cycle - 1].replacedName : undefined,
      hire,
      hiredDay,
      daysToFill: hire ? activeDays(state, m, startIso, hire.hiredAt!) : undefined,
      observing: !!hire && isObserving(hire),
      overdue: !hire && dueDay < today,
      carriedOver: startDay < from,
    };
  });
}

// ── verbatim: foretalent lib/kpi.ts ──
export function isLate(c: { hiredDay?: string; dueDay: string }) {
  return !!c.hiredDay && c.hiredDay > c.dueDay;
}

// ── verbatim: foretalent lib/kpi.ts ──
function actuals(state: DemoState, from: string, to: string) {
  const inRange = (iso?: string) => !!iso && bangkokDay(iso) >= from && bangkokDay(iso) <= to;
  const apps = state.applications.filter((a) => inRange(a.submittedAt));
  const cycles = state.mprs.filter((m) => m.status === "hc_approved" && m.hcApprovedAt).flatMap((m) => cyclesFor(state, m, to, from));
  const toFind = cycles.filter((c) => c.startDay <= to && (!c.hiredDay || c.hiredDay >= from));
  const filledRows = toFind.filter((c) => c.hiredDay && c.hiredDay >= from && c.hiredDay <= to);
  // Positions closed after the requested start date don't count (user 2026-10-21).
  const late = filledRows.filter(isLate);
  const onTime = filledRows.filter((c) => !isLate(c));
  const filled = onTime.length;
  const observe = onTime.filter((c) => !c.hire?.probation).length;
  const ended = state.applications.filter((a) => a.probation && inRange(a.probation.at));
  const passed = ended.filter((a) => a.probation!.result === "passed").length;
  return {
    resumes: { count: apps.length, percent: null, base: new Set(apps.map((a) => a.candidateId)).size },
    recruitment_rate: {
      count: filled,
      percent: toFind.length ? Math.round((filled / toFind.length) * 100) : null,
      base: toFind.length,
      breakdown: {
        observe,
        recruited: filled - observe,
        request: toFind.length,
        backlog: toFind.filter((c) => c.startDay < from).length,
        late: late.length,
      },
    },
    retention_rate: { count: passed, percent: ended.length ? Math.round((passed / ended.length) * 100) : null, base: ended.length },
  } satisfies Record<KpiMetric, { count: number; percent: number | null; base: number; breakdown?: RecruitingBreakdown }>;
}

export { actuals };
