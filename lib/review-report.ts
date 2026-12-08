/**
 * 360 report (radar + strengths / development areas / blind spots). Pure — used by the
 * leadership summary page and by the demo. "Others" = everyone except the person themself.
 */
import type { JobLevel } from "./job-profile";
import { AXIS_LABEL, type QAxis } from "./review-question-bank";
import type { ReviewType } from "./review-constants";

export type ReportAnswer = {
  type: ReviewType;
  code: string;
  axis: QAxis | null;
  prompt: string;
  /** effective rating (after the "1/4/5 needs a reason" rule and any override) */
  rating: number;
  comment: string | null;
  countsInScore: boolean;
  anchors?: Record<string, string> | null;
  section?: string | null;
};

export type ReportItem = {
  code: string;
  axis: QAxis;
  prompt: string;
  others: number | null;
  self: number | null;
  n: number;
  evidence: string | null;
  /** what a 5 looks like (or the next level's bar for role questions) */
  nextStep: string | null;
};

export type ReportAxis = { axis: QAxis; label: string; others: number | null; self: number | null; n: number };

export type Report = {
  axes: ReportAxis[];
  items: ReportItem[];
  strengths: ReportItem[];
  develop: ReportItem[];
  blindSpots: ReportItem[];
  hiddenStrengths: ReportItem[];
};

const RADAR_AXES: QAxis[] = ["integrity", "communication", "accountability", "role", "leadership"];
/** An item needs this many answers from others before it can be called a strength or a gap. */
export const MIN_OTHERS = 2;
const GAP = 1;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r2 = (x: number | null) => (x == null ? null : Math.round(x * 100) / 100);
const NEXT: Record<JobLevel, JobLevel | null> = { L1: "L2", L2: "L3", L3: "L4", L4: null };

export function buildReport(answers: ReportAnswer[], level: JobLevel | null): Report {
  const scored = answers.filter((a) => a.countsInScore && a.axis && RADAR_AXES.includes(a.axis));
  const isSelf = (a: ReportAnswer) => a.type === "self";

  const axes: ReportAxis[] = RADAR_AXES.map((axis) => {
    const xs = scored.filter((a) => a.axis === axis);
    const o = xs.filter((a) => !isSelf(a));
    return { axis, label: AXIS_LABEL[axis], others: r2(mean(o.map((a) => a.rating))), self: r2(mean(xs.filter(isSelf).map((a) => a.rating))), n: o.length };
  }).filter((x) => x.others != null || x.self != null);

  const codes = [...new Set(scored.map((a) => a.code))];
  const items: ReportItem[] = codes.map((code) => {
    const xs = scored.filter((a) => a.code === code);
    const o = xs.filter((a) => !isSelf(a));
    // Wording differs per form (e.g. the reports' version); show the version others answered.
    const ref = o[0] ?? xs[0];
    const best = o.filter((a) => a.rating >= 4 && a.comment?.trim()).sort((a, b) => b.rating - a.rating)[0];
    const an = ref.anchors ?? {};
    const nextLevel = level ? NEXT[level] : null;
    const nextStep = ref.section === "B" ? (nextLevel ? an[nextLevel] : an.L4) || null : an["5"] || null;
    return {
      code,
      axis: ref.axis!,
      prompt: ref.prompt,
      others: r2(mean(o.map((a) => a.rating))),
      self: r2(mean(xs.filter(isSelf).map((a) => a.rating))),
      n: o.length,
      evidence: best?.comment?.trim() ?? null,
      nextStep,
    };
  });

  const ranked = items.filter((i) => i.others != null && i.n >= MIN_OTHERS).sort((a, b) => b.others! - a.others!);
  const strengths = ranked.filter((i) => i.others! >= 3.5).slice(0, 3);
  const develop = [...ranked].reverse().filter((i) => !strengths.includes(i) && i.others! < 3.5).slice(0, 3);
  const withSelf = ranked.filter((i) => i.self != null);
  const blindSpots = withSelf.filter((i) => i.self! - i.others! >= GAP).sort((a, b) => b.self! - b.others! - (a.self! - a.others!)).slice(0, 3);
  const hiddenStrengths = withSelf.filter((i) => i.others! - i.self! >= GAP).sort((a, b) => b.others! - b.self! - (a.others! - a.self!)).slice(0, 3);

  return { axes, items, strengths, develop, blindSpots, hiddenStrengths };
}
