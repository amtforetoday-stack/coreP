import { getSql } from "./pg";
import type { JobFamily, JobLevel } from "./job-profile";
import { anchorHints, questionsForSubject, type QAxis, type QSection, type SubjectProfile } from "./review-question-bank";

export { anchorHints, questionsForSubject, type SubjectProfile };
import { RATING_SCALE, type ReviewFormKey } from "./review-constants";

export type LiveQuestion = {
  id: string;
  code: string | null;
  form_key: ReviewFormKey;
  section: QSection | null;
  axis: QAxis | null;
  job_family: JobFamily | null;
  question_type: "scale" | "text";
  scale_kind: "level" | "agree";
  counts_in_score: boolean;
  prompt_th: string;
  anchors: Record<string, string>;
  sort_order: number;
  active: boolean;
};

export type ScaleLabel = { value: number; label_th: string; hint_th: string };
export type ScaleLabels = { level: ScaleLabel[]; agree: ScaleLabel[] };


export async function subjectProfile(employeeId: number): Promise<SubjectProfile> {
  const [r] = await getSql()<{ job_family: JobFamily | null; job_level: JobLevel | null; manages: boolean }[]>`
    SELECT e.job_family, e.job_level,
           EXISTS (SELECT 1 FROM employees r WHERE r.review_manager_id = e.id AND r.active = 1) AS manages
    FROM employees e WHERE e.id = ${employeeId}`;
  return { family: r?.job_family ?? null, level: r?.job_level ?? null, manages: !!r?.manages };
}

const cols = `id::text, code, form_key, section, axis, job_family, question_type, scale_kind, counts_in_score, prompt_th, anchors, sort_order, active`;

export async function formQuestions(formKey: ReviewFormKey, subject: SubjectProfile): Promise<LiveQuestion[]> {
  const rows = await getSql().unsafe<LiveQuestion[]>(
    `SELECT ${cols} FROM review_questions WHERE form_key = $1 AND active ORDER BY sort_order`,
    [formKey],
  );
  return questionsForSubject(rows, subject);
}

export async function allQuestions(): Promise<LiveQuestion[]> {
  return getSql().unsafe<LiveQuestion[]>(`SELECT ${cols} FROM review_questions ORDER BY form_key, sort_order`);
}

export async function scaleLabels(): Promise<ScaleLabels> {
  const fallback: ScaleLabels = {
    level: RATING_SCALE.map((r) => ({ value: r.value, label_th: r.label_th, hint_th: r.hint_th })),
    agree: [1, 2, 3, 4, 5].map((v) => ({ value: v, label_th: ["ไม่เห็นด้วยอย่างยิ่ง", "ไม่เห็นด้วย", "เฉย ๆ", "เห็นด้วย", "เห็นด้วยอย่างยิ่ง"][v - 1], hint_th: "" })),
  };
  try {
    const rows = await getSql()<{ kind: "level" | "agree"; value: number; label_th: string; hint_th: string }[]>`
      SELECT kind, value, label_th, hint_th FROM review_scale_labels ORDER BY kind, value`;
    const level = rows.filter((r) => r.kind === "level");
    const agree = rows.filter((r) => r.kind === "agree");
    return { level: level.length === 5 ? level : fallback.level, agree: agree.length === 5 ? agree : fallback.agree };
  } catch {
    return fallback;
  }
}

