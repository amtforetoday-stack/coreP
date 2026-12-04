import { getSql } from "./pg";
import { cameraStatsByEmail } from "./meet";
import { TOPICS, type TopicDef } from "./kpi";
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

/** Overall weights for My Performance (must add up to 1). */
export const WEIGHTS = { core: 0.6, review: 0.3, attendance: 0.1 } as const;

/* ─── Core Performance (individual KPI) ─────────────────────────────────── */

export type CoreRow = {
  topic: TopicDef;
  months: { month: string; actual: number | null; target: number | null; pct: number | null }[];
  avgPct: number | null;
};

export type CoreResult = { rows: CoreRow[]; score: number | null };

/** Achievement of one month, 0..1.2 (up_good) or 0..1 (down_good). */
export function achievement(topic: TopicDef, actual: number | null, target: number | null): number | null {
  if (actual === null || target === null || target <= 0) return null;
  if (topic.direction === "down_good") return actual <= target ? 1 : Math.max(0, target / actual);
  return Math.min(actual / target, 1.2);
}

export async function getCorePerformance(employeeId: number, year: number): Promise<CoreResult> {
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

  const byTopic = new Map<string, CoreRow>();
  for (const r of rows) {
    const def = TOPICS.find((t) => t.id === r.topic);
    if (!def) continue;
    const row = byTopic.get(r.topic) ?? { topic: def, months: [], avgPct: null };
    row.months.push({ month: r.month_key, actual: r.actual, target: r.target, pct: achievement(def, r.actual, r.target) });
    byTopic.set(r.topic, row);
  }

  const all: number[] = [];
  for (const row of byTopic.values()) {
    const pcts = row.months.map((m) => m.pct).filter((p): p is number => p !== null);
    row.avgPct = pcts.length ? pcts.reduce((s, p) => s + p, 0) / pcts.length : null;
    if (row.avgPct !== null) all.push(row.avgPct);
  }
  const score = all.length ? Math.min(100, (all.reduce((s, p) => s + p, 0) / all.length) * 100) : null;
  return { rows: [...byTopic.values()], score };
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
  const coreScore = core?.score ?? null;

  const parts: [number | null, number][] = [
    [coreScore, WEIGHTS.core],
    [reviewScore, WEIGHTS.review],
    [attendanceScore, WEIGHTS.attendance],
  ];
  const total = parts.every(([s]) => s === null)
    ? null
    : parts.reduce((sum, [s, w]) => sum + (s ?? 0) * w, 0);

  return { hr, hrError, core, review, reviewScore, attendance, attendanceScore, total };
}
