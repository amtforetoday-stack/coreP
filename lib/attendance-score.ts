/**
 * Team Attendance — scored out of 10.
 *
 *  • Camera (5 pts): meetings with camera on > 70% of the time ÷ all meetings × 5.
 *    Source: Google Meet (phase 2) — null until connected.
 *  • Office (5 pts): strict office days ÷ required office days × 5 (capped).
 *    Required = required_office_days per week × 52 for the year
 *    (pro-rated by weeks elapsed / since hire date while the year is running).
 *  • Deductions: verbal warning −1, written warning −3. Floor 0.
 *
 * While camera data is missing, the office part is scaled to the full 10 so the
 * score is not artificially halved — see `cameraPending`.
 */

export const CAMERA_POINTS = 5;
export const OFFICE_POINTS = 5;
export const WARNING_DEDUCTION = { verbal_warning: 1, written_warning: 3 } as const;
export const WEEKS_PER_YEAR = 52;

export type AttendanceInput = {
  year: number;
  asOf: string; // YYYY-MM-DD (Bangkok)
  hireDate: string | null;
  /** First day the HR check-in system has data; days before it are not required. */
  trackingStart?: string | null;
  requiredDaysPerWeek: number;
  officeDays: number;
  verbalWarnings: number;
  writtenWarnings: number;
  /** null = no Google Meet data yet. */
  camera: { meetings: number; cameraOn: number } | null;
};

export type AttendanceResult = {
  weeksCounted: number;
  requiredToDate: number;
  requiredFullYear: number;
  officeDays: number;
  officePct: number | null; // 0..1
  officeScore: number | null; // 0..5
  cameraPct: number | null;
  cameraScore: number | null; // 0..5
  cameraPending: boolean;
  deduction: number;
  total: number | null; // 0..10
};

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

export function countedWeeks(year: number, asOf: string, hireDate: string | null, trackingStart?: string | null): number {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const start = [yearStart, hireDate, trackingStart].filter((d): d is string => !!d).sort().pop()!;
  const end = asOf < yearEnd ? asOf : yearEnd;
  if (end < start) return 0;
  const weeks = Math.floor((daysBetween(start, end) + 1) / 7);
  return Math.min(weeks, WEEKS_PER_YEAR);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function scoreAttendance(i: AttendanceInput): AttendanceResult {
  const weeks = countedWeeks(i.year, i.asOf, i.hireDate, i.trackingStart);
  const perWeek = Math.max(0, i.requiredDaysPerWeek);
  const requiredToDate = perWeek * weeks;
  const requiredFullYear = perWeek * countedWeeks(i.year, `${i.year}-12-31`, i.hireDate, i.trackingStart);

  let officePct: number | null = null;
  if (perWeek === 0) officePct = 1; // no office requirement → full marks
  else if (requiredToDate > 0) officePct = Math.min(1, i.officeDays / requiredToDate);
  const officeScore = officePct === null ? null : round1(officePct * OFFICE_POINTS);

  let cameraPct: number | null = null;
  if (i.camera) cameraPct = i.camera.meetings > 0 ? Math.min(1, i.camera.cameraOn / i.camera.meetings) : 1;
  const cameraScore = cameraPct === null ? null : round1(cameraPct * CAMERA_POINTS);

  const deduction =
    i.verbalWarnings * WARNING_DEDUCTION.verbal_warning +
    i.writtenWarnings * WARNING_DEDUCTION.written_warning;

  let total: number | null = null;
  if (officeScore !== null) {
    const base = cameraScore === null ? officeScore * 2 : officeScore + cameraScore;
    total = Math.max(0, round1(base - deduction));
  }

  return {
    weeksCounted: weeks,
    requiredToDate,
    requiredFullYear,
    officeDays: i.officeDays,
    officePct,
    officeScore,
    cameraPct,
    cameraScore,
    cameraPending: cameraScore === null,
    deduction,
    total,
  };
}

/** Today's date in Bangkok as YYYY-MM-DD. */
export function bangkokToday(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
}
