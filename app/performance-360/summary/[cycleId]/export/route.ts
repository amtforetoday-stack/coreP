import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/demo";
import { getSql } from "@/lib/pg";
import { csvResponse } from "@/lib/csv-response";
import type { ReviewType } from "@/lib/review-constants";
import { getCycle, peopleByIds, realAccess } from "@/lib/review-360";

/**
 * GET /performance-360/summary/[cycleId]/export?scope=summary|answers
 * CSV of a closed cycle's results — leadership only (admin + executive), same audience as the page.
 *   scope=summary (default) — one row per subject: overall, mean per review type, mean per question.
 *   scope=answers           — one row per individual answer (raw data incl. overrides + comments).
 */

const TYPE_LABEL: Record<ReviewType, string> = { self: "Self", upward: "Upward", downward: "Downward", peer: "Peer" };
const TYPE_ORDER: ReviewType[] = ["self", "upward", "downward", "peer"];

const r2 = (n: number | null | undefined) => (n == null ? "" : String(Math.round(Number(n) * 100) / 100));

export async function GET(request: NextRequest, { params }: { params: Promise<{ cycleId: string }> }) {
  const { cycleId } = await params;
  const viewer = await getViewer();
  if (!viewer) return new NextResponse("Unauthorized", { status: 401 });
  if (!viewer || !(await realAccess()).calibrator) return new NextResponse("Forbidden", { status: 403 });
  const cycle = await getCycle(cycleId);
  if (!cycle) return new NextResponse("Not found", { status: 404 });
  if (cycle.status !== "closed") return new NextResponse("Cycle not closed", { status: 409 });

  const scope = request.nextUrl.searchParams.get("scope") === "answers" ? "answers" : "summary";
  const rows = scope === "answers" ? await answersCsv(cycleId) : await summaryCsv(cycleId);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const slug = cycle.name.replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "cycle";
  return csvResponse(`corep-360-${slug}-${scope}-${today}.csv`, rows);
}

async function questionsFor(ids: string[]) {
  if (!ids.length) return [];
  return getSql()<{ id: string; prompt_th: string; sort_order: number }[]>`
    SELECT id::text, prompt_th, sort_order FROM review_questions WHERE id = ANY(${ids}::uuid[]) ORDER BY sort_order`;
}

async function summaryCsv(cycleId: string): Promise<string[][]> {
  const list = await getSql()<{ subject_id: number; overall_score: number | null; per_competency: Record<string, number> | null; per_review_type: Record<string, number> | null }[]>`
    SELECT subject_id::int, overall_score::float8, per_competency, per_review_type FROM review_summaries WHERE cycle_id = ${cycleId}`;
  const people = await peopleByIds(list.map((s) => s.subject_id));
  const qs = await questionsFor([...new Set(list.flatMap((s) => Object.keys(s.per_competency ?? {})))]);
  const header = ["Employee ID", "Name", "Team", "Job Title", "Overall Score", ...TYPE_ORDER.map((t) => TYPE_LABEL[t]), ...qs.map((q) => q.prompt_th)];
  const body = list
    .sort((a, b) => (b.overall_score ?? -1) - (a.overall_score ?? -1))
    .map((s) => {
      const e = people.get(s.subject_id);
      const prt = s.per_review_type ?? {};
      const pc = s.per_competency ?? {};
      return [
        String(s.subject_id),
        e?.name ?? "",
        e?.team_name ?? "",
        e?.job_title ?? "",
        r2(s.overall_score),
        ...TYPE_ORDER.map((t) => r2(prt[t])),
        ...qs.map((q) => r2(pc[q.id])),
      ];
    });
  return [header, ...body];
}

async function answersCsv(cycleId: string): Promise<string[][]> {
  const sql = getSql();
  const answers = await sql<{
    subject_id: number; reviewer_id: number; review_type: ReviewType; question_id: string;
    rating: number | null; effective_rating: number | null; override_rating: number | null;
    override_reason: string | null; comment: string | null; text_answer: string | null;
  }[]>`
    SELECT ra.subject_id::int, ra.reviewer_id::int, ra.review_type::text, ans.question_id::text,
           ans.rating, ans.effective_rating, ans.override_rating, ans.override_reason, ans.comment, ans.text_answer
    FROM review_assignments ra JOIN review_answers ans ON ans.assignment_id = ra.id
    WHERE ra.cycle_id = ${cycleId} AND ra.submitted_at IS NOT NULL`;
  const qById = new Map((await questionsFor([...new Set(answers.map((a) => a.question_id))])).map((q) => [q.id, q]));
  const people = await peopleByIds(answers.flatMap((a) => [a.subject_id, a.reviewer_id]));
  const header = ["Subject ID", "Subject Name", "Team", "Reviewer", "Review Type", "Question", "Rating", "Effective Rating", "Override Rating", "Override Reason", "Comment", "Text Answer"];
  const body = answers
    .map((a) => {
      const subj = people.get(a.subject_id);
      const rev = people.get(a.reviewer_id);
      const q = qById.get(a.question_id);
      return {
        key: [subj?.name ?? "", q?.sort_order ?? 999, rev?.name ?? ""] as const,
        cells: [
          String(a.subject_id),
          subj?.name ?? "",
          subj?.team_name ?? "",
          rev?.name ?? "",
          TYPE_LABEL[a.review_type] ?? a.review_type,
          q?.prompt_th ?? "",
          a.rating != null ? String(a.rating) : "",
          a.effective_rating != null ? String(a.effective_rating) : "",
          a.override_rating != null ? String(a.override_rating) : "",
          a.override_reason ?? "",
          a.comment ?? "",
          a.text_answer ?? "",
        ],
      };
    })
    .sort((x, y) => x.key[0].localeCompare(y.key[0], "th") || x.key[1] - y.key[1] || x.key[2].localeCompare(y.key[2], "th"))
    .map((r) => r.cells);
  return [header, ...body];
}
