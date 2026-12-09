/**
 * Performance 360 — shared constants (client + server safe, no DB imports).
 * Ported from the HR app's lib/performance.ts.
 */

export type ReviewType = "self" | "peer" | "upward" | "downward";
export type ReviewFormKey = "self_ic" | "self_manager" | "downward" | "upward" | "peer";
export type ReviewCycleStatus = "draft" | "active" | "closed";
export type ReviewCyclePhase = "peer_pick" | "peer_curate" | "in_review";
export type Rating = 1 | 2 | 3 | 4 | 5;

/** Peer picking (owner rules): 5 people, at most 3 from your own team; a person can be picked by at most 5. */
export const PEER_TOTAL = 5;
export const SAME_TEAM_MAX = 3;
export const PEER_PICK_CAP = 5;
/** Each person is reviewed by 3 peers (bot proposes from ClickUp, manager confirms). */
export const CURATE_TARGET = 3;
/** Iron rule (owner): nobody reviews more than 4 people as a peer — spread the load. */
export const PEER_REVIEW_MAX = 4;

export const PHASE_ORDER: ReviewCyclePhase[] = ["peer_pick", "peer_curate", "in_review"];

export const PHASE_LABEL_TH: Record<ReviewCyclePhase, string> = {
  peer_pick: "เลือก peer",
  peer_curate: "หัวหน้าคอนเฟิร์มคน",
  in_review: "กำลังประเมิน",
};

/**
 * Which question set a reviewer fills: self splits by whether the subject manages anyone;
 * downward / upward / peer map 1:1.
 */
export function formKeyFor(reviewType: ReviewType, subjectManagesPeople: boolean): ReviewFormKey {
  if (reviewType === "self") return subjectManagesPeople ? "self_manager" : "self_ic";
  return reviewType;
}

export type RatingLevel = {
  value: Rating;
  label_th: string;
  label_en: string;
  hint_th: string;
  /** Comment required — a blank comment makes the effective rating 3 (DB trigger compute_answer_effective). */
  requires_comment: boolean;
};

export const RATING_SCALE: RatingLevel[] = [
  { value: 1, label_th: "ต่ำกว่าความคาดหวังมาก", label_en: "Well below expectations", hint_th: "ต้องมีคนตามหรือแก้ให้บ่อย กระทบทีมหรือลูกค้า", requires_comment: true },
  { value: 2, label_th: "ยังไม่สม่ำเสมอ", label_en: "Inconsistent", hint_th: "ทำได้บางครั้ง ยังต้องมีคนช่วยหรือเตือน", requires_comment: false },
  { value: 3, label_th: "ตามความคาดหวัง", label_en: "Meets expectations", hint_th: "ทำได้ตามมาตรฐานของระดับตำแหน่งอย่างสม่ำเสมอ (= ดี)", requires_comment: false },
  { value: 4, label_th: "เกินความคาดหวัง", label_en: "Exceeds expectations", hint_th: "เกินมาตรฐานของระดับตัวเองบ่อยครั้ง", requires_comment: true },
  { value: 5, label_th: "เป็นแบบอย่าง", label_en: "Role model", hint_th: "ทำได้เหนือระดับตำแหน่งอย่างสม่ำเสมอ คนอื่นเอาไปใช้ต่อ", requires_comment: true },
];

export function ratingRequiresComment(rating: number): boolean {
  return RATING_SCALE.find((r) => r.value === rating)?.requires_comment ?? false;
}

/** Mirror of the DB trigger so the form can preview the downgrade. */
export function computeEffectiveRating(rating: Rating, comment: string | null): Rating {
  if (!ratingRequiresComment(rating)) return rating;
  return (comment ?? "").trim().length === 0 ? 3 : rating;
}

export const REVIEW_TYPE_LABEL_TH: Record<ReviewType, string> = {
  self: "ประเมินตัวเอง",
  peer: "ประเมินเพื่อนร่วมงาน",
  upward: "ประเมินหัวหน้า",
  downward: "ประเมินลูกน้อง",
};

/** Who gave the score, from the subject's point of view (calibration / preview badges). */
export const REVIEWER_LABEL_TH: Record<ReviewType, string> = {
  self: "ตัวเอง",
  peer: "เพื่อน",
  upward: "ลูกน้อง",
  downward: "หัวหน้า",
};

export const REVIEW_TYPE_COLOR: Record<ReviewType, string> = {
  self: "bg-slate-100 text-slate-600",
  peer: "bg-blue-50 text-blue-700",
  upward: "bg-emerald-50 text-emerald-700",
  downward: "bg-amber-50 text-amber-700",
};

/**
 * Overall score weights (owner): boss 60% · reports + peers pooled 30% · self 10%; a missing group's
 * weight is shared by the others in proportion. Source of truth: _recompute_cycle_summaries (db/review-360.sql).
 */
export const REVIEW_WEIGHT_GROUPS = { boss: 0.6, others: 0.3, self: 0.1 } as const;

export function scoreTier(score: number): string {
  if (score >= 4.5) return "Outstanding · เป็นแบบอย่าง";
  if (score >= 3.5) return "Exceeds expectations · เกินความคาดหวัง";
  if (score >= 2.5) return "Meets expectations · ตามความคาดหวัง";
  if (score >= 1.5) return "Below expectations · ยังไม่สม่ำเสมอ";
  return "Needs improvement · ต่ำกว่าความคาดหวังมาก";
}

/** Where a subject's score came from (who reviewed them). */
export const SCORE_SOURCE_TH: Record<ReviewType, string> = {
  downward: "จากหัวหน้า",
  peer: "จากเพื่อนร่วมงาน",
  upward: "จากลูกน้อง",
  self: "ตัวเอง",
};
