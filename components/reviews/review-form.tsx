"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { saveScaleAnswer, saveTextAnswer, submitAssignment } from "@/app/performance-360/actions";
import { RATING_SCALE, computeEffectiveRating, ratingRequiresComment, type Rating } from "@/lib/review-constants";
import type { AiReviewAnalysis } from "@/lib/ai-review";
import { REASON_PARTS, joinReason, splitReason } from "@/lib/review-reason";
import type { ScaleLabels } from "@/lib/review-questions";
import { SECTION_LABEL, type QSection } from "@/lib/review-question-bank";

export type FormQuestion = {
  id: string;
  prompt: string;
  section?: QSection | null;
  scaleKind?: "level" | "agree";
  countsInScore?: boolean;
  /** behaviour hints shown under the question: score → what it looks like */
  hints?: { score: string; text: string }[];
};

type Choice = Rating | "na";

type ScaleState = { rating: Choice | null; comment: string; saved: boolean; ai: AiReviewAnalysis | null };
type TextState = { value: string; saved: boolean };

export function ReviewForm({
  assignmentId,
  scaleQuestions,
  textQuestions,
  initialScale,
  initialText,
  scaleLabels,
  levelNote,
  introKey,
  alreadySubmitted,
  locked,
  onDemoSubmit,
}: {
  assignmentId: string;
  scaleQuestions: FormQuestion[];
  textQuestions: FormQuestion[];
  initialScale: Record<string, { rating: Choice; comment: string | null; ai_analysis: AiReviewAnalysis | null }>;
  initialText: Record<string, string>;
  /** scale wording from review_scale_labels (falls back to RATING_SCALE) */
  scaleLabels?: ScaleLabels;
  /** e.g. "Performance (PPM) · L2 Specialist" — the bar the role questions use */
  levelNote?: string | null;
  /** "read this first" card is shown once per key (the cycle id) on this browser */
  introKey?: string;
  alreadySubmitted: boolean;
  /** Cycle not in review, or "view as" — show answers read-only. */
  locked: boolean;
  /** demo walkthrough: nothing is saved; called with the answers on submit */
  onDemoSubmit?: (answers: Record<string, { rating: Choice; comment: string }>, text: Record<string, string>) => void;
}) {
  const [scale, setScale] = useState<Record<string, ScaleState>>(() => {
    const m: Record<string, ScaleState> = {};
    for (const q of scaleQuestions) {
      const e = initialScale[q.id];
      m[q.id] = { rating: e?.rating ?? null, comment: e?.comment ?? "", saved: !!e, ai: e?.ai_analysis ?? null };
    }
    return m;
  });
  const [text, setText] = useState<Record<string, TextState>>(() => {
    const m: Record<string, TextState> = {};
    for (const q of textQuestions) m[q.id] = { value: initialText[q.id] ?? "", saved: !!initialText[q.id] };
    return m;
  });
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(alreadySubmitted);
  const [pendingSubmit, startSubmit] = useTransition();
  const readOnly = locked || done;
  // null = not read localStorage yet (avoids a flash of the form before the intro card)
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  const introStore = `p360-scale-intro:${introKey ?? "demo"}`;
  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(introStore) === "1";
    } catch {}
    setIntroSeen(seen); // eslint-disable-line react-hooks/set-state-in-effect -- one-time read of browser storage
  }, [introStore]);
  const acceptIntro = () => {
    try {
      localStorage.setItem(introStore, "1");
    } catch {}
    setIntroSeen(true);
  };
  const [fivesWarned, setFivesWarned] = useState(false);

  const rateQ = (qid: string, r: Choice) => setScale((p) => ({ ...p, [qid]: { ...p[qid], rating: r, saved: false, ai: null } }));
  const commentQ = (qid: string, v: string) => setScale((p) => ({ ...p, [qid]: { ...p[qid], comment: v, saved: false, ai: null } }));
  const textQ = (qid: string, v: string) => setText((p) => ({ ...p, [qid]: { value: v, saved: false } }));

  async function saveScaleRow(qid: string) {
    const row = scale[qid];
    if (row.rating === null) {
      setErr("เลือกคะแนนก่อนบันทึก");
      return;
    }
    if (onDemoSubmit) {
      setErr(null);
      setScale((p) => ({ ...p, [qid]: { ...p[qid], saved: true } }));
      return;
    }
    try {
      setErr(null);
      const r = await persist(qid, row);
      setScale((p) => ({ ...p, [qid]: { ...p[qid], saved: true, ai: r.ai } }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  }

  function persist(qid: string, row: ScaleState) {
    return row.rating === "na"
      ? saveScaleAnswer(assignmentId, qid, null, null, true)
      : saveScaleAnswer(assignmentId, qid, row.rating as Rating, row.comment.trim() || null);
  }

  async function saveTextRow(qid: string) {
    if (onDemoSubmit) {
      setText((p) => ({ ...p, [qid]: { ...p[qid], saved: true } }));
      return;
    }
    try {
      setErr(null);
      await saveTextAnswer(assignmentId, qid, text[qid].value.trim() || null);
      setText((p) => ({ ...p, [qid]: { ...p[qid], saved: true } }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  }

  /** Many 5s usually means the scale wasn't read — ask once before sending. */
  const scored = scaleQuestions.filter((q) => q.countsInScore !== false && typeof scale[q.id]?.rating === "number");
  const fives = scored.filter((q) => scale[q.id].rating === 5).length;
  const tooManyFives = fives >= 3 && fives * 3 > scored.length;

  function handleSubmit() {
    if (tooManyFives && !fivesWarned) {
      setFivesWarned(true);
      return;
    }
    if (onDemoSubmit) {
      const answers: Record<string, { rating: Choice; comment: string }> = {};
      for (const q of scaleQuestions) {
        const row = scale[q.id];
        if (row.rating !== null) answers[q.id] = { rating: row.rating, comment: row.comment.trim() };
      }
      const texts: Record<string, string> = {};
      for (const q of textQuestions) if (text[q.id].value.trim()) texts[q.id] = text[q.id].value.trim();
      setErr(null);
      setDone(true);
      onDemoSubmit(answers, texts);
      return;
    }
    startSubmit(async () => {
      try {
        setErr(null);
        for (const q of scaleQuestions) {
          const row = scale[q.id];
          if (row.rating !== null && !row.saved) {
            const r = await persist(q.id, row);
            setScale((p) => ({ ...p, [q.id]: { ...p[q.id], saved: true, ai: r.ai } }));
          }
        }
        for (const q of textQuestions) {
          const t = text[q.id];
          if (!t.saved && t.value.trim()) {
            await saveTextAnswer(assignmentId, q.id, t.value.trim());
            setText((p) => ({ ...p, [q.id]: { ...p[q.id], saved: true } }));
          }
        }
        await submitAssignment(assignmentId);
        setDone(true);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "ส่งไม่สำเร็จ");
      }
    });
  }

  const filled = Object.values(scale).filter((s) => s.rating !== null).length;
  const levelScale = scaleLabels?.level ?? RATING_SCALE;
  const agreeScale = scaleLabels?.agree ?? RATING_SCALE;
  const total = scaleQuestions.length;

  if (done) {
    return (
      <div className="rounded-2xl border border-green-100 bg-green-50 p-6 text-center">
        <CheckCircle2 size={36} className="mx-auto mb-2 text-green-700" strokeWidth={2.5} />
        <p className="text-sm font-bold text-green-800">ส่งแบบประเมินนี้แล้ว 🎉{onDemoSubmit ? " (จำลอง — ไม่ได้บันทึกจริง)" : ""}</p>
        {onDemoSubmit ? null : <Link href="/performance-360" className="mt-1 inline-block text-xs text-green-700 underline">
          กลับไปหน้ารายการ เพื่อประเมินคนอื่นต่อ
        </Link>}
      </div>
    );
  }

  if (!readOnly && introSeen === null) return null;
  if (!readOnly && introSeen === false) {
    const l = (v: number) => levelScale.find((r) => r.value === v)?.label_th;
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-primary/30 bg-surface p-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">อ่านก่อนเริ่ม · 30 วินาที</p>
        <h2 className="text-lg font-bold">3 คือดี — ไม่ใช่กลาง ๆ</h2>
        <ul className="space-y-2 text-sm">
          <li className="rounded-xl border border-border bg-background p-3">
            <strong>3 = {l(3)}</strong> — ทำได้ตามมาตรฐานของตำแหน่งนี้ ซึ่งคือ<strong>ดี</strong> คนส่วนใหญ่ที่ทำงานได้ดีควรอยู่ที่ 3
          </li>
          <li className="rounded-xl border border-border bg-background p-3">
            <strong>5 = {l(5)}</strong> — เป็นแบบอย่าง มีคนอื่นเอาวิธีของเขาไปใช้ต่อ ควรเห็นไม่บ่อย
          </li>
          <li className="rounded-xl border border-border bg-background p-3 text-text-secondary">
            ตัวอย่าง: ส่งงานตรงเวลาเกือบทุกครั้ง = <strong className="text-foreground">3</strong> · วางระบบให้ทั้งทีมส่งงานตรงเวลา = <strong className="text-foreground">5</strong>
          </li>
        </ul>
        <p className="text-xs text-text-secondary">ให้ 1, 4 หรือ 5 ต้องเขียนเหตุผล ไม่งั้นระบบนับเป็น 3 · ข้อไหนไม่เคยเห็น เลือก &quot;ไม่ได้เห็น&quot;</p>
        <button type="button" onClick={acceptIntro} className="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:opacity-90">
          เข้าใจแล้ว เริ่มประเมิน
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">ระดับคะแนน — 1, 4, 5 ต้องใส่เหตุผล ไม่งั้นระบบนับเป็น 3</p>
        <ul className="space-y-0.5 text-[11px] text-text-secondary">
          {levelScale.map((r) => (
            <li key={r.value}>
              <strong className="text-foreground">{r.value}. {r.label_th}</strong>
              {r.hint_th && <span> — {r.hint_th}</span>}
            </li>
          ))}
          <li>
            <strong className="text-foreground">ไม่ได้เห็น</strong> — ไม่เคยเห็นพฤติกรรมนี้ ไม่นับเข้าคะแนน
          </li>
        </ul>
        {levelNote && (
          <p className="mt-2 text-[11px] text-text-secondary">
            คำถามงานตามตำแหน่งวัดเทียบกับ <strong className="text-foreground">{levelNote}</strong> — ทำได้ตามที่ระดับนี้ควรทำ = 3
          </p>
        )}
      </div>

      <div className="space-y-3">
        {scaleQuestions.map((q, i) => {
          const header = q.section && q.section !== scaleQuestions[i - 1]?.section ? SECTION_LABEL[q.section] : null;
          return (
            <div key={q.id} className="space-y-3">
              {header && <p className="pt-2 text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">{header}</p>}
              <ScaleCard
                index={i + 1}
                question={q}
                labels={q.scaleKind === "agree" ? agreeScale : levelScale}
                state={scale[q.id]}
                readOnly={readOnly}
                onRate={(r) => rateQ(q.id, r)}
                onComment={(v) => commentQ(q.id, v)}
                onSave={() => saveScaleRow(q.id)}
              />
            </div>
          );
        })}
      </div>

      {textQuestions.length > 0 && (
        <div className="space-y-3">
          <p className="pt-2 text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">คำถามพิมพ์ตอบ (ไม่บังคับ)</p>
          {textQuestions.map((q, i) => (
            <div key={q.id} className="space-y-2 rounded-2xl border border-border bg-surface p-4">
              <h3 className="text-sm font-bold">
                <span className="text-text-secondary">{scaleQuestions.length + i + 1}.</span> {q.prompt}
              </h3>
              <textarea
                value={text[q.id].value}
                onChange={(e) => textQ(q.id, e.target.value)}
                disabled={readOnly}
                rows={3}
                placeholder="พิมพ์คำตอบ…"
                className="w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-xs shadow-sm focus:border-primary focus:outline-none"
              />
              {!readOnly && (
                <div className="flex items-center justify-end gap-2 text-xs">
                  {text[q.id].saved && (
                    <span className="flex items-center gap-1 font-medium text-green-700">
                      <CheckCircle2 size={12} /> บันทึกแล้ว
                    </span>
                  )}
                  <button type="button" onClick={() => saveTextRow(q.id)} className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold hover:border-primary/40">
                    บันทึก
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {err && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{err}</p>}

      {!readOnly && (
        <div className="sticky bottom-0 space-y-3 rounded-2xl border border-border bg-surface p-4">
          {fivesWarned && tooManyFives && (
            <div className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <p>
                คุณให้ 5 ไป <strong>{fives} จาก {scored.length}</strong> ข้อ — 5 หมายถึง<strong>เป็นแบบอย่างให้คนอื่น</strong> ส่วนทำได้ดีตามมาตรฐานคือ 3
                <br />
                ลองตรวจอีกรอบ ถ้ามั่นใจแล้วกด &quot;ยืนยัน ส่งเลย&quot;
              </p>
            </div>
          )}
          <div className="flex items-center gap-3">
          <p className="flex-1 text-sm">
            <strong>{filled}</strong> / {total} ข้อให้คะแนนแล้ว
          </p>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={filled !== total || pendingSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            <CheckCircle2 size={14} />
            {pendingSubmit ? "กำลังส่ง…" : fivesWarned && tooManyFives ? "ยืนยัน ส่งเลย" : "ส่งแบบประเมิน"}
          </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ScaleCard({
  index,
  question,
  labels,
  state,
  readOnly,
  onRate,
  onComment,
  onSave,
}: {
  index: number;
  question: FormQuestion;
  labels: { value: number; label_th: string }[];
  state: ScaleState;
  readOnly: boolean;
  onRate: (r: Choice) => void;
  onComment: (v: string) => void;
  onSave: () => void;
}) {
  const qid = question.id;
  const rated = state.rating !== null && state.rating !== "na" ? state.rating : null;
  const commentRequired = rated !== null && ratingRequiresComment(rated);
  const commentBlank = state.comment.trim().length === 0;
  const wouldDowngrade = rated !== null && computeEffectiveRating(rated, state.comment) !== rated;
  const hints = question.hints ?? [];

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <h3 className="text-sm font-bold">
        <span className="text-text-secondary">{index}.</span> {question.prompt}
        {question.countsInScore === false && <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">ไม่นับเข้าคะแนน</span>}
      </h3>

      {hints.length > 0 && (
        <ul className="space-y-0.5 rounded-lg bg-surface-muted px-3 py-2 text-[11px] text-text-secondary">
          {hints.map((h) => (
            <li key={h.score} className={rated !== null && String(rated) === h.score ? "font-bold text-primary" : ""}>
              <strong className="text-foreground">ได้ {h.score}:</strong> {h.text}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {labels.map((r) => (
          <label
            key={r.value}
            title={r.label_th}
            className={`block min-w-[56px] flex-1 rounded-lg border px-2 py-2 text-center transition-colors ${readOnly ? "cursor-default" : "cursor-pointer"} ${
              state.rating === r.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-background hover:border-primary/40"
            }`}
          >
            <input type="radio" name={`q-${qid}`} value={r.value} checked={state.rating === r.value} disabled={readOnly} onChange={() => onRate(r.value as Rating)} className="sr-only" />
            <div className="text-lg font-bold">{r.value}</div>
            <div className="hidden text-[9px] leading-tight text-text-secondary sm:block">{r.label_th}</div>
          </label>
        ))}
        <label
          title="ไม่เคยเห็นพฤติกรรมนี้ — ไม่นับเข้าคะแนน"
          className={`block min-w-[56px] rounded-lg border border-dashed px-2 py-2 text-center transition-colors ${readOnly ? "cursor-default" : "cursor-pointer"} ${
            state.rating === "na" ? "border-slate-500 bg-slate-100 text-slate-700" : "border-border bg-background text-text-secondary hover:border-slate-400"
          }`}
        >
          <input type="radio" name={`q-${qid}`} value="na" checked={state.rating === "na"} disabled={readOnly} onChange={() => onRate("na")} className="sr-only" />
          <div className="text-sm font-bold leading-7">–</div>
          <div className="hidden text-[9px] leading-tight sm:block">ไม่ได้เห็น</div>
        </label>
      </div>

      {state.rating !== "na" && <div>
        <p className={`mb-1.5 text-[11px] font-bold ${commentRequired && commentBlank ? "text-orange-700" : "text-text-secondary"}`}>
          {commentRequired ? "เหตุผล (จำเป็นสำหรับคะแนนนี้ — ไม่งั้นระบบนับเป็น 3)" : "เหตุผลเพิ่มเติม (ไม่บังคับ)"}
        </p>
        <div className="grid gap-2 rounded-xl border border-border-strong bg-surface-muted p-3 sm:grid-cols-2">
          {REASON_PARTS.map((part) => {
            const parts = splitReason(state.comment);
            return (
              <label key={part.key} className="block">
                <span className="mb-0.5 block text-[11px] font-bold">{part.label}</span>
                <textarea
                  value={parts[part.key]}
                  onChange={(e) => onComment(joinReason({ ...parts, [part.key]: e.target.value }))}
                  disabled={readOnly}
                  rows={2}
                  placeholder={part.hint}
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-xs shadow-sm focus:border-primary focus:outline-none ${commentRequired && commentBlank ? "border-orange-400" : "border-border-strong"}`}
                />
              </label>
            );
          })}
        </div>
        {wouldDowngrade && (
          <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-orange-700">
            <AlertTriangle size={11} />
            คะแนนจะถูกนับเป็น 3 เพราะคะแนนนี้ต้องมีคำอธิบาย
          </p>
        )}
      </div>}

      {state.saved && state.ai && !state.ai.skipped && rated !== null && <AiFeedbackCard analysis={state.ai} raterRating={rated} />}

      {!readOnly && (
        <div className="flex items-center justify-end gap-2 text-xs">
          {state.saved && (
            <span className="flex items-center gap-1 font-medium text-green-700">
              <CheckCircle2 size={12} /> บันทึกแล้ว
            </span>
          )}
          <button
            type="button"
            onClick={onSave}
            disabled={state.rating === null}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold hover:border-primary/40 disabled:opacity-40"
          >
            บันทึก
          </button>
        </div>
      )}
    </div>
  );
}

function AiFeedbackCard({ analysis, raterRating }: { analysis: AiReviewAnalysis; raterRating: Rating }) {
  const agrees = analysis.is_appropriate;
  return (
    <div className={`rounded-xl border p-3 ${agrees ? "border-green-200 bg-green-50" : "border-orange-200 bg-orange-50"}`}>
      <div className="mb-1 flex items-center gap-1.5">
        <Sparkles size={12} className={agrees ? "text-green-700" : "text-orange-700"} />
        <p className={`text-[10px] font-bold uppercase tracking-[0.14em] ${agrees ? "text-green-700" : "text-orange-700"}`}>
          {agrees ? "AI: คำอธิบายสมเหตุสมผลกับคะแนน" : `AI แนะนำ: คะแนน ${analysis.suggested_rating}`}
        </p>
      </div>
      <p className={`text-[11px] leading-relaxed ${agrees ? "text-green-800" : "text-orange-800"}`}>{analysis.reasoning}</p>
      {!agrees && analysis.suggested_rating < raterRating && (
        <p className="mt-1 text-[10px] italic text-text-secondary">ปรับคะแนนได้ถ้าเห็นด้วย — แต่ไม่บังคับ คนตัดสินสุดท้ายคือคุณ</p>
      )}
    </div>
  );
}
