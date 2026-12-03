/**
 * Quarterly KPI rules (shared by server + client).
 *  · KPI targets for a quarter are set/edited until day 10, 18:30 (Bangkok) of the quarter's first month.
 *  · After that the quarter is locked; a mid-quarter KPI change is still possible for admin/executive,
 *    but only with a written reason, and every change is logged (kpi_target_changes).
 *  · Topics computed from PEAK (AUTO_TOPICS) are not edited here — their goal comes from the source.
 */

export type Quarter = 1 | 2 | 3 | 4;

export const AUTO_TOPICS: Record<string, string> = {
  management_fee: "เป้า + ยอดจาก AM Core Perf (PEAK) อัตโนมัติ",
  marketing_leads: "เป้า + ยอดจาก Weenio (KPI - Lead) อัตโนมัติ",
  marketing_get_brief: "เป้า + ยอดจาก Weenio (KPI - Get Brief) อัตโนมัติ",
};

export function quarterMonthKeys(year: number, q: Quarter): string[] {
  const first = (q - 1) * 3 + 1;
  return [0, 1, 2].map((i) => `${year}-${String(first + i).padStart(2, "0")}`);
}

/** Day 10, 18:30 Asia/Bangkok of the quarter's first month. */
export function quarterLockAt(year: number, q: Quarter): Date {
  const mm = String((q - 1) * 3 + 1).padStart(2, "0");
  return new Date(`${year}-${mm}-10T18:30:00+07:00`);
}

export function isQuarterLocked(year: number, q: Quarter, now: Date = new Date()): boolean {
  return now.getTime() >= quarterLockAt(year, q).getTime();
}

export function quarterOfMonthKey(mk: string): { year: number; q: Quarter } {
  const [y, m] = mk.split("-").map(Number);
  return { year: y, q: (Math.floor((m - 1) / 3) + 1) as Quarter };
}

/** The quarter people are working on now (Bangkok time). */
export function currentQuarter(now: Date = new Date()): { year: number; q: Quarter } {
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  return { year: bkk.getUTCFullYear(), q: (Math.floor(bkk.getUTCMonth() / 3) + 1) as Quarter };
}

export function formatLockAt(d: Date): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}
