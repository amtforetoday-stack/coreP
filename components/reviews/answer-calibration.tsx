"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  RotateCcw,
  Pencil,
  Sparkles,
  History,
  AlertTriangle,
} from "lucide-react";
import { overrideAnswerRating } from "@/app/performance-360/actions";
import { REVIEWER_LABEL_TH as TYPE_LABEL, REVIEW_TYPE_COLOR as TYPE_COLOR, type ReviewType } from "@/lib/review-constants";

export type CalibrationEdit = {
  from: number | null;
  to: number | null;
  by: string;
  at: string; // preformatted display string
  reason: string | null;
};

export type CalibrationItem = {
  answerId: string;
  reviewer: string;
  type: ReviewType;
  prompt: string;
  rating: number | null; // reviewer's raw rating
  overrideRating: number | null;
  overrideReason: string | null;
  comment: string | null;
  // AI second opinion (null when AI hasn't run — e.g. no API key / no comment).
  aiSuggested: number | null;
  aiAppropriate: boolean | null;
  aiReasoning: string | null;
  // Free rule-based flag (no API cost). null = nothing suspicious.
  flagSeverity: "warn" | "note" | null;
  flagReason: string | null;
  // Audit trail — every correction, oldest first.
  history: CalibrationEdit[];
};


/**
 * Leadership calibration: read every individual answer a subject received and
 * override the rating where the written justification doesn't match the number.
 * Overrides win in the aggregate; the reviewer's raw score stays visible.
 */
export function AnswerCalibration({
  cycleId,
  items,
}: {
  cycleId: string;
  items: CalibrationItem[];
}) {
  if (items.length === 0) return null;

  // Group by question prompt for readability.
  const groups = new Map<string, CalibrationItem[]>();
  for (const it of items) {
    const arr = groups.get(it.prompt) ?? [];
    arr.push(it);
    groups.set(it.prompt, arr);
  }

  return (
    <div className="bg-surface border border-border rounded-2xl overflow-hidden">
      <div className="p-4 border-b border-border">
        <h2 className="font-bold text-sm">ปรับคะแนนรายข้อ (calibration)</h2>
        <p className="text-[11px] text-text-secondary mt-0.5">
          แก้คะแนนเฉพาะข้อที่คำอธิบายไม่ตรงกับตัวเลข — คะแนนที่ปรับจะมีผลกับค่าเฉลี่ยทันที
          (คะแนนเดิมของผู้ประเมินยังเก็บไว้) · ⚠️ = ระบบตรวจเจอจุดที่ควรดู
        </p>
      </div>
      <div className="divide-y divide-border">
        {Array.from(groups.entries()).map(([prompt, list]) => (
          <div key={prompt} className="p-4 space-y-3">
            <p className="text-[11px] font-bold text-text-secondary">{prompt}</p>
            {list.map((it) => (
              <Row key={it.answerId} item={it} cycleId={cycleId} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({
  item,
  cycleId,
}: {
  item: CalibrationItem;
  cycleId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState<number>(
    item.overrideRating ?? item.rating ?? 3,
  );
  const [reason, setReason] = useState(item.overrideReason ?? "");
  const [error, setError] = useState<string | null>(null);

  const hasOverride = item.overrideRating != null;

  function save(newRating: number | null) {
    setError(null);
    startTransition(async () => {
      const res = await overrideAnswerRating(
        item.answerId,
        cycleId,
        newRating,
        newRating == null ? null : reason.trim() || null,
      );
      if (!res.ok) {
        setError(res.error ?? "บันทึกไม่สำเร็จ");
        return;
      }
      setEditing(false);
      router.refresh();
    });
  }

  return (
    <div className="rounded-xl border border-border/70 p-3">
      <div className="flex items-start gap-2.5">
        <div className="flex flex-col items-start gap-1 w-20 shrink-0">
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${TYPE_COLOR[item.type]}`}
          >
            {TYPE_LABEL[item.type]}
          </span>
          <span className="text-[11px] font-medium text-text-secondary leading-tight break-words">
            {item.reviewer}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          {item.comment && (
            <p className="text-sm whitespace-pre-wrap break-words mb-1.5">
              {item.comment}
            </p>
          )}
          <div className="flex items-center gap-2 text-[11px] text-text-secondary">
            <span>
              คะแนนที่ให้:{" "}
              <strong className="text-foreground tabular-nums">
                {item.rating ?? "—"}
              </strong>
            </span>
            {hasOverride && (
              <span className="inline-flex items-center gap-1 text-primary font-bold">
                → ปรับเป็น{" "}
                <span className="tabular-nums">{item.overrideRating}</span>
              </span>
            )}
          </div>
          {hasOverride && item.overrideReason && (
            <p className="text-[11px] text-text-secondary italic mt-0.5">
              เหตุผล: {item.overrideReason}
            </p>
          )}
          {item.aiSuggested != null &&
            (item.aiAppropriate === false ? (
              <p className="mt-1 inline-flex items-start gap-1 text-[11px] text-orange-700 bg-orange-50 rounded-md px-1.5 py-0.5">
                <Sparkles size={11} className="mt-[1px] shrink-0" />
                <span>
                  AI แนะนำ{" "}
                  <strong className="tabular-nums">{item.aiSuggested}</strong>
                  {item.aiReasoning ? ` — ${item.aiReasoning}` : ""}
                </span>
              </p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700">
                <Sparkles size={11} /> AI: คำอธิบายสมเหตุสมผลกับคะแนน
              </p>
            ))}

          {item.aiSuggested == null && item.flagReason && (
            <p
              className={`mt-1 inline-flex items-start gap-1 text-[11px] rounded-md px-1.5 py-0.5 ${
                item.flagSeverity === "warn"
                  ? "text-orange-700 bg-orange-50"
                  : "text-amber-700 bg-amber-50/60"
              }`}
            >
              <AlertTriangle size={11} className="mt-[1px] shrink-0" />
              <span>ตรวจอัตโนมัติ: {item.flagReason}</span>
            </p>
          )}

          {item.history.length > 0 && (
            <div className="mt-2 rounded-lg bg-background border border-border/60 px-2.5 py-1.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1">
                <History size={11} /> ประวัติการแก้
              </p>
              <ul className="space-y-1">
                {item.history.map((h, i) => (
                  <li key={i} className="text-[11px] text-text-secondary leading-snug">
                    <span className="font-medium text-foreground">{h.by}</span>
                    {" · "}
                    {h.at}
                    {" · "}
                    <span className="tabular-nums">
                      {h.from ?? "—"} → {h.to ?? "คืนค่าเดิม"}
                    </span>
                    {h.reason ? (
                      <span className="italic"> — {h.reason}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setRating(item.overrideRating ?? item.rating ?? 3);
              setReason(item.overrideReason ?? "");
              setEditing(true);
            }}
            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
          >
            <Pencil size={12} /> {hasOverride ? "แก้" : "ปรับ"}
          </button>
        )}
      </div>

      {editing && (
        <div className="mt-3 pt-3 border-t border-border/70 space-y-2">
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                className={`h-8 w-8 rounded-lg text-sm font-bold tabular-nums transition-colors ${
                  rating === n
                    ? "bg-primary text-white"
                    : "bg-background border border-border text-text-secondary hover:border-primary"
                }`}
              >
                {n}
              </button>
            ))}
            {item.aiSuggested != null && item.aiSuggested !== rating && (
              <button
                type="button"
                onClick={() => setRating(item.aiSuggested as number)}
                className="ml-1 inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-medium text-orange-700 hover:bg-orange-100"
              >
                <Sparkles size={11} /> ใช้ AI ({item.aiSuggested})
              </button>
            )}
          </div>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="เหตุผลที่ปรับ (ไม่บังคับ)"
            className="w-full text-sm rounded-lg border border-border bg-background px-3 py-1.5"
          />
          {error && <p className="text-[11px] text-red-600">{error}</p>}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => save(rating)}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-50"
            >
              <Check size={13} /> บันทึก
            </button>
            {hasOverride && (
              <button
                type="button"
                disabled={pending}
                onClick={() => save(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-text-secondary disabled:opacity-50"
              >
                <RotateCcw size={13} /> คืนค่าเดิม
              </button>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="text-[12px] text-text-secondary hover:text-foreground"
            >
              ยกเลิก
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
