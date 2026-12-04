/**
 * One fixed template for writing a KPI (owner 2026-12-04: "เขียนออกมาใน template เดียวกันชัดเจน").
 * The measurement and formula texts are built from these parts, and parsed back when editing.
 */
export const UNITS = { currency: "จำนวนเงิน (บาท)", percent: "เปอร์เซ็นต์ (%)", number: "จำนวน" } as const;
export const DIRS = { up: "ยิ่งมากยิ่งดี", down: "ยิ่งน้อยยิ่งดี" } as const;
export const PERIODS = { month: "วัดรายเดือน", quarter: "วัดเป็นไตรมาส" } as const;
export const AGGS = { sum: "รวม 3 เดือน", avg: "เฉลี่ย 3 เดือน", last: "ใช้เดือนล่าสุด" } as const;
export const SOURCES = ["PEAK", "PARC", "Google Sheet", "Core P", "กรอกเองพร้อมหลักฐาน"];

export type KpiTemplate = {
  unit: keyof typeof UNITS;
  dir: keyof typeof DIRS;
  period: keyof typeof PERIODS;
  agg: keyof typeof AGGS;
  /** what is counted / how, e.g. "ยอด Invoice SEO ก่อน VAT − ใบลดหนี้" */
  calc: string;
  /** where the number comes from */
  source: string;
};

const SRC = " · ที่มา: ";

export function buildMeasure(t: KpiTemplate): string {
  return [UNITS[t.unit], DIRS[t.dir], PERIODS[t.period], ...(t.period === "month" ? [`ไตรมาส = ${AGGS[t.agg]}`] : [])].join(" · ");
}

export function buildFormula(t: KpiTemplate): string {
  return t.source.trim() ? `${t.calc.trim()}${SRC}${t.source.trim()}` : t.calc.trim();
}

/** Read the parts back from saved texts (older free-text rows fall back to sensible defaults). */
export function parseTemplate(measure: string, formula: string): KpiTemplate {
  const m = measure ?? "";
  const unit = m.includes("บาท") ? "currency" : m.includes("%") || m.includes("เปอร์เซ็นต์") ? "percent" : "number";
  const dir = m.includes("น้อยยิ่งดี") || m.includes("ไม่เกิน") ? "down" : "up";
  const period = m.includes("รายเดือน") ? "month" : m.includes("ไตรมาส") ? "quarter" : "month";
  const agg = m.includes("เฉลี่ย") ? "avg" : m.includes("ล่าสุด") ? "last" : "sum";
  const i = (formula ?? "").lastIndexOf(SRC);
  return { unit, dir, period, agg, calc: i >= 0 ? formula.slice(0, i) : formula ?? "", source: i >= 0 ? formula.slice(i + SRC.length) : "" };
}

/** Goal with its unit and per-month / per-quarter, e.g. "375,000 บาท / เดือน". */
export function targetLabel(target: number | null, t: Pick<KpiTemplate, "unit" | "period">): string {
  if (target === null) return "เป้าของแต่ละคน";
  const n = target.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const v = t.unit === "currency" ? `${n} บาท` : t.unit === "percent" ? `${n}%` : n;
  return `${v} / ${t.period === "month" ? "เดือน" : "ไตรมาส"}`;
}
