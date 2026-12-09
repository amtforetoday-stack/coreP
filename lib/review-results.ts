import { getSql } from "./pg";
import type { ReviewType } from "./review-constants";
import { buildReport, type Report, type ReportAnswer } from "./review-report";
import { subjectProfile } from "./review-questions";
import { familyLabel, levelLabel } from "./job-profile";
import type { QAxis } from "./review-question-bank";

/** One person's score in a closed cycle: raw = computed from answers, final = after HR + C-level calibration. */
export type FinalScore = {
  subject_id: number;
  raw: number | null;
  final: number | null;
  calibrated: boolean;
  reason: string | null;
  updated_by: string | null;
  per_review_type: Partial<Record<ReviewType, number>>;
};

export async function finalScores(cycleId: string): Promise<FinalScore[]> {
  return getSql()<FinalScore[]>`
    SELECT s.subject_id::int, s.overall_score::float8 AS raw,
           coalesce(c.final_score, s.overall_score)::float8 AS final,
           (c.subject_id IS NOT NULL) AS calibrated, c.reason, c.updated_by,
           coalesce(s.per_review_type, '{}'::jsonb) AS per_review_type
    FROM review_summaries s
    LEFT JOIN review_calibrations c ON c.cycle_id = s.cycle_id AND c.subject_id = s.subject_id
    WHERE s.cycle_id = ${cycleId}`;
}

export type SubjectResult = {
  score: FinalScore;
  submittedByType: Partial<Record<ReviewType, number>>;
  report: Report;
  levelNote: string | null;
};

/** Everything the result view needs for one person (null when nobody reviewed them). */
export async function subjectResult(cycleId: string, subjectId: number): Promise<SubjectResult | null> {
  const sql = getSql();
  const score = (await finalScores(cycleId)).find((s) => s.subject_id === subjectId);
  if (!score) return null;
  const asgs = await sql<{ id: string; review_type: ReviewType }[]>`
    SELECT id::text, review_type::text FROM review_assignments
    WHERE cycle_id = ${cycleId} AND subject_id = ${subjectId} AND submitted_at IS NOT NULL`;
  const submittedByType: Partial<Record<ReviewType, number>> = {};
  for (const a of asgs) submittedByType[a.review_type] = (submittedByType[a.review_type] ?? 0) + 1;
  const [rows, profile] = await Promise.all([
    asgs.length
      ? sql<{ review_type: ReviewType; code: string | null; question_id: string; axis: QAxis | null; section: string | null; prompt_th: string; anchors: Record<string, string> | null; counts_in_score: boolean; er: number; comment: string | null }[]>`
          SELECT ra.review_type::text, q.code, q.id::text AS question_id, q.axis, q.section, q.prompt_th, q.anchors, q.counts_in_score,
                 coalesce(a.override_rating, a.effective_rating) AS er, a.comment
          FROM review_answers a
          JOIN review_assignments ra ON ra.id = a.assignment_id
          JOIN review_questions q ON q.id = a.question_id
          WHERE ra.id = ANY(${asgs.map((a) => a.id)}::uuid[]) AND coalesce(a.override_rating, a.effective_rating) IS NOT NULL`
      : Promise.resolve([]),
    subjectProfile(subjectId),
  ]);
  // Upward answers count only with 3+ direct reports answering (anonymity).
  const fewUpward = (submittedByType.upward ?? 0) < 3;
  const report = buildReport(
    rows.filter((r) => !(fewUpward && r.review_type === "upward")).map(
      (r): ReportAnswer => ({
        type: r.review_type, code: r.code ?? r.question_id, axis: r.axis, prompt: r.prompt_th, rating: r.er,
        comment: r.comment, countsInScore: r.counts_in_score, anchors: r.anchors, section: r.section,
      }),
    ),
    profile.level,
  );
  const levelNote = profile.family ? `${familyLabel(profile.family)} · ${levelLabel(profile.level)}` : null;
  return { score, submittedByType, report, levelNote };
}

/** Same bands as scoreTier — for distributions. */
export const TIERS = [
  { key: "5", label: "เป็นแบบอย่าง", min: 4.5, color: "#1f8a4c" },
  { key: "4", label: "เกินความคาดหวัง", min: 3.5, color: "#257de0" },
  { key: "3", label: "ตามความคาดหวัง", min: 2.5, color: "#8a8780" },
  { key: "2", label: "ยังไม่สม่ำเสมอ", min: 1.5, color: "#e0a325" },
  { key: "1", label: "ต่ำกว่าความคาดหวังมาก", min: 0, color: "#d64545" },
] as const;

export function tierOf(score: number) {
  return TIERS.find((t) => score >= t.min) ?? TIERS[TIERS.length - 1];
}

/** Closed real cycles, newest first — for the calibration / overview pickers. */
export async function closedCycles(): Promise<{ id: string; name: string; calibrated_at: string | null; results_released_at: string | null }[]> {
  return getSql()<{ id: string; name: string; calibrated_at: string | null; results_released_at: string | null }[]>`
    SELECT id::text, name, calibrated_at::text, results_released_at::text FROM review_cycles
    WHERE status = 'closed' AND NOT is_test ORDER BY closed_at DESC NULLS LAST, start_date DESC`;
}
