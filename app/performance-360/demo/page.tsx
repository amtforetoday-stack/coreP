import { randomUUID } from "crypto";
import { redirect } from "next/navigation";
import { getSql } from "@/lib/pg";
import { isRealAdmin, teamNameOf } from "@/lib/review-360";
import { ReviewShell } from "@/components/reviews/shell";
import { DemoWalkthrough, type DemoPerson, type DemoQuestion } from "@/components/reviews/demo-walkthrough";
import type { JobLevel } from "@/lib/job-profile";
import { allQuestions, scaleLabels } from "@/lib/review-questions";

export const metadata = { title: "Demo จำลอง · Performance 360" };
export const dynamic = "force-dynamic";

/** Probation = 119 days after the hire date (same rule as is_employee_eligible_for_cycle). */
const PROBATION_DAYS = 119;

/**
 * Admin-only, fully simulated walkthrough of a whole 360 round as one person (default: Pangpond).
 * Real people, real questions and the real 1–5 scale; every answer from others is simulated and
 * nothing is written to the database.
 */
export default async function ReviewDemoPage(props: { searchParams: Promise<{ as?: string }> }) {
  if (!(await isRealAdmin())) redirect("/");
  const { as } = await props.searchParams;
  const sql = getSql();

  const cutoff = new Date().toISOString().slice(0, 10);
  const rows = await sql<{ id: number; name: string; job_title: string | null; job_family: string | null; job_level: JobLevel | null; team_id: string | null; supervisor_id: number | null; hire_date: string | null; passed_on: string | null; eligible: boolean }[]>`
    SELECT id::int, name, job_title, job_family, job_level, team_id, review_manager_id::int AS supervisor_id, hire_date::text,
           (hire_date + ${PROBATION_DAYS}::int)::text AS passed_on,
           (hire_date IS NULL OR hire_date + ${PROBATION_DAYS}::int <= ${cutoff}::date) AS eligible
    FROM employees WHERE active = 1 ORDER BY name`;
  const people: DemoPerson[] = rows.map((r) => ({ ...r, team_name: teamNameOf(r.team_id) }));

  const asId = Number(as);
  const me =
    people.find((p) => Number.isInteger(asId) && p.id === asId) ??
    people.find((p) => /pangpond|ปังปอนด์/i.test(p.name)) ??
    people[0];
  if (!me) redirect("/performance-360/admin");

  const [qRows, labels] = await Promise.all([allQuestions(), scaleLabels()]);
  const questions: DemoQuestion[] = qRows
    .filter((q) => q.active)
    .map((q) => ({
      id: q.id, formKey: q.form_key, type: q.question_type, prompt: q.prompt_th,
      section: q.section, code: q.code, axis: q.axis, job_family: q.job_family, scaleKind: q.scale_kind, countsInScore: q.counts_in_score, anchors: q.anchors,
    }));

  return (
    <ReviewShell
      title="Demo จำลองรอบประเมิน 360"
      subtitle={<span>เดินทุกขั้นตอนในฐานะ <strong>{me.name}</strong> · คน คำถาม และสเกลเป็นของจริง · คำตอบของคนอื่นเป็นข้อมูลจำลอง · ไม่บันทึกอะไรลงระบบ</span>}
      back={{ href: "/performance-360/admin", label: "กลับไปจัดการรอบประเมิน" }}
      wide
    >
      <DemoWalkthrough demoId={randomUUID()} meId={me.id} people={people} questions={questions} scaleLabels={labels} cutoff={cutoff} probationDays={PROBATION_DAYS} />
    </ReviewShell>
  );
}
