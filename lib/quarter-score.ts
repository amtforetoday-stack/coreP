/**
 * How a KPI's quarter figure becomes a % (user 2026-12-04: "สุดท้ายต้องตีเป็น % คิดจากเป้า · เป้าบาง Q เปลี่ยน").
 * Set per team × quarter × KPI on the KPI รายไตรมาส page:
 *   ratio — actual ÷ goal (down_good: goal ÷ actual), each month capped at 100%, quarter = average.
 *   steps — the quarter figure is placed on a step table, e.g. Tax penalty
 *           3,000 → 100% · 4,000 → 50% · 5,000 → 0%; values in between are pro-rated (บัญญัติไตรยางศ์),
 *           beyond the ends take the end %.
 * Shared by server + client (no imports with side effects).
 */

export type Step = { at: number; pct: number };
export type Scoring = { kind: "ratio" } | { kind: "steps"; steps: Step[] };

export const RATIO: Scoring = { kind: "ratio" };

/** "3000=100, 4000=50, 5000=0" → steps (sorted by value). null when malformed. */
export function parseSteps(text: string): Step[] | null {
  // pairs "value=pct"; thousands commas allowed inside the value ("3,000=100, 4,000=50")
  const pairs = [...text.matchAll(/(-?\d[\d,]*(?:\.\d+)?)\s*(?:฿|บาท)?\s*[=:→>]+\s*(-?\d+(?:\.\d+)?)\s*%?/g)];
  const rest = text.replace(/(-?\d[\d,]*(?:\.\d+)?)\s*(?:฿|บาท)?\s*[=:→>]+\s*(-?\d+(?:\.\d+)?)\s*%?/g, "").replace(/[\s,;]/g, "");
  if (pairs.length < 2 || rest) return null;
  const steps: Step[] = pairs.map((m) => ({ at: Number(m[1].replace(/,/g, "")), pct: Number(m[2]) }));
  if (steps.some((x) => !Number.isFinite(x.at) || x.pct < 0 || x.pct > 100)) return null;
  steps.sort((a, b) => a.at - b.at);
  if (new Set(steps.map((x) => x.at)).size !== steps.length) return null;
  return steps;
}

export function formatSteps(steps: Step[]): string {
  return steps.map((s) => `${s.at.toLocaleString("en-US")}=${s.pct}`).join(", ");
}

/** 0..1 for a value on the step table (linear between points, flat beyond the ends). */
export function stepPct(value: number, steps: Step[]): number {
  if (!steps.length) return 0;
  const s = [...steps].sort((a, b) => a.at - b.at);
  if (value <= s[0].at) return s[0].pct / 100;
  if (value >= s[s.length - 1].at) return s[s.length - 1].pct / 100;
  for (let i = 1; i < s.length; i++) {
    if (value <= s[i].at) {
      const a = s[i - 1], b = s[i];
      return (a.pct + ((value - a.at) / (b.at - a.at)) * (b.pct - a.pct)) / 100;
    }
  }
  return 0;
}

export function parseScoring(raw: unknown): Scoring {
  const o = (typeof raw === "string" ? safeJson(raw) : raw) as { kind?: string; steps?: Step[] } | null;
  if (o?.kind === "steps" && Array.isArray(o.steps) && o.steps.length >= 2) return { kind: "steps", steps: o.steps.map((x) => ({ at: Number(x.at), pct: Number(x.pct) })) };
  return RATIO;
}

function safeJson(s: string) { try { return JSON.parse(s); } catch { return null; } }

/** 10th of the month after the quarter ends, 00:00 Bangkok — the quarter closes (numbers freeze) then. */
export function quarterCloseAt(year: number, q: number): Date {
  const m = q * 3 + 1; // month after the quarter (1-based), may be 13
  const y = m > 12 ? year + 1 : year;
  const mm = String(m > 12 ? 1 : m).padStart(2, "0");
  return new Date(`${y}-${mm}-10T00:00:00+07:00`);
}
