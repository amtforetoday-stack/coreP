import { getSql } from "./pg";
import { cameraStatsByEmail } from "./meet";
import { TOPICS, TOPIC_MAP, TOPIC_RULES, defaultTopicsForTeam, type KpiTopic, type TopicDef, type TopicRule } from "./kpi";
import {
  hrConfigured,
  getHrEmployeeByEmail,
  listHrEmployees,
  officeDayCounts,
  officeTrackingStart,
  warningsBetween,
  reviewScores,
  type HrEmployee,
  type HrReviewScore,
} from "./hr";
import { scoreAttendance, bangkokToday, type AttendanceResult } from "./attendance-score";
import { parseScoring, stepPct, type Scoring } from "./quarter-score";
import { closedQuarterSet, frozenQuarters } from "./quarter-store";

/** Overall weights for My Performance (must add up to 1). */
/** KPIs each person reports per month; a month with this many numbers has no blanks to score as 0. */
export const FULL_MONTH_KPIS = 3;
/** Teams whose monthly totals are judged per quarter (sum ÷ quarter goal) — owner 2026-12-09. */
export const QUARTER_SUM_TEAMS = new Set(["account", "creative_marketer", "sales"]);

export const WEIGHTS = { core: 0.6, review: 0.3, attendance: 0.1 } as const;
/** C-Level (owner 2026-12-09): Core = the team score of the teams they own; no Team Attendance —
 *  Core 60 : 360 30 kept in proportion, so 2/3 and 1/3. */
export const CLEVEL_WEIGHTS = { core: 2 / 3, review: 1 / 3, attendance: 0 } as const;

/* ─── Core Performance (individual KPI) ─────────────────────────────────── */

export type CoreMonth = {
  month: string;
  actual: number | null;
  target: number | null;
  /** Goal copied from the latest earlier month because none was set for this month. */
  targetCarried: boolean;
  /** No number was recorded for a month that counts → shown and scored as 0 (owner 2026-12-04). */
  missing?: boolean;
  pct: number | null;
};

export type CoreQuarter = {
  q: 1 | 2 | 3 | 4;
  /** Sum or average of the months that have a number (TOPIC_RULES.agg). */
  actual: number | null;
  target: number | null;
  targetCarried: boolean;
  /** 0..1 — month topics: average of the monthly %, each capped at 100%. Quarter topics: quarter figure vs goal. */
  pct: number | null;
  months: CoreMonth[];
  /** Step-table scoring set for this quarter (KPI รายไตรมาส), shown as the rule. */
  steps?: { at: number; pct: number }[];
  /** Frozen when the quarter closed (10th of the following month). */
  closed?: boolean;
};

/** Per quarter, from the team's approved KPI set: goal (per month for monthly KPI, per quarter otherwise) + scoring. */
export type QuarterPlan = Map<number, { target: number | null; scoring: Scoring }>;

export type CoreRow = {
  topic: TopicDef;
  rule: TopicRule;
  months: CoreMonth[];
  quarters: CoreQuarter[];
  /** Average of the quarters' % (0..1). */
  avgPct: number | null;
};

export type CoreResult = {
  rows: CoreRow[];
  /** Year score 0..100 = simple average of every quarter's score so far, the open quarter included. */
  score: number | null;
  /** Quarter score 0..100 = simple average of that quarter's KPI % (user 2026-12-04). */
  quarters: { q: 1 | 2 | 3 | 4; score: number | null; closed: boolean }[];
};

/** Achievement 0..1 — capped at 100% (owner 2026-12-04: over-achieving a month does not lift other months). */
export function achievement(topic: TopicDef, actual: number | null, target: number | null): number | null {
  if (actual === null || target === null) return null;
  if (topic.direction === "down_good") {
    if (actual <= target) return 1;
    return actual > 0 ? Math.max(0, target / actual) : null;
  }
  if (target <= 0) return null;
  return Math.max(0, Math.min(actual / target, 1));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sum = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) : null);

/** Roll one topic's months into quarters (see TOPIC_RULES). */
export function buildCoreRow(
  topic: TopicDef,
  raw: { month: string; actual: number | null; target: number | null }[],
  year: number,
  /** Months that count for this person (inclusive): an empty one is scored as 0. */
  span?: { from: string; to: string },
  plan?: QuarterPlan,
  /** Months where the person already entered FULL_MONTH_KPIS numbers: a blank here is a replaced KPI, not a 0. */
  fullMonths?: Set<string>,
  /** Monthly totals judged as one quarter figure (sum ÷ quarter goal); otherwise each month's % is averaged. */
  sumByQuarter = true,
): CoreRow {
  const rule = TOPIC_RULES[topic.id];
  const byMonth = new Map(raw.map((r) => [r.month, r]));
  const months: CoreMonth[] = [];
  // each counted month's goal, also for months not closed yet (full-quarter goal for monthly totals)
  const monthGoal = new Map<string, number>();
  let lastTarget: number | null = null;
  const firstTarget = raw.map((r) => r.target).find((t) => t !== null) ?? topic.defaultGoal ?? null;
  // KPI counts from the month after joining; work the person did before that (their own totals,
  // e.g. quotations in the join month) is added to the first counted month (owner 2026-12-04).
  // Only months of the same quarter roll in (owner 2026-12-09: the quarter total is judged against
  // 3 × the monthly goal — work from an earlier quarter must not pad the next one), and a rolled month's
  // goal joins the quarter goal too (Q1 = 750,000 × 3).
  const rolls = !!span && rule.agg === "sum" && !rule.team;
  const qStart = span ? `${year}-${String((Math.ceil(Number(span.from.slice(5)) / 3) - 1) * 3 + 1).padStart(2, "0")}` : "";
  const rolled = rolls ? raw.filter((x) => x.month.startsWith(`${year}-`) && x.month >= qStart && x.month < span!.from && x.actual !== null) : [];
  const carry = rolled.reduce((a, x) => a + (x.actual as number), 0);
  const goalFrom = rolled.length ? rolled.map((x) => x.month).sort()[0] : span?.from;
  for (let m = 1; m <= 12; m++) {
    const mk = `${year}-${String(m).padStart(2, "0")}`;
    if (span && mk < span.from) {
      // before counting starts; a rolled month still lends its goal to the quarter goal
      if (goalFrom && mk >= goalFrom) {
        const g = byMonth.get(mk)?.target ?? (rule.period === "month" ? plan?.get(Math.ceil(m / 3))?.target ?? null : null) ?? firstTarget;
        if (g !== null) monthGoal.set(mk, g);
      }
      continue;
    }
    const r0 = byMonth.get(mk);
    const r = carry && mk === span!.from ? { month: mk, target: r0?.target ?? null, actual: (r0?.actual ?? 0) + carry } : r0;
    const own = r?.target ?? null;
    if (own !== null) lastTarget = own;
    const goal = own ?? (rule.period === "month" ? plan?.get(Math.ceil(m / 3))?.target ?? null : null) ?? lastTarget ?? firstTarget;
    if (goal !== null) monthGoal.set(mk, goal);
    const counts = !!span && !rule.emptyIsNa && mk >= span.from && mk <= span.to;
    // Quarter topics (QCS, Retention, campaigns, tax cap) are one figure per quarter: only a quarter
    // with no number at all scores 0, carried on its last counted month.
    const qOf = (k: string) => Math.ceil(Number(k.slice(5)) / 3);
    const quarterHasNumber = rule.period === "quarter" && raw.some((x) => x.actual !== null && x.month.slice(0, 4) === mk.slice(0, 4) && qOf(x.month) === qOf(mk));
    const lastCountedOfQuarter = (() => {
      const end = `${mk.slice(0, 4)}-${String(qOf(mk) * 3).padStart(2, "0")}`;
      return mk === (span && end > span.to ? span.to : end);
    })();
    const missing = counts && !fullMonths?.has(mk) && (r?.actual ?? null) === null && (rule.period === "month" || (!quarterHasNumber && lastCountedOfQuarter));
    const actual = missing ? 0 : r?.actual ?? null;
    if (actual === null && own === null) continue;
    // the person's own goal, else the quarter's KPI goal (monthly KPI), else the latest earlier goal
    const planTarget = rule.period === "month" ? plan?.get(Math.ceil(m / 3))?.target ?? null : null;
    const target = own ?? planTarget ?? (actual !== null ? lastTarget ?? firstTarget : null);
    months.push({ month: mk, actual, target, targetCarried: own === null && planTarget === null && target !== null, missing, pct: missing ? 0 : achievement(topic, actual, target) }); // empty = 0% (also for lower-is-better KPIs)
  }

  const last = (xs: number[]) => xs[xs.length - 1];
  const agg = rule.agg === "sum" ? sum : rule.agg === "last" ? last : rule.agg === "max" ? (xs: number[]) => (xs.length ? Math.max(...xs) : null) : avg;
  const quarters: CoreQuarter[] = ([1, 2, 3, 4] as const).flatMap((q) => {
    const qm = months.filter((m) => Math.ceil(Number(m.month.slice(5)) / 3) === q && m.actual !== null);
    if (!qm.length) return [];
    const empty = qm.every((m) => m.missing); // nothing entered for the quarter → 0%, whichever way the KPI points
    const actual = agg(qm.map((m) => m.actual as number));
    const targets = qm.map((m) => m.target).filter((t): t is number => t !== null);
    let target: number | null;
    let pct: number | null;
    const p = plan?.get(q);
    if (p?.scoring.kind === "steps") {
      // step table on the quarter figure; the goal shown is the 100% point
      const full = p.scoring.steps.filter((x) => x.pct >= 100).map((x) => x.at);
      target = p.target ?? (full.length ? (topic.direction === "down_good" ? Math.max(...full) : Math.min(...full)) : null);
      // Monthly KPIs: each month through the step table, then averaged (owner 2026-12-09, Recruiting Rate:
      // "คิดรายเดือน"); quarter KPIs (e.g. highest organic view) use the quarter figure.
      const steps = p.scoring.steps;
      pct = empty ? 0 : actual === null ? null
        : rule.period === "month" ? avg(qm.map((m) => (m.missing ? 0 : stepPct(m.actual as number, steps))))
        : stepPct(actual, steps);
      return [{ q, actual, target, targetCarried: false, pct, months: qm, steps: p.scoring.steps }];
    }
    if (rule.period === "quarter" && p?.target != null) {
      target = p.target;
      pct = achievement(topic, actual, target);
    } else if (rule.period === "quarter") {
      // The quarter goal is stored on every month of the quarter (e.g. 30 campaigns, 3,000 baht cap).
      target = targets.length ? (rule.agg === "avg" ? avg(targets) : targets[targets.length - 1]) : null;
      pct = achievement(topic, actual, target);
    } else if (rule.agg === "sum" && !sumByQuarter) {
      // Owner 2026-12-09: only AM, Creative Marketer and SP/SC are judged on the quarter total; every other
      // team's monthly KPI scores each month against its own goal (capped at 100%) and averages them.
      target = sum(targets);
      pct = avg(qm.map((m) => m.pct).filter((p): p is number => p !== null));
    } else if (rule.agg === "sum") {
      // Monthly totals: the quarter's figure against the whole quarter's goal (3 × monthly goal, or the
      // counted months only for someone who joined mid-quarter), even before every month is closed
      // (owner 2026-12-04: "เอาเป้า 180 เหมือน Q3", 91/180 = 51%).
      const goals = [1, 2, 3].map((i) => `${year}-${String((q - 1) * 3 + i).padStart(2, "0")}`).filter((mk) => !span || mk >= (goalFrom ?? span.from)).map((mk) => monthGoal.get(mk)).filter((t): t is number => t !== undefined);
      target = goals.length ? sum(goals) : agg(targets);
      pct = achievement(topic, actual, target);
    } else {
      target = agg(targets);
      pct = avg(qm.map((m) => m.pct).filter((p): p is number => p !== null));
    }
    return [{ q, actual, target, targetCarried: qm.some((m) => m.targetCarried), pct: empty ? 0 : pct, months: qm }];
  });

  return { topic, rule, months, quarters, avgPct: avg(quarters.map((x) => x.pct).filter((p): p is number => p !== null)) };
}

/**
 * Months of `year` that count for a person: from the month after their HR start month (same rule as
 * the syncs) to the last closed month — the previous month once books close (day 10), else the one before.
 */
export function countedSpan(year: number, hireDate: string | null, today = bangkokToday()): { from: string; to: string } | undefined {
  const [ty, tm, td] = today.split("-").map(Number);
  let y = ty, m = tm - (td >= 10 ? 1 : 2);
  while (m < 1) { m += 12; y--; }
  const to = y > year ? `${year}-12` : `${y}-${String(m).padStart(2, "0")}`;
  let from = `${year}-01`;
  if (hireDate) {
    let hy = Number(hireDate.slice(0, 4)), hm = Number(hireDate.slice(5, 7)) + 1;
    if (hm > 12) { hm = 1; hy++; }
    const after = `${hy}-${String(hm).padStart(2, "0")}`;
    if (after > from) from = after;
  }
  // from > to = joined too recently: nothing counts yet, and months before `from` stay hidden
  return to.startsWith(String(year)) ? { from, to } : undefined;
}

export async function getCorePerformance(employeeId: number, year: number, opts: { live?: boolean } = {}): Promise<CoreResult> {
  const sql = getSql();
  const like = `${year}-%`;
  const rows = await sql<{ topic: string; month_key: string; actual: number | null; target: number | null }[]>`
    SELECT COALESCE(a.topic, t.topic) AS topic, COALESCE(a.month_key, t.month_key) AS month_key,
           a.value::float AS actual, t.value::float AS target
    FROM (SELECT * FROM kpi_actuals WHERE employee_id = ${employeeId} AND month_key LIKE ${like}) a
    FULL OUTER JOIN (SELECT * FROM kpi_targets WHERE employee_id = ${employeeId} AND month_key LIKE ${like}) t
      ON a.topic = t.topic AND a.month_key = t.month_key
    ORDER BY 1, 2
  `;

  const raw = new Map<string, { month: string; actual: number | null; target: number | null }[]>();
  for (const r of rows) {
    if (!TOPICS.some((t) => t.id === r.topic)) continue;
    const list = raw.get(r.topic) ?? [];
    list.push({ month: r.month_key, actual: r.actual, target: r.target });
    raw.set(r.topic, list);
  }
  // Every assigned topic shows, and each counted month without a number is 0 (owner 2026-12-04:
  // "ทำให้เต็มทั้งปี และ ช่องว่างคือ 0"). Counted = month after the HR start month … last closed month.
  const [emp] = await sql<{ email: string; team_id: string; topics_json: string | null }[]>`
    SELECT email, team_id, topics_json FROM employees WHERE id = ${employeeId}`;
  let assigned: KpiTopic[] = [];
  try { assigned = (JSON.parse(emp?.topics_json ?? "[]") as KpiTopic[]).filter((t) => TOPIC_MAP[t]); } catch {}
  if (!assigned.length && emp) assigned = defaultTopicsForTeam(emp.team_id);
  const hr = emp && hrConfigured() ? await getHrEmployeeByEmail(emp.email).catch(() => null) : null;
  const span = countedSpan(year, hr?.hire_date ?? null);
  const plans = emp ? await quarterPlans(emp.team_id, year) : new Map<string, QuarterPlan>();
  // Guard for changed KPIs (owner 2026-12-09): everyone reports 3 KPIs a month. A month that already has
  // 3 numbers is complete, so a blank old topic there is not scored as 0; under 3 means one was skipped.
  const filled = new Map<string, number>();
  for (const list of raw.values()) for (const x of list) if (x.actual !== null) filled.set(x.month, (filled.get(x.month) ?? 0) + 1);
  const fullMonths = new Set([...filled].filter(([, n]) => n >= FULL_MONTH_KPIS).map(([m]) => m));
  // Keep the KPI sheet's topic order.
  const out = TOPICS.filter((t) => raw.has(t.id) || assigned.includes(t.id) || plans.has(t.id))
    .map((t) => buildCoreRow(t, raw.get(t.id) ?? [], year, span, plans.get(t.id), fullMonths, QUARTER_SUM_TEAMS.has(emp?.team_id ?? "")));

  // Closed quarters show the numbers frozen at closing (quarter-close.ts).
  const closedQs = new Set<number>();
  if (!opts.live) {
    const frozen = await frozenQuarters(employeeId, year);
    for (const f of frozen) {
      closedQs.add(f.quarter);
      let row = out.find((r) => r.topic.id === f.topic);
      if (!row) {
        const td = TOPIC_MAP[f.topic as KpiTopic];
        if (!td) continue;
        row = buildCoreRow(td, [], year);
        out.push(row);
      }
      row.quarters = [...row.quarters.filter((x) => x.q !== f.quarter), { ...(f.data as CoreQuarter), closed: true }].sort((a, b) => a.q - b.q);
      row.avgPct = avg(row.quarters.map((x) => x.pct).filter((p): p is number => p !== null));
    }
    for (const q of await closedQuarterSet(year)) closedQs.add(q);
    // a closed quarter shows only what was frozen
    for (const row of out) row.quarters = row.quarters.filter((x) => !closedQs.has(x.q) || x.closed);
  }
  // A quarter shows and scores only the KPIs approved for that quarter (owner 2026-12-04: AM Q1–Q2 use
  // Churn, so Retention must not exist there). A quarter with no approved set uses the nearest one.
  const setOf = quarterTopicSets(plans);
  for (const row of out) row.quarters = row.quarters.filter((x) => !setOf(x.q) || setOf(x.q)!.has(row.topic.id));
  for (const row of out) row.avgPct = avg(row.quarters.map((x) => x.pct).filter((p): p is number => p !== null));
  const kept = out.filter((row) => row.quarters.length || ([1, 2, 3, 4] as const).some((q) => !setOf(q) || setOf(q)!.has(row.topic.id)));
  out.length = 0; out.push(...kept);
  out.sort((a, b) => TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic));

  const quarters = ([1, 2, 3, 4] as const).map((q) => {
    const ps = out.map((r) => r.quarters.find((x) => x.q === q)?.pct).filter((p): p is number => typeof p === "number");
    return { q, score: ps.length ? Math.min(100, (ps.reduce((a, b) => a + b, 0) / ps.length) * 100) : null, closed: closedQs.has(q) };
  });
  // simple average of every quarter shown, the open one included (owner 2026-12-04: 76, 87, 79, 52 → 73.5)
  const pick = quarters.filter((x) => x.score !== null).map((x) => x.score as number);
  const score = pick.length ? pick.reduce((a, b) => a + b, 0) / pick.length : null;
  return { rows: out, score, quarters };
}

/** Quarter → topics set for it; a quarter with none borrows the nearest earlier (else later) quarter. */
export function quarterTopicSets(plans: Map<string, QuarterPlan>): (q: number) => Set<string> | null {
  const by = new Map<number, Set<string>>();
  for (const [topic, m] of plans) for (const q of m.keys()) (by.get(q) ?? by.set(q, new Set()).get(q)!).add(topic);
  return (q) => {
    for (const x of [q, q - 1, q - 2, q - 3, q + 1, q + 2, q + 3]) if (by.get(x)?.size) return by.get(x)!;
    return null;
  };
}

/** Approved KPI set of a team for the year → topic → quarter → goal + scoring. */
export async function quarterPlans(teamId: string, year: number): Promise<Map<string, QuarterPlan>> {
  const out = new Map<string, QuarterPlan>();
  const rows = await getSql()<{ topic: string; quarter: number; target: number | null; scoring: unknown }[]>`
    SELECT topic, quarter, target::float AS target, scoring FROM kpi_setup
    WHERE team_id = ${teamId} AND year = ${year} AND status = 'approved' AND topic IS NOT NULL`.catch(() => []);
  for (const r of rows) {
    const m = out.get(r.topic) ?? new Map();
    m.set(r.quarter, { target: r.target, scoring: parseScoring(r.scoring) });
    out.set(r.topic, m);
  }
  return out;
}

/* ─── Performance 360 (from HR) ─────────────────────────────────────────── */

/** HR review scores are on a 1–5 scale → 0..100. */
export function reviewTo100(score: number | null): number | null {
  return score === null || score === undefined ? null : Math.max(0, Math.min(100, (score / 5) * 100));
}

export function latestReview(scores: HrReviewScore[]): HrReviewScore | null {
  return scores.find((s) => s.overall_score !== null) ?? null;
}

/* ─── Team Attendance (from HR) ─────────────────────────────────────────── */

export type AttendanceRow = {
  employee: HrEmployee;
  verbal: number;
  written: number;
  /** Meetings counted / meetings with camera on > 70% (null = no Meet data). */
  camera: { meetings: number; cameraOn: number } | null;
  result: AttendanceResult;
};

export async function getAttendanceRows(year: number, only?: HrEmployee): Promise<AttendanceRow[]> {
  const today = bangkokToday();
  const asOf = `${year}-12-31` < today ? `${year}-12-31` : today;
  const from = `${year}-01-01`;
  const [employees, office, warnings, trackingStart, camera] = await Promise.all([
    only ? Promise.resolve([only]) : listHrEmployees(),
    officeDayCounts(from, asOf),
    warningsBetween(from, `${year}-12-31`),
    officeTrackingStart(),
    cameraStatsByEmail(year).catch((e) => {
      console.error("camera stats", e);
      return new Map<string, { meetings: number; cameraOn: number }>();
    }),
  ]);
  return employees.map((e) => {
    const mine = warnings.filter((w) => w.employee_id === e.id);
    const verbal = mine.filter((w) => w.template_code === "verbal_warning").length;
    const written = mine.filter((w) => w.template_code === "written_warning").length;
    const c = camera.get(e.email.toLowerCase());
    const cam = c && c.meetings > 0 ? c : null;
    return {
      employee: e,
      verbal,
      written,
      camera: cam,
      result: scoreAttendance({
        year,
        asOf,
        hireDate: e.hire_date,
        trackingStart,
        requiredDaysPerWeek: e.required_office_days ?? 1,
        officeDays: office.get(e.id) ?? 0,
        verbalWarnings: verbal,
        writtenWarnings: written,
        camera: cam,
      }),
    };
  });
}

/* ─── Everything for one person ─────────────────────────────────────────── */

export type MyPerformance = {
  hr: HrEmployee | null;
  hrError: string | null;
  core: CoreResult | null;
  review: HrReviewScore | null;
  reviewScore: number | null;
  attendance: AttendanceRow | null;
  attendanceScore: number | null; // 0..100
  total: number | null;
  /** Set for a C-Level: Core is the score of the teams they own and attendance does not count. */
  clevel: { teamScore: number | null; status: "bonus" | "pending" | "no"; fails: string[] } | null;
  weights: { core: number; review: number; attendance: number };
};

export async function getMyPerformance(
  email: string,
  employeeId: number | null,
  year: number
): Promise<MyPerformance> {
  // Core P and the HR reads are independent: start Core P now, await it last.
  const corePromise = employeeId ? getCorePerformance(employeeId, year) : Promise.resolve(null);

  let hr: HrEmployee | null = null;
  let hrError: string | null = null;
  let review: HrReviewScore | null = null;
  let attendance: AttendanceRow | null = null;

  if (!hrConfigured()) {
    hrError = "ยังไม่ได้เชื่อมต่อระบบ HR";
  } else {
    try {
      hr = await getHrEmployeeByEmail(email);
      if (hr) {
        const [scores, rows] = await Promise.all([reviewScores(hr.id), getAttendanceRows(year, hr)]);
        review = latestReview(scores);
        attendance = rows[0] ?? null;
      } else {
        hrError = `ไม่พบอีเมล ${email} ในระบบ HR`;
      }
    } catch (e) {
      console.error("HR read failed", e);
      hrError = "อ่านข้อมูลจากระบบ HR ไม่สำเร็จ";
    }
  }

  const core = await corePromise;
  const reviewScore = reviewTo100(review?.overall_score ?? null);
  const attendanceScore = attendance?.result.total != null ? attendance.result.total * 10 : null;

  let clevel: MyPerformance["clevel"] = null;
  if (employeeId) {
    const [me] = await getSql()<{ c: boolean }[]>`SELECT COALESCE(is_c_level, false) AS c FROM employees WHERE id = ${employeeId}`;
    if (me?.c) {
      const { getClevelPerformance } = await import("./clevel"); // dynamic: clevel.ts imports this file
      const row = (await getClevelPerformance(year)).rows.find((r) => r.id === employeeId);
      clevel = { teamScore: row?.teamScore ?? null, status: row?.status ?? "pending", fails: row?.fails ?? [] };
    }
  }
  const weights = clevel ? CLEVEL_WEIGHTS : WEIGHTS;
  const coreScore = clevel ? clevel.teamScore : core?.score ?? null;

  const parts: [number | null, number][] = [
    [coreScore, weights.core],
    [reviewScore, weights.review],
    ...(clevel ? [] : [[attendanceScore, weights.attendance] as [number | null, number]]),
  ];
  const total = parts.every(([s]) => s === null)
    ? null
    : parts.reduce((sum, [s, w]) => sum + (s ?? 0) * w, 0);

  return { hr, hrError, core, review, reviewScore, attendance, attendanceScore, total, clevel, weights: { ...weights } };
}

