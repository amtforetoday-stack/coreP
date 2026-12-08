import { Award, Target } from "lucide-react";
import { RATING_SCALE, REVIEW_TYPE_LABEL_TH, scoreTier, type ReviewType } from "@/lib/review-constants";

export type SummaryCompetency = {
  id: string;
  name: string;
  name_th: string | null;
  score: number;
};

export type SummaryProps = {
  subjectName: string;
  subjectRole?: string | null;
  overallScore: number | null;
  perCompetency: SummaryCompetency[];
  perReviewType: Partial<Record<ReviewType, number>>;
  submittedByType: Partial<Record<ReviewType, number>>;
};

/**
 * Rating summary card — used both by /reviews (subject viewing own) and
 * /reviews/summary (admin viewing anyone). No individual reviewer names
 * are surfaced here; the aggregation is the anonymity layer.
 */
export function SummaryCard({
  subjectName,
  subjectRole,
  overallScore,
  perCompetency,
  perReviewType,
  submittedByType,
}: SummaryProps) {
  const overallLabel = overallScore != null ? scoreTier(overallScore) : "—";

  return (
    <div className="space-y-4">
      {/* Overall */}
      <div className="bg-surface border border-border rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-3">
          <Award size={18} className="text-primary" />
          <h2 className="font-bold text-lg">Overall score</h2>
        </div>
        <div className="flex items-end gap-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary mb-1">
              {subjectName}
              {subjectRole ? ` · ${subjectRole}` : ""}
            </p>
            <div className="flex items-baseline gap-3">
              <div className="text-6xl font-bold tabular-nums text-primary">
                {overallScore != null ? overallScore.toFixed(2) : "—"}
              </div>
              <div className="text-text-secondary text-sm">/ 5.00</div>
            </div>
            <p className="text-sm font-medium text-text-secondary mt-1">
              {overallLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Per review type */}
      <div className="bg-surface border border-border rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-3">
          <Target size={18} className="text-primary" />
          <h2 className="font-bold text-lg">คะแนนตามมุมมอง</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(["self", "peer", "upward", "downward"] as ReviewType[]).map((t) => {
            const count = submittedByType[t] ?? 0;
            // Reports' view of their boss only shows with 3+ answers, so no one can tell who said what.
            const hidden = t === "upward" && count > 0 && count < 3;
            const score = hidden ? null : perReviewType[t];
            return (
              <div
                key={t}
                className="border border-border rounded-xl p-3 bg-background"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary mb-1">
                  {REVIEW_TYPE_LABEL_TH[t]}
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {score != null ? score.toFixed(2) : "—"}
                </p>
                <p className="text-[10px] text-text-secondary mt-0.5">
                  {hidden ? "ซ่อนไว้ — ต้องมีลูกน้องตอบอย่างน้อย 3 คน" : `${count} reviewer${count === 1 ? "" : "s"}`}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per question */}
      <div className="bg-surface border border-border rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-3">
          <Award size={18} className="text-primary" />
          <h2 className="font-bold text-lg">คะแนนรายข้อคำถาม</h2>
        </div>
        {perCompetency.length === 0 ? (
          <p className="text-sm text-text-secondary">ยังไม่มีคะแนน</p>
        ) : (
          <ul className="space-y-2">
            {perCompetency.map((c, i) => (
              <li
                key={c.id}
                className="flex items-center gap-3 border border-border rounded-xl p-3 bg-background"
              >
                <span className="text-[11px] font-bold text-text-secondary tabular-nums w-5 shrink-0">
                  {i + 1}.
                </span>
                <p className="min-w-0 flex-1 text-sm font-medium leading-snug">
                  {c.name_th ?? c.name}
                </p>
                <ScoreBar score={c.score} />
                <div className="text-lg font-bold tabular-nums w-14 text-right shrink-0">
                  {c.score.toFixed(2)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Rating scale reminder */}
      <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary mb-2">
          Rating scale reminder
        </p>
        <ul className="text-[11px] space-y-0.5 text-text-secondary">
          {RATING_SCALE.map((r) => (
            <li key={r.value}>
              <strong className="text-foreground">{r.value}.</strong>{" "}
              {r.label_th}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, (score / 5) * 100));
  const cls =
    score >= 4
      ? "bg-green-500"
      : score >= 3
        ? "bg-primary"
        : score >= 2
          ? "bg-orange-400"
          : "bg-red-400";
  return (
    <div className="hidden sm:block w-24 h-2 rounded-full bg-border overflow-hidden shrink-0">
      <div
        className={`h-full ${cls}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
