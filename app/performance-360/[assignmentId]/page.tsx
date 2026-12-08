import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { canActFor, getCycleWithTest } from "@/lib/review-test";
import {
  getAssignmentById,
  getEmployeeById,
  getCycleById,
  getQuestionsForFormKey,
  getAnswersForAssignment,
  getDirectReports,
} from "@/lib/review-db";
import { REVIEW_TYPE_LABEL_TH, formKeyFor } from "@/lib/review-utils";
import { ReviewFormClient } from "@/components/reviews/review-form-client";

export const metadata = { title: "กรอกแบบประเมิน · ForeToday" };

export default async function FillReviewPage(props: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await props.params;

  const session = await getViewer();
  if (!session) redirect("/login");

  const assignment = await getAssignmentById(assignmentId);
  if (!assignment) notFound();
  const testInfo = await getCycleWithTest(assignment.cycle_id);
  if (!testInfo || !canActFor(session, assignment.reviewer_id, testInfo)) notFound();

  const [subject, cycle, reports] = await Promise.all([
    getEmployeeById(assignment.subject_id),
    getCycleById(assignment.cycle_id),
    getDirectReports(assignment.subject_id),
  ]);

  if (!subject || !cycle) notFound();

  const formKey = formKeyFor(assignment.review_type, reports.length > 0);

  const [questions, existing] = await Promise.all([
    getQuestionsForFormKey(formKey),
    getAnswersForAssignment(assignmentId),
  ]);

  const answerMap = new Map(
    existing.map((a) => [a.question_id, { rating: a.rating, comment: a.comment }]),
  );

  const scaleQuestions = questions
    .filter((q) => q.question_type === "scale")
    .map((q) => ({
      id: q.id,
      prompt: q.prompt_th,
      initialRating: answerMap.get(q.id)?.rating ?? null,
      initialComment: answerMap.get(q.id)?.comment ?? null,
    }));

  const textQuestions = questions
    .filter((q) => q.question_type === "text")
    .map((q) => ({
      id: q.id,
      prompt: q.prompt_th,
      initialComment: answerMap.get(q.id)?.comment ?? null,
    }));

  const isSubmitted = !!assignment.submitted_at;
  const cycleOpen = cycle.status === "active" && cycle.phase === "in_review";

  return (
    <div className="space-y-6 max-w-2xl">
      <Link
        href="/performance-360"
        className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text transition-colors"
      >
        <ArrowLeft size={14} />
        กลับ
      </Link>

      <header>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary mb-1">
          {REVIEW_TYPE_LABEL_TH[assignment.review_type]}
        </div>
        <h1 className="font-display text-2xl font-medium tracking-tight">
          {subject.name}
        </h1>
        {subject.job_title && (
          <p className="text-text-secondary text-sm mt-0.5">{subject.job_title}</p>
        )}
        <div className="flex flex-wrap gap-2 mt-2 text-xs text-text-secondary">
          <span>{cycle.name}</span>
          {isSubmitted && (
            <span className="font-bold text-green-700 bg-green-50 px-1.5 py-0.5 rounded-full">
              Submitted
            </span>
          )}
        </div>
      </header>

      {isSubmitted && !cycleOpen ? (
        <div className="bg-surface border border-border rounded-2xl p-6 text-center space-y-2">
          <p className="text-sm font-bold">แบบประเมินนี้ submit แล้ว</p>
          <p className="text-xs text-text-secondary">ไม่สามารถแก้ไขได้หลัง submit</p>
        </div>
      ) : (
        <ReviewFormClient
          assignmentId={assignmentId}
          scaleQuestions={scaleQuestions}
          textQuestions={textQuestions}
          isSubmitted={isSubmitted}
          cycleOpen={cycleOpen}
        />
      )}
    </div>
  );
}
