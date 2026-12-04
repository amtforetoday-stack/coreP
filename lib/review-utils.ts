export const RATING_SCALE = [
  { value: 1, label: "ต่ำกว่าความคาดหวังมาก", requires_comment: true },
  { value: 2, label: "ต่ำกว่าความคาดหวัง", requires_comment: false },
  { value: 3, label: "ตรงตามความคาดหวัง", requires_comment: false },
  { value: 4, label: "สูงกว่าความคาดหวัง", requires_comment: true },
  { value: 5, label: "ยอดเยี่ยม", requires_comment: true },
] as const;

export type ReviewType = "self" | "peer" | "upward" | "downward";

export const REVIEW_TYPE_LABEL_TH: Record<ReviewType, string> = {
  self: "ประเมินตนเอง",
  peer: "เพื่อนร่วมงาน (Peer)",
  upward: "ประเมินหัวหน้า (Upward)",
  downward: "ประเมินลูกน้อง (Downward)",
};

export function formKeyFor(reviewType: ReviewType, subjectManagesPeople: boolean): string {
  if (reviewType === "self") return subjectManagesPeople ? "self_manager" : "self_ic";
  return reviewType;
}

export function ratingRequiresComment(rating: number): boolean {
  return RATING_SCALE.find((s) => s.value === rating)?.requires_comment ?? false;
}
