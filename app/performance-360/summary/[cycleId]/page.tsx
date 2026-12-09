import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Download, Users } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewShell } from "@/components/reviews/shell";
import { SummaryCard, type SummaryCompetency } from "@/components/reviews/summary-card";
import { AnswerCalibration, type CalibrationEdit, type CalibrationItem } from "@/components/reviews/answer-calibration";
import { flagAnswer } from "@/lib/review-heuristics";
import type { ReviewType } from "@/lib/review-constants";
import type { AiReviewAnalysis } from "@/lib/ai-review";
import { getCycle, peopleByIds, realAccess, requireViewer, roleLine } from "@/lib/review-360";
import { RadarReport } from "@/components/reviews/radar-report";
import { buildReport, type ReportAnswer } from "@/lib/review-report";
import { subjectProfile } from "@/lib/review-questions";
import { familyLabel, levelLabel } from "@/lib/job-profile";
import { finalScores } from "@/lib/review-results";
import type { QAxis } from "@/lib/review-question-bank";

export const metadata = { title: "ผลการประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

/**
 * Results of a closed cycle — HR + C-Level only (everyone else uses /performance-360/result).
 *   no ?subject → everyone's overall score + CSV exports
 *   ?subject=id → that person's card + per-answer calibration (score override)
 */
export default async function SummaryPage(props: { params: Promise<{ cycleId: string }>; searchParams: Promise<{ subject?: string }> }) {
  const { cycleId } = await props.params;
  const { subject: subjectParam } = await props.searchParams;
  const viewer = await requireViewer();
  const cycle = await getCycle(cycleId);
  if (!cycle) notFound();

  const shell = (children: React.ReactNode) => (
    <ReviewShell title={`ผลการประเมิน · ${cycle.name}`} subtitle={`${cycle.start_date} → ${cycle.end_date}`} back={{ href: "/performance-360", label: "กลับไป Performance 360" }} wide>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {children}
    </ReviewShell>
  );

  if (cycle.status !== "closed") return shell(<Notice tone="warn">ผลสรุปจะพร้อมหลังปิดรอบนี้แล้วเท่านั้น</Notice>);
  // Results are for leadership only — everyone else gets a neutral message.
  if (!(await realAccess()).calibrator) return shell(<Notice tone="warn">ผลการประเมินอยู่ระหว่างประมวลผล — HR จะแจ้งให้ทราบเมื่อพร้อม 🙏</Notice>);

  const sql = getSql();

  if (!subjectParam) {
    const summaries = (await finalScores(cycleId)).map((s) => ({ subject_id: s.subject_id, overall_score: s.final, raw: s.raw, calibrated: s.calibrated }));
    // Reviewers who rate high across the board — a pointer for calibration, scores are not changed.
    // dev = how far above the other reviewers of the same person + question they rate, on average.
    const lenient = await sql<{ reviewer_id: number; n: number; five_share: number; dev: number | null }[]>`
      WITH a AS (
        SELECT ra.reviewer_id, ra.subject_id, ans.question_id, coalesce(ans.override_rating, ans.effective_rating)::float8 AS r
        FROM review_answers ans
        JOIN review_assignments ra ON ra.id = ans.assignment_id
        JOIN review_questions q ON q.id = ans.question_id
        WHERE ra.cycle_id = ${cycleId} AND ra.submitted_at IS NOT NULL AND ra.review_type <> 'self'
          AND q.counts_in_score AND coalesce(ans.override_rating, ans.effective_rating) IS NOT NULL
      ), m AS (SELECT subject_id, question_id, sum(r) AS s, count(*) AS n FROM a GROUP BY 1, 2)
      SELECT a.reviewer_id::int, count(*)::int AS n, avg((a.r = 5)::int)::float8 AS five_share,
             avg(a.r - (m.s - a.r) / (m.n - 1)) FILTER (WHERE m.n > 1)::float8 AS dev
      FROM a JOIN m USING (subject_id, question_id)
      GROUP BY a.reviewer_id
      HAVING count(*) >= 5 AND (avg((a.r = 5)::int) >= 0.5 OR coalesce(avg(a.r - (m.s - a.r) / (m.n - 1)) FILTER (WHERE m.n > 1), 0) >= 0.75)
      ORDER BY five_share DESC`;
    const people = await peopleByIds([...summaries.map((s) => s.subject_id), ...lenient.map((l) => l.reviewer_id)]);
    const rows = summaries.map((s) => ({ ...s, emp: people.get(s.subject_id) })).sort((a, b) => (b.overall_score ?? 0) - (a.overall_score ?? 0));
    const btn = "inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold transition-colors hover:border-primary/60";
    return shell(
      <>
      {lenient.length > 0 && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
          <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-orange-900">
            <AlertTriangle size={15} /> ผู้ประเมินที่ให้คะแนนสูงผิดปกติ ({lenient.length})
          </p>
          <p className="mb-2 text-[11px] text-orange-900/80">
            ให้ 5 ตั้งแต่ครึ่งหนึ่งของคำตอบ หรือให้สูงกว่าคนอื่นที่ประเมินคนเดียวกันเฉลี่ย 0.75 ขึ้นไป · คะแนนยังนับตามปกติ — ใช้เป็นจุดเริ่มเช็คเหตุผลตอน Calibration
          </p>
          <ul className="space-y-1 text-xs">
            {lenient.map((l) => (
              <li key={l.reviewer_id} className="flex flex-wrap gap-x-3">
                <strong>{people.get(l.reviewer_id)?.name ?? "Unknown"}</strong>
                <span>ให้ 5 ไป {Math.round(l.five_share * 100)}% ของ {l.n} คำตอบ</span>
                {l.dev != null && <span>· เทียบคนอื่น {l.dev >= 0 ? "+" : ""}{l.dev.toFixed(2)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold">
            <Users size={16} className="text-primary" />
            คะแนนรวมทุกคนในรอบนี้ ({rows.length})
          </h2>
          <div className="flex items-center gap-2">
            <a href={`/performance-360/summary/${cycleId}/export?scope=summary`} download className={btn}>
              <Download size={13} /> โหลดสรุปรายคน
            </a>
            <a href={`/performance-360/summary/${cycleId}/export?scope=answers`} download className={btn}>
              <Download size={13} /> โหลดคำตอบรายข้อ
            </a>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-text-secondary">
            ยังไม่มีผลสรุป — ลองกด <strong>คำนวณใหม่</strong> ในหน้าจัดการรอบประเมิน
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.subject_id}>
                <Link href={`/performance-360/summary/${cycleId}?subject=${r.subject_id}`} className="flex items-center gap-3 p-3 transition-colors hover:bg-background">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{r.emp?.name ?? "Unknown"}</p>
                    <p className="truncate text-[11px] text-text-secondary">{roleLine(r.emp)}</p>
                  </div>
                  {r.calibrated && r.raw != null && <span className="shrink-0 text-[11px] text-text-secondary">คำนวณได้ {r.raw.toFixed(2)} · ปรับใน Calibration</span>}
                  <div className="shrink-0 text-lg font-bold tabular-nums text-primary">{r.overall_score != null ? r.overall_score.toFixed(2) : "—"}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      </>,
    );
  }

  const subjectId = Number(subjectParam);
  if (!Number.isInteger(subjectId)) notFound();
  const [summary] = await sql<{ overall_score: number | null; per_competency: Record<string, number>; per_review_type: Partial<Record<ReviewType, number>> }[]>`
    SELECT overall_score::float8, per_competency, per_review_type FROM review_summaries WHERE cycle_id = ${cycleId} AND subject_id = ${subjectId}`;
  const subject = (await peopleByIds([subjectId])).get(subjectId);
  const fin = (await finalScores(cycleId)).find((x) => x.subject_id === subjectId);
  if (!subject) notFound();

  const backToList = (
    <Link href={`/performance-360/summary/${cycleId}`} className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-foreground">
      <ArrowLeft size={13} /> รายชื่อทุกคน
    </Link>
  );
  if (!summary) {
    return shell(
      <>
        {backToList}
        <Notice tone="warn">
          ยังไม่มีผลสรุปสำหรับ <strong>{subject.name}</strong> — อาจเพราะไม่มีใครส่งแบบประเมินให้คนนี้เลย
        </Notice>
      </>,
    );
  }

  const asgs = await sql<{ id: string; review_type: ReviewType; reviewer_id: number }[]>`
    SELECT id::text, review_type::text, reviewer_id::int FROM review_assignments
    WHERE cycle_id = ${cycleId} AND subject_id = ${subjectId} AND submitted_at IS NOT NULL`;
  const asgById = new Map(asgs.map((a) => [a.id, a]));
  const submittedByType: Partial<Record<ReviewType, number>> = {};
  for (const a of asgs) submittedByType[a.review_type] = (submittedByType[a.review_type] ?? 0) + 1;

  const answers = asgs.length
    ? await sql<{ id: string; assignment_id: string; question_id: string; rating: number; comment: string | null; override_rating: number | null; override_reason: string | null; ai_analysis: AiReviewAnalysis | null }[]>`
        SELECT id::text, assignment_id::text, question_id::text, rating, comment, override_rating, override_reason, ai_analysis
        FROM review_answers WHERE assignment_id = ANY(${asgs.map((a) => a.id)}::uuid[]) AND rating IS NOT NULL`
    : [];
  const history = answers.length
    ? await sql<{ answer_id: string; old_rating: number | null; new_rating: number | null; reason: string | null; changed_by: number | null; changed_at: string }[]>`
        SELECT answer_id::text, old_rating, new_rating, reason, changed_by::int, changed_at::text FROM review_answer_overrides
        WHERE answer_id = ANY(${answers.map((a) => a.id)}::uuid[]) ORDER BY changed_at`
    : [];

  const qIds = [...new Set([...Object.keys(summary.per_competency ?? {}), ...answers.map((a) => a.question_id)])];
  const questions = qIds.length
    ? await sql<{ id: string; prompt_th: string; sort_order: number; form_key: string }[]>`
        SELECT id::text, prompt_th, sort_order, form_key FROM review_questions WHERE id = ANY(${qIds}::uuid[])`
    : [];
  const qById = new Map(questions.map((q) => [q.id, q]));
  const qSort = (id: string) => qById.get(id)?.sort_order ?? 999;

  const perCompetency: SummaryCompetency[] = Object.entries(summary.per_competency ?? {})
    .map(([id, score]) => ({ id, name: qById.get(id)?.prompt_th ?? id, name_th: null, score: Number(score) }))
    .sort((a, b) => qSort(a.id) - qSort(b.id) || a.name.localeCompare(b.name, "th"));

  const [reportRows, profile] = await Promise.all([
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
  const fewUpward = (submittedByType.upward ?? 0) < 3;
  const report = buildReport(
    reportRows.filter((r) => !(fewUpward && r.review_type === "upward")).map(
      (r): ReportAnswer => ({
        type: r.review_type, code: r.code ?? r.question_id, axis: r.axis, prompt: r.prompt_th, rating: r.er,
        comment: r.comment, countsInScore: r.counts_in_score, anchors: r.anchors, section: r.section,
      }),
    ),
    profile.level,
  );
  const levelNote = profile.family ? `${familyLabel(profile.family)} · ${levelLabel(profile.level)}` : null;

  const names = await peopleByIds([...asgs.map((a) => a.reviewer_id), ...history.map((h) => h.changed_by ?? 0)]);
  const nameOf = (id: number | null | undefined) => (id ? names.get(id)?.name : null) ?? "—";
  const fmt = (iso: string) => new Date(iso).toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
  const histBy = new Map<string, CalibrationEdit[]>();
  for (const h of history) {
    histBy.set(h.answer_id, [...(histBy.get(h.answer_id) ?? []), { from: h.old_rating, to: h.new_rating, by: nameOf(h.changed_by), at: fmt(h.changed_at), reason: h.reason }]);
  }

  const items: CalibrationItem[] = answers
    .map((a) => {
      const meta = asgById.get(a.assignment_id);
      const ai = a.ai_analysis && !a.ai_analysis.skipped ? a.ai_analysis : null;
      const flag = ai ? null : flagAnswer(a.rating, a.comment);
      return {
        sort: qSort(a.question_id),
        item: {
          answerId: a.id,
          reviewer: nameOf(meta?.reviewer_id),
          type: meta?.review_type ?? "peer",
          prompt: qById.get(a.question_id)?.prompt_th ?? "",
          rating: a.rating,
          overrideRating: a.override_rating,
          overrideReason: a.override_reason,
          comment: a.comment,
          aiSuggested: ai ? ai.suggested_rating : null,
          aiAppropriate: ai ? ai.is_appropriate : null,
          aiReasoning: ai ? ai.reasoning : null,
          flagSeverity: flag?.severity ?? null,
          flagReason: flag?.reason ?? null,
          history: histBy.get(a.id) ?? [],
        } satisfies CalibrationItem,
      };
    })
    .sort((x, y) => x.sort - y.sort)
    .map((x) => x.item);

  return shell(
    <>
      {backToList}
      <SummaryCard
        subjectName={subject.name}
        subjectRole={roleLine(subject)}
        overallScore={fin?.final ?? summary.overall_score}
        perCompetency={perCompetency}
        perReviewType={summary.per_review_type ?? {}}
        submittedByType={submittedByType}
      />
      {fin?.calibrated && (
        <Notice>
          คะแนนรวมปรับใน Calibration จาก {fin.raw?.toFixed(2)} เป็น {fin.final?.toFixed(2)} · เหตุผล: {fin.reason} ({fin.updated_by})
        </Notice>
      )}
      <RadarReport report={report} levelNote={levelNote} />
      {viewer.demoOf ? <Notice>โหมดดูแทน — ปรับคะแนนรายข้อไม่ได้</Notice> : <AnswerCalibration cycleId={cycleId} items={items} />}
    </>,
  );
}
