"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import { saveAnswer, submitReview } from "@/app/reviews/actions";
import { ratingRequiresComment, RATING_SCALE } from "@/lib/review-utils";

type ScaleQuestion = {
  id: string;
  prompt: string;
  initialRating: number | null;
  initialComment: string | null;
};

type TextQuestion = {
  id: string;
  prompt: string;
  initialComment: string | null;
};

export function ReviewFormClient({
  assignmentId,
  scaleQuestions,
  textQuestions,
  isSubmitted,
  cycleOpen,
}: {
  assignmentId: string;
  scaleQuestions: ScaleQuestion[];
  textQuestions: TextQuestion[];
  isSubmitted: boolean;
  cycleOpen: boolean;
}) {
  const [ratings, setRatings] = useState<Record<string, number | null>>(
    Object.fromEntries(scaleQuestions.map((q) => [q.id, q.initialRating])),
  );
  const [comments, setComments] = useState<Record<string, string>>(
    Object.fromEntries([
      ...scaleQuestions.map((q) => [q.id, q.initialComment ?? ""]),
      ...textQuestions.map((q) => [q.id, q.initialComment ?? ""]),
    ]),
  );
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [submitPending, startSubmit] = useTransition();
  const [submitted, setSubmitted] = useState(isSubmitted);
  const [error, setError] = useState<string | null>(null);

  async function handleRating(questionId: string, value: number) {
    setRatings((prev) => ({ ...prev, [questionId]: value }));
    setSaving((prev) => ({ ...prev, [questionId]: true }));
    try {
      await saveAnswer({
        assignmentId,
        questionId,
        rating: value,
        comment: comments[questionId] || null,
      });
    } finally {
      setSaving((prev) => ({ ...prev, [questionId]: false }));
    }
  }

  async function handleCommentBlur(questionId: string, isScaleQ: boolean) {
    setSaving((prev) => ({ ...prev, [questionId]: true }));
    try {
      await saveAnswer({
        assignmentId,
        questionId,
        rating: isScaleQ ? (ratings[questionId] ?? null) : null,
        comment: comments[questionId] || null,
      });
    } finally {
      setSaving((prev) => ({ ...prev, [questionId]: false }));
    }
  }

  const allScaleDone = scaleQuestions.every((q) => {
    const r = ratings[q.id];
    if (!r) return false;
    if (ratingRequiresComment(r)) return (comments[q.id] ?? "").trim().length > 0;
    return true;
  });

  const readOnly = submitted || !cycleOpen;

  return (
    <div className="space-y-8">
      {/* Scale questions */}
      {scaleQuestions.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
            คำถาม 1–{scaleQuestions.length} (ระดับคะแนน 1–5)
          </h2>
          {scaleQuestions.map((q, i) => {
            const r = ratings[q.id];
            const needsComment = r != null && ratingRequiresComment(r);
            const isSaving = saving[q.id];
            return (
              <div
                key={q.id}
                className="bg-surface border border-border rounded-2xl p-5 space-y-3"
              >
                <p className="text-sm font-medium leading-relaxed">
                  <span className="text-text-secondary mr-2">{i + 1}.</span>
                  {q.prompt}
                  {isSaving && (
                    <span className="ml-2 text-[10px] text-text-secondary">กำลังบันทึก...</span>
                  )}
                </p>

                <div className="flex gap-2">
                  {RATING_SCALE.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      disabled={readOnly}
                      onClick={() => !readOnly && handleRating(q.id, value)}
                      title={label}
                      className={[
                        "flex-1 py-2 rounded-lg text-sm font-bold transition-colors border",
                        r === value
                          ? "bg-primary text-white border-primary"
                          : "bg-background border-border text-text-secondary hover:border-primary/40",
                        readOnly ? "cursor-not-allowed opacity-60" : "",
                      ].join(" ")}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                {r != null && (
                  <p className="text-[11px] text-text-secondary">
                    {RATING_SCALE.find((s) => s.value === r)?.label}
                    {ratingRequiresComment(r) && (
                      <span className="text-orange-600 ml-1">— ต้องใส่ comment</span>
                    )}
                  </p>
                )}

                {(needsComment || (comments[q.id] && comments[q.id].length > 0)) && (
                  <textarea
                    rows={3}
                    readOnly={readOnly}
                    placeholder="อธิบายเหตุผล..."
                    value={comments[q.id] ?? ""}
                    onChange={(e) =>
                      setComments((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    onBlur={() => handleCommentBlur(q.id, true)}
                    className="w-full text-sm bg-background border border-border rounded-xl px-3 py-2 focus:outline-none focus:border-primary/60 resize-none"
                  />
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Text questions */}
      {textQuestions.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
            คำถามปลายเปิด
          </h2>
          {textQuestions.map((q, i) => (
            <div key={q.id} className="bg-surface border border-border rounded-2xl p-5 space-y-3">
              <p className="text-sm font-medium leading-relaxed">
                <span className="text-text-secondary mr-2">{scaleQuestions.length + i + 1}.</span>
                {q.prompt}
                {saving[q.id] && (
                  <span className="ml-2 text-[10px] text-text-secondary">กำลังบันทึก...</span>
                )}
              </p>
              <textarea
                rows={4}
                readOnly={readOnly}
                placeholder="เขียนคำตอบที่นี่..."
                value={comments[q.id] ?? ""}
                onChange={(e) =>
                  setComments((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                onBlur={() => handleCommentBlur(q.id, false)}
                className="w-full text-sm bg-background border border-border rounded-xl px-3 py-2 focus:outline-none focus:border-primary/60 resize-none"
              />
            </div>
          ))}
        </section>
      )}

      {/* Submit */}
      {!submitted && cycleOpen && (
        <div className="space-y-3">
          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          {!allScaleDone && (
            <p className="text-xs text-text-secondary">
              กรอกคะแนนทุกข้อและ comment ที่จำเป็นก่อน submit
            </p>
          )}
          <button
            type="button"
            disabled={!allScaleDone || submitPending}
            onClick={() => {
              startSubmit(async () => {
                try {
                  await submitReview(assignmentId);
                  setSubmitted(true);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
                }
              });
            }}
            className="w-full py-3 bg-primary text-white font-bold rounded-xl text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/80 transition-colors"
          >
            {submitPending ? "กำลัง submit..." : "Submit การประเมิน"}
          </button>
        </div>
      )}

      {submitted && (
        <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl px-4 py-3">
          <CheckCircle2 size={16} />
          Submit เรียบร้อยแล้ว — ขอบคุณสำหรับ feedback
        </div>
      )}
    </div>
  );
}
