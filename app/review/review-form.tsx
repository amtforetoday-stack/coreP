"use client";

import { useState, useTransition } from "react";
import { CheckCircle, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { submitReview360Action } from "@/lib/actions";
import { SCORE_LABELS } from "./constants";
import type { Review360 } from "@/lib/db";

type Question = { id: string; th: string; en: string };

export function ReviewForm({
  periodKey,
  reviewerId,
  revieweeId,
  revieweeName,
  relationship,
  existing,
  questions,
}: {
  periodKey: string;
  reviewerId: number;
  revieweeId: number;
  revieweeName: string;
  relationship: Review360["relationship"];
  existing?: Partial<Review360>;
  questions: Question[];
}) {
  const done = !!existing?.submitted_at;
  const [open, setOpen] = useState(!done);
  const [scores, setScores] = useState<Record<string, number>>(
    existing?.scores_json ? JSON.parse(existing.scores_json) : {}
  );
  const [comments, setComments] = useState(existing?.comments ?? "");
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(done);

  const overall =
    Object.values(scores).length === questions.length
      ? Object.values(scores).reduce((s, v) => s + v, 0) / questions.length
      : null;

  async function handleSubmit() {
    if (!overall) return;
    start(async () => {
      await submitReview360Action({
        periodKey,
        reviewerId,
        revieweeId,
        relationship,
        scores,
        overall_score: overall,
        comments,
      });
      setSaved(true);
      setOpen(false);
    });
  }

  const relColor =
    relationship === "self"
      ? "#fe6d00"
      : relationship === "supervisor"
      ? "#8b5cf6"
      : relationship === "subordinate"
      ? "#f59e0b"
      : "#3b82f6";

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: "1px solid #e2e8f0", background: "#fff" }}
    >
      {/* Header */}
      <button
        className="w-full flex items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        onClick={() => setOpen((v) => !v)}
      >
        <div
          className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
          style={{ background: relColor }}
        >
          {revieweeName.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium" style={{ color: "#0f172a" }}>
            {revieweeName}
          </p>
          <p className="text-xs" style={{ color: "#94a3b8" }}>
            {relationship} ·{" "}
            {overall !== null ? `avg ${overall.toFixed(1)}/5` : `${Object.keys(scores).length}/${questions.length} ตอบแล้ว`}
          </p>
        </div>
        {saved ? (
          <CheckCircle className="h-5 w-5 shrink-0" style={{ color: "#10b981" }} />
        ) : open ? (
          <ChevronUp className="h-4 w-4 shrink-0" style={{ color: "#94a3b8" }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0" style={{ color: "#94a3b8" }} />
        )}
      </button>

      {/* Form */}
      {open && (
        <div style={{ borderTop: "1px solid #f1f5f9" }}>
          <div className="px-5 pt-4 pb-2 space-y-5">
            {questions.map((q) => (
              <div key={q.id}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <label className="text-sm" style={{ color: "#0f172a" }}>
                    {q.th}
                    <span className="ml-1 text-xs" style={{ color: "#94a3b8" }}>
                      ({q.en})
                    </span>
                  </label>
                  {scores[q.id] && (
                    <span
                      className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        background: `color-mix(in srgb, ${SCORE_LABELS[scores[q.id]]?.color} 15%, transparent)`,
                        color: SCORE_LABELS[scores[q.id]]?.color,
                      }}
                    >
                      {SCORE_LABELS[scores[q.id]]?.th}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setScores((s) => ({ ...s, [q.id]: v }))}
                      className="flex-1 h-10 rounded-lg text-sm font-semibold transition-all"
                      style={
                        scores[q.id] === v
                          ? {
                              background: SCORE_LABELS[v]?.color,
                              color: "#fff",
                              border: `2px solid ${SCORE_LABELS[v]?.color}`,
                            }
                          : {
                              background: "#f8fafc",
                              color: "#64748b",
                              border: "1.5px solid #e2e8f0",
                            }
                      }
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div>
              <label className="text-sm mb-1.5 block" style={{ color: "#0f172a" }}>
                ความคิดเห็นเพิ่มเติม (ไม่บังคับ)
              </label>
              <textarea
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                rows={2}
                placeholder="เขียนข้อเสนอแนะหรือคำชื่นชม..."
                className="w-full rounded-xl px-4 py-3 text-sm resize-none"
                style={{
                  border: "1.5px solid #e2e8f0",
                  color: "#0f172a",
                  background: "#f8fafc",
                  outline: "none",
                }}
              />
            </div>
          </div>

          {/* Footer */}
          <div
            className="px-5 py-4 flex items-center justify-between"
            style={{ borderTop: "1px solid #f1f5f9" }}
          >
            <div className="text-sm" style={{ color: "#64748b" }}>
              {overall !== null ? (
                <span>
                  คะแนนเฉลี่ย:{" "}
                  <strong style={{ color: "#0f172a" }}>{overall.toFixed(2)}/5</strong>
                </span>
              ) : (
                <span>กรุณาตอบทุกข้อ ({Object.keys(scores).length}/{questions.length})</span>
              )}
            </div>
            <button
              onClick={handleSubmit}
              disabled={!overall || pending}
              className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white transition-all"
              style={{
                background:
                  !overall || pending
                    ? "#cbd5e1"
                    : "linear-gradient(135deg,#ff582d,#fe6d00)",
                cursor: !overall || pending ? "not-allowed" : "pointer",
              }}
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              <span>{saved ? "อัพเดต" : "บันทึก"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
