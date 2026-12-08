import { notFound } from "next/navigation";
import { getSql } from "@/lib/pg";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewForm, type FormQuestion } from "@/components/reviews/review-form";
import { ReviewShell } from "@/components/reviews/shell";
import { REVIEW_TYPE_LABEL_TH, formKeyFor, type Rating } from "@/lib/review-constants";
import { getAssignment, getCycle, managesPeople, peopleByIds, requireViewer, roleLine } from "@/lib/review-360";
import type { AiReviewAnalysis } from "@/lib/ai-review";

export const metadata = { title: "แบบประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

export default async function FillReviewPage(props: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await props.params;
  const viewer = await requireViewer();
  const a = await getAssignment(assignmentId);
  // Only the reviewer may open a form — 404 rather than leak that it exists.
  if (!a || a.reviewer_id !== viewer.employeeId) notFound();

  const [cycle, people, manages] = await Promise.all([
    getCycle(a.cycle_id),
    peopleByIds([a.subject_id]),
    a.review_type === "self" ? managesPeople(a.subject_id) : Promise.resolve(false),
  ]);
  const subject = people.get(a.subject_id);
  if (!cycle || !subject) notFound();

  const formKey = formKeyFor(a.review_type, manages);
  const sql = getSql();
  const [questions, existing] = await Promise.all([
    sql<{ id: string; question_type: "scale" | "text"; prompt_th: string }[]>`
      SELECT id::text, question_type, prompt_th FROM review_questions
      WHERE form_key = ${formKey} AND active ORDER BY sort_order`,
    sql<{ question_id: string; rating: number | null; comment: string | null; text_answer: string | null; ai_analysis: AiReviewAnalysis | null }[]>`
      SELECT question_id::text, rating, comment, text_answer, ai_analysis FROM review_answers WHERE assignment_id = ${assignmentId}`,
  ]);

  const scaleQuestions: FormQuestion[] = questions.filter((q) => q.question_type === "scale").map((q) => ({ id: q.id, prompt: q.prompt_th }));
  const textQuestions: FormQuestion[] = questions.filter((q) => q.question_type === "text").map((q) => ({ id: q.id, prompt: q.prompt_th }));
  const initialScale: Record<string, { rating: Rating; comment: string | null; ai_analysis: AiReviewAnalysis | null }> = {};
  const initialText: Record<string, string> = {};
  for (const e of existing) {
    if (e.rating != null) initialScale[e.question_id] = { rating: e.rating as Rating, comment: e.comment, ai_analysis: e.ai_analysis?.skipped ? null : e.ai_analysis };
    else if (e.text_answer != null) initialText[e.question_id] = e.text_answer;
  }

  const submitted = !!a.submitted_at;
  const open = cycle.status === "active" && cycle.phase === "in_review";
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
        assignmentId={a.id}
        scaleQuestions={scaleQuestions}
        textQuestions={textQuestions}
        initialScale={initialScale}
        initialText={initialText}
        alreadySubmitted={submitted}
        locked={locked}
      />
    </ReviewShell>
  );
}
