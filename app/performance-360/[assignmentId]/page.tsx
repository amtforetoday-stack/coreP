import { notFound } from "next/navigation";
import { isEarlyOpen } from "@/lib/review-early";
import { getSql } from "@/lib/pg";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewForm, type FormQuestion } from "@/components/reviews/review-form";
import { ReviewShell } from "@/components/reviews/shell";
import { REVIEW_TYPE_LABEL_TH, formKeyFor, type Rating } from "@/lib/review-constants";
import { anchorHints, formQuestions, scaleLabels, subjectProfile } from "@/lib/review-questions";
import { familyLabel, levelLabel } from "@/lib/job-profile";
import { getAssignment, getCycle, peopleByIds, requireViewer, roleLine } from "@/lib/review-360";
import type { AiReviewAnalysis } from "@/lib/ai-review";

export const metadata = { title: "แบบประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

export default async function FillReviewPage(props: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await props.params;
  const viewer = await requireViewer();
  const a = await getAssignment(assignmentId);
  // Only the reviewer may open a form — 404 rather than leak that it exists.
  if (!a || a.reviewer_id !== viewer.employeeId) notFound();

  const [cycle, people, profile, labels] = await Promise.all([
    getCycle(a.cycle_id),
    peopleByIds([a.subject_id]),
    subjectProfile(a.subject_id),
    scaleLabels(),
  ]);
  const subject = people.get(a.subject_id);
  if (!cycle || !subject) notFound();

  const formKey = formKeyFor(a.review_type, profile.manages);
  const sql = getSql();
  const [questions, existing] = await Promise.all([
    formQuestions(formKey, profile),
    sql<{ question_id: string; rating: number | null; not_seen: boolean; comment: string | null; text_answer: string | null; ai_analysis: AiReviewAnalysis | null }[]>`
      SELECT question_id::text, rating, not_seen, comment, text_answer, ai_analysis FROM review_answers WHERE assignment_id = ${assignmentId}`,
  ]);

  const scaleQuestions: FormQuestion[] = questions
    .filter((q) => q.question_type === "scale")
    .map((q) => ({ id: q.id, prompt: q.prompt_th, section: q.section, scaleKind: q.scale_kind, countsInScore: q.counts_in_score, hints: anchorHints(q, profile.level) }));
  const textQuestions: FormQuestion[] = questions.filter((q) => q.question_type === "text").map((q) => ({ id: q.id, prompt: q.prompt_th }));
  const initialScale: Record<string, { rating: Rating | "na"; comment: string | null; ai_analysis: AiReviewAnalysis | null }> = {};
  const initialText: Record<string, string> = {};
  for (const e of existing) {
    if (e.rating != null) initialScale[e.question_id] = { rating: e.rating as Rating, comment: e.comment, ai_analysis: e.ai_analysis?.skipped ? null : e.ai_analysis };
    else if (e.not_seen) initialScale[e.question_id] = { rating: "na", comment: null, ai_analysis: null };
    else if (e.text_answer != null) initialText[e.question_id] = e.text_answer;
  }
  const levelNote = profile.family && profile.family !== "management"
    ? `${familyLabel(profile.family)} · ${levelLabel(profile.level)}`
    : null;

  const submitted = !!a.submitted_at;
  const open = (cycle.status === "active" && cycle.phase === "in_review") || (await isEarlyOpen(cycle.id, viewer.employeeId));
  const locked = !open || !!viewer.demoOf;

  return (
    <ReviewShell
      title={a.review_type === "self" ? "ประเมินตัวเอง" : subject.name}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-2">
          {a.review_type !== "self" && <span>{roleLine(subject)}</span>}
          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">{REVIEW_TYPE_LABEL_TH[a.review_type]}</span>
          <span className="text-[11px]">· {cycle.name}</span>
        </span>
      }
      back={{ href: "/performance-360", label: "กลับไปหน้ารายการ" }}
    >
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {!open && !submitted && <Notice tone="warn">รอบนี้ไม่ได้อยู่ในขั้นกำลังประเมิน — แก้ไขไม่ได้ตอนนี้</Notice>}
      {viewer.demoOf && !submitted && <Notice tone="warn">โหมดดูแทน — ดูคำตอบได้อย่างเดียว</Notice>}
      <ReviewForm
        introKey={a.cycle_id}
        assignmentId={a.id}
        scaleQuestions={scaleQuestions}
        textQuestions={textQuestions}
        initialScale={initialScale}
        initialText={initialText}
        scaleLabels={labels}
        levelNote={levelNote}
        alreadySubmitted={submitted}
        locked={locked}
      />
    </ReviewShell>
  );
}
