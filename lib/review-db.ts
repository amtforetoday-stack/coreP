import { getSql } from "./pg";
import type { ReviewType } from "./review-utils";

export type ReviewCycleRow = {
  id: string;
  name: string;
  status: "draft" | "active" | "closed";
  phase: "peer_pick" | "peer_curate" | "in_review" | null;
  probation_cutoff_date: string | null;
  start_date: string;
  end_date: string;
  notes: string | null;
};

export type AssignmentRow = {
  id: string;
  cycle_id: string;
  reviewer_id: number;
  subject_id: number;
  review_type: ReviewType;
  submitted_at: Date | null;
};

export type QuestionRow = {
  id: string;
  form_key: string;
  question_type: "scale" | "text";
  prompt_th: string;
  sort_order: number;
};

export type AnswerRow = {
  id: string;
  assignment_id: string;
  question_id: string;
  rating: number | null;
  effective_rating: number | null;
  comment: string | null;
  override_rating: number | null;
};

export type EmployeeRow = {
  id: number;
  name: string;
  email: string;
  supervisor_id: number | null;
  role: string;
  job_title: string | null;
};

export type EmployeeWithTeam = EmployeeRow & {
  team_id: number | null;
  team_name: string | null;
};

// Active cycle (at most one at a time)
export async function getActiveCycle(): Promise<ReviewCycleRow | null> {
  const sql = getSql();
  const rows = await sql<ReviewCycleRow[]>`
    select id, name, status, phase, probation_cutoff_date,
           start_date::text, end_date::text, notes
    from review_cycles
    where status = 'active'
    order by start_date desc
    limit 1
  `;
  return rows[0] ?? null;
}

export async function getCycleById(id: string): Promise<ReviewCycleRow | null> {
  const sql = getSql();
  const rows = await sql<ReviewCycleRow[]>`
    select id, name, status, phase, probation_cutoff_date,
           start_date::text, end_date::text, notes
    from review_cycles where id = ${id}
  `;
  return rows[0] ?? null;
}

export async function checkEligibility(
  employeeId: number,
  cycleId: string,
): Promise<boolean> {
  const sql = getSql();
  const rows = await sql<[{ result: boolean }]>`
    select public.is_employee_eligible_for_cycle(${employeeId}, ${cycleId}::uuid) as result
  `;
  return rows[0]?.result ?? false;
}

export async function getMyAssignments(
  cycleId: string,
  reviewerId: number,
): Promise<AssignmentRow[]> {
  const sql = getSql();
  return sql<AssignmentRow[]>`
    select id, cycle_id, reviewer_id, subject_id, review_type, submitted_at
    from review_assignments
    where cycle_id = ${cycleId} and reviewer_id = ${reviewerId}
    order by review_type
  `;
}

export async function getAssignmentById(
  assignmentId: string,
): Promise<AssignmentRow | null> {
  const sql = getSql();
  const rows = await sql<AssignmentRow[]>`
    select id, cycle_id, reviewer_id, subject_id, review_type, submitted_at
    from review_assignments where id = ${assignmentId}
  `;
  return rows[0] ?? null;
}

export async function getQuestionsForFormKey(
  formKey: string,
): Promise<QuestionRow[]> {
  const sql = getSql();
  return sql<QuestionRow[]>`
    select id, form_key, question_type, prompt_th, sort_order
    from review_questions
    where form_key = ${formKey} and active = true
    order by sort_order
  `;
}

export async function getAnswersForAssignment(
  assignmentId: string,
): Promise<AnswerRow[]> {
  const sql = getSql();
  return sql<AnswerRow[]>`
    select id, assignment_id, question_id, rating, effective_rating, comment, override_rating
    from review_answers where assignment_id = ${assignmentId}
  `;
}

export async function upsertAnswer(params: {
  assignmentId: string;
  questionId: string;
  rating: number | null;
  comment: string | null;
}): Promise<void> {
  const sql = getSql();
  await sql`
    insert into review_answers (assignment_id, question_id, rating, comment)
    values (${params.assignmentId}, ${params.questionId}, ${params.rating}, ${params.comment})
    on conflict (assignment_id, question_id)
    do update set rating = excluded.rating, comment = excluded.comment, updated_at = now()
  `;
}

export async function submitAssignment(assignmentId: string): Promise<void> {
  const sql = getSql();
  await sql`
    update review_assignments
    set submitted_at = now(), updated_at = now()
    where id = ${assignmentId} and submitted_at is null
  `;
}

export async function getSubjectsByIds(ids: number[]): Promise<EmployeeRow[]> {
  if (ids.length === 0) return [];
  const sql = getSql();
  return sql<EmployeeRow[]>`
    select id, name, email, supervisor_id, role, job_title
    from employees where id = any(${ids})
  `;
}

export async function getEmployeeById(id: number): Promise<EmployeeWithTeam | null> {
  const sql = getSql();
  const rows = await sql<EmployeeWithTeam[]>`
    select e.id, e.name, e.email, e.supervisor_id, e.role, e.job_title,
           t.id as team_id, t.name as team_name
    from employees e
    left join teams t on t.id = e.team_id
    where e.id = ${id}
  `;
  return rows[0] ?? null;
}

export async function getEmployeeByEmail(email: string): Promise<EmployeeWithTeam | null> {
  const sql = getSql();
  const rows = await sql<EmployeeWithTeam[]>`
    select e.id, e.name, e.email, e.supervisor_id, e.role, e.job_title,
           t.id as team_id, t.name as team_name
    from employees e
    left join teams t on t.id = e.team_id
    where lower(e.email) = lower(${email})
  `;
  return rows[0] ?? null;
}

export async function getMyPeerSelections(
  cycleId: string,
  subjectId: number,
  source: "employee_pick" | "manager_pick",
) {
  const sql = getSql();
  return sql<{ peer_id: number }[]>`
    select peer_id from peer_selections
    where cycle_id = ${cycleId} and subject_id = ${subjectId} and source = ${source}
  `;
}

export async function upsertPeerSelection(params: {
  cycleId: string;
  subjectId: number;
  peerIds: number[];
  source: "employee_pick" | "manager_pick";
  createdBy: number;
}): Promise<void> {
  const sql = getSql();
  // Replace all existing picks for this subject/source
  await sql`
    delete from peer_selections
    where cycle_id = ${params.cycleId}
      and subject_id = ${params.subjectId}
      and source = ${params.source}
  `;
  if (params.peerIds.length === 0) return;
  for (const peerId of params.peerIds) {
    await sql`
      insert into peer_selections (cycle_id, subject_id, peer_id, source, created_by)
      values (${params.cycleId}, ${params.subjectId}, ${peerId}, ${params.source}, ${params.createdBy})
      on conflict do nothing
    `;
  }
}

export async function getClosedSummariesForEmployee(
  employeeId: number,
  limit = 5,
) {
  const sql = getSql();
  return sql<{
    cycle_id: string;
    overall_score: number | null;
    computed_at: Date;
    cycle_name: string;
    cycle_end_date: string;
  }[]>`
    select rs.cycle_id, rs.overall_score, rs.computed_at,
           rc.name as cycle_name, rc.end_date::text as cycle_end_date
    from review_summaries rs
    join review_cycles rc on rc.id = rs.cycle_id
    where rs.subject_id = ${employeeId}
      and rc.status = 'closed'
    order by rs.computed_at desc
    limit ${limit}
  `;
}

export async function getSummaryForCycle(
  cycleId: string,
  subjectId: number,
) {
  const sql = getSql();
  const rows = await sql<{
    overall_score: number | null;
    per_review_type: Record<string, number>;
    per_competency: Record<string, number>;
    computed_at: Date;
  }[]>`
    select overall_score, per_review_type, per_competency, computed_at
    from review_summaries
    where cycle_id = ${cycleId} and subject_id = ${subjectId}
  `;
  return rows[0] ?? null;
}

export async function getDirectReports(supervisorId: number): Promise<EmployeeRow[]> {
  const sql = getSql();
  return sql<EmployeeRow[]>`
    select id, name, email, supervisor_id, role, job_title
    from employees where supervisor_id = ${supervisorId} and active = 1
  `;
}

export async function getAllEligibleEmployees(cycleId: string): Promise<EmployeeWithTeam[]> {
  const sql = getSql();
  return sql<EmployeeWithTeam[]>`
    select e.id, e.name, e.email, e.supervisor_id, e.role, e.job_title,
           t.id as team_id, t.name as team_name
    from employees e
    left join teams t on t.id = e.team_id
    where e.active = 1
      and public.is_employee_eligible_for_cycle(e.id, ${cycleId}::uuid) = true
    order by e.name
  `;
}
